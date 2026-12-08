package id.frugalcial.app.notifications

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import java.io.Closeable
import java.io.File
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.UUID
import kotlin.math.roundToInt

data class DbSettingsSnapshot(
    val baseAllocation: Long,
    val rolloverMode: String,
    val autoLogHighConfidence: Boolean,
    val alertsEnabled: Boolean,
    val storeRawPayload: Boolean,
    val privacyMaskEnabled: Boolean,
    val peakReminderEnabled: Boolean,
    val lastAlertDate20: String?,
    val lastAlertDate0: String?
)

data class CaptureInsertResult(
    val inserted: Boolean,
    val transactionId: String?,
    val triggeredAlert: String?,
    val remainingAmount: Long
)

data class WidgetQuotaSnapshot(
    val remaining: Long,
    val effectiveAllocation: Long,
    val spent: Long,
    val displayPercent: Int,
    val usedPercent: Int,
    val overspentAmount: Long,
    val band: String,
    val privacyMasked: Boolean
)

data class PrePeakSummary(
    val distinctExpenseDays: Int,
    val peakHour: Int?,
    val remaining: Long,
    val privacyMasked: Boolean,
    val peakReminderEnabled: Boolean
)

class FrugalcialDbHelper(context: Context) :
    SQLiteOpenHelper(
        context,
        File(File(context.filesDir, "SQLite").apply { mkdirs() }, "frugalcial_v1.db").absolutePath,
        null,
        1
    ), Closeable {

    private fun applyPragmas(db: SQLiteDatabase) {
        db.rawQuery("PRAGMA journal_mode = WAL", null).use { it.moveToFirst() }
        db.execSQL("PRAGMA foreign_keys = ON")
        db.rawQuery("PRAGMA busy_timeout = 5000", null).use { it.moveToFirst() }
    }

    override fun onConfigure(db: SQLiteDatabase) {
        super.onConfigure(db)
        db.enableWriteAheadLogging()
        applyPragmas(db)
    }

    override fun onOpen(db: SQLiteDatabase) {
        super.onOpen(db)
        applyPragmas(db)
    }

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS daily_budgets (
              date TEXT PRIMARY KEY,
              base_allocation INTEGER NOT NULL CHECK(base_allocation > 0),
              carryover_amount INTEGER NOT NULL DEFAULT 0 CHECK(carryover_amount >= 0),
              rollover_mode TEXT NOT NULL DEFAULT 'save' CHECK(rollover_mode IN ('save', 'accumulate', 'ask')),
              rollover_resolved INTEGER NOT NULL DEFAULT 0 CHECK(rollover_resolved IN (0, 1))
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS transactions (
              id TEXT PRIMARY KEY,
              amount INTEGER NOT NULL CHECK(amount > 0),
              type TEXT NOT NULL DEFAULT 'expense' CHECK(type IN ('expense', 'income')),
              source_app TEXT NOT NULL,
              source_package TEXT,
              raw_payload TEXT,
              category TEXT NOT NULL DEFAULT 'jajan',
              note TEXT,
              confirmed INTEGER NOT NULL DEFAULT 1 CHECK(confirmed IN (-1, 0, 1)),
              budget_date TEXT NOT NULL,
              local_hour INTEGER NOT NULL CHECK(local_hour BETWEEN 0 AND 23),
              created_at_ms INTEGER NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS parser_rules (
              rule_id TEXT PRIMARY KEY,
              package_name TEXT NOT NULL,
              display_name TEXT NOT NULL,
              tx_type TEXT NOT NULL CHECK(tx_type IN ('expense', 'income')),
              regex_pattern TEXT NOT NULL,
              ignore_pattern TEXT,
              is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0, 1)),
              rule_version INTEGER NOT NULL DEFAULT 1
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS muted_packages (
              package_name TEXT PRIMARY KEY,
              muted_at TEXT NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS savings_ledger (
              id TEXT PRIMARY KEY,
              source_date TEXT NOT NULL,
              entry_type TEXT NOT NULL CHECK(entry_type IN ('rollover', 'adjustment', 'withdrawal')),
              amount INTEGER NOT NULL,
              created_at_ms INTEGER NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS app_settings (
              key TEXT PRIMARY KEY,
              value TEXT NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS sync_metadata (
              id INTEGER PRIMARY KEY CHECK(id = 1),
              provider TEXT CHECK(provider IN ('google_drive', 'local_only')),
              last_synced_at TEXT,
              remote_file_id TEXT,
              schema_version INTEGER NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_tx_budget_filter ON transactions(budget_date, confirmed, type)")
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_tx_hour ON transactions(confirmed, type, local_hour)")
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_tx_dedup ON transactions(source_package, amount, created_at_ms)")
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_rules_pkg ON parser_rules(package_name)")
        db.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS idx_savings_rollover_once ON savings_ledger(source_date) WHERE entry_type = 'rollover'")
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        onCreate(db)
    }

    fun isPackageMuted(packageName: String): Boolean {
        val db = readableDatabase
        db.rawQuery(
            "SELECT 1 FROM muted_packages WHERE package_name = ? LIMIT 1",
            arrayOf(packageName)
        ).use { cursor ->
            return cursor.moveToFirst()
        }
    }

    fun hasRulesForPackage(packageName: String): Boolean {
        val db = readableDatabase
        db.rawQuery(
            "SELECT 1 FROM parser_rules WHERE package_name = ? LIMIT 1",
            arrayOf(packageName)
        ).use { cursor ->
            return cursor.moveToFirst()
        }
    }

    fun loadActiveRules(packageName: String): List<NativeParserRule> {
        val db = readableDatabase
        val rules = mutableListOf<NativeParserRule>()
        db.rawQuery(
            "SELECT rule_id, package_name, display_name, tx_type, regex_pattern, ignore_pattern FROM parser_rules WHERE package_name = ? AND is_active = 1",
            arrayOf(packageName)
        ).use { cursor ->
            while (cursor.moveToNext()) {
                rules.add(
                    NativeParserRule(
                        ruleId = cursor.getString(0),
                        packageName = cursor.getString(1),
                        displayName = cursor.getString(2),
                        txType = cursor.getString(3),
                        regexPattern = cursor.getString(4),
                        ignorePattern = if (cursor.isNull(5)) null else cursor.getString(5)
                    )
                )
            }
        }
        return rules
    }

    fun readSettings(): DbSettingsSnapshot {
        val db = readableDatabase
        val map = mutableMapOf<String, String>()
        db.rawQuery("SELECT key, value FROM app_settings", null).use { cursor ->
            while (cursor.moveToNext()) {
                map[cursor.getString(0)] = cursor.getString(1)
            }
        }
        return DbSettingsSnapshot(
            baseAllocation = map["base_daily_allocation"]?.toLongOrNull()?.takeIf { it > 0L } ?: 100_000L,
            rolloverMode = map["rollover_mode"] ?: "save",
            autoLogHighConfidence = map["auto_log_high_confidence"] == "true" || map["auto_log_high_confidence"] == "1",
            alertsEnabled = map["alerts_enabled"] != "false" && map["alerts_enabled"] != "0",
            storeRawPayload = map["store_raw_payload"] == "true" || map["store_raw_payload"] == "1",
            privacyMaskEnabled = map["privacy_mask_enabled"] == "true" || map["privacy_mask_enabled"] == "1",
            peakReminderEnabled = map["peak_reminder_enabled"] == "true" || map["peak_reminder_enabled"] == "1",
            lastAlertDate20 = map["last_alert_date_20"]?.takeIf { it.isNotBlank() },
            lastAlertDate0 = map["last_alert_date_0"]?.takeIf { it.isNotBlank() }
        )
    }

    /** Read-only quota projection for Pocket Widget (handles post-midnight before app open cleanly). */
    fun readTodayWidgetSnapshot(nowMs: Long = System.currentTimeMillis()): WidgetQuotaSnapshot {
        val db = readableDatabase
        val settings = readSettings()
        val today = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(nowMs))

        var hasTodayRow = false
        var todayCarryover = 0L
        var todayBase = settings.baseAllocation
        var effective = settings.baseAllocation
        db.rawQuery(
            "SELECT base_allocation, carryover_amount FROM daily_budgets WHERE date = ? LIMIT 1",
            arrayOf(today)
        ).use { c ->
            if (c.moveToFirst()) {
                hasTodayRow = true
                todayBase = maxOf(1L, c.getLong(0))
                todayCarryover = maxOf(0L, c.getLong(1))
                effective = todayBase + todayCarryover
            }
        }

        if ((!hasTodayRow || todayCarryover == 0L) && settings.rolloverMode == "accumulate") {
            db.rawQuery(
                "SELECT date, base_allocation + carryover_amount FROM daily_budgets WHERE date < ? AND rollover_resolved = 0 ORDER BY date DESC LIMIT 1",
                arrayOf(today)
            ).use { prevCursor ->
                if (prevCursor.moveToFirst()) {
                    val prevDate = prevCursor.getString(0)
                    val prevEffective = prevCursor.getLong(1)
                    var prevSpent = 0L
                    db.rawQuery(
                        "SELECT COALESCE(SUM(amount), 0) FROM transactions WHERE budget_date = ? AND type = 'expense' AND confirmed = 1",
                        arrayOf(prevDate)
                    ).use { sc ->
                        if (sc.moveToFirst()) prevSpent = sc.getLong(0)
                    }
                    val leftover = maxOf(0L, prevEffective - prevSpent)
                    effective = todayBase + leftover
                }
            }
        }

        var spent = 0L
        db.rawQuery(
            "SELECT COALESCE(SUM(amount), 0) FROM transactions WHERE budget_date = ? AND type = 'expense' AND confirmed = 1",
            arrayOf(today)
        ).use { sc ->
            if (sc.moveToFirst()) spent = maxOf(0L, sc.getLong(0))
        }

        val remaining = maxOf(0L, effective - spent)
        val overspent = maxOf(0L, spent - effective)
        val rawPct = if (effective > 0L) {
            maxOf(0.0, ((effective - spent).toDouble() / effective.toDouble()) * 100.0)
        } else {
            0.0
        }

        val displayPercent = if (remaining <= 0L) {
            0
        } else {
            minOf(100, maxOf(1, rawPct.roundToInt()))
        }

        val usedPercent = if (effective > 0L) {
            ((spent.toDouble() / effective.toDouble()) * 100.0).roundToInt()
        } else {
            0
        }

        val band = when {
            remaining <= 0L -> "depleted"
            rawPct <= 20.0 -> "critical"
            rawPct <= 50.0 -> "caution"
            else -> "normal"
        }

        return WidgetQuotaSnapshot(
            remaining = remaining,
            effectiveAllocation = effective,
            spent = spent,
            displayPercent = displayPercent,
            usedPercent = usedPercent,
            overspentAmount = overspent,
            band = band,
            privacyMasked = settings.privacyMaskEnabled
        )
    }

    /** Read-only summary used by FrugalcialReminderReceiver to enforce >= 5 distinct expense days. */
    fun readPrePeakSummary(nowMs: Long = System.currentTimeMillis()): PrePeakSummary {
        val db = readableDatabase
        val settings = readSettings()
        val widgetSnap = readTodayWidgetSnapshot(nowMs)

        var distinctDays = 0
        db.rawQuery(
            "SELECT COUNT(DISTINCT budget_date) FROM transactions WHERE confirmed = 1 AND type = 'expense'",
            null
        ).use { c ->
            if (c.moveToFirst()) distinctDays = c.getInt(0)
        }

        val sdf = SimpleDateFormat("yyyy-MM-dd", Locale.US)
        val today = sdf.format(Date(nowMs))
        val cal = Calendar.getInstance().apply {
            timeInMillis = nowMs
            add(Calendar.DAY_OF_YEAR, -29)
        }
        val start30 = sdf.format(cal.time)

        var peakHour: Int? = null
        db.rawQuery(
            """
            SELECT local_hour, COALESCE(SUM(amount), 0) AS total
            FROM transactions
            WHERE confirmed = 1 AND type = 'expense' AND budget_date >= ? AND budget_date <= ?
            GROUP BY local_hour
            ORDER BY total DESC, local_hour ASC
            LIMIT 1
            """.trimIndent(),
            arrayOf(start30, today)
        ).use { c ->
            if (c.moveToFirst() && c.getLong(1) > 0L) {
                peakHour = c.getInt(0)
            }
        }

        return PrePeakSummary(
            distinctExpenseDays = distinctDays,
            peakHour = peakHour,
            remaining = widgetSnap.remaining,
            privacyMasked = settings.privacyMaskEnabled,
            peakReminderEnabled = settings.peakReminderEnabled && settings.alertsEnabled
        )
    }

    fun insertCapturedTransaction(
        amount: Long,
        txType: String,
        sourceApp: String,
        sourcePackage: String,
        rawPayload: String?,
        category: String,
        note: String?,
        confirmed: Boolean,
        timestampMs: Long
    ): CaptureInsertResult {
        val db = writableDatabase
        val cal = Calendar.getInstance().apply { timeInMillis = timestampMs }
        val today = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(timestampMs))
        val localHour = cal.get(Calendar.HOUR_OF_DAY)
        val safeCategory = if (category in VALID_CATEGORIES) category else "jajan"

        db.beginTransactionNonExclusive()
        try {
            db.rawQuery(
                "SELECT id FROM transactions WHERE source_package = ? AND amount = ? AND ABS(created_at_ms - ?) <= 60000 LIMIT 1",
                arrayOf(sourcePackage, amount.toString(), timestampMs.toString())
            ).use { dedup ->
                if (dedup.moveToFirst()) {
                    db.setTransactionSuccessful()
                    return CaptureInsertResult(false, null, null, 0L)
                }
            }

            val settings = readSettings()
            db.execSQL(
                "INSERT OR IGNORE INTO daily_budgets (date, base_allocation, carryover_amount, rollover_mode, rollover_resolved) VALUES (?, ?, 0, ?, 0)",
                arrayOf(today, settings.baseAllocation, settings.rolloverMode)
            )

            val txId = UUID.randomUUID().toString()
            val cv = ContentValues().apply {
                put("id", txId)
                put("amount", amount)
                put("type", txType)
                put("source_app", sourceApp)
                put("source_package", sourcePackage)
                put("raw_payload", if (settings.storeRawPayload) rawPayload else null)
                put("category", safeCategory)
                put("note", note)
                put("confirmed", if (confirmed) 1 else 0)
                put("budget_date", today)
                put("local_hour", localHour)
                put("created_at_ms", timestampMs)
            }
            db.insertOrThrow("transactions", null, cv)

            val (triggeredAlert, remaining) = if (confirmed && txType == "expense") {
                evaluateThresholdAlertTx(db, today, settings)
            } else {
                null to 0L
            }

            db.setTransactionSuccessful()
            return CaptureInsertResult(true, txId, triggeredAlert, remaining)
        } finally {
            db.endTransaction()
        }
    }

    fun resolveTransactionStatus(txId: String, confirmedValue: Int): CaptureInsertResult {
        val db = writableDatabase
        val today = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
        db.beginTransactionNonExclusive()
        try {
            var txType = "expense"
            var budgetDate = today
            db.rawQuery(
                "SELECT type, budget_date FROM transactions WHERE id = ? LIMIT 1",
                arrayOf(txId)
            ).use { cursor ->
                if (cursor.moveToFirst()) {
                    txType = cursor.getString(0)
                    budgetDate = cursor.getString(1)
                }
            }

            val cv = ContentValues().apply { put("confirmed", confirmedValue) }
            val updated = db.update("transactions", cv, "id = ?", arrayOf(txId))
            if (updated == 0) {
                db.setTransactionSuccessful()
                return CaptureInsertResult(false, null, null, 0L)
            }

            var triggeredAlert: String? = null
            var remaining = 0L
            if (confirmedValue == 1 && txType == "expense" && budgetDate == today) {
                val settings = readSettings()
                db.execSQL(
                    "INSERT OR IGNORE INTO daily_budgets (date, base_allocation, carryover_amount, rollover_mode, rollover_resolved) VALUES (?, ?, 0, ?, 0)",
                    arrayOf(today, settings.baseAllocation, settings.rolloverMode)
                )
                val alertRes = evaluateThresholdAlertTx(db, today, settings)
                triggeredAlert = alertRes.first
                remaining = alertRes.second
            }

            db.setTransactionSuccessful()
            return CaptureInsertResult(true, txId, triggeredAlert, remaining)
        } finally {
            db.endTransaction()
        }
    }

    private fun evaluateThresholdAlertTx(
        db: SQLiteDatabase,
        today: String,
        settings: DbSettingsSnapshot
    ): Pair<String?, Long> {
        var effective = settings.baseAllocation
        db.rawQuery(
            "SELECT base_allocation + carryover_amount FROM daily_budgets WHERE date = ?",
            arrayOf(today)
        ).use { c ->
            if (c.moveToFirst()) effective = c.getLong(0)
        }
        var spent = 0L
        db.rawQuery(
            "SELECT COALESCE(SUM(amount), 0) FROM transactions WHERE budget_date = ? AND type = 'expense' AND confirmed = 1",
            arrayOf(today)
        ).use { c ->
            if (c.moveToFirst()) spent = c.getLong(0)
        }
        val remaining = maxOf(0L, effective - spent)
        val pct = if (effective > 0) ((effective - spent).toDouble() / effective) * 100.0 else 0.0

        var triggeredAlert: String? = null
        if (remaining <= 0L && settings.lastAlertDate0 != today) {
            upsertSetting(db, "last_alert_date_0", today)
            upsertSetting(db, "last_alert_date_20", today)
            if (settings.alertsEnabled) triggeredAlert = "depleted_0"
        } else if (remaining > 0L && pct <= 20.0 && settings.lastAlertDate20 != today) {
            upsertSetting(db, "last_alert_date_20", today)
            if (settings.alertsEnabled) triggeredAlert = "low_20"
        }
        return triggeredAlert to remaining
    }

    private fun upsertSetting(db: SQLiteDatabase, key: String, value: String) {
        db.execSQL(
            "INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            arrayOf(key, value)
        )
    }

    override fun close() {
        super.close()
    }

    companion object {
        private val VALID_CATEGORIES = setOf("jajan", "makan", "transport", "tagihan", "lainnya")
    }
}
