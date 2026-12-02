package app.nyastrength.alarm

import android.content.Context
import org.json.JSONObject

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
  val snoozed: Boolean = false
) {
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
        snoozed = o.optBoolean("snoozed", false)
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
  timeoutSeconds = timeoutSeconds.coerceIn(5, 1800)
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
