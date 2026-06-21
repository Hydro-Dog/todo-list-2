package expo.modules.videoframes

import android.graphics.Bitmap
import android.media.MediaMetadataRetriever
import android.net.Uri
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileOutputStream

/**
 * Извлечение реального кадра видео (а не keyframe).
 *
 * MediaMetadataRetriever.getFrameAtTime(..., OPTION_CLOSEST) декодирует кадр,
 * ближайший к запрошенному времени — поэтому соседние таймстампы дают РАЗНЫЕ кадры
 * (в отличие от OPTION_CLOSEST_SYNC, который используют thumbnail-граберы).
 */
class VideoFramesModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("VideoFrames")

    AsyncFunction("extractFrameAtTime") { videoUri: String, timeMs: Double ->
      val context = appContext.reactContext
        ?: throw IllegalStateException("React context недоступен")

      val retriever = MediaMetadataRetriever()
      try {
        retriever.setDataSource(context, Uri.parse(videoUri))
        val timeUs = (timeMs * 1000.0).toLong()
        val bitmap: Bitmap = retriever.getFrameAtTime(timeUs, MediaMetadataRetriever.OPTION_CLOSEST)
          ?: throw IllegalStateException("Не удалось извлечь кадр на ${timeMs}мс")

        val outFile = File(context.cacheDir, "vframe_${System.nanoTime()}.jpg")
        FileOutputStream(outFile).use { stream ->
          bitmap.compress(Bitmap.CompressFormat.JPEG, 90, stream)
        }
        val result = mapOf(
          "uri" to Uri.fromFile(outFile).toString(),
          "width" to bitmap.width,
          "height" to bitmap.height,
        )
        bitmap.recycle()
        result
      } finally {
        retriever.release()
      }
    }
  }
}
