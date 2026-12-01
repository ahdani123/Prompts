package com.tensorvault.app

import android.annotation.SuppressLint
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.util.Base64
import android.webkit.*
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.IntentCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.io.File
import java.util.Collections

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private val sharedUris = Collections.synchronizedList(mutableListOf<Uri>())
    private var pageReady = false

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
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
            for (i in 0 until clip.itemCount) {
                clip.getItemAt(i).uri?.let { uris.add(it) }
            }
        }
        if (uris.isEmpty()) {
            data.data?.let { uris.add(it) }
        }
        cb.onReceiveValue(if (uris.isEmpty()) null else uris.toTypedArray())
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.parseColor("#0a0d16")

        handleShareIntent(intent)

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#0a0d16"))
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
                ): WebResourceResponse? = assetLoader.shouldInterceptRequest(request.url)

                override fun onPageFinished(view: WebView, url: String) {
                    pageReady = true
                    injectAndroidShims()
                    if (sharedUris.isNotEmpty()) {
                        view.evaluateJavascript("window._consumeAndroidShared && window._consumeAndroidShared();", null)
                    }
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

                    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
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
                        fileChooserLauncher.launch(intent)
                        true
                    } catch (e: Exception) {
                        this@MainActivity.filePathCallback = null
                        false
                    }
                }
            }
        }

        setContentView(webView)
        webView.loadUrl("https://appassets.androidplatform.net/assets/index.html")

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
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

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleShareIntent(intent)
        if (pageReady && sharedUris.isNotEmpty()) {
            webView.evaluateJavascript("window._consumeAndroidShared && window._consumeAndroidShared();", null)
        }
    }

    private fun handleShareIntent(intent: Intent?) {
        when (intent?.action) {
            Intent.ACTION_SEND -> {
                IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java)?.let {
                    sharedUris.add(it)
                }
            }
            Intent.ACTION_SEND_MULTIPLE -> {
                IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri::class.java)?.let {
                    sharedUris.addAll(it)
                }
            }
        }
    }

    private fun injectAndroidShims() {
        val js = """
            (function(){
              if (window._androidShimsInstalled) return;
              window._androidShimsInstalled = true;

              // 1. Pastikan tombol Copy berjalan 100% via Clipboard Android
              const origClip = navigator.clipboard;
              if (!origClip || !origClip.writeText) {
                navigator.clipboard = {
                  writeText: function(t) {
                    AndroidBridge.copyText(String(t || ''));
                    return Promise.resolve();
                  }
                };
              } else {
                const origWrite = origClip.writeText.bind(origClip);
                origClip.writeText = function(t) {
                  return origWrite(t).catch(function() {
                    AndroidBridge.copyText(String(t || ''));
                  });
                };
              }

              // 2. Tangkap download blob/data URL (Backup JSON & Download Gambar) ke folder Downloads/TensorVault
              const origClick = HTMLAnchorElement.prototype.click;
              HTMLAnchorElement.prototype.click = function() {
                const href = this.getAttribute('href') || this.href || '';
                if (this.hasAttribute('download') && (href.startsWith('blob:') || href.startsWith('data:'))) {
                  const filename = this.getAttribute('download') || ('vault-export-' + Date.now() + '.bin');
                  fetch(href).then(r => r.blob()).then(blob => {
                    const rd = new FileReader();
                    rd.onloadend = function() {
                      AndroidBridge.saveBase64File(filename, blob.type || 'application/octet-stream', rd.result || '');
                    };
                    rd.readAsDataURL(blob);
                  }).catch(console.error);
                  return;
                }
                return origClick.apply(this, arguments);
              };

              // 3. Terima gambar yang di-Share dari aplikasi lain ke Android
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
                if (files.length && typeof addFiles === 'function') {
                  addFiles(files);
                }
              };
            })();
        """.trimIndent()
        webView.evaluateJavascript(js, null)
    }

    inner class AndroidBridge {
        @JavascriptInterface
        fun copyText(text: String) {
            runOnUiThread {
                val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                cm.setPrimaryClip(ClipData.newPlainText("Prompt", text))
            }
        }

        @JavascriptInterface
        fun saveBase64File(filename: String, mimeType: String, dataUrl: String) {
            try {
                val base64Part = dataUrl.substringAfter("base64,", dataUrl)
                val bytes = Base64.decode(base64Part, Base64.DEFAULT)

                val savedOk = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val values = ContentValues().apply {
                        put(MediaStore.Downloads.DISPLAY_NAME, filename)
                        put(MediaStore.Downloads.MIME_TYPE, mimeType)
                        put(MediaStore.Downloads.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/TensorVault")
                        put(MediaStore.Downloads.IS_PENDING, 1)
                    }
                    val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                    if (uri != null) {
                        contentResolver.openOutputStream(uri)?.use { it.write(bytes) }
                        values.clear()
                        values.put(MediaStore.Downloads.IS_PENDING, 0)
                        contentResolver.update(uri, values, null, null)
                        true
                    } else false
                } else {
                    @Suppress("DEPRECATION")
                    val dir = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "TensorVault")
                    if (!dir.exists()) dir.mkdirs()
                    File(dir, filename).writeBytes(bytes)
                    true
                }

                runOnUiThread {
                    Toast.makeText(
                        this@MainActivity,
                        if (savedOk) "Disimpan ke Download/TensorVault/$filename" else "Gagal menyimpan file",
                        Toast.LENGTH_LONG
                    ).show()
                }
            } catch (e: Exception) {
                runOnUiThread {
                    Toast.makeText(this@MainActivity, "Error simpan file: ${e.message}", Toast.LENGTH_LONG).show()
                }
            }
        }

        @JavascriptInterface
        fun hasSharedFile(): Boolean = sharedUris.isNotEmpty()

        @JavascriptInterface
        fun popSharedFile(): String? {
            val uri = synchronized(sharedUris) {
                if (sharedUris.isEmpty()) return null
                sharedUris.removeAt(0)
            }
            return try {
                val mime = contentResolver.getType(uri) ?: "image/png"
                val name = queryFileName(uri) ?: "shared_${System.currentTimeMillis()}.png"
                val bytes = contentResolver.openInputStream(uri)?.use { it.readBytes() } ?: return null
                val b64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
                JSONObject().apply {
                    put("name", name)
                    put("mime", mime)
                    put("b64", b64)
                }.toString()
            } catch (e: Exception) {
                null
            }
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
}
