package app.nyastrength.alarm

import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.util.Log

/**
 * Schedules alarms with AlarmManager.setAlarmClock: the most reliable timer Android offers. It
 * fires on time even in Doze, wakes the phone, and shows the alarm-clock icon in the status bar.
 */
object AlarmScheduler {
  const val ACTION_FIRE = "app.nyastrength.alarm.FIRE"
  const val EXTRA_ID = "app.nyastrength.alarm.ID"
  private const val TAG = "NyaAlarm"

  private fun alarmManager(context: Context) =
    context.getSystemService(Context.ALARM_SERVICE) as AlarmManager

  /** False on Android 12+ when the user turned off "Alarms & reminders" for the app. */
  fun canScheduleExact(context: Context): Boolean =
    Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarmManager(context).canScheduleExactAlarms()

  /**
   * Saves and sets the alarm, replacing one with the same id. Returns false (and saves nothing)
   * when exact alarms are not allowed, unless [allowInexact] accepts an alarm that may be late.
   */
  fun schedule(context: Context, entry: AlarmEntry, allowInexact: Boolean = false): Boolean {
    val app = context.applicationContext
    val exact = canScheduleExact(app)
    if (!exact && !allowInexact) return false
    return try {
      AlarmStore.put(app, entry)
      set(app, entry, exact)
      true
    } catch (e: SecurityException) {
      Log.w(TAG, "Alarm not allowed", e)
      AlarmStore.remove(app, entry.id)
      false
    }
  }

  /** Id of the one-off alarm Snooze creates: the same id, unless the alarm repeats weekly. */
  fun snoozeIdFor(entry: AlarmEntry): String = if (entry.repeats) "${entry.id}:snooze" else entry.id

  /** Cancels the alarm and any pending snooze of it. */
  fun cancel(context: Context, id: String) {
    val app = context.applicationContext
    for (key in listOf(id, "$id:snooze")) {
      alarmManager(app).cancel(firePendingIntent(app, key))
      AlarmStore.remove(app, key)
    }
  }

  /** After a reboot or an app update Android forgets alarms: set the saved ones again. */
  fun rescheduleAll(context: Context) {
    val app = context.applicationContext
    val now = System.currentTimeMillis()
    val exact = canScheduleExact(app)
    for (entry in AlarmStore.all(app)) {
      var due = entry
      if (entry.triggerAtMillis <= now) {
        val next = entry.nextOccurrence(now)
        if (next == null) {
          // Its time passed while the phone was off: ringing now would be confusing.
          AlarmStore.remove(app, entry.id)
          continue
        }
        due = entry.copy(triggerAtMillis = next) // weekly: skip to the next time
        AlarmStore.put(app, due)
      }
      try {
        set(app, due, exact)
      } catch (e: SecurityException) {
        Log.w(TAG, "Could not reschedule ${entry.id}", e)
      }
    }
  }

  // Callers check canScheduleExact() and catch SecurityException.
  @SuppressLint("ScheduleExactAlarm", "MissingPermission")
  private fun set(app: Context, entry: AlarmEntry, exact: Boolean) {
    val am = alarmManager(app)
    val operation = firePendingIntent(app, entry.id)
    if (exact) {
      am.setAlarmClock(AlarmManager.AlarmClockInfo(entry.triggerAtMillis, showIntent(app)), operation)
    } else {
      am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, entry.triggerAtMillis, operation)
    }
  }

  private fun firePendingIntent(app: Context, id: String): PendingIntent {
    val intent = Intent(app, AlarmReceiver::class.java)
      .setAction(ACTION_FIRE)
      // A distinct data URI per id keeps each alarm's PendingIntent separate.
      .setData(Uri.fromParts("nyaalarm", id, null))
      .putExtra(EXTRA_ID, id)
    return PendingIntent.getBroadcast(
      app,
      0,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }

  /** Tapping the alarm in the system's "next alarm" UI opens the app. */
  private fun showIntent(app: Context): PendingIntent {
    val launch = app.packageManager.getLaunchIntentForPackage(app.packageName)
      ?: Intent().setPackage(app.packageName)
    return PendingIntent.getActivity(
      app,
      0,
      launch,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }
}
