package app.nyastrength.alarm

import io.github.expo.modules.v2.Event
import io.github.expo.modules.v2.ExpoModule
import io.github.expo.modules.v2.JS
import io.github.expo.modules.v2.Module
import io.github.expo.modules.v2.react.androidContext
import io.github.expo.modules.v2.react.currentActivity
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** JavaScript API of the alarm (see modules/nya-alarm/index.ts). */
@ExpoModule("NyaAlarm")
class NyaAlarmModule : Module() {
  private val changeListener: (AlarmEntry?) -> Unit = { entry -> emitChange(entry) }

  /** An alarm started or stopped ringing (Stop / Snooze from anywhere, or the timeout). */
  @Event(name = "onAlarmChange")
  private val onAlarmChange = event<AlarmChange>(
    onStartObserving = { AlarmRuntime.addListener(changeListener) },
    onStopObserving = { AlarmRuntime.removeListener(changeListener) }
  )

  private fun emitChange(entry: AlarmEntry?) {
    onAlarmChange(
      AlarmChange(ringingId = entry?.id, title = entry?.title, snoozeSeconds = entry?.snoozeSeconds ?: 0)
    )
  }

  // region Ringing now (Test, and the controls of a ringing alarm)

  @JS
  suspend fun getCapabilitiesAsync(): AlarmCapabilities = withContext(Dispatchers.Main) {
    AlarmPlayer.capabilities(androidContext)
  }

  @JS
  suspend fun startRingingAsync(options: RingOptions): Unit = withContext(Dispatchers.Main) {
    AlarmPlayer.start(
      androidContext,
      options.toneUri,
      options.vibrate,
      options.volumePercent,
      options.timeoutSeconds,
      options.vibrationAmplitude
    )
  }

  /** The phone's alarm sounds and ringtones (built-in ones), for the tone picker. */
  @JS
  suspend fun getTonesAsync(): List<AlarmTone> = withContext(Dispatchers.IO) {
    AlarmTones.list(androidContext)
  }

  /** Stops a test, or the scheduled alarm that is ringing. */
  @JS
  suspend fun stopRingingAsync(): Unit = withContext(Dispatchers.Main) {
    AlarmPlayer.stop(androidContext)
    AlarmService.stop(androidContext)
  }

  /** Snoozes the ringing alarm (stops it if it has no snooze). */
  @JS
  suspend fun snoozeAsync(): Unit = withContext(Dispatchers.Main) {
    AlarmService.snooze(androidContext)
  }

  @JS
  fun isRinging(): Boolean = AlarmPlayer.isRinging

  /** The id of the scheduled alarm ringing now (null for none, or for a test). */
  @JS
  fun getRingingAlarmId(): String? = AlarmRuntime.ringing?.id

  // endregion

  // region Scheduling

  /** Rings at alarm.triggerAtMillis. False when the phone does not allow exact alarms. */
  @JS
  suspend fun scheduleAlarmAsync(alarm: AlarmSpec): Boolean = withContext(Dispatchers.Main) {
    // Re-scheduling the alarm that is ringing (the next rest started) silences it.
    if (AlarmRuntime.ringing?.id == alarm.id) {
      AlarmPlayer.stop(androidContext)
      AlarmService.stop(androidContext)
    }
    AlarmScheduler.schedule(androidContext, alarm.toEntry())
  }

  @JS
  suspend fun cancelAlarmAsync(id: String): Unit = withContext(Dispatchers.Main) {
    AlarmScheduler.cancel(androidContext, id)
    if (AlarmRuntime.ringing?.id == id) {
      AlarmPlayer.stop(androidContext)
      AlarmService.stop(androidContext)
    }
  }

  @JS
  suspend fun getScheduledAlarmsAsync(): List<ScheduledAlarm> = withContext(Dispatchers.IO) {
    AlarmStore.all(androidContext).map {
      ScheduledAlarm(id = it.id, triggerAtMillis = it.triggerAtMillis.toDouble(), snoozed = it.snoozed)
    }
  }

  // endregion

  // region Phone settings

  @JS
  suspend fun getPermissionsAsync(): AlarmPermissions = withContext(Dispatchers.Main) {
    AlarmSettingsAccess.permissions(androidContext)
  }

  /** kind: exactAlarms | fullScreen | notifications | battery. */
  @JS
  suspend fun openSettingsAsync(kind: String): Boolean = withContext(Dispatchers.Main) {
    AlarmSettingsAccess.open(androidContext, currentActivity, kind)
  }

  // endregion

  override fun onDestroy() {
    AlarmRuntime.removeListener(changeListener)
    // A test stops with the app; a scheduled alarm keeps ringing in its own service.
    if (AlarmRuntime.ringing == null) {
      try {
        AlarmPlayer.stop(androidContext)
      } catch (_: Throwable) {
      }
    }
  }
}
