package com.screenpet.companion

import android.Manifest
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import com.journeyapps.barcodescanner.ScanContract
import com.journeyapps.barcodescanner.ScanOptions
import org.json.JSONObject

class MainActivity : AppCompatActivity() {
    private var pairing: PairingClient? = null
    private lateinit var badgeText: TextView
    private lateinit var statusText: TextView
    private lateinit var assistantText: TextView
    private var assistantHere = false

    private val permLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        val granted = results.values.count { it }
        statusText.text = "Granted $granted/${results.size} phone permissions."
    }

    private val qrLauncher = registerForActivityResult(ScanContract()) { result ->
        val raw = result.contents ?: return@registerForActivityResult
        try {
            val obj = JSONObject(raw)
            val host = obj.getString("host")
            val port = obj.getInt("port")
            val token = obj.getString("token")
            pairing?.close()
            pairing = PairingClient(
                host,
                port,
                token,
                onMessage = { msg -> runOnUiThread { handleLaptopMessage(msg) } },
                onStatus = { s ->
                    runOnUiThread {
                        statusText.text = s
                        badgeText.text = if (s.contains("Connected", ignoreCase = true)) "PAIRED • LIVE" else "OFFLINE"
                        badgeText.setTextColor(
                            if (s.contains("Connected", ignoreCase = true)) Color.parseColor("#34D399") else Color.parseColor("#FBBF24")
                        )
                    }
                }
            ).also { it.connect() }
        } catch (e: Exception) {
            statusText.text = "Invalid QR code: ${e.message}"
        }
    }

    private fun startBgService() {
        val svc = Intent(this, PetForegroundService::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            startForegroundService(svc)
        } else {
            startService(svc)
        }
    }

    private fun cardBg(hex: String = "#1F2437", stroke: String = "#353C57"): GradientDrawable {
        return GradientDrawable().apply {
            setColor(Color.parseColor(hex))
            cornerRadius = 36f
            setStroke(2, Color.parseColor(stroke))
        }
    }

    private fun makeBtn(label: String, bgHex: String, textHex: String = "#FFFFFF", onClick: () -> Unit): Button {
        return Button(this).apply {
            text = label
            isAllCaps = false
            textSize = 15f
            setTextColor(Color.parseColor(textHex))
            typeface = Typeface.DEFAULT_BOLD
            background = GradientDrawable().apply {
                setColor(Color.parseColor(bgHex))
                cornerRadius = 28f
            }
            val lp = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = 18
            }
            layoutParams = lp
            setPadding(32, 26, 32, 26)
            setOnClickListener { onClick() }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        startBgService()

        val title = TextView(this).apply {
            text = "KAIN_OG"
            textSize = 28f
            setTextColor(Color.parseColor("#F8FAFC"))
            typeface = Typeface.DEFAULT_BOLD
        }
        val subtitle = TextView(this).apply {
            text = "Encrypted Companion Hub • KAIN CORP"
            textSize = 13f
            setTextColor(Color.parseColor("#94A3B8"))
        }
        badgeText = TextView(this).apply {
            text = "READY TO PAIR"
            textSize = 11.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor("#FBBF24"))
            setPadding(0, 10, 0, 0)
        }

        statusText = TextView(this).apply {
            text = "Running in background. Scan your laptop QR code from Settings → Permissions."
            textSize = 14f
            setTextColor(Color.parseColor("#E2E8F0"))
        }
        assistantText = TextView(this).apply {
            text = "Assistant location: Laptop Studio"
            textSize = 13.5f
            setTextColor(Color.parseColor("#5EEAD4"))
            setPadding(0, 10, 0, 0)
        }

        val statusCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = cardBg()
            setPadding(36, 30, 36, 30)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = 28 }
            addView(statusText)
            addView(assistantText)
        }

        val controlsCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = cardBg()
            setPadding(32, 18, 32, 32)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = 24 }

            addView(makeBtn("Scan Laptop QR Code", "#0F968F") {
                qrLauncher.launch(ScanOptions().setPrompt("Scan KAIN_OG QR code"))
            })
            addView(makeBtn("Toggle Torch", "#334155") {
                statusText.text = PetActions.toggleTorch(this@MainActivity)
            })
            addView(makeBtn("Set 7:30 AM Alarm", "#334155") {
                statusText.text = PetActions.setAlarm(this@MainActivity, 7, 30, "KAIN_OG Alarm")
            })
            addView(makeBtn("Send Back Through Door → Laptop", "#E88B3A") {
                pairing?.send(JSONObject().put("type", "send_pet_home"))
                assistantHere = false
                assistantText.text = "Assistant location: Laptop Studio"
            })
        }

        val permsCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = cardBg()
            setPadding(32, 18, 32, 32)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = 24 }

            addView(makeBtn("Grant Phone Permissions", "#2563EB") {
                val list = mutableListOf(Manifest.permission.CAMERA, Manifest.permission.READ_CONTACTS)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    list.add(Manifest.permission.POST_NOTIFICATIONS)
                }
                permLauncher.launch(list.toTypedArray())
            })
            addView(makeBtn("Enable Notification Access", "#334155") {
                startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
            })
            addView(makeBtn("Allow Background (Ignore Battery Opt)", "#334155") {
                val i = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                    data = Uri.parse("package:$packageName")
                }
                startActivity(i)
            })
        }

        val footer = TextView(this).apply {
            text = "Created and developed by KAIN in KAIN CORP"
            textSize = 12f
            gravity = Gravity.CENTER
            setTextColor(Color.parseColor("#64748B"))
            setPadding(0, 32, 0, 24)
        }

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(40, 72, 40, 48)
            addView(title)
            addView(subtitle)
            addView(badgeText)
            addView(statusCard)
            addView(controlsCard)
            addView(permsCard)
            addView(footer)
        }

        val scroll = ScrollView(this).apply {
            setBackgroundColor(Color.parseColor("#111524"))
            addView(root)
        }
        setContentView(scroll)

        PetNotificationService.onNotification = { summary ->
            pairing?.send(JSONObject().put("type", "notification").put("text", summary))
        }
    }

    private fun handleLaptopMessage(msg: JSONObject) {
        when (msg.optString("type")) {
            "welcome" -> {
                statusText.text = "Paired with ${msg.optString("name", "Assistant")}!"
                badgeText.text = "PAIRED • LIVE"
                badgeText.setTextColor(Color.parseColor("#34D399"))
            }
            "pet_enter" -> {
                assistantHere = true
                assistantText.text = "Assistant location: Your Phone (Active)"
                pairing?.send(JSONObject().put("type", "pet_arrived"))
            }
            "pet_leave" -> {
                assistantHere = false
                assistantText.text = "Assistant location: Laptop Studio"
            }
            "command" -> {
                when (msg.optString("cmd")) {
                    "torch" -> statusText.text = PetActions.toggleTorch(this)
                    "alarm" -> statusText.text = PetActions.setAlarm(this, 7, 30, "KAIN_OG Alarm")
                    "open_app" -> {
                        val pkg = msg.optJSONObject("payload")?.optString("package") ?: ""
                        if (pkg.isNotBlank()) statusText.text = PetActions.openApp(this, pkg)
                    }
                }
            }
        }
    }

    override fun onDestroy() {
        pairing?.close()
        super.onDestroy()
    }
}
