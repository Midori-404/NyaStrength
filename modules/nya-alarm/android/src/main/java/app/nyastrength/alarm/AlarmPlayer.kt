package app.nyastrength.alarm

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.util.Log
import kotlin.math.ceil

/**
 * Rings like the phone's own alarm clock: the tone plays on the ALARM audio stream (so it is
 * heard in silent / vibrate mode, and follows the alarm volume, not the media volume), loops
 * until stopped, and the phone vibrates in a strong repeating pattern tagged as an alarm.
 *
 * Process-wide and main-thread only: the module and the alarm service call it from the main
 * looper, and the auto-stop runs there too.
 */
object AlarmPlayer {
  private const val TAG = "NyaAlarm"

  /** 1 s on, 0.5 s off, repeating: the rhythm of an alarm clock / incoming call. */
  private val VIBRATION_TIMINGS = longArrayOf(0, 1000, 500)

  private val main = Handler(Looper.getMainLooper())
  private var player: MediaPlayer? = null
  private var vibrating = false
  private var savedAlarmVolume: Int? = null
  private var focusRequest: AudioFocusRequest? = null
  private var autoStop: Runnable? = null

  @Volatile
  var isRinging = false
    private set

  private val alarmAttributes: AudioAttributes = AudioAttributes.Builder()
    .setUsage(AudioAttributes.USAGE_ALARM)
    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
    .build()

  fun start(
    context: Context,
    toneUri: String?,
    vibrate: Boolean,
    volumePercent: Int?,
    timeoutSeconds: Int,
    /** 1–255 on phones that can vary vibration strength. */
    vibrationAmplitude: Int = 255,
    /** Called (on the main thread) when ringing stops because the timeout passed. */
    onTimeout: (() -> Unit)? = null
  ) {
    val app = context.applicationContext
    stop(app) // restart cleanly if already ringing
    val audio = app.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    if (volumePercent != null) raiseAlarmVolume(audio, volumePercent)
    requestFocus(audio)
    player = createPlayer(app, toneUri)?.also { it.start() }
    if (vibrate) startVibration(app, vibrationAmplitude.coerceIn(1, 255))
    isRinging = player != null || vibrating
    if (!isRinging) {
      // Nothing could play: put the volume and focus back as they were.
      stop(app)
      return
    }
    val stopLater = Runnable {
      stop(app)
      onTimeout?.invoke()
    }
    autoStop = stopLater
    main.postDelayed(stopLater, timeoutSeconds.coerceIn(5, 1800) * 1000L)
  }

  fun stop(context: Context) {
    val app = context.applicationContext
    autoStop?.let { main.removeCallbacks(it) }
    autoStop = null
    player?.let {
      try {
        it.stop()
      } catch (_: IllegalStateException) {
      }
      it.release()
    }
    player = null
    if (vibrating) {
      vibrator(app)?.cancel()
      vibrating = false
    }
    val audio = app.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    abandonFocus(audio)
    savedAlarmVolume?.let {
      try {
        audio.setStreamVolume(AudioManager.STREAM_ALARM, it, 0)
      } catch (e: SecurityException) {
        Log.w(TAG, "Could not restore the alarm volume", e)
      }
    }
    savedAlarmVolume = null
    isRinging = false
  }

  fun capabilities(context: Context): AlarmCapabilities {
    val app = context.applicationContext
    val audio = app.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    val v = vibrator(app)
    val title = try {
      RingtoneManager.getRingtone(app, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM))
        ?.getTitle(app)
    } catch (e: Exception) {
      null
    }
    return AlarmCapabilities(
      hasVibrator = v?.hasVibrator() == true,
      hasAmplitudeControl = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && v?.hasAmplitudeControl() == true,
      alarmVolume = audio.getStreamVolume(AudioManager.STREAM_ALARM),
      alarmVolumeMax = audio.getStreamMaxVolume(AudioManager.STREAM_ALARM),
      defaultToneTitle = title,
      isRinging = isRinging
    )
  }

  /** The chosen tone, else the phone's alarm, ringtone or notification sound, in that order. */
  private fun createPlayer(context: Context, toneUri: String?): MediaPlayer? {
    val candidates = listOfNotNull(
      toneUri?.let { Uri.parse(it) },
      RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),
      RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
      RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
    )
    for (uri in candidates) {
      val mp = MediaPlayer()
      try {
        mp.setAudioAttributes(alarmAttributes)
        // Keeps the CPU awake while the alarm plays with the screen off.
        mp.setWakeMode(context, PowerManager.PARTIAL_WAKE_LOCK)
        mp.setDataSource(context, uri)
        mp.isLooping = true
        mp.prepare()
        return mp
      } catch (e: Exception) {
        Log.w(TAG, "Alarm tone unavailable: $uri", e)
        mp.release()
      }
    }
    return null
  }

  private fun raiseAlarmVolume(audio: AudioManager, percent: Int) {
    try {
      val max = audio.getStreamMaxVolume(AudioManager.STREAM_ALARM)
      val target = ceil(max * percent.coerceIn(0, 100) / 100.0).toInt().coerceIn(1, max)
      savedAlarmVolume = audio.getStreamVolume(AudioManager.STREAM_ALARM)
      audio.setStreamVolume(AudioManager.STREAM_ALARM, target, 0)
    } catch (e: SecurityException) {
      // Some Do Not Disturb policies forbid volume changes: ring at the current volume.
      Log.w(TAG, "Could not set the alarm volume", e)
      savedAlarmVolume = null
    }
  }

  private fun requestFocus(audio: AudioManager) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val request = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
        .setAudioAttributes(alarmAttributes)
        .build()
      audio.requestAudioFocus(request)
      focusRequest = request
    } else {
      @Suppress("DEPRECATION")
      audio.requestAudioFocus(null, AudioManager.STREAM_ALARM, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
    }
  }

  private fun abandonFocus(audio: AudioManager) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      focusRequest?.let { audio.abandonAudioFocusRequest(it) }
      focusRequest = null
    } else {
      @Suppress("DEPRECATION")
      audio.abandonAudioFocus(null)
    }
  }

  private fun startVibration(context: Context, amplitude: Int) {
    val v = vibrator(context) ?: return
    if (!v.hasVibrator()) return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val effect = if (v.hasAmplitudeControl()) {
        VibrationEffect.createWaveform(VIBRATION_TIMINGS, intArrayOf(0, amplitude, 0), 0)
      } else {
        VibrationEffect.createWaveform(VIBRATION_TIMINGS, 0)
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        // Tagged as an alarm: not suppressed by silent mode.
        v.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM))
      } else {
        @Suppress("DEPRECATION")
        v.vibrate(effect, alarmAttributes)
      }
    } else {
      @Suppress("DEPRECATION")
      v.vibrate(VIBRATION_TIMINGS, 0)
    }
    vibrating = true
  }

  private fun vibrator(context: Context): Vibrator? =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      (context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
    } else {
      @Suppress("DEPRECATION")
      context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
    }
}
