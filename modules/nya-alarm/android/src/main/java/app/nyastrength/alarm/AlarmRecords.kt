package app.nyastrength.alarm

import io.github.expo.modules.v2.Record

/** How to ring. */
@Record
data class RingOptions(
  /** A ringtone content URI; null = the phone's default alarm tone. */
  val toneUri: String? = null,
  val vibrate: Boolean = true,
  /** Vibration strength 1–255 on phones that can vary it (255 = strongest). */
  val vibrationAmplitude: Int = 255,
  /** Raise the alarm volume to this share of its maximum while ringing (restored after); null = leave it. */
  val volumePercent: Int? = null,
  /** Stop by itself after this long if nobody stops it (like the system clock app). */
  val timeoutSeconds: Int = 300
)

/** One of the phone's built-in sounds, for the tone picker. */
@Record
data class AlarmTone(
  val uri: String,
  val title: String,
  /** "alarm" or "ringtone". */
  val kind: String
)

/** What this phone can do, for the settings screen. */
@Record
data class AlarmCapabilities(
  val hasVibrator: Boolean,
  val hasAmplitudeControl: Boolean,
  val alarmVolume: Int,
  val alarmVolumeMax: Int,
  val defaultToneTitle: String?,
  val isRinging: Boolean
)

/** An alarm to ring at a set time (see AlarmScheduler). */
@Record
data class AlarmSpec(
  /** One alarm per id: scheduling the same id again replaces it. */
  val id: String,
  /** Epoch milliseconds. */
  val triggerAtMillis: Double,
  val title: String,
  val body: String = "",
  /** 0 = no Snooze button. */
  val snoozeSeconds: Int = 0,
  val toneUri: String? = null,
  val vibrate: Boolean = true,
  val vibrationAmplitude: Int = 255,
  val volumePercent: Int? = null,
  val timeoutSeconds: Int = 300,
  /**
   * Weekly repeat: bit d set = rings on weekday d (0 = Sunday … 6 = Saturday) at
   * repeatHour:repeatMinute local time. 0 = rings once.
   */
  val repeatWeekdays: Int = 0,
  val repeatHour: Int = 0,
  val repeatMinute: Int = 0
)

@Record
data class ScheduledAlarm(
  val id: String,
  val triggerAtMillis: Double,
  /** Scheduled by Snooze rather than by the app. */
  val snoozed: Boolean
)

/** Sent to JavaScript whenever an alarm starts or stops ringing. */
@Record
data class AlarmChange(
  val ringingId: String?,
  val title: String?,
  /** Snooze length of the ringing alarm (0 = no Snooze). */
  val snoozeSeconds: Int
)

/** What the phone allows; anything false weakens the alarm (the app explains how to fix it). */
@Record
data class AlarmPermissions(
  /** Ring at the exact time (Android 12+ setting "Alarms & reminders"). */
  val exactAlarms: Boolean,
  /** Show the alarm screen over the lock screen (Android 14+ setting). */
  val fullScreen: Boolean,
  /** Notifications allowed (the alarm's Stop / Snooze controls live in one). */
  val notifications: Boolean,
  /** Battery optimisation off for this app (some phones otherwise delay alarms). */
  val batteryUnrestricted: Boolean
)
