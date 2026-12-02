package app.nyastrength.alarm

import android.app.Activity
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import android.util.Log
import androidx.core.app.NotificationManagerCompat

/** Reads the phone settings that affect alarms, and opens the screen to change each one. */
object AlarmSettingsAccess {
  fun permissions(context: Context): AlarmPermissions {
    val app = context.applicationContext
    val fullScreen = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      app.getSystemService(NotificationManager::class.java)?.canUseFullScreenIntent() ?: true
    } else {
      true
    }
    val power = app.getSystemService(Context.POWER_SERVICE) as? PowerManager
    return AlarmPermissions(
      exactAlarms = AlarmScheduler.canScheduleExact(app),
      fullScreen = fullScreen,
      notifications = NotificationManagerCompat.from(app).areNotificationsEnabled(),
      batteryUnrestricted = power?.isIgnoringBatteryOptimizations(app.packageName) ?: true
    )
  }

  /** kind: exactAlarms | fullScreen | notifications | battery. Returns whether a screen opened. */
  fun open(context: Context, activity: Activity?, kind: String): Boolean {
    val pkg = context.packageName
    val packageUri = Uri.parse("package:$pkg")
    val candidates = mutableListOf<Intent>()
    when (kind) {
      "exactAlarms" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        candidates += Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, packageUri)
      }
      "fullScreen" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        candidates += Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, packageUri)
      }
      "notifications" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        candidates += Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
          .putExtra(Settings.EXTRA_APP_PACKAGE, pkg)
      }
      "battery" -> {
        // Asks directly ("Let app always run in background?"), else the list of apps.
        candidates += Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, packageUri)
        candidates += Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
      }
    }
    candidates += Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, packageUri)
    for (intent in candidates) {
      try {
        if (activity != null) {
          activity.startActivity(intent)
        } else {
          context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
        return true
      } catch (e: Exception) {
        Log.w("NyaAlarm", "Settings screen unavailable: ${intent.action}", e)
      }
    }
    return false
  }
}
