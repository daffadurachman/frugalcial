package id.frugalcial.app.notifications

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.view.View
import android.widget.RemoteViews
import java.util.concurrent.Executors
import kotlin.math.roundToInt

class FrugalcialPocketWidgetProvider : AppWidgetProvider() {

    override fun onEnabled(context: Context) {
        super.onEnabled(context)
        FrugalcialReminderReceiver.scheduleMidnightWidgetRefresh(context.applicationContext)
    }

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        if (appWidgetIds.isEmpty()) return
        val appContext = context.applicationContext
        FrugalcialReminderReceiver.scheduleMidnightWidgetRefresh(appContext)
        val pendingResult = goAsync()
        executor.execute {
            try {
                renderWidgets(appContext, appWidgetManager, appWidgetIds)
            } catch (_: Throwable) {
                // Keep launcher RemoteViews safe on transient DB lock or OEM widget quirks.
            } finally {
                pendingResult.finish()
            }
        }
    }

    companion object {
        private const val REQ_OPEN_HOME = 9410
        private const val REQ_QUICK_ADD = 9411
        private val executor = Executors.newSingleThreadExecutor()

        /** Synchronous update for BroadcastReceivers already running inside goAsync() worker threads. */
        fun updateAllNow(context: Context) {
            val appContext = context.applicationContext
            try {
                val manager = AppWidgetManager.getInstance(appContext) ?: return
                val component = ComponentName(appContext, FrugalcialPocketWidgetProvider::class.java)
                val ids = manager.getAppWidgetIds(component)
                if (ids != null && ids.isNotEmpty()) {
                    renderWidgets(appContext, manager, ids)
                }
            } catch (_: Throwable) {
                // Ignore when no widget is pinned or launcher host is unavailable.
            }
        }

        /** Non-blocking fire-and-forget update for foreground bridge and NotificationListenerService. */
        fun requestUpdateAll(context: Context) {
            val appContext = context.applicationContext
            executor.execute {
                updateAllNow(appContext)
            }
        }

        private fun renderWidgets(
            context: Context,
            manager: AppWidgetManager,
            widgetIds: IntArray
        ) {
            val pkg = context.packageName
            val res = context.resources
            val layoutId = res.getIdentifier("frugalcial_pocket_widget", "layout", pkg)
            if (layoutId == 0) return

            val rootViewId = res.getIdentifier("widget_root", "id", pkg)
            val bandViewId = res.getIdentifier("widget_band_text", "id", pkg)
            val amountViewId = res.getIdentifier("widget_amount_text", "id", pkg)
            val progNormalId = res.getIdentifier("widget_progress_normal", "id", pkg)
            val progCautionId = res.getIdentifier("widget_progress_caution", "id", pkg)
            val progCriticalId = res.getIdentifier("widget_progress_critical", "id", pkg)
            val progDepletedId = res.getIdentifier("widget_progress_depleted", "id", pkg)
            val addBtnId = res.getIdentifier("widget_add_btn", "id", pkg)

            val snap = FrugalcialDbHelper(context).use { it.readTodayWidgetSnapshot() }

            val (bandLabel, bandHex) = when (snap.band) {
                "depleted" -> "Overbudget" to "#D64545"
                "critical" -> "Hampir Habis" to "#E06D3B"
                "caution" -> "Waspada" to "#E6A82E"
                else -> "Aman" to "#7CD644"
            }

            val headerText = if (snap.band == "depleted") {
                "$bandLabel • ${snap.usedPercent}%"
            } else {
                "$bandLabel • ${snap.displayPercent}%"
            }

            val amountText = when {
                snap.privacyMasked -> "Rp ••••••"
                snap.overspentAmount > 0L -> "-${FrugalcialNotificationListenerService.formatIdrKotlin(snap.overspentAmount)}"
                else -> FrugalcialNotificationListenerService.formatIdrKotlin(snap.remaining)
            }

            val barFillPct = if (snap.band == "depleted" && snap.overspentAmount > 0L) {
                val safeEffective = snap.effectiveAllocation.coerceAtLeast(1L).toDouble()
                minOf(100, maxOf(8, ((snap.overspentAmount.toDouble() / safeEffective) * 100.0).roundToInt()))
            } else {
                snap.displayPercent.coerceIn(0, 100)
            }

            val bandBars = listOf(
                "normal" to progNormalId,
                "caution" to progCautionId,
                "critical" to progCriticalId,
                "depleted" to progDepletedId
            )

            val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            val homeIntent = Intent(Intent.ACTION_VIEW, Uri.parse("frugalcial://")).apply {
                setPackage(pkg)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            }
            val homePi = PendingIntent.getActivity(context, REQ_OPEN_HOME, homeIntent, flags)

            val addIntent = Intent(
                Intent.ACTION_VIEW,
                Uri.parse("frugalcial://add-transaction?type=expense")
            ).apply {
                setPackage(pkg)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            }
            val addPi = PendingIntent.getActivity(context, REQ_QUICK_ADD, addIntent, flags)

            for (widgetId in widgetIds) {
                val views = RemoteViews(pkg, layoutId)
                if (bandViewId != 0) {
                    views.setTextViewText(bandViewId, headerText)
                    views.setTextColor(bandViewId, Color.parseColor(bandHex))
                }
                if (amountViewId != 0) {
                    views.setTextViewText(amountViewId, amountText)
                }
                for ((bandKey, barId) in bandBars) {
                    if (barId != 0) {
                        val isActive = snap.band == bandKey
                        views.setViewVisibility(barId, if (isActive) View.VISIBLE else View.GONE)
                        if (isActive) {
                            views.setProgressBar(barId, 100, barFillPct, false)
                        }
                    }
                }
                if (rootViewId != 0) {
                    views.setOnClickPendingIntent(rootViewId, homePi)
                }
                if (addBtnId != 0) {
                    views.setOnClickPendingIntent(addBtnId, addPi)
                }
                manager.updateAppWidget(widgetId, views)
            }
        }
    }
}
