package app.nyastrength.alarm

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.text.format.DateFormat
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import java.util.Date

/**
 * The alarm screen: shown over the lock screen (without unlocking) and turning the screen on,
 * like the clock app's. Stop and Snooze work from here; it closes when the alarm stops.
 */
class AlarmActivity : Activity() {
  private val listener: (AlarmEntry?) -> Unit = { entry ->
    runOnUiThread { if (entry == null) finish() else show(entry) }
  }

  private lateinit var time: TextView
  private lateinit var title: TextView
  private lateinit var body: TextView
  private lateinit var snooze: Button

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    showOverLockScreen()
    val entry = AlarmRuntime.ringing
    if (entry == null) {
      finish()
      return
    }
    setContentView(buildLayout())
    show(entry)
    AlarmRuntime.addListener(listener)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    val entry = AlarmRuntime.ringing
    if (entry == null) finish() else show(entry)
  }

  override fun onDestroy() {
    AlarmRuntime.removeListener(listener)
    super.onDestroy()
  }

  private fun showOverLockScreen() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      setShowWhenLocked(true)
      setTurnScreenOn(true)
    } else {
      @Suppress("DEPRECATION")
      window.addFlags(
        WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
      )
    }
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
  }

  private fun show(entry: AlarmEntry) {
    time.text = DateFormat.getTimeFormat(this).format(Date())
    title.text = entry.title
    body.text = entry.body
    body.visibility = if (entry.body.isEmpty()) View.GONE else View.VISIBLE
    snooze.text = AlarmService.snoozeLabel(entry.snoozeSeconds)
    snooze.visibility = if (entry.snoozeSeconds > 0) View.VISIBLE else View.GONE
  }

  private fun dp(value: Int) =
    TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value.toFloat(), resources.displayMetrics).toInt()

  private fun text(sizeSp: Float, color: Int, bold: Boolean = false) = TextView(this).apply {
    setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp)
    setTextColor(color)
    gravity = Gravity.CENTER
    if (bold) typeface = Typeface.DEFAULT_BOLD
  }

  private fun button(label: String, background: Int, foreground: Int, onClick: () -> Unit) =
    Button(this).apply {
      text = label
      isAllCaps = false
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 20f)
      setTextColor(foreground)
      typeface = Typeface.DEFAULT_BOLD
      this.background = GradientDrawable().apply {
        setColor(background)
        cornerRadius = dp(16).toFloat()
      }
      minHeight = dp(64)
      setOnClickListener { onClick() }
    }

  private fun buildLayout(): View {
    val bg = Color.parseColor("#0B0B0D")
    val textColor = Color.parseColor("#F4F4F5")
    val secondary = Color.parseColor("#A1A1AA")
    time = text(64f, textColor, bold = true)
    title = text(28f, textColor, bold = true)
    body = text(18f, secondary)
    snooze = button("Snooze", Color.parseColor("#1E1E23"), textColor) {
      AlarmService.snooze(this)
      finish()
    }
    val stop = button("Stop", Color.parseColor("#C8F04A"), bg) {
      AlarmPlayer.stop(this) // silence at once; the service then tidies up
      AlarmService.stop(this)
      finish()
    }
    stop.contentDescription = "Stop alarm"

    val full = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
    val spacer = { height: Int -> View(this).apply { layoutParams = LinearLayout.LayoutParams(1, dp(height)) } }
    return LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setBackgroundColor(bg)
      setPadding(dp(32), dp(48), dp(32), dp(48))
      addView(time, full)
      addView(spacer(24))
      addView(title, full)
      addView(spacer(8))
      addView(body, full)
      addView(spacer(64))
      addView(snooze, LinearLayout.LayoutParams(full))
      addView(spacer(16))
      addView(stop, LinearLayout.LayoutParams(full))
    }
  }
}
