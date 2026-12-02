package com.tensorvault.app

import android.util.Base64
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

object CloudSyncHelper {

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
            "Format file cloud tidak valid atau rusak"
        }
        val salt = blob.copyOfRange(7, 23)
        val iv = blob.copyOfRange(23, 35)
        val ciphertext = blob.copyOfRange(35, blob.size)
        val key = deriveKey(password, salt)

        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, iv))
        return cipher.doFinal(ciphertext)
    }

    fun uploadWebDav(
        fileUrl: String,
        username: String,
        appPassword: String,
        encPassword: String,
        plainData: ByteArray
    ): Result<Unit> {
        return try {
            val payload = encryptBytes(plainData, encPassword)
            val auth = Base64.encodeToString("$username:$appPassword".toByteArray(Charsets.UTF_8), Base64.NO_WRAP)
            val conn = (URL(fileUrl).openConnection() as HttpURLConnection).apply {
                requestMethod = "PUT"
                doOutput = true
                connectTimeout = 20_000
                readTimeout = 60_000
                setRequestProperty("Authorization", "Basic $auth")
                setRequestProperty("Content-Type", "application/octet-stream")
                setFixedLengthStreamingMode(payload.size)
            }
            conn.outputStream.use { it.write(payload) }
            val code = conn.responseCode
            conn.disconnect()
            if (code in 200..299) Result.success(Unit)
            else Result.failure(Exception("Server membalas HTTP $code"))
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    fun downloadWebDav(
        fileUrl: String,
        username: String,
        appPassword: String,
        encPassword: String
    ): Result<ByteArray> {
        return try {
            val auth = Base64.encodeToString("$username:$appPassword".toByteArray(Charsets.UTF_8), Base64.NO_WRAP)
            val conn = (URL(fileUrl).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 20_000
                readTimeout = 60_000
                setRequestProperty("Authorization", "Basic $auth")
            }
            val code = conn.responseCode
            if (code !in 200..299) {
                conn.disconnect()
                return Result.failure(Exception("Server membalas HTTP $code"))
            }
            val raw = conn.inputStream.use { it.readBytes() }
            conn.disconnect()
            Result.success(decryptBytes(raw, encPassword))
        } catch (e: Exception) {
            Result.failure(e)
        }
    }
}
