package id.sch.sipsi.sipsi_student.ml

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.os.SystemClock
import androidx.exifinterface.media.ExifInterface
import org.tensorflow.lite.Interpreter
import java.io.FileInputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.MappedByteBuffer
import java.nio.channels.FileChannel
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt

/**
 * Mesin ekstraksi Deep Learning Face Embedding on-device berbasis TensorFlow Lite (MobileFaceNet).
 * - Model: assets/mobilefacenet.tflite (disinkronkan dari folder d:\projeck uas\ml\models\)
 * - Input: [1, 112, 112, 3] RGB float32 ternormalisasi [-1.0, 1.0]
 * - Output: [1, 192] float32 embedding wajah yang dinormalisasi L2 (unit vector)
 */
class FaceMlEmbedder(private val context: Context) {
    private val lock = Any()
    private var interpreter: Interpreter? = null
    private var inputWidth = 112
    private var inputHeight = 112
    private var outputDim = 192

    companion object {
        private const val MODEL_ASSET_NAME = "mobilefacenet.tflite"
        private const val IMAGE_MEAN = 127.5f
        private const val IMAGE_STD = 128.0f
    }

    private fun loadModelFile(): MappedByteBuffer {
        val assetFd = context.assets.openFd(MODEL_ASSET_NAME)
        FileInputStream(assetFd.fileDescriptor).use { inputStream ->
            val fileChannel = inputStream.channel
            return fileChannel.map(
                FileChannel.MapMode.READ_ONLY,
                assetFd.startOffset,
                assetFd.declaredLength,
            )
        }
    }

    private fun ensureInterpreter(): Interpreter {
        synchronized(lock) {
            interpreter?.let { return it }
            val options = Interpreter.Options().apply {
                setNumThreads(4)
            }
            val modelBuffer = loadModelFile()
            val tflite = Interpreter(modelBuffer, options)

            val inShape = tflite.getInputTensor(0).shape()
            if (inShape.size >= 3) {
                inputHeight = inShape[1]
                inputWidth = inShape[2]
            }
            val outShape = tflite.getOutputTensor(0).shape()
            if (outShape.isNotEmpty()) {
                outputDim = outShape.last()
            }

            interpreter = tflite
            return tflite
        }
    }

    fun getStatus(): Map<String, Any> {
        return try {
            ensureInterpreter()
            mapOf(
                "available" to true,
                "model" to "mobilefacenet_tflite",
                "displayName" to "MobileFaceNet CNN ($outputDim-D)",
                "inputWidth" to inputWidth,
                "inputHeight" to inputHeight,
                "outputDim" to outputDim,
            )
        } catch (e: Exception) {
            mapOf(
                "available" to false,
                "model" to "mobilefacenet_tflite",
                "error" to (e.localizedMessage ?: "Gagal memuat model mobilefacenet.tflite"),
            )
        }
    }

    fun extractEmbeddingFromFile(
        filePath: String,
        left: Double,
        top: Double,
        width: Double,
        height: Double,
    ): Map<String, Any> {
        val startMs = SystemClock.elapsedRealtime()
        val tflite = ensureInterpreter()

        val rawBitmap = decodeUprightBitmap(filePath)
            ?: return mapOf(
                "success" to false,
                "error" to "Gagal membaca berkas foto wajah untuk inferensi ML.",
            )

        try {
            val cropped = cropFaceSquare(rawBitmap, left, top, width, height)
            val resized = Bitmap.createScaledBitmap(cropped, inputWidth, inputHeight, true)
            if (cropped !== rawBitmap) cropped.recycle()

            val inputBuffer = bitmapToNormalizedByteBuffer(resized)
            if (resized !== rawBitmap) resized.recycle()

            val output = Array(1) { FloatArray(outputDim) }
            synchronized(lock) {
                tflite.run(inputBuffer, output)
            }

            val rawVec = output[0]
            var normSq = 0.0
            for (v in rawVec) {
                normSq += (v * v).toDouble()
            }
            val norm = sqrt(normSq).coerceAtLeast(1e-12)
            val normalized = List(rawVec.size) { i ->
                val v = rawVec[i].toDouble() / norm
                (v * 100000.0).roundToInt() / 100000.0
            }

            val elapsed = SystemClock.elapsedRealtime() - startMs
            return mapOf(
                "success" to true,
                "embedding" to normalized,
                "dim" to normalized.size,
                "model" to "mobilefacenet_tflite",
                "inferenceMs" to elapsed,
            )
        } finally {
            rawBitmap.recycle()
        }
    }

    private fun decodeUprightBitmap(filePath: String): Bitmap? {
        val opts = BitmapFactory.Options().apply {
            inPreferredConfig = Bitmap.Config.ARGB_8888
        }
        val decoded = BitmapFactory.decodeFile(filePath, opts) ?: return null
        val exif = try {
            ExifInterface(filePath)
        } catch (_: Exception) {
            return decoded
        }

        val orientation = exif.getAttributeInt(
            ExifInterface.TAG_ORIENTATION,
            ExifInterface.ORIENTATION_NORMAL,
        )
        val matrix = Matrix()
        when (orientation) {
            ExifInterface.ORIENTATION_ROTATE_90 -> matrix.postRotate(90f)
            ExifInterface.ORIENTATION_ROTATE_180 -> matrix.postRotate(180f)
            ExifInterface.ORIENTATION_ROTATE_270 -> matrix.postRotate(270f)
            ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> matrix.postScale(-1f, 1f)
            ExifInterface.ORIENTATION_FLIP_VERTICAL -> matrix.postScale(1f, -1f)
            ExifInterface.ORIENTATION_TRANSPOSE -> {
                matrix.postRotate(90f)
                matrix.postScale(-1f, 1f)
            }
            ExifInterface.ORIENTATION_TRANSVERSE -> {
                matrix.postRotate(270f)
                matrix.postScale(-1f, 1f)
            }
            else -> return decoded
        }

        val rotated = Bitmap.createBitmap(
            decoded,
            0,
            0,
            decoded.width,
            decoded.height,
            matrix,
            true,
        )
        if (rotated !== decoded) decoded.recycle()
        return rotated
    }

    private fun cropFaceSquare(
        bitmap: Bitmap,
        left: Double,
        top: Double,
        width: Double,
        height: Double,
    ): Bitmap {
        val bw = bitmap.width
        val bh = bitmap.height
        if (width <= 8.0 || height <= 8.0) {
            val side = min(bw, bh)
            val x = ((bw - side) / 2).coerceAtLeast(0)
            val y = ((bh - side) / 2).coerceAtLeast(0)
            return Bitmap.createBitmap(bitmap, x, y, side, side)
        }

        // Tambahkan margin 12% agar dahi, dagu, dan kontur wajah masuk utuh ke MobileFaceNet
        val centerX = left + width / 2.0
        val centerY = top + height / 2.0
        val side = max(width, height) * 1.12
        val half = side / 2.0

        val x1 = (centerX - half).roundToInt().coerceIn(0, bw - 1)
        val y1 = (centerY - half).roundToInt().coerceIn(0, bh - 1)
        val x2 = (centerX + half).roundToInt().coerceIn(x1 + 1, bw)
        val y2 = (centerY + half).roundToInt().coerceIn(y1 + 1, bh)

        val cropW = (x2 - x1).coerceAtLeast(1)
        val cropH = (y2 - y1).coerceAtLeast(1)
        return Bitmap.createBitmap(bitmap, x1, y1, cropW, cropH)
    }

    private fun bitmapToNormalizedByteBuffer(bitmap: Bitmap): ByteBuffer {
        val buffer = ByteBuffer.allocateDirect(4 * inputWidth * inputHeight * 3)
        buffer.order(ByteOrder.nativeOrder())

        val pixels = IntArray(inputWidth * inputHeight)
        bitmap.getPixels(pixels, 0, inputWidth, 0, 0, inputWidth, inputHeight)

        var idx = 0
        for (y in 0 until inputHeight) {
            for (x in 0 until inputWidth) {
                val pixel = pixels[idx++]
                val r = ((pixel shr 16) and 0xFF)
                val g = ((pixel shr 8) and 0xFF)
                val b = (pixel and 0xFF)
                buffer.putFloat((r - IMAGE_MEAN) / IMAGE_STD)
                buffer.putFloat((g - IMAGE_MEAN) / IMAGE_STD)
                buffer.putFloat((b - IMAGE_MEAN) / IMAGE_STD)
            }
        }
        buffer.rewind()
        return buffer
    }

    fun close() {
        synchronized(lock) {
            try {
                interpreter?.close()
            } catch (_: Exception) {
            }
            interpreter = null
        }
    }
}
