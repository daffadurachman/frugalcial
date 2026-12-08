package id.frugalcial.app.notifications

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import java.text.NumberFormat
import java.util.Locale
import java.util.concurrent.Executors

class FrugalcialNotificationListenerService : NotificationListenerService() {
    private val worker = Executors.newSingleThreadExecutor()
    private lateinit var dbHelper: FrugalcialDbHelper

    override fun onCreate() {
        super.onCreate()
        dbHelper = FrugalcialDbHelper(applicationContext)
        ensureChannels(applicationContext)
    }

    override fun onDestroy() {
        worker.shutdown()
        if (::dbHelper.isInitialized) {
            dbHelper.close()
        }
        super.onDestroy()
    }

    override fun onListenerConnected() {
        super.onListenerConnected()
        getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_CONNECTED, true)
            .apply()
    }

    override fun onListenerDisconnected() {
        super.onListenerDisconnected()
        getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_CONNECTED, false)
            .apply()
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null) return
        val pkg = sbn.packageName ?: return
        if (pkg == applicationContext.packageName) return

        val notif = sbn.notification ?: return
        if ((notif.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return
        if ((notif.flags and Notification.FLAG_ONGOING_EVENT) != 0) return

        val extras = notif.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
        val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()
        val plainText = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()
        val text = (bigText ?: plainText).orEmpty()
        val subText = extras.getCharSequence(Notification.EXTRA_SUB_TEXT)?.toString().orEmpty()
        val postTimeMs = if (sbn.postTime > 0) sbn.postTime else System.currentTimeMillis()

        worker.execute {
            try {
                if (dbHelper.isPackageMuted(pkg)) return@execute
                val settings = dbHelper.readSettings()
                val hasDbRules = dbHelper.hasRulesForPackage(pkg)
                val dbRules = dbHelper.loadActiveRules(pkg)
                val parsed = FrugalcialParser.parse(
                    packageName = pkg,
                    title = title,
                    text = text,
                    subText = subText,
                    dbRules = dbRules,
                    autoLogHighConfidence = settings.autoLogHighConfidence,
                    hasDbRules = hasDbRules
                ) ?: return@execute

                val inserted = dbHelper.insertCapturedTransaction(
                    amount = parsed.amount,
                    txType = parsed.txType,
                    sourceApp = parsed.sourceApp,
                    sourcePackage = pkg,
                    rawPayload = text,
                    category = parsed.category,
                    note = parsed.snippet,
                    confirmed = parsed.confirmed,
                    timestampMs = postTimeMs
                )

                if (!inserted.inserted || inserted.transactionId == null) return@execute

                if (!parsed.confirmed) {
                    postConfirmationNotification(
                        txId = inserted.transactionId,
                        sourceApp = parsed.sourceApp,
                        amount = parsed.amount,
                        txType = parsed.txType
                    )
                } else {
                    FrugalcialPocketWidgetProvider.requestUpdateAll(applicationContext)
                    if (inserted.triggeredAlert != null) {
                        postQuotaAlert(
                            context = applicationContext,
                            alert = inserted.triggeredAlert,
                            remainingAmount = inserted.remainingAmount,
                            privacyMasked = settings.privacyMaskEnabled
                        )
                    }
                }
            } catch (_: Throwable) {
                // Keep single-thread background executor alive on unexpected vendor payload exceptions.
            }
        }
    }

    private fun postConfirmationNotification(
        txId: String,
        sourceApp: String,
        amount: Long,
        txType: String
    ) {
        if (!NotificationManagerCompat.from(applicationContext).areNotificationsEnabled()) {
            return
        }
        ensureChannels(applicationContext)
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        val notifId = txId.hashCode()

        val confirmIntent = Intent(applicationContext, FrugalcialNotificationActionReceiver::class.java).apply {
            action = FrugalcialNotificationActionReceiver.ACTION_CONFIRM
            putExtra(FrugalcialNotificationActionReceiver.EXTRA_TX_ID, txId)
            putExtra(FrugalcialNotificationActionReceiver.EXTRA_NOTIF_ID, notifId)
        }
        val ignoreIntent = Intent(applicationContext, FrugalcialNotificationActionReceiver::class.java).apply {
            action = FrugalcialNotificationActionReceiver.ACTION_IGNORE
            putExtra(FrugalcialNotificationActionReceiver.EXTRA_TX_ID, txId)
            putExtra(FrugalcialNotificationActionReceiver.EXTRA_NOTIF_ID, notifId)
        }

        val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        val confirmPi = PendingIntent.getBroadcast(applicationContext, notifId, confirmIntent, flags)
        val ignorePi = PendingIntent.getBroadcast(applicationContext, notifId + 1, ignoreIntent, flags)

        val typeLabel = if (txType == "income") "Pemasukan" else "Transaksi"
        val bodyText = if (txType == "income") {
            "Catat pemasukan di riwayat?"
        } else {
            "Kurangi kuota jajan hari ini?"
        }

        val builder = NotificationCompat.Builder(applicationContext, CHANNEL_CONFIRM)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle("$typeLabel ${formatIdrKotlin(amount)} ($sourceApp)")
            .setContentText(bodyText)
            .setAutoCancel(true)
            .addAction(0, "Konfirmasi", confirmPi)
            .addAction(0, "Abaikan", ignorePi)

        nm.notify(notifId, builder.build())
    }

    companion object {
        const val PREFS_NAME = "frugalcial_listener_prefs"
        const val KEY_CONNECTED = "listener_connected"
        const val CHANNEL_CONFIRM = "frugalcial_confirm"
        const val CHANNEL_ALERTS = "frugalcial_alerts"

        fun formatIdrKotlin(amount: Long): String {
            val formatted = NumberFormat.getIntegerInstance(Locale("id", "ID")).format(amount)
            return "Rp$formatted"
        }

        fun ensureChannels(context: Context) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
                nm.createNotificationChannel(
                    NotificationChannel(
                        CHANNEL_CONFIRM,
                        "Konfirmasi Transaksi",
                        NotificationManager.IMPORTANCE_HIGH
                    )
                )
                nm.createNotificationChannel(
                    NotificationChannel(
                        CHANNEL_ALERTS,
                        "Peringatan Kuota Harian",
                        NotificationManager.IMPORTANCE_DEFAULT
                    )
                )
            }
        }

        fun postQuotaAlert(
            context: Context,
            alert: String,
            remainingAmount: Long,
            privacyMasked: Boolean = false
        ) {
            if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) {
                return
            }
            ensureChannels(context)
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
            val formattedRemaining = if (privacyMasked) "Rp ••••••" else formatIdrKotlin(remainingAmount)
            val body = if (alert == "depleted_0") {
                "Kuota harian habis. Pengeluaran berikutnya melewati batas."
            } else {
                "Sisa kuota harian <=20%: $formattedRemaining tersisa."
            }
            val builder = NotificationCompat.Builder(context, CHANNEL_ALERTS)
                .setSmallIcon(android.R.drawable.ic_dialog_alert)
                .setContentTitle("Peringatan Kuota Frugalcial")
                .setContentText(body)
                .setAutoCancel(true)
            nm.notify(9001, builder.build())
        }

        fun postPrePeakNotification(
            context: Context,
            peakHour: Int,
            remainingAmount: Long,
            privacyMasked: Boolean
        ) {
            if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) {
                return
            }
            ensureChannels(context)
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
            val hourLabel = String.format(Locale.US, "%02d:00", peakHour.coerceIn(0, 23))
            val remainingLabel = if (privacyMasked) "Rp ••••••" else formatIdrKotlin(remainingAmount)
            val body = "Sebentar lagi jam rawan boros ($hourLabel). Sisa kuota hari ini: $remainingLabel."
            val builder = NotificationCompat.Builder(context, CHANNEL_ALERTS)
                .setSmallIcon(android.R.drawable.ic_popup_reminder)
                .setContentTitle("Pengingat Jam Rawan Boros")
                .setContentText(body)
                .setAutoCancel(true)
            nm.notify(9002, builder.build())
        }
    }
}
