// xcrun swift tests/fixtures.swift <directory>
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

guard CommandLine.arguments.count == 2 else { fatalError("Expected output directory") }
let folder = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)

func sample(_ name: String, _ type: UTType, _ width: Int, _ height: Int,
            orientation: Int = 1, gps: (Double, Double)? = nil) {
    let context = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8,
                            bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(),
                            bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
    // The asymmetric pattern makes rotation errors visible.
    context.setFillColor(red: 0.1, green: 0.2, blue: 0.4, alpha: 1)
    context.fill(CGRect(x: 0, y: 0, width: width, height: height))
    context.setFillColor(red: 1, green: 0.65, blue: 0.3, alpha: 1)
    context.fillEllipse(in: CGRect(x: width / 8, y: height / 2, width: height / 3, height: height / 3))

    var metadata: [CFString: Any] = [
        kCGImagePropertyOrientation: orientation,
        kCGImagePropertyExifDictionary: [kCGImagePropertyExifUserComment: "private-fixture-comment"]
    ]
    if let (lat, lng) = gps {
        metadata[kCGImagePropertyGPSDictionary] = [
            kCGImagePropertyGPSLatitude: abs(lat), kCGImagePropertyGPSLatitudeRef: lat < 0 ? "S" : "N",
            kCGImagePropertyGPSLongitude: abs(lng), kCGImagePropertyGPSLongitudeRef: lng < 0 ? "W" : "E"
        ] as [CFString: Any]
    }
    let file = folder.appendingPathComponent(name)
    let destination = CGImageDestinationCreateWithURL(file as CFURL, type.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(destination, context.makeImage()!, metadata as CFDictionary)
    precondition(CGImageDestinationFinalize(destination), "Failed to write " + name)
}

sample("paris.jpg", .jpeg, 3200, 1800, gps: (48.8584, 2.2945))
sample("rio.heic", .heic, 640, 480, orientation: 6, gps: (-22.9519, -43.2105))
sample("no-gps.jpg", .jpeg, 800, 600)
