package com.screenpet.companion

import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

class PetNotificationService : NotificationListenerService() {
    companion object {
        var onNotification: ((String) -> Unit)? = null
    }

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        val extras = sbn.notification.extras
        val title = extras.getString("android.title") ?: ""
        val text = extras.getCharSequence("android.text")?.toString() ?: ""
        if (title.isNotBlank() || text.isNotBlank()) {
            onNotification?.invoke("$title: $text".take(160))
        }
    }
}
