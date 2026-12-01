package id.frugalcial.app.notifications

data class NativeParserRule(
    val ruleId: String,
    val packageName: String,
    val displayName: String,
    val txType: String,
    val regexPattern: String,
    val ignorePattern: String?
)

data class NativeParseMatch(
    val amount: Long,
    val txType: String,
    val sourceApp: String,
    val confirmed: Boolean,
    val snippet: String
)

object FrugalcialParser {
    private const val MAX_TEXT_LENGTH = 512
    private const val MAX_IDR_AMOUNT = 999_999_999_999L

    private val smsPackages = setOf(
        "com.android.mms",
        "com.google.android.apps.messaging",
        "com.samsung.android.messaging",
        "com.miui.mms",
        "com.coloros.mms"
    )

    private val genericDebitRegex = Regex(
        "\\b(?:berhasil|pembayaran|bayar|transfer\\s+ke|qris|debit|tarik\\s+tunai|transaksi|pembelian)\\b",
        RegexOption.IGNORE_CASE
    )
    private val promoOrCreditRegex = Regex(
        "\\b(?:diskon|cashback|promo|voucher|menangkan|undian|otp|kode\\s+akses|masuk|diterima|top\\s*up\\s+berhasil|isi\\s+saldo|refund)\\b",
        RegexOption.IGNORE_CASE
    )
    private val balancePrefixRegex = Regex("(?:saldo|sisa|limit)\\s*:?\\s*$", RegexOption.IGNORE_CASE)
    private val currencyTokenRegex = Regex("(?:Rp|IDR)\\.?\\s*[\\d.,]+", RegexOption.IGNORE_CASE)

    private val fallbackRules = listOf(
        NativeParserRule(
            "bca-mobile-debit",
            "com.bca",
            "BCA Mobile",
            "expense",
            "(?:Pembayaran|Transfer|QRIS|Debit)\\s+(?:berhasil\\s+)?(?:sebesar\\s+)?(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)",
            "(?:diskon|cashback|promo|voucher|otp|kode akses)"
        ),
        NativeParserRule(
            "bca-mobile-credit",
            "com.bca",
            "BCA Mobile",
            "income",
            "(?:Dana masuk|Transfer masuk|Kredit)\\s+(?:sebesar\\s+)?(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)",
            "(?:diskon|cashback|promo|voucher|otp|kode akses)"
        ),
        NativeParserRule(
            "mandiri-livin-debit",
            "id.bmri.livin",
            "Livin by Mandiri",
            "expense",
            "(?:Transaksi|Pembayaran|QRIS|Transfer)\\s+(?:sebesar\\s+)?(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)\\s+(?:berhasil|sukses)",
            "(?:diskon|cashback|promo|voucher|poin)"
        ),
        NativeParserRule(
            "mandiri-livin-credit",
            "id.bmri.livin",
            "Livin by Mandiri",
            "income",
            "(?:Transfer masuk|Dana diterima)\\s+(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)",
            "(?:diskon|cashback|promo|voucher|poin)"
        ),
        NativeParserRule(
            "bri-brimo-debit",
            "id.co.bri.brimo",
            "BRImo",
            "expense",
            "(?:Pembelian|Pembayaran|Transfer|QRIS)\\s+(?:senilai\\s+)?(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)\\s+(?:berhasil|sukses)",
            "(?:diskon|cashback|promo|voucher|undian)"
        ),
        NativeParserRule(
            "bri-brimo-credit",
            "id.co.bri.brimo",
            "BRImo",
            "income",
            "(?:Dana masuk|Transfer diterima)\\s+(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)",
            "(?:diskon|cashback|promo|voucher|undian)"
        ),
        NativeParserRule(
            "gopay-debit",
            "com.gojek.app",
            "GoPay",
            "expense",
            "(?:Bayar|Pembayaran|Transfer|QRIS)\\s+(?:GoPay\\s+)?(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)",
            "(?:diskon|cashback|promo|voucher|gratis ongkir)"
        ),
        NativeParserRule(
            "gopay-credit",
            "com.gojek.app",
            "GoPay",
            "income",
            "(?:Top up|Saldo masuk|Diterima)\\s+(?:GoPay\\s+)?(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)",
            "(?:diskon|cashback|promo|voucher|gratis ongkir)"
        ),
        NativeParserRule(
            "dana-debit",
            "id.dana",
            "DANA",
            "expense",
            "(?:Berhasil bayar|Pembayaran|Kirim DANA|QRIS)\\s+(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)",
            "(?:diskon|cashback|promo|voucher|dana kaget)"
        ),
        NativeParserRule(
            "dana-credit",
            "id.dana",
            "DANA",
            "income",
            "(?:Berhasil terima|Isi saldo|Top up)\\s+(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)",
            "(?:diskon|cashback|promo|voucher|dana kaget)"
        )
    )

    fun normalizeIdrAmount(raw: String): Long? {
        val cleaned = raw.trim()
            .replace(Regex("^(?:Rp|IDR)\\.?\\s*", RegexOption.IGNORE_CASE), "")
            .replace(Regex("\\s+"), "")
        if (!Regex("^\\d[\\d.,]*$").matches(cleaned)) return null

        val withoutCents = cleaned.replace(Regex("(?:[.,]\\d{2})$"), "")
        val digits = withoutCents.replace(Regex("[.,]"), "")
        val parsed = digits.toLongOrNull() ?: return null
        return if (parsed in 1L..MAX_IDR_AMOUNT) parsed else null
    }

    fun parse(
        packageName: String,
        title: String,
        text: String,
        subText: String,
        dbRules: List<NativeParserRule>,
        autoLogHighConfidence: Boolean
    ): NativeParseMatch? {
        if (smsPackages.contains(packageName)) return null
        val combined = listOf(title.trim(), text.trim(), subText.trim())
            .filter { it.isNotEmpty() }
            .joinToString(" ")
            .take(MAX_TEXT_LENGTH)
        if (combined.isEmpty()) return null

        val activeRules = if (dbRules.isNotEmpty()) dbRules else fallbackRules.filter { it.packageName == packageName }
        for (rule in activeRules) {
            val ignore = rule.ignorePattern
            if (!ignore.isNullOrEmpty() && Regex(ignore, RegexOption.IGNORE_CASE).containsMatchIn(combined)) {
                return null
            }
        }

        for (rule in activeRules) {
            val match = runCatching {
                Regex(rule.regexPattern, RegexOption.IGNORE_CASE).find(combined)
            }.getOrNull() ?: continue
            val rawGroup = match.groups["amount"]?.value ?: match.groupValues.getOrNull(1) ?: continue
            val amount = normalizeIdrAmount(rawGroup) ?: continue
            val snippet = (text.ifBlank { combined }).replace(Regex("\\s+"), " ").take(72)
            return NativeParseMatch(
                amount = amount,
                txType = rule.txType,
                sourceApp = rule.displayName,
                confirmed = autoLogHighConfidence,
                snippet = snippet
            )
        }

        if (promoOrCreditRegex.containsMatchIn(combined)) return null
        if (!genericDebitRegex.containsMatchIn(combined)) return null

        for (match in currencyTokenRegex.findAll(combined)) {
            val prefixStart = maxOf(0, match.range.first - 24)
            val prefix = combined.substring(prefixStart, match.range.first)
            if (balancePrefixRegex.containsMatchIn(prefix)) continue
            val amount = normalizeIdrAmount(match.value) ?: continue
            val snippet = (text.ifBlank { combined }).replace(Regex("\\s+"), " ").take(72)
            return NativeParseMatch(
                amount = amount,
                txType = "expense",
                sourceApp = title.ifBlank { packageName },
                confirmed = false,
                snippet = snippet
            )
        }

        return null
    }
}
