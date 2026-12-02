package com.tensorvault.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.OpenableColumns
import android.provider.Settings
import android.text.InputType
import android.util.Base64
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.webkit.*
import android.widget.*
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.content.IntentCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Collections
import java.util.Locale
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

class MainActivity : AppCompatActivity() {

    companion object {
        const val CLOUD_ROOT = "webdav://cloud"
    }

    private lateinit var rootLayout: FrameLayout
    private lateinit var webView: WebView
    private lateinit var splashOverlay: LinearLayout
    private lateinit var lockOverlay: LinearLayout
    private lateinit var vaultFab: TextView

    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private val sharedUris = Collections.synchronizedList(mutableListOf<Uri>())
    private val localSharedFiles = Collections.synchronizedList(mutableListOf<File>())

    private data class WriteTarget(
        val isCloud: Boolean,
        val relPath: String,
        val localOut: FileOutputStream? = null,
        val cloudOut: ByteArrayOutputStream? = null
    )

    private val writeSessions = ConcurrentHashMap<String, WriteTarget>()
    private val cloudUploadSessions = ConcurrentHashMap<String, ByteArrayOutputStream>()
    @Volatile
    private var pendingCloudRestoreBytes: ByteArray? = null

    private var pageReady = false
    private var splashDone = false
    private var isUnlocked = false
    private var suppressAutoLock = false
    private var backgroundedAt = 0L

    private val prefs by lazy { getSharedPreferences("vault_security", Context.MODE_PRIVATE) }

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        suppressAutoLock = false
        val cb = filePathCallback
        filePathCallback = null
        if (cb == null) return@registerForActivityResult

        if (result.resultCode != RESULT_OK || result.data == null) {
            cb.onReceiveValue(null)
            return@registerForActivityResult
        }
        val data = result.data!!
        val uris = mutableListOf<Uri>()
        data.clipData?.let { clip ->
            for (i in 0 until clip.itemCount) clip.getItemAt(i).uri?.let { uris.add(it) }
        }
        if (uris.isEmpty()) data.data?.let { uris.add(it) }
        cb.onReceiveValue(if (uris.isEmpty()) null else uris.toTypedArray())
    }

    private val legacyPermLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        suppressAutoLock = false
        if (grants.values.all { it }) openHiddenStorageBrowser(getDefaultRootDir(), pickFolderMode = false)
        else Toast.makeText(this, "Izin storage ditolak", Toast.LENGTH_SHORT).show()
    }

    private val allFilesLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) {
        suppressAutoLock = false
        if (hasAllFilesAccess()) {
            openHiddenStorageBrowser(getDefaultRootDir(), pickFolderMode = false)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.parseColor("#0A0D16")
        updateSecureWindowFlag()
        handleShareIntent(intent)

        rootLayout = FrameLayout(this).apply { setBackgroundColor(Color.parseColor("#0A0D16")) }

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#0A0D16"))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.databaseEnabled = true
            settings.allowFileAccess = false
            settings.useWideViewPort = true
            settings.loadWithOverviewMode = true

            addJavascriptInterface(AndroidBridge(), "AndroidBridge")

            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    val url = request.url.toString()

                    if (url.startsWith("https://appassets.androidplatform.net/__vault_file__")) {
                        val root = request.url.getQueryParameter("root") ?: return null
                        val rel = request.url.getQueryParameter("rel") ?: return null
                        val mime = guessMime(rel)

                        if (root == CLOUD_ROOT) {
                            val bytes = CloudSyncHelper.davGet(
                                baseUrl = cloudBaseUrl(),
                                relPath = rel,
                                user = cloudUser(),
                                pass = cloudPass(),
                                encPass = cloudEnc(),
                                cacheDir = cacheDir,
                                forceNetwork = (rel == "vault.json")
                            ) ?: return WebResourceResponse(
                                "text/plain", "UTF-8", 404, "Not Found",
                                mapOf("Access-Control-Allow-Origin" to "*"),
                                ByteArrayInputStream(ByteArray(0))
                            )
                            return WebResourceResponse(
                                mime, "UTF-8", 200, "OK",
                                mapOf("Access-Control-Allow-Origin" to "*"),
                                ByteArrayInputStream(bytes)
                            )
                        }

                        val target = resolveSafeChild(File(root), rel) ?: return null
                        if (!target.exists() || !target.isFile) return null
                        return WebResourceResponse(
                            mime, "UTF-8", 200, "OK",
                            mapOf("Access-Control-Allow-Origin" to "*"),
                            FileInputStream(target)
                        )
                    }

                    if (url.startsWith("https://appassets.androidplatform.net/__cloud_restore__")) {
                        val bytes = pendingCloudRestoreBytes ?: return null
                        pendingCloudRestoreBytes = null
                        return WebResourceResponse(
                            "application/json", "UTF-8", 200, "OK",
                            mapOf("Access-Control-Allow-Origin" to "*"),
                            ByteArrayInputStream(bytes)
                        )
                    }

                    return assetLoader.shouldInterceptRequest(request.url)
                }

                override fun onPageFinished(view: WebView, url: String) {
                    pageReady = true
                    injectAndroidShims()
                    flushSharedToWeb()
                    tryFinishSplash()
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(
                    webView: WebView,
                    filePathCallback: ValueCallback<Array<Uri>>,
                    fileChooserParams: FileChooserParams
                ): Boolean {
                    this@MainActivity.filePathCallback?.onReceiveValue(null)
                    this@MainActivity.filePathCallback = filePathCallback

                    val accept = fileChooserParams.acceptTypes.joinToString(",")
                    val isMultiple = fileChooserParams.mode == FileChooserParams.MODE_OPEN_MULTIPLE

                    val pickIntent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        if (accept.contains("json", ignoreCase = true)) {
                            type = "*/*"
                            putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("application/json", "text/plain", "*/*"))
                        } else {
                            type = "image/*"
                            putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("image/png", "image/jpeg", "image/webp", "image/*"))
                        }
                        if (isMultiple) putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                    }
                    return try {
                        suppressAutoLock = true
                        fileChooserLauncher.launch(pickIntent)
                        true
                    } catch (e: Exception) {
                        suppressAutoLock = false
                        this@MainActivity.filePathCallback = null
                        false
                    }
                }
            }
        }
        rootLayout.addView(webView, FrameLayout.LayoutParams(-1, -1))

        vaultFab = TextView(this).apply {
            text = "🔐"
            textSize = 18f
            gravity = Gravity.CENTER
            setPadding(dp(12), dp(9), dp(12), dp(9))
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Color.parseColor("#CC192132"))
                setStroke(dp(1), Color.parseColor("#3DDC97"))
            }
            visibility = View.GONE
            setOnClickListener { showVaultToolsDialog() }
        }
        rootLayout.addView(vaultFab, FrameLayout.LayoutParams(-2, -2).apply {
            gravity = Gravity.BOTTOM or Gravity.END
            setMargins(0, 0, dp(16), dp(18))
        })

        lockOverlay = buildLockView().apply { visibility = View.GONE }
        rootLayout.addView(lockOverlay, FrameLayout.LayoutParams(-1, -1))

        splashOverlay = buildSplashView()
        rootLayout.addView(splashOverlay, FrameLayout.LayoutParams(-1, -1))

        setContentView(rootLayout)
        webView.loadUrl("https://appassets.androidplatform.net/assets/index.html")

        splashOverlay.postDelayed({
            splashDone = true
            tryFinishSplash()
        }, 900)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (lockOverlay.visibility == View.VISIBLE) {
                    finish()
                    return
                }
                webView.evaluateJavascript(
                    """
                    (function(){
                      var fp = document.getElementById('favPage');
                      if (fp && fp.classList.contains('open')) { closeFavPage(); return '1'; }
                      var m = document.getElementById('modal');
                      if (m && m.classList.contains('open')) { closeModal(); return '1'; }
                      var am = document.getElementById('aiModal');
                      if (am && am.classList.contains('open')) { am.classList.remove('open'); return '1'; }
                      var bm = document.getElementById('blockedModal');
                      if (bm && bm.classList.contains('open')) { bm.classList.remove('open'); return '1'; }
                      var sm = document.getElementById('sugModal');
                      if (sm && sm.classList.contains('open')) { sm.classList.remove('open'); return '1'; }
                      return '0';
                    })();
                    """.trimIndent()
                ) { handled ->
                    if (handled != "\"1\"") {
                        if (webView.canGoBack()) webView.goBack() else finish()
                    }
                }
            }
        })
    }

    override fun onStop() {
        super.onStop()
        if (!suppressAutoLock && hasPassword()) backgroundedAt = System.currentTimeMillis()
    }

    override fun onStart() {
        super.onStart()
        if (hasPassword() && backgroundedAt > 0 && System.currentTimeMillis() - backgroundedAt > 30_000L) {
            backgroundedAt = 0L
            lockNow()
        }
    }

    private fun cloudBaseUrl(): String =
        (prefs.getString("cloud_url", "https://app.koofr.net/dav/Koofr/PromptVault") ?: "")
            .trimEnd('/')
            .removeSuffix(".tvault")

    private fun cloudUser(): String = prefs.getString("cloud_user", "") ?: ""
    private fun cloudPass(): String = prefs.getString("cloud_pass", "") ?: ""
    private fun cloudEnc(): String = prefs.getString("cloud_enc", "") ?: ""
    private fun isCloudConfigured(): Boolean =
        cloudBaseUrl().isNotBlank() && cloudUser().isNotBlank() && cloudPass().isNotBlank()

    private fun buildSplashView(): LinearLayout {
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.parseColor("#0A0D16"))
            setPadding(dp(32), dp(32), dp(32), dp(32))

            addView(ImageView(context).apply { setImageResource(R.drawable.ic_launcher_fg) }, LinearLayout.LayoutParams(dp(110), dp(110)))
            addView(TextView(context).apply {
                text = "Prompt Vault"
                textSize = 26f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.parseColor("#E9EEFC"))
                gravity = Gravity.CENTER
            }, LinearLayout.LayoutParams(-2, -2).apply { topMargin = dp(10) })
            addView(TextView(context).apply {
                text = "Cloud & Hidden Storage"
                textSize = 13f
                setTextColor(Color.parseColor("#3DDC97"))
                gravity = Gravity.CENTER
            }, LinearLayout.LayoutParams(-2, -2).apply { topMargin = dp(4) })
            addView(ProgressBar(context).apply { isIndeterminate = true }, LinearLayout.LayoutParams(dp(32), dp(32)).apply { topMargin = dp(26) })
        }
    }

    private fun tryFinishSplash() {
        if (!pageReady || !splashDone || splashOverlay.visibility != View.VISIBLE) return
        if (hasPassword() && !isUnlocked) {
            refreshLockViewUI()
            lockOverlay.visibility = View.VISIBLE
            vaultFab.visibility = View.GONE
        } else if (!hasPassword() && !prefs.getBoolean("lock_prompted", false)) {
            refreshLockViewUI()
            lockOverlay.visibility = View.VISIBLE
            vaultFab.visibility = View.GONE
        } else {
            isUnlocked = true
            vaultFab.visibility = View.VISIBLE
        }
        splashOverlay.animate().alpha(0f).setDuration(260).withEndAction {
            splashOverlay.visibility = View.GONE
        }.start()
    }

    private lateinit var lockTitleTv: TextView
    private lateinit var lockSubTv: TextView
    private lateinit var passInput1: EditText
    private lateinit var passInput2: EditText
    private lateinit var lockMainBtn: Button
    private lateinit var lockSkipBtn: Button

    private fun hasPassword(): Boolean = !prefs.getString("pass_hash", null).isNullOrBlank()

    private fun hashPassword(password: String, salt: String): String {
        val md = MessageDigest.getInstance("SHA-256")
        return md.digest("$salt::$password".toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }
    }

    private fun savePassword(password: String) {
        val salt = Base64.encodeToString(ByteArray(16).also { SecureRandom().nextBytes(it) }, Base64.NO_WRAP)
        prefs.edit()
            .putString("pass_salt", salt)
            .putString("pass_hash", hashPassword(password, salt))
            .putBoolean("lock_prompted", true)
            .apply()
        updateSecureWindowFlag()
    }

    private fun verifyPassword(input: String): Boolean {
        val salt = prefs.getString("pass_salt", "") ?: ""
        val savedHash = prefs.getString("pass_hash", "") ?: ""
        return savedHash.isBlank() || hashPassword(input, salt) == savedHash
    }

    private fun updateSecureWindowFlag() {
        if (hasPassword()) window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        else window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
    }

    private fun lockNow() {
        isUnlocked = false
        refreshLockViewUI()
        lockOverlay.visibility = View.VISIBLE
        vaultFab.visibility = View.GONE
    }

    private fun buildLockView(): LinearLayout {
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.parseColor("#0A0D16"))
            setPadding(dp(28), dp(28), dp(28), dp(28))
            isClickable = true
            isFocusable = true

            val card = LinearLayout(context).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(dp(22), dp(24), dp(22), dp(22))
                background = GradientDrawable().apply {
                    cornerRadius = dp(18).toFloat()
                    setColor(Color.parseColor("#121824"))
                    setStroke(dp(1), Color.parseColor("#232E46"))
                }
            }

            lockTitleTv = TextView(context).apply {
                textSize = 20f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.WHITE)
                gravity = Gravity.CENTER
            }
            lockSubTv = TextView(context).apply {
                textSize = 13f
                setTextColor(Color.parseColor("#8B97B5"))
                gravity = Gravity.CENTER
            }
            val inputBg = {
                GradientDrawable().apply {
                    cornerRadius = dp(10).toFloat()
                    setColor(Color.parseColor("#0B0F18"))
                    setStroke(dp(1), Color.parseColor("#232E46"))
                }
            }
            passInput1 = EditText(context).apply {
                hint = "Masukkan password"
                setHintTextColor(Color.parseColor("#5B6480"))
                setTextColor(Color.WHITE)
                inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
                setPadding(dp(14), dp(12), dp(14), dp(12))
                background = inputBg()
            }
            passInput2 = EditText(context).apply {
                hint = "Ulangi password"
                setHintTextColor(Color.parseColor("#5B6480"))
                setTextColor(Color.WHITE)
                inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
                setPadding(dp(14), dp(12), dp(14), dp(12))
                background = inputBg()
            }
            lockMainBtn = Button(context).apply {
                setTextColor(Color.WHITE)
                background = GradientDrawable().apply {
                    cornerRadius = dp(10).toFloat()
                    setColor(Color.parseColor("#5A6EF5"))
                }
            }
            lockSkipBtn = Button(context).apply {
                text = "Lewati (pakai tanpa password)"
                setTextColor(Color.parseColor("#8B97B5"))
                setBackgroundColor(Color.TRANSPARENT)
            }

            card.addView(lockTitleTv)
            card.addView(lockSubTv, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(6) })
            card.addView(passInput1, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(18) })
            card.addView(passInput2, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(10) })
            card.addView(lockMainBtn, LinearLayout.LayoutParams(-1, dp(46)).apply { topMargin = dp(16) })
            card.addView(lockSkipBtn, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(6) })
            addView(card, LinearLayout.LayoutParams(-1, -2))
        }
    }

    private fun refreshLockViewUI() {
        passInput1.text.clear()
        passInput2.text.clear()
        if (hasPassword()) {
            lockTitleTv.text = "🔒 Vault Terkunci"
            lockSubTv.text = "Masukkan password untuk membuka Prompt Vault"
            passInput2.visibility = View.GONE
            lockSkipBtn.visibility = View.GONE
            lockMainBtn.text = "Buka Vault"
            lockMainBtn.setOnClickListener {
                if (verifyPassword(passInput1.text.toString())) {
                    isUnlocked = true
                    lockOverlay.visibility = View.GONE
                    vaultFab.visibility = View.VISIBLE
                    flushSharedToWeb()
                } else {
                    Toast.makeText(this, "Password salah!", Toast.LENGTH_SHORT).show()
                    passInput1.text.clear()
                }
            }
        } else {
            lockTitleTv.text = "🛡 Buat Password Vault"
            lockSubTv.text = "Lindungi koleksi prompt & gambar kamu"
            passInput2.visibility = View.VISIBLE
            lockSkipBtn.visibility = View.VISIBLE
            lockMainBtn.text = "Simpan & Kunci"
            lockMainBtn.setOnClickListener {
                val p1 = passInput1.text.toString()
                val p2 = passInput2.text.toString()
                if (p1.length < 4) { Toast.makeText(this, "Minimal 4 karakter", Toast.LENGTH_SHORT).show(); return@setOnClickListener }
                if (p1 != p2) { Toast.makeText(this, "Password tidak cocok", Toast.LENGTH_SHORT).show(); return@setOnClickListener }
                savePassword(p1)
                isUnlocked = true
                lockOverlay.visibility = View.GONE
                vaultFab.visibility = View.VISIBLE
                Toast.makeText(this, "Password aktif!", Toast.LENGTH_SHORT).show()
            }
            lockSkipBtn.setOnClickListener {
                prefs.edit().putBoolean("lock_prompted", true).apply()
                isUnlocked = true
                lockOverlay.visibility = View.GONE
                vaultFab.visibility = View.VISIBLE
            }
        }
    }

    private fun showVaultToolsDialog() {
        val cacheMb = String.format(Locale.US, "%.1f MB", CloudSyncHelper.getCacheSizeBytes(cacheDir) / (1024.0 * 1024.0))
        val items = mutableListOf(
            "☁ Hubungkan Cloud Storage (Koofr WebDAV)",
            "☁ Upload Gambar Lokal ke Cloud (Migrasi)",
            "🧹 Bersihkan Cache Cloud ($cacheMb)",
            "📂 Jelajahi Storage Tersembunyi (Impor PNG dari .folder)",
            "☁ Upload Backup 1-File (.tvault) ke Cloud",
            "☁ Restore Backup 1-File (.tvault) dari Cloud",
            "⚙ Pengaturan Cloud (Koofr / WebDAV)",
            if (hasPassword()) "🔑 Ubah Password" else "🛡 Buat Password Vault"
        )
        if (hasPassword()) {
            items.add("🔒 Kunci Aplikasi Sekarang")
            items.add("🔓 Hapus Password")
        }
        if (!hasAllFilesAccess()) {
            items.add("⚡ Aktifkan All Files Access (untuk folder .hidden lokal)")
        }

        AlertDialog.Builder(this)
            .setTitle("🔐 Vault, Cloud Storage & Keamanan")
            .setItems(items.toTypedArray()) { _, which ->
                val c = items[which]
                when {
                    c.startsWith("☁ Hubungkan") -> connectCloudAsPrimaryStorage(fromPicker = false)
                    c.startsWith("☁ Upload Gambar") -> {
                        if (!isCloudConfigured()) {
                            showCloudSettingsDialog()
                        } else {
                            Toast.makeText(this, "Memeriksa & mengupload gambar lokal ke Cloud…", Toast.LENGTH_SHORT).show()
                            webView.evaluateJavascript("window._migrateToAndroidCloud && window._migrateToAndroidCloud();", null)
                        }
                    }
                    c.startsWith("🧹") -> {
                        val n = CloudSyncHelper.clearCache(cacheDir)
                        Toast.makeText(this, "Cache dihapus ($n file). Memori HP lega, file tetap aman di Cloud!", Toast.LENGTH_LONG).show()
                    }
                    c.startsWith("📂") -> ensureAllFilesThenBrowse(pickFolderMode = false)
                    c.startsWith("☁ Upload Backup") -> triggerCloudUpload()
                    c.startsWith("☁ Restore") -> triggerCloudRestore()
                    c.startsWith("⚙") -> showCloudSettingsDialog()
                    c.startsWith("🔑") || c.startsWith("🛡") -> showChangePasswordDialog()
                    c.startsWith("🔒") -> lockNow()
                    c.startsWith("🔓") -> {
                        prefs.edit().remove("pass_hash").remove("pass_salt").apply()
                        updateSecureWindowFlag()
                        Toast.makeText(this, "Password dihapus", Toast.LENGTH_SHORT).show()
                    }
                    c.startsWith("⚡") -> requestAllFilesPermission()
                }
            }
            .setNegativeButton("Tutup", null)
            .show()
    }

    private fun connectCloudAsPrimaryStorage(fromPicker: Boolean) {
        if (!isCloudConfigured()) {
            if (fromPicker) {
                webView.evaluateJavascript("window._rejectAndroidDirPick && window._rejectAndroidDirPick('Lengkapi setting Cloud dulu');", null)
            }
            showCloudSettingsDialog {
                connectCloudAsPrimaryStorage(fromPicker = false)
            }
            return
        }
        Toast.makeText(this, "Menyambungkan ke Cloud Storage…", Toast.LENGTH_SHORT).show()
        Thread {
            val res = CloudSyncHelper.davConnectAndVerify(cloudBaseUrl(), cloudUser(), cloudPass())
            runOnUiThread {
                res.onSuccess {
                    prefs.edit().putString("connected_folder_path", CLOUD_ROOT).apply()
                    if (fromPicker) {
                        webView.evaluateJavascript(
                            "window._resolveAndroidDirPick && window._resolveAndroidDirPick('webdav://cloud', 'Koofr Cloud');",
                            null
                        )
                    } else {
                        webView.evaluateJavascript(
                            "window._connectAndroidCloudDirect && window._connectAndroidCloudDirect();",
                            null
                        )
                    }
                    Toast.makeText(this, "☁ Terhubung ke Cloud! Jika gambar lama belum tampil, pilih '☁ Upload Gambar Lokal ke Cloud' di menu 🔐.", Toast.LENGTH_LONG).show()
                }.onFailure { err ->
                    if (fromPicker) {
                        webView.evaluateJavascript("window._rejectAndroidDirPick && window._rejectAndroidDirPick('Gagal akses WebDAV');", null)
                    }
                    Toast.makeText(this, "Gagal WebDAV: ${err.message}", Toast.LENGTH_LONG).show()
                }
            }
        }.start()
    }

    private fun showChangePasswordDialog() {
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(10), dp(20), dp(6))
        }
        val oldEd = EditText(this).apply {
            hint = "Password lama"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
        }
        val newEd = EditText(this).apply {
            hint = "Password baru (min 4 karakter)"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
        }
        if (hasPassword()) box.addView(oldEd)
        box.addView(newEd)

        AlertDialog.Builder(this)
            .setTitle(if (hasPassword()) "Ubah Password" else "Buat Password")
            .setView(box)
            .setPositiveButton("Simpan") { _, _ ->
                if (hasPassword() && !verifyPassword(oldEd.text.toString())) {
                    Toast.makeText(this, "Password lama salah!", Toast.LENGTH_SHORT).show()
                    return@setPositiveButton
                }
                val np = newEd.text.toString()
                if (np.length < 4) { Toast.makeText(this, "Minimal 4 karakter", Toast.LENGTH_SHORT).show(); return@setPositiveButton }
                savePassword(np)
                Toast.makeText(this, "Password disimpan!", Toast.LENGTH_SHORT).show()
            }
            .setNegativeButton("Batal", null)
            .show()
    }

    private fun showCloudSettingsDialog(onSaved: (() -> Unit)? = null) {
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(10), dp(20), dp(6))
        }
        val urlEd = EditText(this).apply {
            hint = "URL Folder WebDAV (https://app.koofr.net/dav/Koofr/PromptVault)"
            setText(cloudBaseUrl())
        }
        val userEd = EditText(this).apply {
            hint = "Email / Username Koofr"
            setText(cloudUser())
        }
        val passEd = EditText(this).apply {
            hint = "App Password WebDAV"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            setText(cloudPass())
        }
        val encEd = EditText(this).apply {
            hint = "Password Enkripsi AES-256 (opsional, disarankan)"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            setText(cloudEnc())
        }
        box.addView(urlEd)
        box.addView(userEd)
        box.addView(passEd)
        box.addView(encEd)

        AlertDialog.Builder(this)
            .setTitle("☁ Pengaturan Cloud WebDAV")
            .setView(box)
            .setPositiveButton("Simpan") { _, _ ->
                prefs.edit()
                    .putString("cloud_url", urlEd.text.toString().trim().trimEnd('/'))
                    .putString("cloud_user", userEd.text.toString().trim())
                    .putString("cloud_pass", passEd.text.toString())
                    .putString("cloud_enc", encEd.text.toString())
                    .apply()
                Toast.makeText(this, "Pengaturan Cloud disimpan", Toast.LENGTH_SHORT).show()
                onSaved?.invoke()
            }
            .setNegativeButton("Batal", null)
            .show()
    }

    private fun triggerCloudUpload() {
        if (!isCloudConfigured() || cloudEnc().isBlank()) {
            showCloudSettingsDialog()
            Toast.makeText(this, "Isi URL, Email, App Password, dan Password Enkripsi dulu", Toast.LENGTH_LONG).show()
            return
        }
        Toast.makeText(this, "Mengenkripsi & mengupload backup 1-file ke Cloud…", Toast.LENGTH_SHORT).show()
        webView.evaluateJavascript("window._startAndroidCloudUpload && window._startAndroidCloudUpload();", null)
    }

    private fun triggerCloudRestore() {
        if (!isCloudConfigured() || cloudEnc().isBlank()) {
            showCloudSettingsDialog()
            Toast.makeText(this, "Isi pengaturan Cloud & Password Enkripsi dulu", Toast.LENGTH_LONG).show()
            return
        }
        Toast.makeText(this, "Mengunduh & mendekripsi backup dari Cloud…", Toast.LENGTH_SHORT).show()
        val backupUrl = "${cloudBaseUrl()}.tvault"
        Thread {
            val res = CloudSyncHelper.downloadBackupFile(backupUrl, cloudUser(), cloudPass(), cloudEnc())
            runOnUiThread {
                res.onSuccess { plainJsonBytes ->
                    pendingCloudRestoreBytes = plainJsonBytes
                    webView.evaluateJavascript("window._applyAndroidCloudRestore && window._applyAndroidCloudRestore();", null)
                }.onFailure { err ->
                    Toast.makeText(this, "Gagal restore Cloud: ${err.message}", Toast.LENGTH_LONG).show()
                }
            }
        }.start()
    }

    private fun getDefaultRootDir(): File = Environment.getExternalStorageDirectory()

    private fun getHiddenVaultDir(): File {
        val docs = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS)
        val hiddenDir = File(docs, ".TensorVault")
        if (!hiddenDir.exists()) hiddenDir.mkdirs()
        ensureNoMedia(hiddenDir)
        return hiddenDir
    }

    private fun ensureNoMedia(dir: File) {
        val nm = File(dir, ".nomedia")
        if (!nm.exists()) try { nm.createNewFile() } catch (_: Exception) {}
    }

    private fun hasAllFilesAccess(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) Environment.isExternalStorageManager()
        else ContextCompat.checkSelfPermission(this, Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED
    }

    private fun requestAllFilesPermission() {
        suppressAutoLock = true
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            try {
                allFilesLauncher.launch(Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION).apply {
                    data = Uri.parse("package:$packageName")
                })
            } catch (_: Exception) {
                allFilesLauncher.launch(Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION))
            }
        } else {
            val perms = if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.Q) {
                arrayOf(Manifest.permission.READ_EXTERNAL_STORAGE, Manifest.permission.WRITE_EXTERNAL_STORAGE)
            } else arrayOf(Manifest.permission.READ_EXTERNAL_STORAGE)
            legacyPermLauncher.launch(perms)
        }
    }

    private fun showMainFolderSourceChooser() {
        val options = arrayOf(
            "☁ Cloud Storage (Koofr WebDAV — Hemat Memori HP)",
            "🔐 Folder Tersembunyi Lokal (.TensorVault)",
            "📁 Pilih Folder Lokal / .hidden Lainnya"
        )
        AlertDialog.Builder(this)
            .setTitle("Pilih Lokasi Storage Vault")
            .setItems(options) { _, which ->
                when (which) {
                    0 -> connectCloudAsPrimaryStorage(fromPicker = true)
                    1 -> {
                        if (!hasAllFilesAccess()) {
                            ensureAllFilesThenBrowse(pickFolderMode = true)
                        } else {
                            val tv = getHiddenVaultDir()
                            prefs.edit().putString("connected_folder_path", tv.absolutePath).apply()
                            val qPath = JSONObject.quote(tv.absolutePath)
                            webView.evaluateJavascript("window._resolveAndroidDirPick && window._resolveAndroidDirPick($qPath, \".TensorVault\");", null)
                        }
                    }
                    2 -> ensureAllFilesThenBrowse(pickFolderMode = true)
                }
            }
            .setNegativeButton("Batal") { _, _ ->
                webView.evaluateJavascript("window._rejectAndroidDirPick && window._rejectAndroidDirPick('AbortError');", null)
            }
            .setOnCancelListener {
                webView.evaluateJavascript("window._rejectAndroidDirPick && window._rejectAndroidDirPick('AbortError');", null)
            }
            .show()
    }

    private fun ensureAllFilesThenBrowse(pickFolderMode: Boolean) {
        if (hasAllFilesAccess()) {
            openHiddenStorageBrowser(getDefaultRootDir(), pickFolderMode)
        } else {
            if (pickFolderMode) {
                webView.evaluateJavascript("window._rejectAndroidDirPick && window._rejectAndroidDirPick('Izin All Files belum aktif');", null)
            }
            AlertDialog.Builder(this)
                .setTitle("Izin Akses Storage Lokal")
                .setMessage("Aktifkan 'All files access' untuk membaca/menulis folder tersembunyi lokal (.folder).")
                .setPositiveButton("Buka Pengaturan") { _, _ -> requestAllFilesPermission() }
                .setNegativeButton("Batal", null)
                .show()
        }
    }

    private fun openHiddenStorageBrowser(dir: File, pickFolderMode: Boolean) {
        val entries = dir.listFiles()?.filter { f ->
            if (pickFolderMode) f.isDirectory
            else f.isDirectory || f.name.endsWith(".png", true) || f.name.endsWith(".jpg", true) || f.name.endsWith(".jpeg", true) || f.name.endsWith(".webp", true)
        }?.sortedWith(compareBy<File>({ !it.isDirectory }, { !it.name.startsWith(".") }, { it.name.lowercase() })) ?: emptyList()

        val labels = mutableListOf<String>()
        val actions = mutableListOf<() -> Unit>()

        if (pickFolderMode) {
            labels.add("✅ PILIH FOLDER INI (${dir.name.ifBlank { "Root" }})")
            actions.add {
                ensureNoMedia(dir)
                prefs.edit().putString("connected_folder_path", dir.absolutePath).apply()
                val qPath = JSONObject.quote(dir.absolutePath)
                val qName = JSONObject.quote(dir.name.ifBlank { "Vault" })
                webView.evaluateJavascript("window._resolveAndroidDirPick && window._resolveAndroidDirPick($qPath, $qName);", null)
            }
        }

        val parent = dir.parentFile
        if (parent != null && dir.absolutePath != getDefaultRootDir().absolutePath) {
            labels.add("⬆ .. (Kembali ke ${parent.name})")
            actions.add { openHiddenStorageBrowser(parent, pickFolderMode) }
        }

        if (!pickFolderMode) {
            val imagesHere = entries.filter { it.isFile }
            if (imagesHere.isNotEmpty()) {
                labels.add("✅ Impor SEMUA (${imagesHere.size} gambar) di folder ini")
                actions.add {
                    localSharedFiles.addAll(imagesHere)
                    flushSharedToWeb()
                    Toast.makeText(this, "Mengimpor ${imagesHere.size} gambar…", Toast.LENGTH_SHORT).show()
                }
            }
        }

        for (f in entries) {
            if (f.isDirectory) {
                val prefix = if (f.name.startsWith(".")) "👁‍🗨 [Hidden] " else "📁 "
                labels.add("$prefix${f.name}/")
                actions.add { openHiddenStorageBrowser(f, pickFolderMode) }
            } else {
                labels.add("🖼 ${f.name}")
                actions.add {
                    localSharedFiles.add(f)
                    flushSharedToWeb()
                    Toast.makeText(this, "Mengimpor ${f.name}…", Toast.LENGTH_SHORT).show()
                }
            }
        }

        AlertDialog.Builder(this)
            .setTitle((if (pickFolderMode) "Pilih Folder: " else "📂 ") + dir.absolutePath.removePrefix("/storage/emulated/0").ifBlank { "/" })
            .setItems(labels.toTypedArray()) { _, idx ->
                if (idx in actions.indices) actions[idx].invoke()
            }
            .setNegativeButton("Batal") { _, _ ->
                if (pickFolderMode) webView.evaluateJavascript("window._rejectAndroidDirPick && window._rejectAndroidDirPick('AbortError');", null)
            }
            .setOnCancelListener {
                if (pickFolderMode) webView.evaluateJavascript("window._rejectAndroidDirPick && window._rejectAndroidDirPick('AbortError');", null)
            }
            .show()
    }

    private fun resolveSafeChild(root: File, relPath: String): File? {
        val clean = relPath.trimStart('/')
        val f = if (clean.isEmpty()) root else File(root, clean)
        val rootCanon = root.canonicalPath
        val fCanon = f.canonicalPath
        return if (fCanon == rootCanon || fCanon.startsWith("$rootCanon${File.separator}")) f else null
    }

    private fun guessMime(name: String): String = when (name.substringAfterLast('.', "").lowercase()) {
        "png" -> "image/png"
        "webp" -> "image/webp"
        "gif" -> "image/gif"
        "json" -> "application/json"
        else -> "image/jpeg"
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleShareIntent(intent)
        if (pageReady && isUnlocked) flushSharedToWeb()
    }

    private fun handleShareIntent(intent: Intent?) {
        when (intent?.action) {
            Intent.ACTION_SEND -> IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java)?.let { sharedUris.add(it) }
            Intent.ACTION_SEND_MULTIPLE -> IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri::class.java)?.let { sharedUris.addAll(it) }
        }
    }

    private fun flushSharedToWeb() {
        if (!pageReady || (hasPassword() && !isUnlocked)) return
        if (sharedUris.isNotEmpty() || localSharedFiles.isNotEmpty()) {
            webView.evaluateJavascript("window._consumeAndroidShared && window._consumeAndroidShared();", null)
        }
    }

    private fun injectAndroidShims() {
        val savedPath = prefs.getString("connected_folder_path", "") ?: ""
        val js = """
            (function(){
              if (window._androidShimsInstalled) return;
              window._androidShimsInstalled = true;

              function makeFileHandle(rootPath, relPath, name) {
                return {
                  kind: 'file',
                  name: name,
                  _rootPath: rootPath,
                  _relPath: relPath,
                  async getFile() {
                    const url = 'https://appassets.androidplatform.net/__vault_file__?root=' + encodeURIComponent(rootPath) + '&rel=' + encodeURIComponent(relPath) + '&t=' + Date.now();
                    const res = await fetch(url);
                    if (!res.ok) throw new DOMException('Not found', 'NotFoundError');
                    const blob = await res.blob();
                    const lm = Number(AndroidBridge.fsLastModified(rootPath, relPath)) || Date.now();
                    return new File([blob], name, { type: blob.type || 'application/octet-stream', lastModified: lm });
                  },
                  async createWritable() {
                    const token = AndroidBridge.fsBeginWrite(rootPath, relPath);
                    return {
                      async write(data) {
                        if (typeof data === 'string') {
                          const CHUNK = 200000;
                          for (let i = 0; i < data.length; i += CHUNK) AndroidBridge.fsAppendText(token, data.slice(i, i + CHUNK));
                        } else if (data instanceof Blob) {
                          const b64 = await new Promise((res, rej) => {
                            const rd = new FileReader();
                            rd.onloadend = () => res((rd.result || '').split(',')[1] || '');
                            rd.onerror = rej;
                            rd.readAsDataURL(data);
                          });
                          const CHUNK = 262144;
                          for (let i = 0; i < b64.length; i += CHUNK) AndroidBridge.fsAppendBase64(token, b64.slice(i, i + CHUNK));
                        }
                      },
                      async close() {
                        const ok = AndroidBridge.fsFinishWrite(token);
                        if (!ok) throw new Error('Write failed');
                      }
                    };
                  }
                };
              }

              function makeDirHandle(rootPath, relDir, dirName) {
                return {
                  kind: 'directory',
                  name: dirName,
                  _androidDir: true,
                  _rootPath: rootPath,
                  _relDir: relDir,
                  async queryPermission() { return 'granted'; },
                  async requestPermission() { return 'granted'; },
                  async getDirectoryHandle(name, opts) {
                    const nextRel = relDir ? (relDir + '/' + name) : name;
                    if (opts && opts.create) AndroidBridge.fsMkdir(rootPath, nextRel);
                    else if (!AndroidBridge.fsIsDir(rootPath, nextRel)) throw new DOMException('Dir not found', 'NotFoundError');
                    return makeDirHandle(rootPath, nextRel, name);
                  },
                  async getFileHandle(name, opts) {
                    const nextRel = relDir ? (relDir + '/' + name) : name;
                    if (!(opts && opts.create) && !AndroidBridge.fsIsFile(rootPath, nextRel)) throw new DOMException('File not found', 'NotFoundError');
                    return makeFileHandle(rootPath, nextRel, name);
                  },
                  async removeEntry(name) {
                    const nextRel = relDir ? (relDir + '/' + name) : name;
                    AndroidBridge.fsDelete(rootPath, nextRel);
                  },
                  async *entries() {
                    const arr = JSON.parse(AndroidBridge.fsListDir(rootPath, relDir) || '[]');
                    for (const it of arr) {
                      const nextRel = relDir ? (relDir + '/' + it.name) : it.name;
                      if (it.kind === 'directory') yield [it.name, makeDirHandle(rootPath, nextRel, it.name)];
                      else yield [it.name, makeFileHandle(rootPath, nextRel, it.name)];
                    }
                  }
                };
              }

              // Fast parallel fetch untuk resolveSrc di mode Cloud (tanpa antre PROPFIND)
              if (typeof resolveSrc === 'function') {
                const origResolveSrc = resolveSrc;
                resolveSrc = async function(path) {
                  if (!path || path.startsWith('data:') || path.startsWith('blob:')) return path || '';
                  if (urlCache.has(path)) return urlCache.get(path);
                  if (dirHandle && dirHandle._rootPath === 'webdav://cloud') {
                    try {
                      const url = 'https://appassets.androidplatform.net/__vault_file__?root=webdav%3A%2F%2Fcloud&rel=' + encodeURIComponent(path);
                      const res = await fetch(url);
                      if (!res.ok) return '';
                      const blob = await res.blob();
                      const objUrl = URL.createObjectURL(blob);
                      urlCache.set(path, objUrl);
                      return objUrl;
                    } catch (_) { return ''; }
                  }
                  return origResolveSrc(path);
                };
              }

              if (typeof idb !== 'undefined') {
                const origPut = idb.put;
                idb.put = function(store, val) {
                  if (store === 'meta' && val && val.k === 'dir' && val.handle && val.handle._androidDir) {
                    return origPut(store, { k: 'dir', handle: { _androidDir: true, _rootPath: val.handle._rootPath, name: val.handle.name } });
                  }
                  return origPut(store, val);
                };
                const origGet = idb.get;
                idb.get = async function(store, key) {
                  const res = await origGet(store, key);
                  if (store === 'meta' && key === 'dir' && res && res.handle && res.handle._androidDir) {
                    res.handle = makeDirHandle(res.handle._rootPath, '', res.handle.name);
                  }
                  return res;
                };
              }

              let _dirResolve = null, _dirReject = null;
              window._resolveAndroidDirPick = function(path, name) {
                const r = _dirResolve; _dirResolve = null; _dirReject = null;
                if (r) r(makeDirHandle(path, '', name));
              };
              window._rejectAndroidDirPick = function(reason) {
                const rj = _dirReject; _dirResolve = null; _dirReject = null;
                if (rj) rj(new DOMException(reason || 'Cancelled', 'AbortError'));
              };
              window.showDirectoryPicker = function() {
                return new Promise((res, rej) => {
                  _dirResolve = res; _dirReject = rej;
                  AndroidBridge.openFolderPicker();
                });
              };

              window._connectAndroidCloudDirect = async function() {
                const h = makeDirHandle('webdav://cloud', '', 'Koofr Cloud');
                dirHandle = h; savedHandle = h;
                if (typeof urlCache !== 'undefined') urlCache.clear();
                if (typeof idb !== 'undefined') await idb.put('meta', { k: 'dir', handle: h });
                if (typeof syncAndEnsureFolder === 'function') await syncAndEnsureFolder();
                if (typeof updateFolderUI === 'function') updateFolderUI();
                if (typeof renderAll === 'function') renderAll();
              };

              // Migrasi / upload gambar lama (data: atau folder lokal .TensorVault) ke Koofr Cloud
              window._migrateToAndroidCloud = async function() {
                if (!dirHandle || dirHandle._rootPath !== 'webdav://cloud') {
                  await window._connectAndroidCloudDirect();
                }
                let uploaded = 0, skipped = 0;
                for (const e of entries) {
                  if (!e.images || !e.images.length) continue;
                  let changed = false;
                  for (let i = 0; i < e.images.length; i++) {
                    const p = e.images[i];
                    if (p.startsWith('data:')) {
                      try {
                        const blob = await (await fetch(p)).blob();
                        const ext = blob.type === 'image/png' ? 'png' : (blob.type === 'image/webp' ? 'webp' : 'jpg');
                        const g = (typeof cleanGender === 'function' ? cleanGender(e.gender) : '') || 'girl';
                        const folder = (typeof genderToFolder === 'function') ? genderToFolder(g) : 'images';
                        const slug = (typeof sanitizeSlug === 'function') ? sanitizeSlug(e.title || e.id) : e.id;
                        const name = (typeof uniqueImageName === 'function') ? await uniqueImageName(slug, ext, folder) : (e.id + '-' + (i + 1) + '.' + ext);
                        const newPath = await writeImage(blob, name, folder);
                        e.images[i] = newPath;
                        changed = true; uploaded++;
                      } catch (_) { skipped++; }
                    } else if (p.startsWith('images/')) {
                      const onCloud = AndroidBridge.fsIsFile('webdav://cloud', p);
                      if (!onCloud) {
                        const b64 = AndroidBridge.fsLocalFallbackBase64(p);
                        if (b64) {
                          try {
                            const bin = atob(b64);
                            const u8 = new Uint8Array(bin.length);
                            for (let k = 0; k < bin.length; k++) u8[k] = bin.charCodeAt(k);
                            const tok = AndroidBridge.fsBeginWrite('webdav://cloud', p);
                            const CHUNK = 262144;
                            for (let k = 0; k < b64.length; k += CHUNK) AndroidBridge.fsAppendBase64(tok, b64.slice(k, k + CHUNK));
                            if (AndroidBridge.fsFinishWrite(tok)) uploaded++; else skipped++;
                          } catch (_) { skipped++; }
                        } else skipped++;
                      }
                    }
                  }
                  if (changed) {
                    e.updatedAt = Date.now();
                    await idb.put('entries', e);
                  }
                }
                if (typeof writeVaultJson === 'function') await writeVaultJson();
                if (typeof urlCache !== 'undefined') urlCache.clear();
                if (typeof renderAll === 'function') renderAll();
                if (typeof toast === 'function') toast('Upload selesai: ' + uploaded + ' gambar masuk ke Cloud' + (skipped ? ' (' + skipped + ' dilewati)' : ''));
              };

              const initialSavedPath = ${JSONObject.quote(savedPath)};
              if (initialSavedPath && AndroidBridge.fsDirExists(initialSavedPath)) {
                const folderName = initialSavedPath === 'webdav://cloud' ? 'Koofr Cloud' : (initialSavedPath.split('/').pop() || 'Vault');
                const h = makeDirHandle(initialSavedPath, '', folderName);
                savedHandle = h; dirHandle = h;
                if (typeof syncAndEnsureFolder === 'function') {
                  syncAndEnsureFolder().then(() => {
                    if (typeof updateFolderUI === 'function') updateFolderUI();
                    if (typeof renderAll === 'function') renderAll();
                  });
                }
              }

              const origClip = navigator.clipboard;
              if (!origClip || !origClip.writeText) {
                navigator.clipboard = { writeText: t => { AndroidBridge.copyText(String(t || '')); return Promise.resolve(); } };
              } else {
                const origWrite = origClip.writeText.bind(origClip);
                origClip.writeText = t => origWrite(t).catch(() => AndroidBridge.copyText(String(t || '')));
              }

              window._pendingCloudUpload = false;
              window._startAndroidCloudUpload = function() {
                window._pendingCloudUpload = true;
                if (typeof exportBackup === 'function') exportBackup();
              };
              window._applyAndroidCloudRestore = async function() {
                const res = await fetch('https://appassets.androidplatform.net/__cloud_restore__?t=' + Date.now());
                if (!res.ok) return;
                const blob = await res.blob();
                const file = new File([blob], 'cloud-restore.json', { type: 'application/json' });
                if (typeof importBackup === 'function') await importBackup(file);
              };

              const origClick = HTMLAnchorElement.prototype.click;
              HTMLAnchorElement.prototype.click = function() {
                const href = this.getAttribute('href') || this.href || '';
                if (this.hasAttribute('download') && (href.startsWith('blob:') || href.startsWith('data:'))) {
                  const filename = this.getAttribute('download') || ('vault-' + Date.now() + '.bin');
                  const isCloud = window._pendingCloudUpload && filename.endsWith('.json');
                  if (isCloud) window._pendingCloudUpload = false;
                  fetch(href).then(r => r.blob()).then(blob => {
                    const rd = new FileReader();
                    rd.onloadend = function() {
                      const b64 = (rd.result || '').split(',')[1] || '';
                      if (isCloud) {
                        const tok = AndroidBridge.beginCloudUpload();
                        const CHUNK = 262144;
                        for (let i = 0; i < b64.length; i += CHUNK) AndroidBridge.appendCloudUpload(tok, b64.slice(i, i + CHUNK));
                        AndroidBridge.finishCloudUpload(tok);
                      } else {
                        AndroidBridge.saveExportHidden(filename, b64);
                      }
                    };
                    rd.readAsDataURL(blob);
                  }).catch(console.error);
                  return;
                }
                return origClick.apply(this, arguments);
              };

              window._consumeAndroidShared = function() {
                const files = [];
                while (AndroidBridge.hasSharedFile()) {
                  const raw = AndroidBridge.popSharedFile();
                  if (!raw) break;
                  try {
                    const item = JSON.parse(raw);
                    const bin = atob(item.b64);
                    const u8 = new Uint8Array(bin.length);
                    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
                    files.push(new File([u8], item.name, { type: item.mime }));
                  } catch (e) { console.error(e); }
                }
                if (files.length && typeof addFiles === 'function') addFiles(files);
              };
            })();
        """.trimIndent()
        webView.evaluateJavascript(js, null)
    }

    inner class AndroidBridge {
        @JavascriptInterface
        fun openFolderPicker() {
            runOnUiThread { showMainFolderSourceChooser() }
        }

        @JavascriptInterface
        fun fsDirExists(rootPath: String): Boolean {
            if (rootPath == CLOUD_ROOT) return isCloudConfigured()
            if (!hasAllFilesAccess()) return false
            val f = File(rootPath)
            return f.exists() && f.isDirectory
        }

        @JavascriptInterface
        fun fsMkdir(rootPath: String, relPath: String) {
            if (rootPath == CLOUD_ROOT) {
                CloudSyncHelper.davMkcol(cloudBaseUrl(), relPath, cloudUser(), cloudPass())
                return
            }
            val d = resolveSafeChild(File(rootPath), relPath) ?: return
            if (!d.exists()) d.mkdirs()
            ensureNoMedia(d)
        }

        @JavascriptInterface
        fun fsIsDir(rootPath: String, relPath: String): Boolean {
            if (rootPath == CLOUD_ROOT) {
                return CloudSyncHelper.davExists(cloudBaseUrl(), relPath, true, cloudUser(), cloudPass(), cacheDir)
            }
            val d = resolveSafeChild(File(rootPath), relPath) ?: return false
            return d.exists() && d.isDirectory
        }

        @JavascriptInterface
        fun fsIsFile(rootPath: String, relPath: String): Boolean {
            if (rootPath == CLOUD_ROOT) {
                return CloudSyncHelper.davExists(cloudBaseUrl(), relPath, false, cloudUser(), cloudPass(), cacheDir)
            }
            val f = resolveSafeChild(File(rootPath), relPath) ?: return false
            return f.exists() && f.isFile
        }

        @JavascriptInterface
        fun fsLocalFallbackBase64(relPath: String): String {
            if (!hasAllFilesAccess()) return ""
            return try {
                val f = resolveSafeChild(getHiddenVaultDir(), relPath) ?: return ""
                if (f.exists() && f.isFile) Base64.encodeToString(f.readBytes(), Base64.NO_WRAP) else ""
            } catch (_: Exception) { "" }
        }

        @JavascriptInterface
        fun fsLastModified(rootPath: String, relPath: String): Long {
            if (rootPath == CLOUD_ROOT) return System.currentTimeMillis()
            return resolveSafeChild(File(rootPath), relPath)?.lastModified() ?: System.currentTimeMillis()
        }

        @JavascriptInterface
        fun fsListDir(rootPath: String, relPath: String): String {
            val arr = JSONArray()
            if (rootPath == CLOUD_ROOT) {
                CloudSyncHelper.davListDir(cloudBaseUrl(), relPath, cloudUser(), cloudPass()).forEach { item ->
                    arr.put(JSONObject().apply {
                        put("name", item.name)
                        put("kind", if (item.isDir) "directory" else "file")
                    })
                }
                return arr.toString()
            }
            val d = resolveSafeChild(File(rootPath), relPath) ?: return "[]"
            d.listFiles()?.forEach { f ->
                if (f.name == ".nomedia") return@forEach
                arr.put(JSONObject().apply {
                    put("name", f.name)
                    put("kind", if (f.isDirectory) "directory" else "file")
                })
            }
            return arr.toString()
        }

        @JavascriptInterface
        fun fsDelete(rootPath: String, relPath: String) {
            if (rootPath == CLOUD_ROOT) {
                CloudSyncHelper.davDelete(cloudBaseUrl(), relPath, cloudUser(), cloudPass(), cacheDir)
                return
            }
            resolveSafeChild(File(rootPath), relPath)?.delete()
        }

        @JavascriptInterface
        fun fsBeginWrite(rootPath: String, relPath: String): String {
            val token = UUID.randomUUID().toString()
            if (rootPath == CLOUD_ROOT) {
                writeSessions[token] = WriteTarget(isCloud = true, relPath = relPath, cloudOut = ByteArrayOutputStream())
                return token
            }
            val f = resolveSafeChild(File(rootPath), relPath) ?: return ""
            f.parentFile?.let { p -> if (!p.exists()) p.mkdirs(); ensureNoMedia(p) }
            writeSessions[token] = WriteTarget(isCloud = false, relPath = relPath, localOut = FileOutputStream(f, false))
            return token
        }

        @JavascriptInterface
        fun fsAppendText(token: String, chunk: String) {
            val wt = writeSessions[token] ?: return
            val bytes = chunk.toByteArray(Charsets.UTF_8)
            wt.localOut?.write(bytes)
            wt.cloudOut?.write(bytes)
        }

        @JavascriptInterface
        fun fsAppendBase64(token: String, b64Chunk: String) {
            val wt = writeSessions[token] ?: return
            val bytes = Base64.decode(b64Chunk, Base64.DEFAULT)
            wt.localOut?.write(bytes)
            wt.cloudOut?.write(bytes)
        }

        @JavascriptInterface
        fun fsFinishWrite(token: String): Boolean {
            val wt = writeSessions.remove(token) ?: return false
            if (wt.isCloud) {
                val data = wt.cloudOut?.toByteArray() ?: return false
                return CloudSyncHelper.davPut(
                    baseUrl = cloudBaseUrl(),
                    relPath = wt.relPath,
                    plainBytes = data,
                    user = cloudUser(),
                    pass = cloudPass(),
                    encPass = cloudEnc(),
                    cacheDir = cacheDir
                )
            }
            wt.localOut?.close()
            return true
        }

        @JavascriptInterface
        fun copyText(text: String) {
            runOnUiThread {
                val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                cm.setPrimaryClip(ClipData.newPlainText("Prompt", text))
            }
        }

        @JavascriptInterface
        fun saveExportHidden(filename: String, b64: String) {
            try {
                val bytes = Base64.decode(b64, Base64.DEFAULT)
                if (hasAllFilesAccess()) {
                    val hiddenDir = getHiddenVaultDir()
                    File(hiddenDir, filename).writeBytes(bytes)
                    runOnUiThread {
                        Toast.makeText(this@MainActivity, "Tersimpan tersembunyi di Documents/.TensorVault/$filename", Toast.LENGTH_LONG).show()
                    }
                } else {
                    val internal = File(filesDir, ".hidden_exports").apply { if (!exists()) mkdirs() }
                    File(internal, filename).writeBytes(bytes)
                    runOnUiThread {
                        Toast.makeText(this@MainActivity, "Disimpan di storage internal privat ($filename)", Toast.LENGTH_LONG).show()
                    }
                }
            } catch (e: Exception) {
                runOnUiThread { Toast.makeText(this@MainActivity, "Gagal simpan: ${e.message}", Toast.LENGTH_LONG).show() }
            }
        }

        @JavascriptInterface
        fun beginCloudUpload(): String {
            val tok = UUID.randomUUID().toString()
            cloudUploadSessions[tok] = ByteArrayOutputStream()
            return tok
        }

        @JavascriptInterface
        fun appendCloudUpload(token: String, b64Chunk: String) {
            cloudUploadSessions[token]?.write(Base64.decode(b64Chunk, Base64.DEFAULT))
        }

        @JavascriptInterface
        fun finishCloudUpload(token: String) {
            val plain = cloudUploadSessions.remove(token)?.toByteArray() ?: return
            val backupUrl = "${cloudBaseUrl()}.tvault"
            Thread {
                val res = CloudSyncHelper.uploadBackupFile(backupUrl, cloudUser(), cloudPass(), cloudEnc(), plain)
                runOnUiThread {
                    res.onSuccess {
                        Toast.makeText(this@MainActivity, "☁ Backup terenkripsi sukses diupload ke Cloud!", Toast.LENGTH_LONG).show()
                    }.onFailure { err ->
                        Toast.makeText(this@MainActivity, "Upload Cloud gagal: ${err.message}", Toast.LENGTH_LONG).show()
                    }
                }
            }.start()
        }

        @JavascriptInterface
        fun hasSharedFile(): Boolean = sharedUris.isNotEmpty() || localSharedFiles.isNotEmpty()

        @JavascriptInterface
        fun popSharedFile(): String? {
            synchronized(localSharedFiles) {
                if (localSharedFiles.isNotEmpty()) {
                    val f = localSharedFiles.removeAt(0)
                    return try {
                        JSONObject().apply {
                            put("name", f.name)
                            put("mime", guessMime(f.name))
                            put("b64", Base64.encodeToString(f.readBytes(), Base64.NO_WRAP))
                        }.toString()
                    } catch (_: Exception) { null }
                }
            }
            val uri = synchronized(sharedUris) {
                if (sharedUris.isEmpty()) return null
                sharedUris.removeAt(0)
            }
            return try {
                val mime = contentResolver.getType(uri) ?: "image/png"
                val name = queryFileName(uri) ?: "shared_${System.currentTimeMillis()}.png"
                val bytes = contentResolver.openInputStream(uri)?.use { it.readBytes() } ?: return null
                JSONObject().apply {
                    put("name", name)
                    put("mime", mime)
                    put("b64", Base64.encodeToString(bytes, Base64.NO_WRAP))
                }.toString()
            } catch (_: Exception) { null }
        }
    }

    private fun queryFileName(uri: Uri): String? {
        var name: String? = null
        contentResolver.query(uri, null, null, null, null)?.use { c ->
            val idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
            if (idx != -1 && c.moveToFirst()) name = c.getString(idx)
        }
        return name
    }

    private fun dp(value: Int): Int = TypedValue.applyDimension(
        TypedValue.COMPLEX_UNIT_DIP, value.toFloat(), resources.displayMetrics
    ).toInt()
}
