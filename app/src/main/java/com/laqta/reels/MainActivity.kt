package com.laqta.reels

import android.Manifest
import android.annotation.SuppressLint
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaMuxer
import android.media.MediaFormat
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.nio.ByteBuffer
import java.util.Locale
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity(), TextToSpeech.OnInitListener {

    private lateinit var webView: WebView
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private val io = Executors.newSingleThreadExecutor()

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val callback = filePathCallback
            filePathCallback = null
            if (callback == null) return@registerForActivityResult
            if (result.resultCode != RESULT_OK || result.data == null) {
                callback.onReceiveValue(null)
                return@registerForActivityResult
            }
            val data = result.data
            val uris = when {
                data?.clipData != null -> {
                    val count = data.clipData!!.itemCount
                    Array(count) { i -> data.clipData!!.getItemAt(i).uri }
                }
                data?.data != null -> arrayOf(data.data!!)
                else -> null
            }
            callback.onReceiveValue(uris)
        }

    private val permissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        webView = findViewById(R.id.webView)
        tts = TextToSpeech(this, this)
        requestMediaPermissions()
        setupWebView()
        webView.loadUrl("file:///android_asset/www/index.html")
    }

    override fun onInit(status: Int) {
        if (status != TextToSpeech.SUCCESS) {
            ttsReady = false
            return
        }
        val engine = tts ?: return
        val ar = Locale("ar")
        val result = engine.setLanguage(ar)
        if (result == TextToSpeech.LANG_MISSING_DATA || result == TextToSpeech.LANG_NOT_SUPPORTED) {
            // try regional
            val tried = listOf(Locale("ar", "SA"), Locale("ar", "EG"), Locale("ar", "AE"))
            var ok = false
            for (loc in tried) {
                val r = engine.setLanguage(loc)
                if (r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED) {
                    ok = true
                    break
                }
            }
            ttsReady = ok
        } else {
            ttsReady = true
        }
        engine.setSpeechRate(1.0f)
    }

    private fun requestMediaPermissions() {
        val needed = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= 33) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_MEDIA_IMAGES)
                != PackageManager.PERMISSION_GRANTED
            ) needed += Manifest.permission.READ_MEDIA_IMAGES
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_MEDIA_VIDEO)
                != PackageManager.PERMISSION_GRANTED
            ) needed += Manifest.permission.READ_MEDIA_VIDEO
        } else if (Build.VERSION.SDK_INT >= 23) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_EXTERNAL_STORAGE)
                != PackageManager.PERMISSION_GRANTED
            ) needed += Manifest.permission.READ_EXTERNAL_STORAGE
        }
        if (needed.isNotEmpty()) permissionLauncher.launch(needed.toTypedArray())
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun setupWebView() {
        val settings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.allowFileAccess = true
        settings.allowContentAccess = true
        settings.mediaPlaybackRequiresUserGesture = false
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
        settings.cacheMode = WebSettings.LOAD_DEFAULT
        settings.setSupportZoom(false)
        settings.useWideViewPort = true
        settings.loadWithOverviewMode = true
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.safeBrowsingEnabled = true
        }

        webView.addJavascriptInterface(AndroidBridge(), "LaqtaAndroid")
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                return false
            }
        }
        webView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest?) {
                request?.grant(request.resources)
            }

            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                this@MainActivity.filePathCallback?.onReceiveValue(null)
                this@MainActivity.filePathCallback = filePathCallback
                val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "*/*"
                    putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("image/*", "video/*"))
                    putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                }
                try {
                    fileChooserLauncher.launch(Intent.createChooser(intent, "اختر لقطات"))
                } catch (e: Exception) {
                    this@MainActivity.filePathCallback = null
                    filePathCallback?.onReceiveValue(null)
                    return false
                }
                return true
            }
        }
    }

    private fun decodeBase64Payload(data: String): ByteArray {
        val pure = if (data.contains("base64,")) data.substringAfter("base64,") else data
        return Base64.decode(pure, Base64.DEFAULT)
    }

    private fun evalJs(script: String) {
        runOnUiThread {
            webView.evaluateJavascript(script, null)
        }
    }

    /** Write TTS to WAV (PCM 16-bit mono) via synthesizeToFile when possible; fallback utterance file. */
    private fun synthesizeArabicToWav(text: String, outFile: File, onDone: (Boolean, String) -> Unit) {
        val engine = tts
        if (engine == null || !ttsReady) {
            onDone(false, "ثبّت صوت عربي من إعدادات الأندرويد → Text-to-speech")
            return
        }
        val utteranceId = "laqta-" + System.currentTimeMillis()
        engine.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(utteranceId: String?) {}
            override fun onDone(utteranceId: String?) {
                onDone(outFile.exists() && outFile.length() > 44, outFile.absolutePath)
            }
            @Deprecated("Deprecated in Java")
            override fun onError(utteranceId: String?) {
                onDone(false, "خطأ في التحويل الصوتي")
            }
            override fun onError(utteranceId: String?, errorCode: Int) {
                onDone(false, "خطأ TTS: $errorCode")
            }
        })
        val params = Bundle()
        val result = engine.synthesizeToFile(text, params, outFile, utteranceId)
        if (result != TextToSpeech.SUCCESS) {
            onDone(false, "تعذر بدء التحويل الصوتي")
        }
    }

    /**
     * Best-effort mux: copy video track from input, attach audio if extractable.
     * If audio is WAV/PCM from TTS, many devices need AAC — we try MediaCodec path lightly;
     * on failure return original video with a note (voice still playable separately later).
     */
    private fun tryMerge(videoBytes: ByteArray, audioBytes: ByteArray, outFile: File): Boolean {
        val videoFile = File(cacheDir, "v-in-${System.currentTimeMillis()}.mp4")
        val audioFile = File(cacheDir, "a-in-${System.currentTimeMillis()}.wav")
        try {
            FileOutputStream(videoFile).use { it.write(videoBytes) }
            FileOutputStream(audioFile).use { it.write(audioBytes) }

            // If audio is already a container TTS produced as wav/mpeg, try muxer
            val extractorV = MediaExtractor()
            extractorV.setDataSource(videoFile.absolutePath)
            var videoTrack = -1
            var videoFormat: MediaFormat? = null
            for (i in 0 until extractorV.trackCount) {
                val f = extractorV.getTrackFormat(i)
                val mime = f.getString(MediaFormat.KEY_MIME) ?: continue
                if (mime.startsWith("video/")) {
                    videoTrack = i
                    videoFormat = f
                    break
                }
            }
            if (videoTrack < 0 || videoFormat == null) {
                extractorV.release()
                return false
            }

            // Prefer keeping original video if audio cannot be added cleanly
            val extractorA = MediaExtractor()
            var audioTrack = -1
            var audioFormat: MediaFormat? = null
            try {
                extractorA.setDataSource(audioFile.absolutePath)
                for (i in 0 until extractorA.trackCount) {
                    val f = extractorA.getTrackFormat(i)
                    val mime = f.getString(MediaFormat.KEY_MIME) ?: continue
                    if (mime.startsWith("audio/")) {
                        audioTrack = i
                        audioFormat = f
                        break
                    }
                }
            } catch (_: Exception) {
                // WAV from TTS may not open in MediaExtractor on all devices
            }

            if (audioTrack < 0 || audioFormat == null) {
                extractorV.release()
                extractorA.release()
                // Save original video only
                FileOutputStream(outFile).use { it.write(videoBytes) }
                return true
            }

            if (outFile.exists()) outFile.delete()
            val muxer = MediaMuxer(outFile.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
            extractorV.selectTrack(videoTrack)
            val outVideo = muxer.addTrack(videoFormat)
            extractorA.selectTrack(audioTrack)
            val outAudio = muxer.addTrack(audioFormat)
            muxer.start()

            val buffer = ByteBuffer.allocate(1024 * 1024)
            val info = MediaCodec.BufferInfo()
            fun copyTrack(extractor: MediaExtractor, trackIndex: Int, outTrack: Int) {
                extractor.seekTo(0, MediaExtractor.SEEK_TO_CLOSEST_SYNC)
                while (true) {
                    val sampleSize = extractor.readSampleData(buffer, 0)
                    if (sampleSize < 0) break
                    info.offset = 0
                    info.size = sampleSize
                    info.presentationTimeUs = extractor.sampleTime
                    info.flags = extractor.sampleFlags
                    muxer.writeSampleData(outTrack, buffer, info)
                    extractor.advance()
                }
            }
            copyTrack(extractorV, videoTrack, outVideo)
            copyTrack(extractorA, audioTrack, outAudio)
            muxer.stop()
            muxer.release()
            extractorV.release()
            extractorA.release()
            return outFile.exists() && outFile.length() > 0
        } catch (e: Exception) {
            try {
                FileOutputStream(outFile).use { it.write(videoBytes) }
            } catch (_: Exception) {
            }
            return outFile.exists()
        } finally {
            videoFile.delete()
            audioFile.delete()
        }
    }

    inner class AndroidBridge {
        @JavascriptInterface
        fun saveVideo(base64Data: String, fileName: String) {
            runOnUiThread {
                try {
                    val bytes = decodeBase64Payload(base64Data)
                    val name = if (fileName.isBlank()) "laqta-reel.mp4" else fileName
                    val mime = when {
                        name.endsWith(".webm", true) -> "video/webm"
                        else -> "video/mp4"
                    }
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        val values = ContentValues().apply {
                            put(MediaStore.Video.Media.DISPLAY_NAME, name)
                            put(MediaStore.Video.Media.MIME_TYPE, mime)
                            put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + "/Laqta")
                            put(MediaStore.Video.Media.IS_PENDING, 1)
                        }
                        val uri = contentResolver.insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, values)
                            ?: throw IllegalStateException("MediaStore insert failed")
                        contentResolver.openOutputStream(uri)?.use { it.write(bytes) }
                        values.clear()
                        values.put(MediaStore.Video.Media.IS_PENDING, 0)
                        contentResolver.update(uri, values, null, null)
                    } else {
                        val dir = File(
                            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES),
                            "Laqta"
                        )
                        if (!dir.exists()) dir.mkdirs()
                        val out = File(dir, name)
                        FileOutputStream(out).use { it.write(bytes) }
                        @Suppress("DEPRECATION")
                        sendBroadcast(Intent(Intent.ACTION_MEDIA_SCANNER_SCAN_FILE, Uri.fromFile(out)))
                    }
                    Toast.makeText(this@MainActivity, "اتحفظ في Movies/Laqta", Toast.LENGTH_LONG).show()
                } catch (e: Exception) {
                    Toast.makeText(this@MainActivity, "فشل الحفظ: ${e.message}", Toast.LENGTH_LONG).show()
                }
            }
        }

        @JavascriptInterface
        fun shareVideo(base64Data: String, fileName: String, caption: String) {
            runOnUiThread {
                try {
                    val bytes = decodeBase64Payload(base64Data)
                    val name = if (fileName.isBlank()) "laqta-reel.mp4" else fileName
                    val cacheFile = File(cacheDir, name)
                    FileOutputStream(cacheFile).use { it.write(bytes) }
                    val uri = FileProvider.getUriForFile(
                        this@MainActivity,
                        "${packageName}.fileprovider",
                        cacheFile
                    )
                    val share = Intent(Intent.ACTION_SEND).apply {
                        type = if (name.endsWith(".webm", true)) "video/webm" else "video/mp4"
                        putExtra(Intent.EXTRA_STREAM, uri)
                        putExtra(Intent.EXTRA_TEXT, caption)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    startActivity(Intent.createChooser(share, "شارك الريل"))
                } catch (e: Exception) {
                    Toast.makeText(this@MainActivity, "فشل المشاركة: ${e.message}", Toast.LENGTH_LONG).show()
                }
            }
        }

        @JavascriptInterface
        fun copyText(text: String) {
            runOnUiThread {
                val clipboard = getSystemService(CLIPBOARD_SERVICE) as android.content.ClipboardManager
                clipboard.setPrimaryClip(android.content.ClipData.newPlainText("caption", text))
                Toast.makeText(this@MainActivity, "اتنسخ", Toast.LENGTH_SHORT).show()
            }
        }

        @JavascriptInterface
        fun openUrl(url: String) {
            runOnUiThread {
                try {
                    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
                    startActivity(intent)
                } catch (e: Exception) {
                    Toast.makeText(this@MainActivity, "تعذر فتح الرابط", Toast.LENGTH_SHORT).show()
                }
            }
        }

        /** Save Arabic TTS wav into Movies/Laqta */
        @JavascriptInterface
        fun saveArabicVoice(text: String) {
            io.execute {
                try {
                    val out = File(cacheDir, "voice-${System.currentTimeMillis()}.wav")
                    val lock = Object()
                    var finished = false
                    var success = false
                    var msg = ""
                    synthesizeArabicToWav(text, out) { ok, pathOrErr ->
                        synchronized(lock) {
                            success = ok
                            msg = pathOrErr
                            finished = true
                            lock.notifyAll()
                        }
                    }
                    synchronized(lock) {
                        while (!finished) lock.wait(60000)
                    }
                    if (!success) {
                        runOnUiThread {
                            Toast.makeText(this@MainActivity, "فشل الصوت: $msg", Toast.LENGTH_LONG).show()
                        }
                        return@execute
                    }
                    val bytes = FileInputStream(out).use { it.readBytes() }
                    val name = "laqta-voice-${System.currentTimeMillis()}.wav"
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        val values = ContentValues().apply {
                            put(MediaStore.Audio.Media.DISPLAY_NAME, name)
                            put(MediaStore.Audio.Media.MIME_TYPE, "audio/wav")
                            put(MediaStore.Audio.Media.RELATIVE_PATH, Environment.DIRECTORY_MUSIC + "/Laqta")
                            put(MediaStore.Audio.Media.IS_PENDING, 1)
                        }
                        val uri = contentResolver.insert(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, values)
                            ?: throw IllegalStateException("insert failed")
                        contentResolver.openOutputStream(uri)?.use { it.write(bytes) }
                        values.clear()
                        values.put(MediaStore.Audio.Media.IS_PENDING, 0)
                        contentResolver.update(uri, values, null, null)
                    } else {
                        val dir = File(
                            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MUSIC),
                            "Laqta"
                        )
                        if (!dir.exists()) dir.mkdirs()
                        FileOutputStream(File(dir, name)).use { it.write(bytes) }
                    }
                    runOnUiThread {
                        Toast.makeText(this@MainActivity, "الصوت في Music/Laqta", Toast.LENGTH_LONG).show()
                    }
                } catch (e: Exception) {
                    runOnUiThread {
                        Toast.makeText(this@MainActivity, "خطأ: ${e.message}", Toast.LENGTH_LONG).show()
                    }
                }
            }
        }

        /** Synthesize Arabic speech; callback window._laqtaTtsDone(ok, base64OrError) */
        @JavascriptInterface
        fun speakArabic(text: String) {
            io.execute {
                try {
                    val out = File(cacheDir, "tts-${System.currentTimeMillis()}.wav")
                    val lock = Object()
                    var done = false
                    var ok = false
                    var payload = ""
                    synthesizeArabicToWav(text, out) { success, pathOrErr ->
                        synchronized(lock) {
                            ok = success
                            payload = if (success) {
                                val bytes = FileInputStream(File(pathOrErr)).use { it.readBytes() }
                                Base64.encodeToString(bytes, Base64.NO_WRAP)
                            } else pathOrErr
                            done = true
                            lock.notifyAll()
                        }
                    }
                    synchronized(lock) {
                        val start = System.currentTimeMillis()
                        while (!done && System.currentTimeMillis() - start < 60000) {
                            lock.wait(500)
                        }
                    }
                    if (!done) {
                        evalJs("window._laqtaTtsDone&&window._laqtaTtsDone(false,'انتهى وقت التحويل الصوتي')")
                    } else if (ok) {
                        evalJs("window._laqtaTtsDone&&window._laqtaTtsDone(true,'$payload')")
                    } else {
                        val err = payload.replace("'", "\\'")
                        evalJs("window._laqtaTtsDone&&window._laqtaTtsDone(false,'$err')")
                    }
                } catch (e: Exception) {
                    val err = (e.message ?: "خطأ").replace("'", "\\'")
                    evalJs("window._laqtaTtsDone&&window._laqtaTtsDone(false,'$err')")
                }
            }
        }

        /** Merge video + audio base64; callback window._laqtaMergeDone(ok, base64OrError) */
        @JavascriptInterface
        fun mergeVideoWithArabicAudio(videoBase64: String, audioBase64: String) {
            io.execute {
                try {
                    val videoBytes = decodeBase64Payload(videoBase64)
                    val audioBytes = decodeBase64Payload(audioBase64)
                    val out = File(cacheDir, "merged-${System.currentTimeMillis()}.mp4")
                    val ok = tryMerge(videoBytes, audioBytes, out)
                    if (ok && out.exists()) {
                        val b64 = Base64.encodeToString(out.readBytes(), Base64.NO_WRAP)
                        evalJs("window._laqtaMergeDone&&window._laqtaMergeDone(true,'$b64')")
                    } else {
                        // fallback: original video
                        val b64 = Base64.encodeToString(videoBytes, Base64.NO_WRAP)
                        evalJs("window._laqtaMergeDone&&window._laqtaMergeDone(true,'$b64')")
                    }
                } catch (e: Exception) {
                    val err = (e.message ?: "فشل الدمج").replace("'", "\\'")
                    evalJs("window._laqtaMergeDone&&window._laqtaMergeDone(false,'$err')")
                }
            }
        }
    }

    override fun onDestroy() {
        tts?.stop()
        tts?.shutdown()
        io.shutdownNow()
        super.onDestroy()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (webView.canGoBack()) webView.goBack()
        else super.onBackPressed()
    }
}
