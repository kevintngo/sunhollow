import AVFoundation
import CoreGraphics
import Foundation
import ImageIO

let args = CommandLine.arguments
guard args.count >= 6, let width = Int(args[4]), let megabits = Double(args[5]) else { print("encode FOLDER MUSIC.wav OUT.mp4 WIDTH MEGABITS [hevc]"); exit(2) }
let folder = args[1], out = URL(fileURLWithPath: args[3]), hevc = args.count > 6 && args[6] == "hevc"
let names = try FileManager.default.contentsOfDirectory(atPath: folder).filter { $0.hasSuffix(".jpg") }.sorted()
for (i, n) in names.enumerated() where n != String(format: "%05d.jpg", i) { print("a drawing is missing before \(n)"); exit(1) }
let height = width
let work = FileManager.default.temporaryDirectory.appendingPathComponent("film-\(getpid())"), draft = work.appendingPathComponent(out.lastPathComponent)
try FileManager.default.createDirectory(at: work, withIntermediateDirectories: true)

let writer = try AVAssetWriter(outputURL: draft, fileType: .mp4)
writer.shouldOptimizeForNetworkUse = true
var squeeze: [String: Any] = [AVVideoAverageBitRateKey: Int(megabits * 1_000_000), AVVideoExpectedSourceFrameRateKey: 24, AVVideoMaxKeyFrameIntervalKey: 48, AVVideoAllowFrameReorderingKey: true]
squeeze[AVVideoProfileLevelKey] = hevc ? "HEVC_Main_AutoLevel" : AVVideoProfileLevelH264HighAutoLevel
if !hevc { squeeze[AVVideoH264EntropyModeKey] = AVVideoH264EntropyModeCABAC }
let picture = AVAssetWriterInput(mediaType: .video, outputSettings: [
  AVVideoCodecKey: hevc ? AVVideoCodecType.hevc : AVVideoCodecType.h264, AVVideoWidthKey: width, AVVideoHeightKey: height, AVVideoCompressionPropertiesKey: squeeze,
  AVVideoColorPropertiesKey: [AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2, AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2, AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2]
])
picture.expectsMediaDataInRealTime = false
let feed = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: picture, sourcePixelBufferAttributes: [
  kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA, kCVPixelBufferWidthKey as String: width, kCVPixelBufferHeightKey as String: height, kCVPixelBufferIOSurfacePropertiesKey as String: [:] as [String: Any]
])
let sound = AVAssetWriterInput(mediaType: .audio, outputSettings: [AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 48000, AVNumberOfChannelsKey: 2, AVEncoderBitRateKey: 320000])
sound.expectsMediaDataInRealTime = false
writer.add(picture)
writer.add(sound)

let music = AVURLAsset(url: URL(fileURLWithPath: args[2]))
let reader = try AVAssetReader(asset: music)
let track = AVAssetReaderTrackOutput(track: music.tracks(withMediaType: .audio)[0], outputSettings: [AVFormatIDKey: kAudioFormatLinearPCM, AVLinearPCMBitDepthKey: 32, AVLinearPCMIsFloatKey: true, AVLinearPCMIsBigEndianKey: false, AVLinearPCMIsNonInterleaved: false])
reader.add(track)
guard reader.startReading(), writer.startWriting() else { print("cannot start", writer.error ?? reader.error ?? "" as Any); exit(1) }
writer.startSession(atSourceTime: .zero)

func frame(_ name: String) -> CVPixelBuffer {
  var made: CVPixelBuffer?
  CVPixelBufferPoolCreatePixelBuffer(nil, feed.pixelBufferPool!, &made)
  let buffer = made!
  let source = CGImageSourceCreateWithURL(URL(fileURLWithPath: folder + "/" + name) as CFURL, nil)!
  let image = CGImageSourceCreateImageAtIndex(source, 0, nil)!
  CVPixelBufferLockBaseAddress(buffer, [])
  let space = image.colorSpace ?? CGColorSpace(name: CGColorSpace.sRGB)!
  let paper = CGContext(data: CVPixelBufferGetBaseAddress(buffer), width: width, height: height, bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(buffer), space: space, bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)!
  paper.interpolationQuality = .high
  paper.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
  CVPixelBufferUnlockBaseAddress(buffer, [])
  for (key, value) in [(kCVImageBufferColorPrimariesKey, kCVImageBufferColorPrimaries_ITU_R_709_2), (kCVImageBufferTransferFunctionKey, kCVImageBufferTransferFunction_ITU_R_709_2), (kCVImageBufferYCbCrMatrixKey, kCVImageBufferYCbCrMatrix_ITU_R_709_2)] { CVBufferSetAttachment(buffer, key, value, .shouldPropagate) }
  return buffer
}

let both = DispatchGroup()
var at = 0
var held: CVPixelBuffer?
both.enter()
picture.requestMediaDataWhenReady(on: DispatchQueue(label: "picture")) {
  while picture.isReadyForMoreMediaData {
    if at == names.count * 2 { picture.markAsFinished(); both.leave(); return }
    autoreleasepool {
      if at % 2 == 0 { held = frame(names[at / 2]) }
      if !feed.append(held!, withPresentationTime: CMTime(value: Int64(at), timescale: 24)) { print("frame \(at) was refused", writer.error ?? "" as Any); exit(1) }
    }
    at += 1
  }
}
both.enter()
sound.requestMediaDataWhenReady(on: DispatchQueue(label: "sound")) {
  while sound.isReadyForMoreMediaData {
    guard let some = track.copyNextSampleBuffer() else { sound.markAsFinished(); both.leave(); return }
    sound.append(some)
  }
}
both.wait()
writer.endSession(atSourceTime: CMTime(value: Int64(names.count * 2), timescale: 24))
let done = DispatchSemaphore(value: 0)
writer.finishWriting { done.signal() }
done.wait()
guard writer.status == .completed else { print("not finished", writer.error ?? "" as Any); exit(1) }
try? FileManager.default.removeItem(at: out)
try FileManager.default.moveItem(at: draft, to: out)
try? FileManager.default.removeItem(at: work)
let size = (try FileManager.default.attributesOfItem(atPath: out.path)[.size] as! NSNumber).doubleValue / 1_000_000
print(String(format: "%@: %d drawings, %d x %d, %.1f s, %.0f MB", out.lastPathComponent, names.count, width, height, Double(names.count) / 12, size))
