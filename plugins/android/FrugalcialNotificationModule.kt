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
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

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

    companion object {
        private const val REQ_EXPORT_DOC = 9241
        private const val REQ_PICK_DOC = 9242
    }
}
