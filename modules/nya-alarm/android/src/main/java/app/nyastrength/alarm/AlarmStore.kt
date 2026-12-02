package app.nyastrength.alarm

import android.content.Context
import org.json.JSONObject
import java.util.Calendar

/** A scheduled alarm as the native side keeps it (survives app restarts and reboots). */
data class AlarmEntry(
  val id: String,
  val triggerAtMillis: Long,
  val title: String,
  val body: String,
  val snoozeSeconds: Int,
  val toneUri: String?,
  val vibrate: Boolean,
  val volumePercent: Int?,
  val timeoutSeconds: Int,
  val snoozed: Boolean = false,
  val vibrationAmplitude: Int = 255,
  /** Weekly repeat (see AlarmSpec.repeatWeekdays); 0 = once. */
  val repeatWeekdays: Int = 0,
  val repeatHour: Int = 0,
  val repeatMinute: Int = 0
) {
  val repeats: Boolean get() = repeatWeekdays != 0

  /** The next weekly time strictly after [after], in local time; null if it doesn't repeat. */
  fun nextOccurrence(after: Long): Long? {
    if (!repeats) return null
    val cal = Calendar.getInstance()
    for (i in 0..7) {
      cal.timeInMillis = after
      cal.add(Calendar.DAY_OF_YEAR, i)
      cal.set(Calendar.HOUR_OF_DAY, repeatHour)
      cal.set(Calendar.MINUTE, repeatMinute)
      cal.set(Calendar.SECOND, 0)
      cal.set(Calendar.MILLISECOND, 0)
      val weekday = cal.get(Calendar.DAY_OF_WEEK) - Calendar.SUNDAY // 0 = Sunday
      if ((repeatWeekdays and (1 shl weekday)) != 0 && cal.timeInMillis > after) {
        return cal.timeInMillis
      }
    }
    return null
  }

  fun toJson(): JSONObject = JSONObject()
    .put("id", id)
    .put("triggerAtMillis", triggerAtMillis)
    .put("title", title)
    .put("body", body)
    .put("snoozeSeconds", snoozeSeconds)
    .put("toneUri", toneUri ?: JSONObject.NULL)
    .put("vibrate", vibrate)
    .put("volumePercent", volumePercent ?: JSONObject.NULL)
    .put("timeoutSeconds", timeoutSeconds)
    .put("snoozed", snoozed)
    .put("vibrationAmplitude", vibrationAmplitude)
    .put("repeatWeekdays", repeatWeekdays)
    .put("repeatHour", repeatHour)
    .put("repeatMinute", repeatMinute)

  companion object {
    fun fromJson(json: String): AlarmEntry? = try {
      val o = JSONObject(json)
      AlarmEntry(
        id = o.getString("id"),
        triggerAtMillis = o.getLong("triggerAtMillis"),
        title = o.getString("title"),
        body = o.optString("body", ""),
        snoozeSeconds = o.optInt("snoozeSeconds", 0),
        toneUri = if (o.isNull("toneUri")) null else o.getString("toneUri"),
        vibrate = o.optBoolean("vibrate", true),
        volumePercent = if (o.isNull("volumePercent")) null else o.getInt("volumePercent"),
        timeoutSeconds = o.optInt("timeoutSeconds", 300),
        snoozed = o.optBoolean("snoozed", false),
        vibrationAmplitude = o.optInt("vibrationAmplitude", 255),
        repeatWeekdays = o.optInt("repeatWeekdays", 0),
        repeatHour = o.optInt("repeatHour", 0),
        repeatMinute = o.optInt("repeatMinute", 0)
      )
    } catch (_: Exception) {
      null
    }
  }
}

fun AlarmSpec.toEntry() = AlarmEntry(
  id = id,
  triggerAtMillis = triggerAtMillis.toLong(),
  title = title,
  body = body,
  snoozeSeconds = snoozeSeconds.coerceIn(0, 3600),
  toneUri = toneUri,
  vibrate = vibrate,
  volumePercent = volumePercent,
  timeoutSeconds = timeoutSeconds.coerceIn(5, 1800),
  vibrationAmplitude = vibrationAmplitude.coerceIn(1, 255),
  repeatWeekdays = repeatWeekdays and 0b1111111,
  repeatHour = repeatHour.coerceIn(0, 23),
  repeatMinute = repeatMinute.coerceIn(0, 59)
)

/** Scheduled alarms, one per id, in the app's private SharedPreferences. */
object AlarmStore {
  private const val PREFS = "nya_alarm_scheduled"

  private fun prefs(context: Context) =
    context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun put(context: Context, entry: AlarmEntry) {
    // commit(), not apply(): a receiver or service may be killed right after this.
    prefs(context).edit().putString(entry.id, entry.toJson().toString()).commit()
  }

  fun get(context: Context, id: String): AlarmEntry? =
    prefs(context).getString(id, null)?.let { AlarmEntry.fromJson(it) }

  fun remove(context: Context, id: String) {
    prefs(context).edit().remove(id).commit()
  }

  fun all(context: Context): List<AlarmEntry> =
    prefs(context).all.values.mapNotNull { (it as? String)?.let(AlarmEntry::fromJson) }
}
