package com.screenpet.companion

import android.util.Base64
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject
import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/**
 * AES-256-GCM encrypted WebSocket client matching ScreenPet's desktop pairing.ts.
 */
class PairingClient(
    private val host: String,
    private val port: Int,
    private val token: String,
    private val onMessage: (JSONObject) -> Unit,
    private val onStatus: (String) -> Unit
) {
    private val client = OkHttpClient()
    private var socket: WebSocket? = null
    private val keySpec: SecretKeySpec by lazy {
        val digest = MessageDigest.getInstance("SHA-256").digest(token.toByteArray(Charsets.UTF_8))
        SecretKeySpec(digest, "AES")
    }

    fun connect() {
        val req = Request.Builder().url("ws://$host:$port").build()
        socket = client.newWebSocket(req, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                onStatus("Connected to laptop")
                send(JSONObject().put("type", "hello").put("device", android.os.Build.MODEL))
            }

            override fun onMessage(webSocket: WebSocket, text: String) {
                try {
                    val decrypted = decrypt(text)
                    onMessage(decrypted)
                } catch (_: Exception) {
                    onStatus("Rejected invalid encrypted message")
                }
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                onStatus("Connection lost: ${t.message ?: "error"}")
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                onStatus("Disconnected")
            }
        })
    }

    fun send(payload: JSONObject) {
        socket?.send(encrypt(payload))
    }

    fun close() {
        socket?.close(1000, "bye")
        socket = null
    }

    private fun encrypt(payload: JSONObject): String {
        val iv = ByteArray(12).also { SecureRandom().nextBytes(it) }
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, keySpec, GCMParameterSpec(128, iv))
        val sealed = cipher.doFinal(payload.toString().toByteArray(Charsets.UTF_8))
        val tagStart = sealed.size - 16
        val data = sealed.copyOfRange(0, tagStart)
        val tag = sealed.copyOfRange(tagStart, sealed.size)
        return JSONObject()
            .put("v", 1)
            .put("iv", Base64.encodeToString(iv, Base64.NO_WRAP))
            .put("tag", Base64.encodeToString(tag, Base64.NO_WRAP))
            .put("data", Base64.encodeToString(data, Base64.NO_WRAP))
            .toString()
    }

    private fun decrypt(raw: String): JSONObject {
        val obj = JSONObject(raw)
        val iv = Base64.decode(obj.getString("iv"), Base64.NO_WRAP)
        val tag = Base64.decode(obj.getString("tag"), Base64.NO_WRAP)
        val data = Base64.decode(obj.getString("data"), Base64.NO_WRAP)
        val combined = data + tag
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, keySpec, GCMParameterSpec(128, iv))
        val plain = cipher.doFinal(combined)
        return JSONObject(String(plain, Charsets.UTF_8))
    }
}
