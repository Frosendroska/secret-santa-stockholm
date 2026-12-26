import CoreImage
import Foundation
import ImageIO
import UniformTypeIdentifiers

private func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data((message + "\n").utf8))
    exit(1)
}

private func save(_ image: CGImage, to file: URL, as type: UTType) {
    guard let output = CGImageDestinationCreateWithURL(file as CFURL, type.identifier as CFString, 1, nil)
    else { fail("Не удалось создать файл изображения.") }
    let options = type == .jpeg ? [kCGImageDestinationLossyCompressionQuality: 0.9] as CFDictionary : nil
    CGImageDestinationAddImage(output, image, options)
    guard CGImageDestinationFinalize(output) else { fail("Не удалось записать изображение.") }
}

// Draw only pixels onto a new, opaque, sRGB surface. In particular, never
// copy EXIF, XMP, IPTC, embedded previews or camera profiles from the source.
private func render(_ image: CGImage, scale: Int = 1, margin: Int = 0) -> CGImage {
    let width = (image.width + 2 * margin) * scale
    let height = (image.height + 2 * margin) * scale
    guard let space = CGColorSpace(name: CGColorSpace.sRGB),
          let context = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8,
                                  bytesPerRow: 0, space: space, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
    else { fail("Недостаточно памяти для обработки изображения.") }
    context.setFillColor(gray: 1, alpha: 1)
    context.fill(CGRect(x: 0, y: 0, width: width, height: height))
    context.interpolationQuality = .none
    context.draw(image, in: CGRect(x: margin * scale, y: margin * scale,
                                   width: image.width * scale, height: image.height * scale))
    guard let result = context.makeImage() else { fail("Не удалось обработать изображение.") }
    return result
}

private func coordinates(_ properties: [CFString: Any]) -> (Double, Double)? {
    guard let gps = properties[kCGImagePropertyGPSDictionary] as? [CFString: Any],
          let lat = gps[kCGImagePropertyGPSLatitude] as? Double, abs(lat) <= 90,
          let lng = gps[kCGImagePropertyGPSLongitude] as? Double, abs(lng) <= 180,
          let ns = (gps[kCGImagePropertyGPSLatitudeRef] as? String)?.uppercased(), ns == "N" || ns == "S",
          let ew = (gps[kCGImagePropertyGPSLongitudeRef] as? String)?.uppercased(), ew == "E" || ew == "W"
    else { return nil }
    return (ns == "S" ? -abs(lat) : abs(lat), ew == "W" ? -abs(lng) : abs(lng))
}

private func photo(_ input: URL, _ output: URL) {
    guard let size = try? input.resourceValues(forKeys: [.fileSizeKey]).fileSize,
          size > 0, size <= 64 * 1024 * 1024 else { fail("Нужен непустой файл до 64 МБ.") }
    let formats: [UTType] = [.jpeg, .heic, .heif, .png, .webP, .tiff]
    guard let source = CGImageSourceCreateWithURL(input as CFURL, nil),
          let type = CGImageSourceGetType(source), formats.contains(where: { $0.identifier == type as String }),
          CGImageSourceGetCount(source) > 0 else { fail("Нужна фотография JPEG, HEIC, HEIF, PNG, WebP или TIFF.") }
    let index = CGImageSourceGetPrimaryImageIndex(source)
    guard let props = CGImageSourceCopyPropertiesAtIndex(source, index, nil) as? [CFString: Any],
          let width = props[kCGImagePropertyPixelWidth] as? Int, (1...32768).contains(width),
          let height = props[kCGImagePropertyPixelHeight] as? Int, (1...32768).contains(height),
          width * height <= 100_000_000 else { fail("Не удалось прочитать размеры фото или оно больше 100 Мп.") }
    let options: [CFString: Any] = [
        kCGImageSourceCreateThumbnailFromImageAlways: true,
        kCGImageSourceCreateThumbnailWithTransform: true,
        kCGImageSourceThumbnailMaxPixelSize: 2560
    ]
    guard let thumbnail = CGImageSourceCreateThumbnailAtIndex(source, index, options as CFDictionary)
    else { fail("Не удалось прочитать фотографию.") }
    save(render(thumbnail), to: output, as: .jpeg)
    let location = coordinates(props)
    let info: [String: Any] = ["width": thumbnail.width, "height": thumbnail.height,
                               "lat": location?.0 as Any, "lng": location?.1 as Any]
    guard let data = try? JSONSerialization.data(withJSONObject: info)
    else { fail("Не удалось прочитать данные снимка.") }
    FileHandle.standardOutput.write(data)
}

private func qr(_ text: String, _ output: URL) {
    guard !text.isEmpty, text.utf8.count <= 1024,
          let filter = CIFilter(name: "CIQRCodeGenerator") else { fail("Неверная ссылка для QR-кода.") }
    filter.setValue(Data(text.utf8), forKey: "inputMessage")
    filter.setValue("M", forKey: "inputCorrectionLevel")
    let context = CIContext(options: [.useSoftwareRenderer: true])
    guard let code = filter.outputImage, let image = context.createCGImage(code, from: code.extent)
    else { fail("Не удалось создать QR-код.") }
    save(render(image, scale: 12, margin: 4), to: output, as: .png)
}

let args = CommandLine.arguments
guard args.count == 4 else { fail("media photo INPUT OUTPUT.jpg | media qr URL OUTPUT.png") }
let destination = URL(fileURLWithPath: args[3])
switch args[1] {
case "photo": photo(URL(fileURLWithPath: args[2]), destination)
case "qr": qr(args[2], destination)
default: fail("Неизвестная команда.")
}
