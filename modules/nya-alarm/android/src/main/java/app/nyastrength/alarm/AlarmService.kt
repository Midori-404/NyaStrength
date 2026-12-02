package app.nyastrength.alarm

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat

/**
 * Rings a scheduled alarm. A foreground service keeps the app alive while it rings with the
 * screen off, and its notification carries Stop / Snooze plus a full-screen intent that opens
 * [AlarmActivity] over the lock screen (and turns the screen on).
 */
class AlarmService : Service() {
  companion object {
    private const val TAG = "NyaAlarm"
    const val ACTION_RING = "app.nyastrength.alarm.RING"
    const val ACTION_STOP = "app.nyastrength.alarm.STOP"
    const val ACTION_SNOOZE = "app.nyastrength.alarm.SNOOZE"
    const val CHANNEL_ID = "nya-alarm"
    const val MISSED_CHANNEL_ID = "nya-alarm-missed"
    private const val NOTIFICATION_ID = 0x4E5941 // "NYA"
    private const val MISSED_NOTIFICATION_ID = 0x4E5942

    /** Called by [AlarmReceiver] at the alarm's time. */
    fun ring(context: Context, id: String) {
      val entry = AlarmStore.get(context, id) ?: return // cancelled meanwhile
      val intent = Intent(context, AlarmService::class.java)
        .setAction(ACTION_RING)
        .putExtra(AlarmScheduler.EXTRA_ID, id)
      try {
        ContextCompat.startForegroundService(context, intent)
      } catch (e: Exception) {
        // Android refused to start the service (rare: exact alarms are exempt from background
        // limits). Fall back to an ordinary notification so the alarm is not lost silently.
        Log.w(TAG, "Could not start the alarm service", e)
        AlarmStore.remove(context, id)
        postNotice(context, entry.title, entry.body)
      }
    }

    fun stop(context: Context) = command(context, ACTION_STOP)

    fun snooze(context: Context) = command(context, ACTION_SNOOZE)

    private fun command(context: Context, action: String) {
      if (AlarmRuntime.ringing == null) return
      try {
        context.startService(Intent(context, AlarmService::class.java).setAction(action))
      } catch (e: Exception) {
        Log.w(TAG, "Alarm command $action failed", e)
      }
    }

    fun snoozeLabel(seconds: Int): String =
      if (seconds < 60) "Snooze $seconds s"
      else if (seconds % 60 == 0) "Snooze ${seconds / 60} min"
      else "Snooze ${seconds / 60}:${(seconds % 60).toString().padStart(2, '0')}"

    fun ensureChannels(context: Context) {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
      val nm = context.getSystemService(NotificationManager::class.java) ?: return
      val alarms = NotificationChannel(CHANNEL_ID, "Alarms", NotificationManager.IMPORTANCE_HIGH).apply {
        description = "Rest timer alarms. The sound and vibration come from the alarm itself."
        setSound(null, null)
        enableVibration(false)
        lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      }
      val missed = NotificationChannel(MISSED_CHANNEL_ID, "Missed alarms", NotificationManager.IMPORTANCE_DEFAULT).apply {
        description = "An alarm that rang until it timed out."
      }
      nm.createNotificationChannel(alarms)
      nm.createNotificationChannel(missed)
    }

    /** An ordinary notification: for a missed alarm, or when the service could not start. */
    private fun postNotice(context: Context, title: String, body: String) {
      try {
        ensureChannels(context)
        val open = context.packageManager.getLaunchIntentForPackage(context.packageName)
        val content = open?.let {
          PendingIntent.getActivity(context, 2, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        }
        val n = NotificationCompat.Builder(context, MISSED_CHANNEL_ID)
          .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
          .setContentTitle(title)
          .setContentText(body)
          .setCategory(NotificationCompat.CATEGORY_ALARM)
          .setAutoCancel(true)
          .setContentIntent(content)
          .build()
        NotificationManagerCompat.from(context).notify(MISSED_NOTIFICATION_ID, n)
      } catch (e: SecurityException) {
        Log.w(TAG, "Notifications are not allowed", e) // POST_NOTIFICATIONS denied
      }
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_RING -> {
        val id = intent.getStringExtra(AlarmScheduler.EXTRA_ID)
        val entry = id?.let { AlarmStore.get(this, it) }
        if (entry == null) {
          // Started as a foreground service: Android requires startForeground even to quit.
          startInForeground(buildNotification(null))
          finishRinging()
        } else {
          AlarmStore.remove(this, entry.id) // it fired; Snooze schedules a new one
          // A weekly alarm (a workout reminder) sets its next time straight away.
          entry.nextOccurrence(System.currentTimeMillis())?.let { next ->
            AlarmScheduler.schedule(this, entry.copy(triggerAtMillis = next), allowInexact = true)
          }
          ring(entry)
        }
      }
      ACTION_SNOOZE -> {
        val entry = AlarmRuntime.ringing
        if (entry != null && entry.snoozeSeconds > 0) {
          val next = entry.copy(
            // A weekly alarm keeps its own schedule; its snooze is a separate one-off alarm.
            id = AlarmScheduler.snoozeIdFor(entry),
            triggerAtMillis = System.currentTimeMillis() + entry.snoozeSeconds * 1000L,
            snoozed = true,
            repeatWeekdays = 0
          )
          AlarmScheduler.schedule(this, next, allowInexact = true)
        }
        finishRinging()
      }
      ACTION_STOP -> finishRinging()
      else -> if (AlarmRuntime.ringing == null) stopSelf()
    }
    return START_NOT_STICKY
  }

  private fun ring(entry: AlarmEntry) {
    startInForeground(buildNotification(entry))
    AlarmPlayer.start(
      this,
      entry.toneUri,
      entry.vibrate,
      entry.volumePercent,
      entry.timeoutSeconds,
      entry.vibrationAmplitude,
      onTimeout = {
        finishRinging()
        postNotice(this, "Missed: ${entry.title}", "The alarm rang for ${entry.timeoutSeconds / 60} min without being stopped.")
      }
    )
    // Even if no tone could play, the notification and lock-screen controls still show.
    AlarmRuntime.setRinging(entry)
  }

  private fun finishRinging() {
    AlarmPlayer.stop(this)
    if (AlarmRuntime.ringing != null) AlarmRuntime.setRinging(null)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
      stopForeground(STOP_FOREGROUND_REMOVE)
    } else {
      @Suppress("DEPRECATION")
      stopForeground(true)
    }
    stopSelf()
  }

  override fun onDestroy() {
    if (AlarmRuntime.ringing != null) {
      AlarmPlayer.stop(this)
      AlarmRuntime.setRinging(null)
    }
    super.onDestroy()
  }

  private fun startInForeground(notification: Notification) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      try {
        // The service type Android 14+ reserves for alarm apps (needs the exact-alarm permission).
        startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SYSTEM_EXEMPTED)
      } catch (e: Exception) {
        Log.w(TAG, "systemExempted refused, ringing as media playback", e)
        startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
      }
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }
  }

  private fun buildNotification(entry: AlarmEntry?): Notification {
    ensureChannels(this)
    val screen = PendingIntent.getActivity(
      this,
      1,
      Intent(this, AlarmActivity::class.java)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_USER_ACTION),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    val builder = NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
      .setContentTitle(entry?.title ?: "Alarm")
      .setContentText(entry?.body ?: "")
      .setCategory(NotificationCompat.CATEGORY_ALARM)
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setContentIntent(screen)
      .setFullScreenIntent(screen, true)
      // Android 14+ lets people swipe the notification away: treat that as Stop.
      .setDeleteIntent(servicePendingIntent(ACTION_STOP, 5))
    if (entry != null && entry.snoozeSeconds > 0) {
      builder.addAction(0, snoozeLabel(entry.snoozeSeconds), servicePendingIntent(ACTION_SNOOZE, 3))
    }
    builder.addAction(0, "Stop", servicePendingIntent(ACTION_STOP, 4))
    return builder.build()
  }

  private fun servicePendingIntent(action: String, requestCode: Int): PendingIntent =
    PendingIntent.getService(
      this,
      requestCode,
      Intent(this, AlarmService::class.java).setAction(action),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
}
