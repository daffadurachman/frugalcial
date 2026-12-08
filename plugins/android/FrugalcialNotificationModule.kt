package id.frugalcial.app.notifications

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.util.Base64
import androidx.core.app.NotificationManagerCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

class FrugalcialNotificationModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    private var pendingExportPromise: Promise? = null
    private var pendingExportBytes: ByteArray? = null
    private var pendingPickPromise: Promise? = null

    private val activityListener = object : BaseActivityEventListener() {
        override fun onActivityResult(
            activity: Activity,
            requestCode: Int,
            resultCode: Int,
            data: Intent?
        ) {
            if (requestCode == REQ_EXPORT_DOC) {
                val promise = pendingExportPromise
                val bytes = pendingExportBytes
                pendingExportPromise = null
                pendingExportBytes = null
                if (promise == null) return
                val uri = data?.data
                if (resultCode != Activity.RESULT_OK || uri == null || bytes == null) {
                    promise.resolve(false)
                    return
                }
                try {
                    reactContext.contentResolver.openOutputStream(uri)?.use { stream ->
                        stream.write(bytes)
                    } ?: run {
                        promise.reject("E_EXPORT_STREAM", "Cannot open output stream for backup file")
                        return
                    }
                    promise.resolve(true)
                } catch (err: Exception) {
                    promise.reject("E_EXPORT_WRITE", err.message, err)
                }
                return
            }

            if (requestCode == REQ_PICK_DOC) {
                val promise = pendingPickPromise
                pendingPickPromise = null
                if (promise == null) return
                val uri = data?.data
                if (resultCode != Activity.RESULT_OK || uri == null) {
                    promise.resolve(null)
                    return
                }
                try {
                    val bytes = reactContext.contentResolver.openInputStream(uri)?.use { it.readBytes() }
                    promise.resolve(bytes?.let { Base64.encodeToString(it, Base64.NO_WRAP) })
                } catch (err: Exception) {
                    promise.reject("E_PICK_READ", err.message, err)
                }
            }
        }
    }

    override fun initialize() {
        super.initialize()
        reactContext.addActivityEventListener(activityListener)
    }

    override fun invalidate() {
        reactContext.removeActivityEventListener(activityListener)
        super.invalidate()
    }

    override fun getName(): String = "FrugalcialNotificationModule"

    @ReactMethod
    fun isNotificationAccessEnabled(promise: Promise) {
        try {
            val enabled = NotificationManagerCompat
                .getEnabledListenerPackages(reactContext)
                .contains(reactContext.packageName)
            promise.resolve(enabled)
        } catch (err: Exception) {
            promise.reject("E_NOTIF_ACCESS", err.message, err)
        }
    }

    @ReactMethod
    fun isListenerConnected(promise: Promise) {
        try {
            val connected = reactContext
                .getSharedPreferences(
                    FrugalcialNotificationListenerService.PREFS_NAME,
                    Context.MODE_PRIVATE
                )
                .getBoolean(FrugalcialNotificationListenerService.KEY_CONNECTED, false)
            promise.resolve(connected)
        } catch (err: Exception) {
            promise.reject("E_LISTENER_STATE", err.message, err)
        }
    }

    @ReactMethod
    fun isIgnoringBatteryOptimizations(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
                promise.resolve(true)
                return
            }
            val pm = reactContext.getSystemService(Context.POWER_SERVICE) as? PowerManager
            promise.resolve(pm?.isIgnoringBatteryOptimizations(reactContext.packageName) ?: true)
        } catch (err: Exception) {
            promise.reject("E_BATTERY_OPT", err.message, err)
        }
    }

    @ReactMethod
    fun requestRebindListener(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                val component = ComponentName(
                    reactContext.packageName,
                    FrugalcialNotificationListenerService::class.java.name
                )
                NotificationListenerService.requestRebind(component)
                promise.resolve(true)
            } else {
                promise.resolve(false)
            }
        } catch (err: Exception) {
            promise.reject("E_REBIND", err.message, err)
        }
    }

    @ReactMethod
    fun openAppDetailsRestrictedSettings(promise: Promise) {
        val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.fromParts("package", reactContext.packageName, null)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        startSettingsIntent(intent, promise)
    }

    @ReactMethod
    fun openNotificationAccessSettings(promise: Promise) {
        val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        startSettingsIntent(intent, promise)
    }

    @ReactMethod
    fun openBatteryOptimizationSettings(promise: Promise) {
        val intent = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        startSettingsIntent(intent, promise)
    }

    @ReactMethod
    fun schedulePrePeakReminder(peakHour: Int, promise: Promise) {
        try {
            FrugalcialReminderReceiver.schedulePrePeak(reactContext.applicationContext, peakHour)
            promise.resolve(true)
        } catch (err: Exception) {
            promise.reject("E_SCHEDULE_PRE_PEAK", err.message, err)
        }
    }

    @ReactMethod
    fun cancelPrePeakReminder(promise: Promise) {
        try {
            FrugalcialReminderReceiver.cancelPrePeak(reactContext.applicationContext)
            promise.resolve(true)
        } catch (err: Exception) {
            promise.reject("E_CANCEL_PRE_PEAK", err.message, err)
        }
    }

    @ReactMethod
    fun postQuotaThresholdAlert(alertType: String, remainingAmount: Double, promise: Promise) {
        try {
            val appCtx = reactContext.applicationContext
            val masked = runCatching {
                FrugalcialDbHelper(appCtx).use { it.readSettings().privacyMaskEnabled }
            }.getOrDefault(false)
            FrugalcialNotificationListenerService.postQuotaAlert(
                context = appCtx,
                alert = alertType,
                remainingAmount = remainingAmount.toLong().coerceAtLeast(0L),
                privacyMasked = masked
            )
            promise.resolve(true)
        } catch (err: Exception) {
            promise.reject("E_QUOTA_ALERT", err.message, err)
        }
    }

    @ReactMethod
    fun refreshPocketWidget(promise: Promise) {
        try {
            FrugalcialPocketWidgetProvider.requestUpdateAll(reactContext.applicationContext)
            promise.resolve(true)
        } catch (err: Exception) {
            promise.reject("E_WIDGET_REFRESH", err.message, err)
        }
    }

    @ReactMethod
    fun savePreRestoreBackup(base64Data: String, filename: String, promise: Promise) {
        try {
            val bytes = Base64.decode(base64Data, Base64.DEFAULT)
            val dir = File(reactContext.filesDir, PRE_RESTORE_DIR).apply { mkdirs() }
            val safeName = filename.replace(Regex("[^A-Za-z0-9._-]"), "_")
                .ifBlank { "pre-restore-${System.currentTimeMillis()}.frugalcial" }
            val target = File(dir, safeName)
            target.writeBytes(bytes)
            target.setLastModified(System.currentTimeMillis())

            // Rotate: keep only the 3 most recent encrypted pre-restore backups.
            val allFiles = dir.listFiles()?.filter { it.isFile }?.sortedByDescending { it.lastModified() }.orEmpty()
            if (allFiles.size > MAX_PRE_RESTORE_FILES) {
                for (old in allFiles.drop(MAX_PRE_RESTORE_FILES)) {
                    runCatching { old.delete() }
                }
            }

            val map = Arguments.createMap().apply {
                putString("filename", safeName)
                putString("savedAtIso", formatIsoUtc(target.lastModified()))
                putInt("byteLength", bytes.size)
            }
            promise.resolve(map)
        } catch (err: Exception) {
            promise.reject("E_PRE_RESTORE_SAVE", err.message, err)
        }
    }

    @ReactMethod
    fun readLatestPreRestoreBackup(promise: Promise) {
        try {
            val dir = File(reactContext.filesDir, PRE_RESTORE_DIR)
            if (!dir.exists()) {
                promise.resolve(null)
                return
            }
            val latest = dir.listFiles()?.filter { it.isFile }?.maxByOrNull { it.lastModified() }
            if (latest == null) {
                promise.resolve(null)
                return
            }
            val bytes = latest.readBytes()
            val map = Arguments.createMap().apply {
                putString("filename", latest.name)
                putString("savedAtIso", formatIsoUtc(latest.lastModified()))
                putInt("byteLength", bytes.size)
                putString("base64", Base64.encodeToString(bytes, Base64.NO_WRAP))
            }
            promise.resolve(map)
        } catch (err: Exception) {
            promise.reject("E_PRE_RESTORE_READ", err.message, err)
        }
    }

    @ReactMethod
    fun exportBackupDocument(base64Data: String, filename: String, promise: Promise) {
        val activity = reactContext.currentActivity
        if (activity == null) {
            promise.reject("E_NO_ACTIVITY", "Foreground activity unavailable for file export")
            return
        }
        if (pendingExportPromise != null || pendingPickPromise != null) {
            promise.reject("E_PICKER_BUSY", "Another file operation is already active")
            return
        }
        try {
            pendingExportBytes = Base64.decode(base64Data, Base64.DEFAULT)
            pendingExportPromise = promise
            val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = "application/octet-stream"
                putExtra(Intent.EXTRA_TITLE, filename)
            }
            if (intent.resolveActivity(reactContext.packageManager) == null) {
                pendingExportPromise = null
                pendingExportBytes = null
                promise.reject("E_NO_DOC_PROVIDER", "Document provider unavailable")
                return
            }
            activity.startActivityForResult(intent, REQ_EXPORT_DOC)
        } catch (err: Exception) {
            pendingExportPromise = null
            pendingExportBytes = null
            promise.reject("E_EXPORT_INTENT", err.message, err)
        }
    }

    @ReactMethod
    fun pickBackupDocument(promise: Promise) {
        val activity = reactContext.currentActivity
        if (activity == null) {
            promise.reject("E_NO_ACTIVITY", "Foreground activity unavailable for file restore")
            return
        }
        if (pendingExportPromise != null || pendingPickPromise != null) {
            promise.reject("E_PICKER_BUSY", "Another file operation is already active")
            return
        }
        try {
            pendingPickPromise = promise
            val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = "*/*"
            }
            if (intent.resolveActivity(reactContext.packageManager) == null) {
                pendingPickPromise = null
                promise.reject("E_NO_DOC_PROVIDER", "Document provider unavailable")
                return
            }
            activity.startActivityForResult(intent, REQ_PICK_DOC)
        } catch (err: Exception) {
            pendingPickPromise = null
            promise.reject("E_PICK_INTENT", err.message, err)
        }
    }

    private fun startSettingsIntent(intent: Intent, promise: Promise) {
        try {
            val pm = reactContext.packageManager
            val resolved = intent.resolveActivity(pm)
            if (resolved != null) {
                reactContext.startActivity(intent)
                promise.resolve(null)
                return
            }
            val fallback = Intent(Settings.ACTION_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            if (fallback.resolveActivity(pm) != null) {
                reactContext.startActivity(fallback)
                promise.resolve(null)
            } else {
                promise.reject("E_NO_SETTINGS_ACTIVITY", "No Android settings activity available")
            }
        } catch (err: Exception) {
            promise.reject("E_SETTINGS_INTENT", err.message, err)
        }
    }

    private fun formatIsoUtc(epochMs: Long): String {
        val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
            timeZone = TimeZone.getTimeZone("UTC")
        }
        return sdf.format(Date(epochMs))
    }

    companion object {
        private const val REQ_EXPORT_DOC = 9241
        private const val REQ_PICK_DOC = 9242
        private const val PRE_RESTORE_DIR = "pre_restore_backups"
        private const val MAX_PRE_RESTORE_FILES = 3
    }
}
