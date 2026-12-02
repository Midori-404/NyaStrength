package app.nyastrength.alarm

import io.github.expo.modules.v2.ExpoModule
import io.github.expo.modules.v2.JS
import io.github.expo.modules.v2.Module
import io.github.expo.modules.v2.react.androidContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** JavaScript API of the alarm (see modules/nya-alarm/index.ts). */
@ExpoModule("NyaAlarm")
class NyaAlarmModule : Module() {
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
      options.timeoutSeconds
    )
  }

  @JS
  suspend fun stopRingingAsync(): Unit = withContext(Dispatchers.Main) {
    AlarmPlayer.stop(androidContext)
  }

  @JS
  fun isRinging(): Boolean = AlarmPlayer.isRinging

  override fun onDestroy() {
    // The app's JavaScript is going away (reload / exit): never leave an alarm ringing.
    try {
      AlarmPlayer.stop(androidContext)
    } catch (_: Throwable) {
    }
  }
}
