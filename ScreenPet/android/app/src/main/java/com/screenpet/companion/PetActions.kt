package com.screenpet.companion

import android.content.Context
import android.content.Intent
import android.hardware.camera2.CameraManager
import android.net.Uri
import android.provider.AlarmClock

/**
 * Official Android actions.
 *
 * NOTE on what Android blocks:
 * - Silent SMS sending / silent phone calls are blocked without explicit user confirmation or default dialer/SMS role.
 * - Background camera/mic capture is blocked on Android 11+.
 * - Reading notifications requires the user to manually enable Notification Access in system settings.
 * - Opening other apps from the background may be restricted on Android 10+.
 */
object PetActions {
    private var torchOn = false

    fun toggleTorch(context: Context): String {
        return try {
            val cm = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
            val id = cm.cameraIdList.firstOrNull() ?: return "No camera flash found"
            torchOn = !torchOn
            cm.setTorchMode(id, torchOn)
            if (torchOn) "Torch turned ON" else "Torch turned OFF"
        } catch (e: Exception) {
            "Torch failed: ${e.message}"
        }
    }

    fun openApp(context: Context, packageName: String): String {
        val intent = context.packageManager.getLaunchIntentForPackage(packageName)
            ?: return "App not installed: $packageName"
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
        return "Opened $packageName"
    }

    fun setAlarm(context: Context, hour: Int, minute: Int, label: String): String {
        val intent = Intent(AlarmClock.ACTION_SET_ALARM).apply {
            putExtra(AlarmClock.EXTRA_HOUR, hour)
            putExtra(AlarmClock.EXTRA_MINUTES, minute)
            putExtra(AlarmClock.EXTRA_MESSAGE, label)
            putExtra(AlarmClock.EXTRA_SKIP_UI, false)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        return "Opened alarm setup for $hour:$minute"
    }

    fun openDialerWithConfirm(context: Context, phoneNumber: String): String {
        // Uses ACTION_DIAL so the user always sees and confirms before calling.
        val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:$phoneNumber")).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        return "Opened dialer for confirmation"
    }
}
