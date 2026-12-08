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
    val category: String,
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

    private val categoryRules: List<Pair<String, Regex>> = listOf(
        "transport" to Regex("""\b(?:goride|gocar|grabbike|grabcar|bluebird|maxim|indrive|kai|commuter|mrt|lrt|transjakarta|e-toll|tol|pertamina|shell|spbu|parkir|bensin|tiket\s+kereta|tiket\s+pesawat|tiket\s+bus)\b""", RegexOption.IGNORE_CASE),
        "tagihan" to Regex("""\b(?:pln|token\s+listrik|pdam|bpjs|indihome|biznet|myrepublic|telkomsel|indosat|xl|tri|smartfren|pulsa|paket\s+data|tagihan|iuran|wifi|cicilan|asuransi|kos|kost)\b""", RegexOption.IGNORE_CASE),
        "makan" to Regex("""\b(?:gofood|grabfood|shopeefood|warteg|warung|resto|restoran|rumah\s+makan|bakmi|mie|ayam|soto|bakso|nasi|padang|sate|kantin|hokben|mcd|kfc|solaria|sushi|pizza)\b""", RegexOption.IGNORE_CASE),
        "jajan" to Regex("""\b(?:kopi|coffee|cafe|kafe|boba|teh|matcha|eskrim|es\s+krim|snack|jajan|indomaret|alfamart|alfamidi|lawson|familymart|starbucks|fore|kenangan|tuku|janji\s+jiwa|roti|bakery|martabak|chatime|mixue)\b""", RegexOption.IGNORE_CASE),
        "lainnya" to Regex("""\b(?:transfer|kirim\s+dana|kirim\s+uang|tarik\s+tunai)\b""", RegexOption.IGNORE_CASE)
    )

    fun classifyCategory(text: String, txType: String): String {
        if (txType == "income") return "lainnya"
        val sample = text.take(MAX_TEXT_LENGTH)
        for ((cat, regex) in categoryRules) {
            if (regex.containsMatchIn(sample)) return cat
        }
        return "jajan"
    }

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
        ),
        NativeParserRule(
            "shopee-app-debit",
            "com.shopee.id",
            "ShopeePay",
            "expense",
            "(?:Pembayaran|Bayar|Transfer|QRIS)\\s+(?:ShopeePay\\s+)?(?:sebesar\\s+)?(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)",
            "(?:diskon|cashback|promo|voucher|koin|gratis ongkir|spaylater limit)"
        ),
        NativeParserRule(
            "shopee-app-credit",
            "com.shopee.id",
            "ShopeePay",
            "income",
            "(?:Top up|Isi saldo|Saldo masuk|Terima dana)\\s+(?:ShopeePay\\s+)?(?:sebesar\\s+)?(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)",
            "(?:diskon|cashback|promo|voucher|koin|gratis ongkir)"
        ),
        NativeParserRule(
            "shopeepay-debit",
            "com.shopeepay.id",
            "ShopeePay",
            "expense",
            "(?:Pembayaran|Bayar|Transfer|QRIS)\\s+(?:ShopeePay\\s+)?(?:sebesar\\s+)?(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)",
            "(?:diskon|cashback|promo|voucher|koin|gratis ongkir)"
        ),
        NativeParserRule(
            "shopeepay-credit",
            "com.shopeepay.id",
            "ShopeePay",
            "income",
            "(?:Top up|Isi saldo|Saldo masuk|Terima dana)\\s+(?:ShopeePay\\s+)?(?:sebesar\\s+)?(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)",
            "(?:diskon|cashback|promo|voucher|koin|gratis ongkir)"
        ),
        NativeParserRule(
            "ovo-debit",
            "ovo.id",
            "OVO",
            "expense",
            "(?:Pembayaran|Bayar|Transfer|Transaksi|QRIS)\\s+(?:OVO\\s+)?(?:sebesar\\s+)?(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)",
            "(?:diskon|cashback|promo|voucher|ovo points|poin|undian)"
        ),
        NativeParserRule(
            "ovo-credit",
            "ovo.id",
            "OVO",
            "income",
            "(?:Top up|Isi saldo|Dana masuk|Transfer masuk)\\s+(?:OVO\\s+)?(?:sebesar\\s+)?(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)",
            "(?:diskon|cashback|promo|voucher|ovo points|poin|undian)"
        ),
        NativeParserRule(
            "seabank-debit",
            "id.co.bankbkemobile.digitalbank",
            "SeaBank",
            "expense",
            "(?:Pembayaran|Transfer|QRIS|Transaksi)\\s+(?:keluar\\s+)?(?:sebesar\\s+)?(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)\\s+(?:berhasil|sukses)",
            "(?:diskon|cashback|promo|voucher|bunga tabungan|undian)"
        ),
        NativeParserRule(
            "seabank-credit",
            "id.co.bankbkemobile.digitalbank",
            "SeaBank",
            "income",
            "(?:Transfer masuk|Dana masuk|Terima transfer)\\s+(?:sebesar\\s+)?(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)",
            "(?:diskon|cashback|promo|voucher|undian)"
        ),
        NativeParserRule(
            "jago-debit",
            "com.jago.digitalBanking",
            "Bank Jago",
            "expense",
            "(?:Pembayaran|Transfer|QRIS|Transaksi|Kirim uang)\\s+(?:sebesar\\s+)?(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)\\s+(?:berhasil|sukses)",
            "(?:diskon|cashback|promo|voucher|kantong promo|otp)"
        ),
        NativeParserRule(
            "jago-credit",
            "com.jago.digitalBanking",
            "Bank Jago",
            "income",
            "(?:Uang masuk|Dana masuk|Transfer masuk)\\s+(?:sebesar\\s+)?(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)",
            "(?:diskon|cashback|promo|voucher|otp)"
        ),
        NativeParserRule(
            "mybca-debit",
            "com.bca.mybca.omni.android",
            "myBCA",
            "expense",
            "(?:Pembayaran|Transfer|QRIS|Debit|Transaksi)\\s+(?:berhasil\\s+)?(?:sebesar\\s+)?(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)",
            "(?:diskon|cashback|promo|voucher|otp|kode akses)"
        ),
        NativeParserRule(
            "mybca-credit",
            "com.bca.mybca.omni.android",
            "myBCA",
            "income",
            "(?:Dana masuk|Transfer masuk|Kredit)\\s+(?:sebesar\\s+)?(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)",
            "(?:diskon|cashback|promo|voucher|otp|kode akses)"
        ),
        NativeParserRule(
            "blu-debit",
            "com.bcadigital.blu",
            "blu by BCA",
            "expense",
            "(?:Pembayaran|Transfer|QRIS|Transaksi)\\s+(?:blu\\s+)?(?:sebesar\\s+)?(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)\\s+(?:berhasil|sukses)",
            "(?:diskon|cashback|promo|voucher|blurewards|otp)"
        ),
        NativeParserRule(
            "blu-credit",
            "com.bcadigital.blu",
            "blu by BCA",
            "income",
            "(?:Dana masuk|Transfer masuk|Terima dana)\\s+(?:sebesar\\s+)?(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)",
            "(?:diskon|cashback|promo|voucher|blurewards|otp)"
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
                category = classifyCategory(combined, rule.txType),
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
                category = classifyCategory(combined, "expense"),
                snippet = snippet
            )
        }

        return null
    }
}
