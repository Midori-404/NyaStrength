package app.nyastrength.alarm

import android.util.Log
import java.util.concurrent.CopyOnWriteArraySet

/** The alarm ringing right now (if any), and who wants to know when that changes. */
object AlarmRuntime {
  @Volatile
  var ringing: AlarmEntry? = null
    private set

  private val listeners = CopyOnWriteArraySet<(AlarmEntry?) -> Unit>()

  fun addListener(listener: (AlarmEntry?) -> Unit) {
    listeners.add(listener)
  }

  fun removeListener(listener: (AlarmEntry?) -> Unit) {
    listeners.remove(listener)
  }

  fun setRinging(entry: AlarmEntry?) {
    ringing = entry
    for (listener in listeners) {
      try {
        listener(entry)
      } catch (e: Exception) {
        Log.w("NyaAlarm", "Alarm listener failed", e)
      }
    }
  }
}
