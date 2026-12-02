package app.nyastrength.alarm

import android.content.Context
import android.media.RingtoneManager
import android.util.Log

/** The phone's built-in alarm sounds, then its ringtones, for the in-app tone picker. */
object AlarmTones {
  fun list(context: Context): List<AlarmTone> {
    val app = context.applicationContext
    val tones = mutableListOf<AlarmTone>()
    val seen = HashSet<String>()
    for ((type, kind) in listOf(RingtoneManager.TYPE_ALARM to "alarm", RingtoneManager.TYPE_RINGTONE to "ringtone")) {
      try {
        val manager = RingtoneManager(app)
        manager.setType(type)
        // RingtoneManager owns this cursor: it must not be closed here.
        val cursor = manager.cursor
        while (cursor.moveToNext()) {
          val uri = manager.getRingtoneUri(cursor.position)?.toString() ?: continue
          if (!seen.add(uri)) continue
          val title = cursor.getString(RingtoneManager.TITLE_COLUMN_INDEX) ?: continue
          tones += AlarmTone(uri = uri, title = title, kind = kind)
        }
      } catch (e: Exception) {
        Log.w("NyaAlarm", "Could not list $kind sounds", e)
      }
    }
    return tones
  }
}
