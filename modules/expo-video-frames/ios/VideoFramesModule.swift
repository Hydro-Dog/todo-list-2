import AVFoundation
import ExpoModulesCore
import UIKit

/**
 * Извлечение реального кадра видео по времени.
 *
 * AVAssetImageGenerator с нулевым допуском (requestedTimeTolerance* = .zero) отдаёт
 * точный кадр на запрошенном времени, а не ближайший keyframe.
 */
public class VideoFramesModule: Module {
  public func definition() -> ModuleDefinition {
    Name("VideoFrames")

    AsyncFunction("extractFrameAtTime") { (videoUri: String, timeMs: Double) -> [String: Any] in
      guard let url = URL(string: videoUri) else {
        throw Exception(name: "BadUrl", description: "Некорректный URI видео")
      }
      let asset = AVURLAsset(url: url)
      let generator = AVAssetImageGenerator(asset: asset)
      generator.appliesPreferredTrackTransform = true
      generator.requestedTimeToleranceBefore = .zero
      generator.requestedTimeToleranceAfter = .zero

      let time = CMTime(seconds: timeMs / 1000.0, preferredTimescale: 600)
      let cgImage = try generator.copyCGImage(at: time, actualTime: nil)
      let image = UIImage(cgImage: cgImage)
      guard let data = image.jpegData(compressionQuality: 0.9) else {
        throw Exception(name: "EncodeFailed", description: "Не удалось закодировать кадр")
      }
      let outURL = FileManager.default.temporaryDirectory
        .appendingPathComponent("vframe_\(UUID().uuidString).jpg")
      try data.write(to: outURL)

      return [
        "uri": outURL.absoluteString,
        "width": cgImage.width,
        "height": cgImage.height,
      ]
    }
  }
}
