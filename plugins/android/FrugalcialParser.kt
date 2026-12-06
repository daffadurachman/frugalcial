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
    private val currencyTokenRegex = Regex("(?:Rp|IDR)\\.?\\s*[\\d.,]*\\d", RegexOption.IGNORE_CASE)
    private const val MAX_REGEX_LENGTH = 300

    private data class GroupFrame(
        var hasQuantifierInside: Boolean = false,
        var hasAlternationInside: Boolean = false
    )

    fun validateRegexSafety(pattern: String): Boolean {
        if (pattern.isEmpty() || pattern.length > MAX_REGEX_LENGTH) return false
        if (runCatching { Regex(pattern, RegexOption.IGNORE_CASE) }.isFailure) return false

        val stack = ArrayDeque<GroupFrame>()
        var inCharClass = false
        var i = 0
        while (i < pattern.length) {
            val ch = pattern[i]
            if (ch == '\\') {
                val next = pattern.getOrNull(i + 1)
                if (next != null && (next in '1'..'9' || next == 'k')) return false
                i += 2
                continue
            }
            if (inCharClass) {
                if (ch == ']') inCharClass = false
                i += 1
                continue
            }
            when (ch) {
                '[' -> inCharClass = true
                '(' -> {
                    val prefix = pattern.substring(i, minOf(i + 4, pattern.length))
                    if (prefix.startsWith("(?=") || prefix.startsWith("(?!") || prefix.startsWith("(?<=") || prefix.startsWith("(?<!")) {
                        return false
                    }
                    stack.addLast(GroupFrame())
                }
                '|' -> stack.lastOrNull()?.let { it.hasAlternationInside = true }
                ')' -> {
                    val closed = stack.removeLastOrNull()
                    val next = pattern.getOrNull(i + 1)
                    val quantified = next == '+' || next == '*' || next == '{'
                    if (closed != null) {
                        if (quantified) {
                            if (closed.hasQuantifierInside || closed.hasAlternationInside) return false
                            stack.lastOrNull()?.hasQuantifierInside = true
                        } else {
                            stack.lastOrNull()?.let { parent ->
                                if (closed.hasQuantifierInside) parent.hasQuantifierInside = true
                                if (closed.hasAlternationInside) parent.hasAlternationInside = true
                            }
                        }
                    }
                }
                '+', '*' -> stack.lastOrNull()?.let { it.hasQuantifierInside = true }
                '{' -> {
                    val closeIdx = pattern.indexOf('}', i + 1)
                    if (closeIdx > i + 1) {
                        val inner = pattern.substring(i + 1, closeIdx)
                        if (Regex("^\\d+(?:,\\d*)?$").matches(inner)) {
                            stack.lastOrNull()?.let { it.hasQuantifierInside = true }
                        }
                    }
                }
            }
            i += 1
        }
        return true
    }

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
            .replace(Regex("[.,]+$"), "")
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
        autoLogHighConfidence: Boolean,
        hasDbRules: Boolean = dbRules.isNotEmpty()
    ): NativeParseMatch? {
        if (smsPackages.contains(packageName)) return null
        val combined = listOf(title.trim(), text.trim(), subText.trim())
            .filter { it.isNotEmpty() }
            .joinToString(" ")
            .take(MAX_TEXT_LENGTH)
        if (combined.isEmpty()) return null

        val activeRules = if (hasDbRules) dbRules else fallbackRules.filter { it.packageName == packageName }
        for (rule in activeRules) {
            val ignore = rule.ignorePattern
            if (!ignore.isNullOrEmpty() && validateRegexSafety(ignore)) {
                val ignored = runCatching {
                    Regex(ignore, RegexOption.IGNORE_CASE).containsMatchIn(combined)
                }.getOrDefault(false)
                if (ignored) return null
            }
        }

        for (rule in activeRules) {
            if (!validateRegexSafety(rule.regexPattern)) continue
            val match = runCatching {
                Regex(rule.regexPattern, RegexOption.IGNORE_CASE).find(combined)
            }.getOrNull() ?: continue
            val rawGroup = runCatching {
                match.groups["amount"]?.value ?: match.groupValues.getOrNull(1)
            }.getOrNull() ?: continue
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
