import AppKit

// Vector master, rasterised at native Finder and Retina sizes by the build.
func icon(_ side: Int) throws -> Data {
    let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: side, pixelsHigh: side, bitsPerSample: 8,
        samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    let context = NSGraphicsContext(bitmapImageRep: bitmap)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = context
    let scale = CGFloat(side) / 1024
    context.cgContext.scaleBy(x: scale, y: scale)
    let square = NSBezierPath(roundedRect: NSRect(x: 96, y: 96, width: 832, height: 832), xRadius: 188, yRadius: 188)
    let shadow = NSShadow()
    shadow.shadowOffset = NSSize(width: 0, height: -12 * scale)
    shadow.shadowBlurRadius = 19 * scale
    shadow.shadowColor = .black.withAlphaComponent(0.30)
    shadow.set()
    NSColor.black.setFill()
    square.fill()
    NSShadow().set()
    NSGradient(starting: NSColor(srgbRed: 0.60, green: 1, blue: 0.84, alpha: 1),
               ending: NSColor(srgbRed: 0.18, green: 0.85, blue: 0.70, alpha: 1))!.draw(in: square, angle: -67)
    NSColor(srgbRed: 0.04, green: 0.15, blue: 0.14, alpha: 1).setStroke()
    for x in [295, 542] {
        let path = NSBezierPath()
        path.move(to: NSPoint(x: x, y: 687))
        path.line(to: NSPoint(x: x+182, y: 512))
        path.line(to: NSPoint(x: x, y: 337))
        path.lineWidth = 94
        path.lineCapStyle = .round
        path.lineJoinStyle = .round
        path.stroke()
    }
    NSGraphicsContext.restoreGraphicsState()
    return bitmap.representation(using: .png, properties: [:])!
}
for n in [16, 32, 128, 256, 512] {
    for s in 1...2 {
        let suffix = s == 1 ? "" : "@2x"
        try icon(n*s).write(to: URL(fileURLWithPath: "\(CommandLine.arguments[1])/icon_\(n)x\(n)\(suffix).png"))
    }
}
