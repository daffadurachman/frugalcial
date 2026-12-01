package id.frugalcial.app.notifications

import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import java.util.concurrent.Executors

class FrugalcialNotificationActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val txId = intent.getStringExtra(EXTRA_TX_ID) ?: return
        val notifId = intent.getIntExtra(EXTRA_NOTIF_ID, 0)
        val confirmedValue = when (intent.action) {
            ACTION_CONFIRM -> 1
            ACTION_IGNORE -> -1
            else -> return
        }

        val pendingResult = goAsync()
        executor.execute {
            try {
                FrugalcialDbHelper(context.applicationContext).resolveTransactionStatus(
                    txId = txId,
                    confirmedValue = confirmedValue
                )
                val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                nm.cancel(notifId)
            } finally {
                pendingResult.finish()
            }
        }
    }

    companion object {
        const val ACTION_CONFIRM = "id.frugalcial.app.ACTION_CONFIRM_TX"
        const val ACTION_IGNORE = "id.frugalcial.app.ACTION_IGNORE_TX"
        const val EXTRA_TX_ID = "tx_id"
        const val EXTRA_NOTIF_ID = "notif_id"
        private val executor = Executors.newSingleThreadExecutor()
    }
}
