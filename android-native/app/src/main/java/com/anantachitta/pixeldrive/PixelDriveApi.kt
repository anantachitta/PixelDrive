package com.anantachitta.pixeldrive

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

data class DriveItem(
    val id: String,
    val name: String,
    val uri: String,
    val isFolder: Boolean,
    val size: Long,
    val mime: String,
    val updatedAt: String
) {
    val isAudio: Boolean
        get() = mime.startsWith("audio/", ignoreCase = true) ||
            name.lowercase().matches(Regex(".*\\.(mp3|flac|wav|m4a|aac|ogg|opus|wma)$"))

    val isVisualMedia: Boolean
        get() = mime.startsWith("image/", ignoreCase = true) ||
            mime.startsWith("video/", ignoreCase = true) ||
            name.lowercase().matches(Regex(".*\\.(jpg|jpeg|png|webp|heic|heif|gif|mp4|mov|mkv|webm|avi)$"))
}

data class UserSession(
    val serverUrl: String,
    val token: String,
    val email: String,
    val displayName: String
)

object PixelDriveApi {
    private val jsonType = "application/json; charset=utf-8".toMediaType()
    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .build()

    fun normalizeUrl(raw: String): String {
        val trimmed = raw.trim().trimEnd('/')
        if (trimmed.isEmpty()) return ""
        return if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) trimmed else "https://$trimmed"
    }

    suspend fun ping(serverUrl: String): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val base = normalizeUrl(serverUrl)
            val req = Request.Builder().url("$base/api/v4/site/ping").get().build()
            client.newCall(req).execute().use { resp ->
                val text = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) error("HTTP ${resp.code}")
                val obj = JSONObject(text)
                if (obj.optInt("code", 0) != 0) error(obj.optString("msg", "Ping failed"))
                obj.optString("data", "ok")
            }
        }
    }

    suspend fun signIn(serverUrl: String, email: String, password: String): Result<UserSession> =
        withContext(Dispatchers.IO) {
            runCatching {
                val base = normalizeUrl(serverUrl)
                val payload = JSONObject().put("email", email).put("password", password)
                val req = Request.Builder()
                    .url("$base/api/v4/session/token")
                    .post(payload.toString().toRequestBody(jsonType))
                    .build()
                client.newCall(req).execute().use { resp ->
                    val text = resp.body?.string().orEmpty()
                    if (!resp.isSuccessful) error("HTTP ${resp.code}")
                    val obj = JSONObject(text)
                    if (obj.optInt("code", 0) != 0) error(obj.optString("msg", "Sign-in failed"))
                    val data = obj.getJSONObject("data")
                    val token = data.getJSONObject("token").getString("access_token")
                    val user = data.optJSONObject("user")
                    UserSession(
                        serverUrl = base,
                        token = token,
                        email = user?.optString("email", email) ?: email,
                        displayName = user?.optString("nickname", email.substringBefore("@"))
                            ?: email.substringBefore("@")
                    )
                }
            }
        }

    suspend fun listFiles(session: UserSession, uri: String): Result<List<DriveItem>> =
        withContext(Dispatchers.IO) {
            runCatching {
                val encoded = URLEncoder.encode(uri, "UTF-8")
                val req = Request.Builder()
                    .url("${session.serverUrl}/api/v4/file?uri=$encoded&page_size=200")
                    .header("Authorization", "Bearer ${session.token}")
                    .get()
                    .build()
                client.newCall(req).execute().use { resp ->
                    val text = resp.body?.string().orEmpty()
                    if (!resp.isSuccessful) error("HTTP ${resp.code}")
                    val obj = JSONObject(text)
                    if (obj.optInt("code", 0) != 0) error(obj.optString("msg", "Load failed"))
                    val files = obj.getJSONObject("data").optJSONArray("files") ?: JSONArray()
                    buildList {
                        for (i in 0 until files.length()) {
                            val f = files.getJSONObject(i)
                            val meta = f.optJSONObject("metadata")
                            add(
                                DriveItem(
                                    id = f.optString("id"),
                                    name = f.optString("name", "Untitled"),
                                    uri = f.optString("path", "cloudreve://my/${f.optString("name")}"),
                                    isFolder = f.optInt("type", 0) == 1,
                                    size = f.optLong("size", 0L),
                                    mime = meta?.optString("mime", "") ?: "",
                                    updatedAt = f.optString("updated_at", "")
                                )
                            )
                        }
                    }
                }
            }
        }

    suspend fun getFileUrl(session: UserSession, uri: String): Result<String> =
        withContext(Dispatchers.IO) {
            runCatching {
                val payload = JSONObject().put("uris", JSONArray().put(uri))
                val req = Request.Builder()
                    .url("${session.serverUrl}/api/v4/file/url")
                    .header("Authorization", "Bearer ${session.token}")
                    .post(payload.toString().toRequestBody(jsonType))
                    .build()
                client.newCall(req).execute().use { resp ->
                    val text = resp.body?.string().orEmpty()
                    if (!resp.isSuccessful) error("HTTP ${resp.code}")
                    val obj = JSONObject(text)
                    val urls = obj.getJSONObject("data").getJSONArray("urls")
                    urls.getJSONObject(0).getString("url")
                }
            }
        }
}
