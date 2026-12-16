// Disposable target for the packaged helper. Never synthesize system-wide input.
import AppKit
let app = NSApplication.shared
app.setActivationPolicy(.regular)
let panel = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 420, height: 240),
                     styleMask: [.titled, .closable], backing: .buffered, defer: false)
panel.title = "GpCode window test"
let field = NSTextField(frame: NSRect(x: 60, y: 150, width: 300, height: 36))
let button = NSButton(frame: NSRect(x: 100, y: 40, width: 220, height: 50))
button.title = "Check"
class Handler: NSObject {
    @objc func check() {
        print("result:" + field.stringValue)
        fflush(stdout)
    }
}
let handler = Handler()
button.target = handler
button.action = #selector(Handler.check)
panel.contentView!.addSubview(field)
panel.contentView!.addSubview(button)
panel.center()
panel.makeKeyAndOrderFront(nil)
app.activate(ignoringOtherApps: true)
panel.makeFirstResponder(field)
DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
    app.activate(ignoringOtherApps: true)
    panel.makeKeyAndOrderFront(nil)
    panel.makeFirstResponder(field)
}
DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) {
    let bounds = panel.frame
    func location(_ view: NSView) -> [CGFloat] {
        let p = panel.convertPoint(toScreen: view.convert(NSPoint(x: view.bounds.midX, y: view.bounds.midY), to: nil))
        return [(p.x - bounds.minX) / bounds.width, (bounds.maxY - p.y) / bounds.height]
    }
    let info: [String: Any] = ["window": panel.windowNumber, "input": location(field), "button": location(button)]
    print(String(data: try! JSONSerialization.data(withJSONObject: info), encoding: .utf8)!)
    fflush(stdout)
}
app.run()
