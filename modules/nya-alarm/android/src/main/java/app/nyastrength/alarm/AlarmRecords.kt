package app.nyastrength.alarm

import io.github.expo.modules.v2.Record

/** How to ring. */
@Record
data class RingOptions(
  /** A ringtone content URI; null = the phone's default alarm tone. */
  val toneUri: String? = null,
  val vibrate: Boolean = true,
  /** Raise the alarm volume to this share of its maximum while ringing (restored after); null = leave it. */
  val volumePercent: Int? = null,
  /** Stop by itself after this long if nobody stops it (like the system clock app). */
  val timeoutSeconds: Int = 300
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
