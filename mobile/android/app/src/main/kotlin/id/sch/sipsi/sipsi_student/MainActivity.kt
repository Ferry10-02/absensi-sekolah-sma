package id.sch.sipsi.sipsi_student

import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.provider.Settings
import android.util.Base64
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import id.sch.sipsi.sipsi_student.ml.FaceMlEmbedder
import io.flutter.embedding.android.FlutterFragmentActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.io.ByteArrayOutputStream
import kotlin.math.max
import kotlin.math.roundToInt

class MainActivity : FlutterFragmentActivity() {
    private val launcherChannel = "id.sch.sipsi/external_launcher"
    private val biometricChannel = "id.sch.sipsi/biometric_auth"
    private val mediaPickerChannel = "id.sch.sipsi/media_picker"
    private val faceMlChannel = "id.sch.sipsi/face_ml"

    private var pendingBiometricResult: MethodChannel.Result? = null
    private var pendingMediaResult: MethodChannel.Result? = null
    private var faceMlEmbedder: FaceMlEmbedder? = null
    private lateinit var galleryLauncher: ActivityResultLauncher<Intent>

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        galleryLauncher = registerForActivityResult(
            ActivityResultContracts.StartActivityForResult(),
        ) { activityResult ->
            val uri = if (activityResult.resultCode == Activity.RESULT_OK) {
                activityResult.data?.data
            } else {
                null
            }

            if (uri == null) {
                finishMediaResult(mapOf("picked" to false))
                return@registerForActivityResult
            }

            Thread {
                try {
                    val encoded = decodeAndCompressImage(uri)
                    if (encoded == null) {
                        finishMediaResult(
                            mapOf(
                                "picked" to false,
                                "error" to "Gagal membaca foto yang dipilih dari galeri.",
                            ),
                        )
                    } else {
                        finishMediaResult(encoded)
                    }
                } catch (_: Exception) {
                    finishMediaResult(
                        mapOf(
                            "picked" to false,
                            "error" to "Terjadi kesalahan saat memproses foto dari galeri.",
                        ),
                    )
                }
            }.start()
        }
    }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)

        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, launcherChannel)
            .setMethodCallHandler { call, result ->
                if (call.method == "openUrl") {
                    val url = call.argument<String>("url")
                    if (url.isNullOrBlank()) {
                        result.success(false)
                        return@setMethodCallHandler
                    }
                    try {
                        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        startActivity(intent)
                        result.success(true)
                    } catch (_: Exception) {
                        result.success(false)
                    }
                } else {
                    result.notImplemented()
                }
            }

        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, biometricChannel)
            .setMethodCallHandler { call, result ->
                when (call.method) {
                    "getCapabilities" -> result.success(getBiometricCapabilities())
                    "authenticate" -> {
                        val title = call.argument<String>("title")
                            ?: "Masuk Cepat SIPSI Student"
                        val subtitle = call.argument<String>("subtitle")
                            ?: "Verifikasi biometrik perangkat Anda untuk melanjutkan"
                        val negativeButtonText = call.argument<String>("negativeButtonText")
                            ?: "Gunakan Kata Sandi"
                        authenticateWithBiometrics(title, subtitle, negativeButtonText, result)
                    }
                    "openBiometricSettings" -> result.success(openBiometricEnrollmentSettings())
                    else -> result.notImplemented()
                }
            }

        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, mediaPickerChannel)
            .setMethodCallHandler { call, result ->
                if (call.method == "pickImageFromGallery") {
                    launchGalleryPicker(result)
                } else {
                    result.notImplemented()
                }
            }

        faceMlEmbedder = FaceMlEmbedder(applicationContext)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, faceMlChannel)
            .setMethodCallHandler { call, result ->
                val embedder = faceMlEmbedder
                if (embedder == null) {
                    result.success(mapOf("available" to false, "success" to false))
                    return@setMethodCallHandler
                }
                when (call.method) {
                    "getStatus" -> {
                        Thread {
                            val status = embedder.getStatus()
                            runOnUiThread { result.success(status) }
                        }.start()
                    }
                    "extractEmbedding" -> {
                        val filePath = call.argument<String>("filePath")
                        val left = call.argument<Double>("left") ?: 0.0
                        val top = call.argument<Double>("top") ?: 0.0
                        val width = call.argument<Double>("width") ?: 0.0
                        val height = call.argument<Double>("height") ?: 0.0
                        if (filePath.isNullOrBlank()) {
                            result.success(
                                mapOf(
                                    "success" to false,
                                    "error" to "Path gambar wajah kosong.",
                                ),
                            )
                            return@setMethodCallHandler
                        }
                        Thread {
                            val payload = try {
                                embedder.extractEmbeddingFromFile(
                                    filePath = filePath,
                                    left = left,
                                    top = top,
                                    width = width,
                                    height = height,
                                )
                            } catch (e: Exception) {
                                mapOf(
                                    "success" to false,
                                    "error" to (e.localizedMessage ?: "Gagal menjalankan inferensi ML wajah."),
                                )
                            }
                            runOnUiThread { result.success(payload) }
                        }.start()
                    }
                    else -> result.notImplemented()
                }
            }
    }

    override fun onDestroy() {
        faceMlEmbedder?.close()
        faceMlEmbedder = null
        super.onDestroy()
    }

    private fun launchGalleryPicker(result: MethodChannel.Result) {
        if (pendingMediaResult != null) {
            result.success(
                mapOf(
                    "picked" to false,
                    "error" to "Pemilih galeri sedang terbuka.",
                ),
            )
            return
        }
        pendingMediaResult = result

        runOnUiThread {
            try {
                val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    Intent(MediaStore.ACTION_PICK_IMAGES).apply {
                        type = "image/*"
                    }
                } else {
                    Intent(Intent.ACTION_GET_CONTENT).apply {
                        type = "image/*"
                        addCategory(Intent.CATEGORY_OPENABLE)
                    }
                }
                galleryLauncher.launch(intent)
            } catch (_: Exception) {
                try {
                    val fallback = Intent(Intent.ACTION_GET_CONTENT).apply {
                        type = "image/*"
                        addCategory(Intent.CATEGORY_OPENABLE)
                    }
                    galleryLauncher.launch(fallback)
                } catch (_: Exception) {
                    finishMediaResult(
                        mapOf(
                            "picked" to false,
                            "error" to "Tidak dapat membuka aplikasi Galeri HP Anda.",
                        ),
                    )
                }
            }
        }
    }

    private fun finishMediaResult(payload: Map<String, Any>) {
        runOnUiThread {
            val pending = pendingMediaResult ?: return@runOnUiThread
            pendingMediaResult = null
            pending.success(payload)
        }
    }

    private fun resolveDisplayName(uri: Uri): String {
        return try {
            contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
                ?.use { cursor ->
                    if (cursor.moveToFirst()) {
                        val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                        if (idx >= 0) cursor.getString(idx) else null
                    } else {
                        null
                    }
                } ?: "surat_izin.jpg"
        } catch (_: Exception) {
            "surat_izin.jpg"
        }
    }

    private fun decodeAndCompressImage(uri: Uri): Map<String, Any>? {
        val maxDimension = 1080

        val boundsOpts = BitmapFactory.Options().apply {
            inJustDecodeBounds = true
        }
        contentResolver.openInputStream(uri)?.use { stream ->
            BitmapFactory.decodeStream(stream, null, boundsOpts)
        }

        if (boundsOpts.outWidth <= 0 || boundsOpts.outHeight <= 0) {
            return null
        }

        var sampleSize = 1
        while (
            (boundsOpts.outWidth / sampleSize) > maxDimension * 2 ||
            (boundsOpts.outHeight / sampleSize) > maxDimension * 2
        ) {
            sampleSize *= 2
        }

        val decodeOpts = BitmapFactory.Options().apply {
            inSampleSize = sampleSize
            inPreferredConfig = Bitmap.Config.RGB_565
        }
        val decoded = contentResolver.openInputStream(uri)?.use { stream ->
            BitmapFactory.decodeStream(stream, null, decodeOpts)
        } ?: return null

        val longest = max(decoded.width, decoded.height)
        val scaled = if (longest > maxDimension) {
            val ratio = maxDimension.toFloat() / longest.toFloat()
            val targetW = (decoded.width * ratio).roundToInt().coerceAtLeast(1)
            val targetH = (decoded.height * ratio).roundToInt().coerceAtLeast(1)
            Bitmap.createScaledBitmap(decoded, targetW, targetH, true).also {
                if (it !== decoded) decoded.recycle()
            }
        } else {
            decoded
        }

        val outStream = ByteArrayOutputStream()
        var quality = 76
        scaled.compress(Bitmap.CompressFormat.JPEG, quality, outStream)
        while (outStream.size() > 320 * 1024 && quality > 42) {
            outStream.reset()
            quality -= 10
            scaled.compress(Bitmap.CompressFormat.JPEG, quality, outStream)
        }
        scaled.recycle()

        val jpegBytes = outStream.toByteArray()
        val base64 = Base64.encodeToString(jpegBytes, Base64.NO_WRAP)
        val fileName = resolveDisplayName(uri)

        return mapOf(
            "picked" to true,
            "dataUrl" to "data:image/jpeg;base64,$base64",
            "fileName" to fileName,
            "sizeBytes" to jpegBytes.size,
        )
    }

    private fun getBiometricCapabilities(): Map<String, Any> {
        val biometricManager = BiometricManager.from(this)
        val authenticators = BiometricManager.Authenticators.BIOMETRIC_STRONG or
            BiometricManager.Authenticators.BIOMETRIC_WEAK
        val status = biometricManager.canAuthenticate(authenticators)

        val pm = packageManager
        val hasFingerprint = pm.hasSystemFeature(PackageManager.FEATURE_FINGERPRINT)
        val hasFace = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
            pm.hasSystemFeature(PackageManager.FEATURE_FACE)
        val hasIris = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
            pm.hasSystemFeature(PackageManager.FEATURE_IRIS)

        val isHardwareSupported =
            status != BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE &&
                status != BiometricManager.BIOMETRIC_ERROR_UNSUPPORTED
        val canAuthenticate = status == BiometricManager.BIOMETRIC_SUCCESS
        val needsEnrollment = status == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED

        return mapOf(
            "isSupported" to isHardwareSupported,
            "canAuthenticate" to canAuthenticate,
            "needsEnrollment" to needsEnrollment,
            "hasFingerprint" to hasFingerprint,
            "hasFace" to hasFace,
            "hasIris" to hasIris,
            "statusCode" to status,
        )
    }

    private fun authenticateWithBiometrics(
        title: String,
        subtitle: String,
        negativeButtonText: String,
        result: MethodChannel.Result,
    ) {
        if (pendingBiometricResult != null) {
            result.success(
                mapOf(
                    "authenticated" to false,
                    "code" to "IN_PROGRESS",
                    "message" to "Dialog autentikasi biometrik sedang berjalan.",
                ),
            )
            return
        }

        val biometricManager = BiometricManager.from(this)
        val authenticators = BiometricManager.Authenticators.BIOMETRIC_STRONG or
            BiometricManager.Authenticators.BIOMETRIC_WEAK
        val status = biometricManager.canAuthenticate(authenticators)

        if (status != BiometricManager.BIOMETRIC_SUCCESS) {
            val (code, message) = when (status) {
                BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED ->
                    "NOT_ENROLLED" to "Belum ada sidik jari atau biometrik terdaftar di Pengaturan HP Anda."
                BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE ->
                    "HW_UNAVAILABLE" to "Sensor biometrik HP sedang tidak tersedia. Coba sesaat lagi."
                else ->
                    "UNSUPPORTED" to "Perangkat HP Anda tidak mendukung autentikasi biometrik."
            }
            result.success(
                mapOf(
                    "authenticated" to false,
                    "code" to code,
                    "message" to message,
                ),
            )
            return
        }

        pendingBiometricResult = result

        fun finishOnce(authenticated: Boolean, code: String, message: String) {
            val pending = pendingBiometricResult ?: return
            pendingBiometricResult = null
            pending.success(
                mapOf(
                    "authenticated" to authenticated,
                    "code" to code,
                    "message" to message,
                ),
            )
        }

        runOnUiThread {
            try {
                val executor = ContextCompat.getMainExecutor(this)
                val prompt = BiometricPrompt(
                    this,
                    executor,
                    object : BiometricPrompt.AuthenticationCallback() {
                        override fun onAuthenticationSucceeded(
                            authResult: BiometricPrompt.AuthenticationResult,
                        ) {
                            super.onAuthenticationSucceeded(authResult)
                            finishOnce(
                                true,
                                "SUCCESS",
                                "Verifikasi biometrik berhasil.",
                            )
                        }

                        override fun onAuthenticationError(
                            errorCode: Int,
                            errString: CharSequence,
                        ) {
                            super.onAuthenticationError(errorCode, errString)
                            val (code, msg) = when (errorCode) {
                                BiometricPrompt.ERROR_USER_CANCELED,
                                BiometricPrompt.ERROR_NEGATIVE_BUTTON,
                                BiometricPrompt.ERROR_CANCELED,
                                -> "CANCELED" to "Autentikasi biometrik dibatalkan."

                                BiometricPrompt.ERROR_LOCKOUT,
                                BiometricPrompt.ERROR_LOCKOUT_PERMANENT,
                                -> "LOCKOUT" to "Terlalu banyak percobaan gagal. Gunakan kata sandi atau tunggu beberapa saat."

                                BiometricPrompt.ERROR_NO_BIOMETRICS ->
                                    "NOT_ENROLLED" to "Belum ada sidik jari terdaftar di Pengaturan HP Anda."

                                else ->
                                    "ERROR" to (errString.toString().ifBlank {
                                        "Autentikasi biometrik gagal. Silakan coba lagi."
                                    })
                            }
                            finishOnce(false, code, msg)
                        }

                        override fun onAuthenticationFailed() {
                            super.onAuthenticationFailed()
                        }
                    },
                )

                val promptInfo = BiometricPrompt.PromptInfo.Builder()
                    .setTitle(title)
                    .setSubtitle(subtitle)
                    .setNegativeButtonText(negativeButtonText)
                    .setAllowedAuthenticators(authenticators)
                    .setConfirmationRequired(false)
                    .build()

                prompt.authenticate(promptInfo)
            } catch (e: Exception) {
                finishOnce(
                    false,
                    "ERROR",
                    e.localizedMessage ?: "Gagal membuka dialog biometrik perangkat.",
                )
            }
        }
    }

    private fun openBiometricEnrollmentSettings(): Boolean {
        return try {
            val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Intent(Settings.ACTION_BIOMETRIC_ENROLL).apply {
                    putExtra(
                        Settings.EXTRA_BIOMETRIC_AUTHENTICATORS_ALLOWED,
                        BiometricManager.Authenticators.BIOMETRIC_STRONG or
                            BiometricManager.Authenticators.BIOMETRIC_WEAK,
                    )
                }
            } else {
                Intent(Settings.ACTION_SECURITY_SETTINGS)
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            startActivity(intent)
            true
        } catch (_: Exception) {
            try {
                val fallback = Intent(Settings.ACTION_SECURITY_SETTINGS)
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                startActivity(fallback)
                true
            } catch (_: Exception) {
                false
            }
        }
    }
}
