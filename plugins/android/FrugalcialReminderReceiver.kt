package id.frugalcial.app.notifications

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import java.util.Calendar
import java.util.concurrent.Executors

class FrugalcialReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        val appContext = context.applicationContext
        val pendingResult = goAsync()

        executor.execute {
            try {
                when (action) {
                    ACTION_PRE_PEAK_REMINDER -> {
                        val summary = FrugalcialDbHelper(appContext).use { it.readPrePeakSummary() }
                        val peakHour = summary.peakHour
                        if (summary.peakReminderEnabled && summary.distinctExpenseDays >= 5 && peakHour != null) {
                            FrugalcialNotificationListenerService.postPrePeakNotification(
                                context = appContext,
                                peakHour = peakHour,
                                remainingAmount = summary.remaining,
                                privacyMasked = summary.privacyMasked
                            )
                            schedulePrePeak(appContext, peakHour)
                        } else {
                            cancelPrePeak(appContext)
                        }
                    }

                    ACTION_WIDGET_MIDNIGHT_REFRESH -> {
                        FrugalcialPocketWidgetProvider.requestUpdateAll(appContext)
                        scheduleMidnightWidgetRefresh(appContext)
                    }

                    Intent.ACTION_BOOT_COMPLETED,
                    Intent.ACTION_TIMEZONE_CHANGED,
                    Intent.ACTION_DATE_CHANGED -> {
                        FrugalcialPocketWidgetProvider.requestUpdateAll(appContext)
                        scheduleMidnightWidgetRefresh(appContext)
                        val summary = FrugalcialDbHelper(appContext).use { it.readPrePeakSummary() }
                        val peakHour = summary.peakHour
                        if (summary.peakReminderEnabled && summary.distinctExpenseDays >= 5 && peakHour != null) {
                            schedulePrePeak(appContext, peakHour)
                        }
                    }
                }
            } catch (_: Throwable) {
                // Keep background receiver safe across OEM alarm deliveries.
            } finally {
                pendingResult.finish()
            }
        }
    }

    companion object {
        const val ACTION_PRE_PEAK_REMINDER = "id.frugalcial.app.ACTION_PRE_PEAK_REMINDER"
        const val ACTION_WIDGET_MIDNIGHT_REFRESH = "id.frugalcial.app.ACTION_WIDGET_MIDNIGHT_REFRESH"
        private const val REQ_PRE_PEAK = 9310
        private const val REQ_MIDNIGHT_WIDGET = 9311
        private val executor = Executors.newSingleThreadExecutor()

        fun computeNextPrePeakTriggerMs(peakHour: Int, nowMs: Long = System.currentTimeMillis()): Long {
            val safeHour = peakHour.coerceIn(0, 23)
            val reminderHour = (safeHour + 23) % 24
            val cal = Calendar.getInstance().apply {
                timeInMillis = nowMs
                set(Calendar.HOUR_OF_DAY, reminderHour)
                set(Calendar.MINUTE, 30)
                set(Calendar.SECOND, 0)
                set(Calendar.MILLISECOND, 0)
            }
            if (cal.timeInMillis <= nowMs + 5_000L) {
                cal.add(Calendar.DAY_OF_YEAR, 1)
            }
            return cal.timeInMillis
        }

        fun schedulePrePeak(context: Context, peakHour: Int) {
            val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
            val intent = Intent(context, FrugalcialReminderReceiver::class.java).apply {
                action = ACTION_PRE_PEAK_REMINDER
            }
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            val pi = PendingIntent.getBroadcast(context, REQ_PRE_PEAK, intent, flags)
            val triggerAt = computeNextPrePeakTriggerMs(peakHour)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi)
            } else {
                am.set(AlarmManager.RTC_WAKEUP, triggerAt, pi)
            }
        }

        fun cancelPrePeak(context: Context) {
            val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
            val intent = Intent(context, FrugalcialReminderReceiver::class.java).apply {
                action = ACTION_PRE_PEAK_REMINDER
            }
            val flags = PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
            val pi = PendingIntent.getBroadcast(context, REQ_PRE_PEAK, intent, flags)
            if (pi != null) {
                am.cancel(pi)
                pi.cancel()
            }
        }

        fun scheduleMidnightWidgetRefresh(context: Context, nowMs: Long = System.currentTimeMillis()) {
            val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
            val intent = Intent(context, FrugalcialReminderReceiver::class.java).apply {
                action = ACTION_WIDGET_MIDNIGHT_REFRESH
            }
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            val pi = PendingIntent.getBroadcast(context, REQ_MIDNIGHT_WIDGET, intent, flags)
            val cal = Calendar.getInstance().apply {
                timeInMillis = nowMs
                add(Calendar.DAY_OF_YEAR, 1)
                set(Calendar.HOUR_OF_DAY, 0)
                set(Calendar.MINUTE, 1)
                set(Calendar.SECOND, 0)
                set(Calendar.MILLISECOND, 0)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, cal.timeInMillis, pi)
            } else {
                am.set(AlarmManager.RTC_WAKEUP, cal.timeInMillis, pi)
            }
        }
    }
}
