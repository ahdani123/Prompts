package com.tensorvault.app

import okhttp3.Credentials
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.xmlpull.v1.XmlPullParser
import org.xmlpull.v1.XmlPullParserFactory
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.StringReader
import java.net.URI
import java.net.URL
import java.net.URLDecoder
import java.net.URLEncoder
import java.security.SecureRandom
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

data class DavEntry(val name: String, val isDir: Boolean)

object CloudSyncHelper {

    private val client = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(120, TimeUnit.SECONDS)
        .writeTimeout(120, TimeUnit.SECONDS)
        .build()

    private val EMPTY_BODY = ByteArray(0).toRequestBody(null)
    private val XML_TYPE = "application/xml; charset=utf-8".toMediaType()
    private val BIN_TYPE = "application/octet-stream".toMediaType()

    private val knownDirs = ConcurrentHashMap.newKeySet<String>()

    private const val PROPFIND_BODY = """<?xml version="1.0" encoding="utf-8"?>
<D:propfind xmlns:D="DAV:"><D:prop><D:resourcetype/></D:prop></D:propfind>"""

    private fun deriveKey(password: String, salt: ByteArray): SecretKeySpec {
        val factory = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
        val spec = PBEKeySpec(password.toCharArray(), salt, 65536, 256)
        return SecretKeySpec(factory.generateSecret(spec).encoded, "AES")
    }

    fun encryptBytes(plain: ByteArray, password: String): ByteArray {
        val rng = SecureRandom()
        val salt = ByteArray(16).also { rng.nextBytes(it) }
        val iv = ByteArray(12).also { rng.nextBytes(it) }
        val key = deriveKey(password, salt)

        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key, GCMParameterSpec(128, iv))
        val encrypted = cipher.doFinal(plain)

        return ByteArrayOutputStream().apply {
            write("TVAULT1".toByteArray(Charsets.US_ASCII))
            write(salt)
            write(iv)
            write(encrypted)
        }.toByteArray()
    }

    fun decryptBytes(blob: ByteArray, password: String): ByteArray {
        require(blob.size > 35 && String(blob, 0, 7, Charsets.US_ASCII) == "TVAULT1") {
            "Format file cloud tidak valid atau password salah"
        }
        val salt = blob.copyOfRange(7, 23)
        val iv = blob.copyOfRange(23, 35)
        val ciphertext = blob.copyOfRange(35, blob.size)
        val key = deriveKey(password, salt)

        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, iv))
        return cipher.doFinal(ciphertext)
    }

    private fun isEncryptedPayload(bytes: ByteArray): Boolean {
        return bytes.size > 35 && String(bytes, 0, 7, Charsets.US_ASCII) == "TVAULT1"
    }

    fun buildDavUrl(baseUrl: String, relPath: String, isDir: Boolean = false): String {
        val cleanBase = baseUrl.trimEnd('/')
        val cleanRel = relPath.trim('/')
        if (cleanRel.isEmpty()) return if (isDir) "$cleanBase/" else cleanBase
        val encoded = cleanRel.split('/').filter { it.isNotEmpty() }.joinToString("/") { seg ->
            URLEncoder.encode(seg, "UTF-8").replace("+", "%20")
        }
        return if (isDir) "$cleanBase/$encoded/" else "$cleanBase/$encoded"
    }

    private fun cacheFileFor(cacheDir: File, relPath: String): File {
        val clean = relPath.trimStart('/')
        return File(File(cacheDir, "cloud_vfs"), clean)
    }

    fun clearCache(cacheDir: File): Int {
        knownDirs.clear()
        val dir = File(cacheDir, "cloud_vfs")
        if (!dir.exists()) return 0
        var count = 0
        dir.walkBottomUp().forEach { f ->
            if (f.isFile) count++
            f.delete()
        }
        return count
    }

    fun getCacheSizeBytes(cacheDir: File): Long {
        val dir = File(cacheDir, "cloud_vfs")
        if (!dir.exists()) return 0L
        return dir.walkTopDown().filter { it.isFile }.sumOf { it.length() }
    }

    fun davConnectAndVerify(baseUrl: String, user: String, pass: String): Result<Unit> {
        knownDirs.clear()
        val auth = Credentials.basic(user, pass)
        val rootUrl = buildDavUrl(baseUrl, "", true)
        return try {
            val mkReq = Request.Builder()
                .url(rootUrl)
                .method("MKCOL", EMPTY_BODY)
                .header("Authorization", auth)
                .build()
            client.newCall(mkReq).execute().use { res ->
                if (res.code in listOf(200, 201, 204, 301, 302, 405)) {
                    knownDirs.add("")
                    return Result.success(Unit)
                }
                if (res.code == 401 || res.code == 403) {
                    return Result.failure(Exception("HTTP ${res.code} — Email atau App Password WebDAV salah"))
                }
            }
            val pfReq = Request.Builder()
                .url(rootUrl)
                .method("PROPFIND", PROPFIND_BODY.toRequestBody(XML_TYPE))
                .header("Authorization", auth)
                .header("Depth", "0")
                .build()
            client.newCall(pfReq).execute().use { res ->
                if (res.code in listOf(200, 207)) {
                    knownDirs.add("")
                    Result.success(Unit)
                } else {
                    Result.failure(Exception("HTTP ${res.code} — Pastikan URL WebDAV benar"))
                }
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    fun davMkcol(baseUrl: String, relDir: String, user: String, pass: String): Boolean {
        val cleanDir = relDir.trim('/')
        if (cleanDir.isNotEmpty() && knownDirs.contains(cleanDir)) return true

        val auth = Credentials.basic(user, pass)
        if (!knownDirs.contains("")) {
            if (mkcolSingle(buildDavUrl(baseUrl, "", true), auth)) knownDirs.add("")
        }
        val segs = cleanDir.split('/').filter { it.isNotEmpty() }
        var curRel = ""
        for (s in segs) {
            curRel = if (curRel.isEmpty()) s else "$curRel/$s"
            if (!knownDirs.contains(curRel)) {
                if (mkcolSingle(buildDavUrl(baseUrl, curRel, true), auth)) {
                    knownDirs.add(curRel)
                } else {
                    return false
                }
            }
        }
        return true
    }

    private fun mkcolSingle(url: String, auth: String): Boolean {
        return try {
            val req = Request.Builder()
                .url(url)
                .method("MKCOL", EMPTY_BODY)
                .header("Authorization", auth)
                .build()
            client.newCall(req).execute().use { res ->
                res.code in listOf(200, 201, 204, 301, 302, 405)
            }
        } catch (_: Exception) {
            false
        }
    }

    fun davExists(
        baseUrl: String,
        relPath: String,
        expectDir: Boolean,
        user: String,
        pass: String,
        cacheDir: File
    ): Boolean {
        val clean = relPath.trim('/')
        if (expectDir) {
            if (clean.isEmpty() || knownDirs.contains(clean)) return true
            val cfDir = cacheFileFor(cacheDir, clean)
            if (cfDir.exists() && cfDir.isDirectory) {
                knownDirs.add(clean)
                return true
            }
        } else {
            val cf = cacheFileFor(cacheDir, clean)
            if (cf.exists() && cf.length() > 0) return true
        }

        val auth = Credentials.basic(user, pass)
        val url = buildDavUrl(baseUrl, clean, expectDir)
        return try {
            val req = Request.Builder()
                .url(url)
                .method("PROPFIND", PROPFIND_BODY.toRequestBody(XML_TYPE))
                .header("Authorization", auth)
                .header("Depth", "0")
                .build()
            client.newCall(req).execute().use { res ->
                val ok = res.code in listOf(200, 207)
                if (ok && expectDir) knownDirs.add(clean)
                ok
            }
        } catch (_: Exception) {
            false
        }
    }

    fun davPut(
        baseUrl: String,
        relPath: String,
        plainBytes: ByteArray,
        user: String,
        pass: String,
        encPass: String,
        cacheDir: File
    ): Boolean {
        val parentRel = relPath.trim('/').substringBeforeLast('/', "")
        davMkcol(baseUrl, parentRel, user, pass)

        val payload = if (encPass.isNotBlank()) encryptBytes(plainBytes, encPass) else plainBytes
        val auth = Credentials.basic(user, pass)
        val url = buildDavUrl(baseUrl, relPath, false)
        return try {
            val req = Request.Builder()
                .url(url)
                .put(payload.toRequestBody(BIN_TYPE))
                .header("Authorization", auth)
                .build()
            client.newCall(req).execute().use { res ->
                val ok = res.isSuccessful
                if (ok) {
                    val cf = cacheFileFor(cacheDir, relPath)
                    cf.parentFile?.mkdirs()
                    cf.writeBytes(plainBytes)
                }
                ok
            }
        } catch (_: Exception) {
            false
        }
    }

    fun davGet(
        baseUrl: String,
        relPath: String,
        user: String,
        pass: String,
        encPass: String,
        cacheDir: File,
        forceNetwork: Boolean = false
    ): ByteArray? {
        val cf = cacheFileFor(cacheDir, relPath)
        if (!forceNetwork && cf.exists() && cf.length() > 0) {
            return cf.readBytes()
        }

        val auth = Credentials.basic(user, pass)
        val url = buildDavUrl(baseUrl, relPath, false)
        return try {
            val req = Request.Builder()
                .url(url)
                .get()
                .header("Authorization", auth)
                .build()
            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) {
                    if (forceNetwork && cf.exists()) return cf.readBytes()
                    return null
                }
                val raw = res.body?.bytes() ?: return null
                val plain = if (isEncryptedPayload(raw)) {
                    if (encPass.isBlank()) return null
                    decryptBytes(raw, encPass)
                } else raw

                cf.parentFile?.mkdirs()
                cf.writeBytes(plain)
                plain
            }
        } catch (_: Exception) {
            if (cf.exists()) cf.readBytes() else null
        }
    }

    fun davDelete(
        baseUrl: String,
        relPath: String,
        user: String,
        pass: String,
        cacheDir: File
    ) {
        cacheFileFor(cacheDir, relPath).delete()
        val auth = Credentials.basic(user, pass)
        val url = buildDavUrl(baseUrl, relPath, false)
        try {
            val req = Request.Builder()
                .url(url)
                .delete()
                .header("Authorization", auth)
                .build()
            client.newCall(req).execute().close()
        } catch (_: Exception) {}
    }

    fun davListDir(baseUrl: String, relDir: String, user: String, pass: String): List<DavEntry> {
        val auth = Credentials.basic(user, pass)
        val dirUrl = buildDavUrl(baseUrl, relDir, true)
        return try {
            val req = Request.Builder()
                .url(dirUrl)
                .method("PROPFIND", PROPFIND_BODY.toRequestBody(XML_TYPE))
                .header("Authorization", auth)
                .header("Depth", "1")
                .build()
            val xml = client.newCall(req).execute().use { res ->
                if (res.code !in listOf(200, 207)) return emptyList()
                res.body?.string() ?: return emptyList()
            }
            parsePropfind(xml, dirUrl)
        } catch (_: Exception) {
            emptyList()
        }
    }

    private fun parsePropfind(xml: String, requestedDirUrl: String): List<DavEntry> {
        val out = mutableListOf<DavEntry>()
        val targetPath = URLDecoder.decode(URL(requestedDirUrl).path, "UTF-8").trimEnd('/')

        val factory = XmlPullParserFactory.newInstance().apply { isNamespaceAware = true }
        val parser = factory.newPullParser().apply { setInput(StringReader(xml)) }

        var href = ""
        var isCollection = false
        var inHref = false
        var inResType = false

        var event = parser.eventType
        while (event != XmlPullParser.END_DOCUMENT) {
            when (event) {
                XmlPullParser.START_TAG -> {
                    when (parser.name.lowercase()) {
                        "response" -> { href = ""; isCollection = false }
                        "href" -> inHref = true
                        "resourcetype" -> inResType = true
                        "collection" -> if (inResType) isCollection = true
                    }
                }
                XmlPullParser.TEXT -> if (inHref) href += parser.text
                XmlPullParser.END_TAG -> {
                    when (parser.name.lowercase()) {
                        "href" -> inHref = false
                        "resourcetype" -> inResType = false
                        "response" -> {
                            val rawPath = if (href.startsWith("http", true)) URI(href).rawPath else href
                            val decoded = URLDecoder.decode(rawPath, "UTF-8").trimEnd('/')
                            if (decoded.isNotEmpty() && decoded != targetPath) {
                                val name = decoded.substringAfterLast('/')
                                if (name.isNotBlank() && name != ".nomedia") {
                                    out.add(DavEntry(name, isCollection))
                                }
                            }
                        }
                    }
                }
            }
            event = parser.next()
        }
        return out
    }

    fun uploadBackupFile(
        backupUrl: String,
        username: String,
        appPassword: String,
        encPassword: String,
        plainData: ByteArray
    ): Result<Unit> {
        return try {
            val payload = encryptBytes(plainData, encPassword)
            val auth = Credentials.basic(username, appPassword)
            val req = Request.Builder()
                .url(backupUrl)
                .put(payload.toRequestBody(BIN_TYPE))
                .header("Authorization", auth)
                .build()
            client.newCall(req).execute().use { res ->
                if (res.isSuccessful) Result.success(Unit)
                else Result.failure(Exception("Server membalas HTTP ${res.code}"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    fun downloadBackupFile(
        backupUrl: String,
        username: String,
        appPassword: String,
        encPassword: String
    ): Result<ByteArray> {
        return try {
            val auth = Credentials.basic(username, appPassword)
            val req = Request.Builder()
                .url(backupUrl)
                .get()
                .header("Authorization", auth)
                .build()
            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) return Result.failure(Exception("Server membalas HTTP ${res.code}"))
                val raw = res.body?.bytes() ?: return Result.failure(Exception("File kosong"))
                Result.success(decryptBytes(raw, encPassword))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }
}
