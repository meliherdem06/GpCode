import AppKit
import ApplicationServices
import ScreenCaptureKit

private struct Request: Decodable {
    let action: String
    let window: CGWindowID
    let owner: String?
    let geometry: [Double]?
    let x: Double?
    let y: Double?
    let text: String?
    let background: Bool?
    let direction: String?
}

private struct Failure: LocalizedError {
    let message: String
    var errorDescription: String? { message }
    init(_ message: String) { self.message = message }
}

private struct Window {
    let pid: pid_t
    let owner: String
    let bounds: CGRect

    var geometry: [Double] {
        [bounds.minX, bounds.minY, bounds.width, bounds.height]
    }

    init(_ id: CGWindowID) throws {
        // The on-screen list excludes hidden/minimized windows even when
        // kCGWindowIsOnscreen is absent from an individual window description.
        guard let entries = CGWindowListCopyWindowInfo(.optionOnScreenOnly, kCGNullWindowID) as? [[String: Any]],
              let info = entries.first(where: { ($0[kCGWindowNumber as String] as? NSNumber)?.uint32Value == id }) else {
            throw Failure("Seçilen pencere görünmüyor. Pencereyi aç veya yeniden seç.")
        }
        guard let pid = (info[kCGWindowOwnerPID as String] as? NSNumber)?.int32Value, pid > 0 else {
            throw Failure("Pencere sahibi belirlenemedi.")
        }
        guard let dictionary = info[kCGWindowBounds as String] as? [String: Any],
              let bounds = CGRect(dictionaryRepresentation: dictionary as CFDictionary),
              bounds.width > 0, bounds.height > 0 else {
            throw Failure("Pencere boyutları okunamadı.")
        }
        // NSRunningApplication.launchDate can be nil for an unbundled app.
        // Bind approval to the kernel's process start time even if a PID is reused.
        var process = proc_bsdinfo()
        let size = Int32(MemoryLayout<proc_bsdinfo>.size)
        guard proc_pidinfo(pid, PROC_PIDTBSDINFO, 0, &process, size) == size else {
            throw Failure("Pencere sahibinin başlangıç zamanı doğrulanamadı.")
        }
        self.pid = pid
        self.owner = "\(pid):\(process.pbi_start_tvsec):\(process.pbi_start_tvusec)"
        self.bounds = bounds
    }
}

private func attribute(_ element: AXUIElement, _ key: String) -> CFTypeRef? {
    var value: CFTypeRef?
    guard AXUIElementCopyAttributeValue(element, key as CFString, &value) == .success else { return nil }
    return value
}

private func elementAttribute(_ element: AXUIElement, _ key: String) -> AXUIElement? {
    guard let value = attribute(element, key), CFGetTypeID(value) == AXUIElementGetTypeID() else { return nil }
    return (value as! AXUIElement)
}

private func frame(_ element: AXUIElement) -> CGRect? {
    guard let position = attribute(element, kAXPositionAttribute),
          let size = attribute(element, kAXSizeAttribute),
          CFGetTypeID(position) == AXValueGetTypeID(), CFGetTypeID(size) == AXValueGetTypeID() else { return nil }
    var point = CGPoint.zero
    var dimensions = CGSize.zero
    guard AXValueGetValue(position as! AXValue, .cgPoint, &point),
          AXValueGetValue(size as! AXValue, .cgSize, &dimensions) else { return nil }
    return CGRect(origin: point, size: dimensions)
}

private func sameFrame(_ a: CGRect, _ b: CGRect) -> Bool {
    abs(a.minX - b.minX) <= 2 && abs(a.minY - b.minY) <= 2 &&
        abs(a.width - b.width) <= 2 && abs(a.height - b.height) <= 2
}

private func usable(_ app: NSRunningApplication) -> Bool {
    app.processIdentifier != getppid() && ![
        "com.apple.SecurityAgent", "com.apple.systempreferences", "com.apple.UserNotificationCenter",
        "com.apple.loginwindow", "com.apple.LocalAuthentication.UIAgent"
    ].contains(app.bundleIdentifier ?? "")
}

@main
struct ComputerUse {
    @MainActor
    static func main() async {
        let result: [String: Any]
        do {
            let request = try JSONDecoder().decode(Request.self, from: FileHandle.standardInput.readDataToEndOfFile())
            result = try await execute(request)
        } catch {
            result = ["error": error.localizedDescription]
        }
        if let data = try? JSONSerialization.data(withJSONObject: result) {
            FileHandle.standardOutput.write(data)
        }
    }

    @MainActor
    private static func execute(_ request: Request) async throws -> [String: Any] {
        if request.action == "permissions" {
            return ["screen": CGPreflightScreenCaptureAccess(), "accessibility": AXIsProcessTrusted()]
        }
        if request.window == 0 && request.owner == "main-display" {
            return try await desktop(request)
        }
        let window = try Window(request.window)
        if request.action == "inspect" {
            return ["pid": window.pid, "owner": window.owner]
        }
        guard request.owner == window.owner else {
            throw Failure("Pencerenin sahibi değişti. Pencereyi yeniden seç.")
        }

        var backgroundWindow: AXUIElement?
        if request.background == true {
            guard CGPreflightScreenCaptureAccess(), AXIsProcessTrusted(),
                  CGDisplayBounds(CGMainDisplayID()).contains(CGPoint(x: window.bounds.midX, y: window.bounds.midY)),
                  let app = NSRunningApplication(processIdentifier: window.pid), usable(app),
                  app.activationPolicy == .regular else { throw Failure("Uygulama artık erişilebilir değil.") }
            if request.action != "screenshot" {
                let ax = AXUIElementCreateApplication(window.pid)
                let windows = attribute(ax, kAXWindowsAttribute) as? [AXUIElement] ?? []
                let matches = windows.filter { element in
                    guard let rect = frame(element) else { return false }
                    return sameFrame(rect, window.bounds)
                }
                guard matches.count == 1, let selected = matches.first else {
                    throw Failure("Pencere ayırt edilemedi. Ana ekrandan yeni görüntü al.")
                }
                if request.action == "focus_window" {
                    guard app.activate(options: []),
                          AXUIElementPerformAction(selected, kAXRaiseAction as CFString) == .success else {
                        throw Failure("Pencere öne getirilemedi. Yeniden görüntü al.")
                    }
                    return [:]
                }
                backgroundWindow = selected
            }
        }
        if request.action == "screenshot" {
            return try await capture(request.window, window)
        }
        guard ["click","fill","type","scroll"].contains(request.action),
              let x = request.x, let y = request.y, x >= 0, y >= 0, x < 1, y < 1,
              request.geometry == window.geometry else {
            throw Failure("Pencerenin boyutu veya konumu değişti. Yeniden görüntü al.")
        }
        guard AXIsProcessTrusted() else {
            throw Failure("Sistem Ayarları’nda GpCode için Erişilebilirlik izni ver.")
        }
        let application = AXUIElementCreateApplication(window.pid)
        guard (backgroundWindow != nil || NSWorkspace.shared.frontmostApplication?.processIdentifier == window.pid),
              let focused = backgroundWindow ?? elementAttribute(application, kAXFocusedWindowAttribute),
              let focusedFrame = frame(focused), sameFrame(focusedFrame, window.bounds) else {
            throw Failure("Paylaşılan pencereyi öne getir.")
        }

        var hit: AXUIElement?
        let screenX = window.bounds.minX + x * window.bounds.width
        let screenY = window.bounds.minY + y * window.bounds.height
        guard AXUIElementCopyElementAtPosition(application, Float(screenX), Float(screenY), &hit) == .success else {
            throw Failure("Bu konumda erişilebilir bir denetim bulunamadı.")
        }
        return try operate(request, hit: hit, application: application, pid: window.pid, focused: focused)
    }

    @MainActor
    private static func operate(_ request: Request, hit first: AXUIElement?, application: AXUIElement, pid: pid_t, focused: AXUIElement?) throws -> [String: Any] {
        var hit = first
        for _ in 0..<15 {
            guard let target = hit else { break }
            if let focused, CFEqual(target, focused) { break }
            var targetPid: pid_t = 0
            guard AXUIElementGetPid(target, &targetPid) == .success, targetPid == pid else { break }
            if let focused {
                guard let targetWindow = elementAttribute(target, kAXWindowAttribute), CFEqual(targetWindow, focused) else { break }
            }
            if attribute(target, kAXSubroleAttribute) as? String == kAXSecureTextFieldSubrole {
                throw Failure("Parola alanı kullanılamaz.")
            }

            if request.action == "scroll" {
                if let bar = elementAttribute(target, kAXVerticalScrollBarAttribute),
                   let value = attribute(bar, kAXValueAttribute) as? NSNumber {
                    let next = min(1, max(0, value.doubleValue + (request.direction == "up" ? -0.15 : 0.15)))
                    if AXUIElementSetAttributeValue(bar, kAXValueAttribute as CFString, NSNumber(value: next)) == .success {
                        return [:]
                    }
                }
                let action = request.direction == "up" ? "AXScrollUpByPage" : "AXScrollDownByPage"
                if AXUIElementPerformAction(target, action as CFString) == .success { return [:] }
            } else if request.action == "click" {
                if let role = attribute(target, kAXRoleAttribute) as? String,
                   [kAXTextFieldRole, kAXTextAreaRole,kAXComboBoxRole].contains(role),
                   AXUIElementSetAttributeValue(target, kAXFocusedAttribute as CFString, kCFBooleanTrue) == .success {
                    return [:]
                }
                var actions: CFArray?
                if AXUIElementCopyActionNames(target, &actions) == .success,
                   (actions as? [String])?.contains(kAXPressAction) == true {
                    guard AXUIElementPerformAction(target, kAXPressAction as CFString) == .success else {
                        throw Failure("Seçilen denetim tıklamayı reddetti.")
                    }
                    return [:]
                }
            } else if let role = attribute(target, kAXRoleAttribute) as? String,
                      [kAXTextFieldRole, kAXTextAreaRole, kAXComboBoxRole].contains(role),
                      let text = request.text, text.utf16.count <= 4000 {
                guard attribute(target, kAXSubroleAttribute) as? String != kAXSecureTextFieldSubrole else {
                    throw Failure("Parola alanlarına yazılamaz.")
                }
                // AX targets the approved control directly. Never send global keystrokes.
                let insert = request.action == "type"
                if insert {
                    guard let field = elementAttribute(application, kAXFocusedUIElementAttribute),
                          CFEqual(field, target) else {
                        throw Failure("Önce paylaşılan penceredeki metin alanına odaklan.")
                    }
                }
                let key = (insert ? kAXSelectedTextAttribute : kAXValueAttribute) as CFString
                var settable = DarwinBoolean(false)
                guard AXUIElementIsAttributeSettable(target, key, &settable) == .success,
                      settable.boolValue,
                      AXUIElementSetAttributeValue(target, key, text as CFString) == .success else {
                    throw Failure("Seçilen alan Erişilebilirlik üzerinden metin girişini desteklemiyor.")
                }
                return [:]
            }

            hit = elementAttribute(target, kAXParentAttribute)
        }
        throw Failure("Bu konumda desteklenen bir denetim bulunamadı.")
    }

    @MainActor
    private static func desktop(_ request: Request) async throws -> [String: Any] {
        guard CGPreflightScreenCaptureAccess(), AXIsProcessTrusted() else {
            throw Failure("Ekran Kaydı ve Erişilebilirlik izinlerini kontrol et.")
        }
        let id = CGMainDisplayID()
        let bounds = CGDisplayBounds(id)
        if request.action == "list_windows" {
            let content = try await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: true)
            let windows: [[String: Any]] = content.windows.compactMap { item in
                guard item.windowLayer == 0, item.frame.width > 40, item.frame.height > 30,
                      bounds.contains(CGPoint(x: item.frame.midX, y: item.frame.midY)),
                      let owner = item.owningApplication,
                      let app = NSRunningApplication(processIdentifier: owner.processID),
                      app.activationPolicy == .regular, usable(app),
                      let window = try? Window(item.windowID), window.pid == owner.processID else { return nil }
                return ["window":item.windowID, "owner":window.owner, "app":owner.applicationName]
            }
            return ["windows":windows]
        }
        let geometry: [Double] = [Double(id),bounds.minX,bounds.minY,bounds.width,bounds.height]
        if request.action == "screenshot" {
            let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: true)
            guard let display = content.displays.first(where: { $0.displayID == id }) else {
                throw Failure("Ana ekran bulunamadı.")
            }
            let config = SCStreamConfiguration()
            let scale = min(1, 1600 / max(bounds.width,bounds.height))
            config.width = max(1, Int(bounds.width * scale))
            config.height = max(1, Int(bounds.height * scale))
            config.showsCursor = false
            // Do not feed the status strip or animated pointer back to the model.
            let overlays = content.windows.filter {
                $0.owningApplication?.processID == getppid() && $0.windowLayer > 0
            }
            let filter = SCContentFilter(display: display, excludingWindows: overlays)
            let image = try await SCScreenshotManager.captureImage(contentFilter: filter, configuration: config)
            guard id == CGMainDisplayID(), bounds == CGDisplayBounds(id),
                  let png = NSBitmapImageRep(cgImage:image).representation(using:.png,properties:[:]) else {
                throw Failure("Ana ekran değişti. Yeniden görüntü al.")
            }
            return ["image":png.base64EncodedString(),"width":image.width,"height":image.height,"geometry":geometry]
        }
        guard ["click","fill","type","scroll"].contains(request.action), request.geometry == geometry,
              let x = request.x, let y = request.y, (0..<1).contains(x), (0..<1).contains(y) else {
            throw Failure("Ana ekrandan yeni görüntü al.")
        }
        var hit: AXUIElement?
        var pid: pid_t = 0
        let system = AXUIElementCreateSystemWide()
        guard AXUIElementCopyElementAtPosition(system, Float(bounds.minX+x*bounds.width), Float(bounds.minY+y*bounds.height), &hit) == .success,
              let target = hit, AXUIElementGetPid(target, &pid) == .success, pid > 0, pid != getppid(),
              let app = NSRunningApplication(processIdentifier: pid),
              usable(app) else {
            throw Failure("Bu ekran öğesine erişilemiyor. Sistem izinlerini kendin onayla.")
        }
        if request.action == "click" && !app.isActive && app.activationPolicy == .regular {
            guard app.activate(options: []) else { throw Failure("Uygulama öne getirilemedi.") }
            // Activation may rearrange windows. Resolve the control again on the next frame.
            return [:]
        }
        return try operate(request, hit:target, application:AXUIElementCreateApplication(pid), pid:pid, focused:nil)
    }

    @MainActor
    private static func capture(_ id: CGWindowID, _ window: Window) async throws -> [String: Any] {
        guard CGPreflightScreenCaptureAccess() else {
            throw Failure("Sistem Ayarları’nda GpCode için Ekran Kaydı izni ver.")
        }
        let content = try await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: true)
        guard let target = content.windows.first(where: {
            $0.windowID == id && $0.owningApplication?.processID == window.pid && sameFrame($0.frame, window.bounds)
        }) else { throw Failure("Seçilen pencerenin görüntüsü alınamıyor.") }

        let settings = SCStreamConfiguration()
        let scale = min(1, 1400 / max(window.bounds.width, window.bounds.height))
        settings.width = max(1, Int(window.bounds.width * scale))
        settings.height = max(1, Int(window.bounds.height * scale))
        settings.showsCursor = false
        settings.ignoreShadowsSingleWindow = true
        let filter = SCContentFilter(desktopIndependentWindow: target)
        let image = try await SCScreenshotManager.captureImage(contentFilter: filter, configuration: settings)
        let after = try Window(id)
        guard after.owner == window.owner, after.geometry == window.geometry,
              let png = NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:]) else {
            throw Failure("Görüntü alınırken pencere değişti. Yeniden dene.")
        }
        return ["image": png.base64EncodedString(), "width": image.width, "height": image.height, "geometry": window.geometry]
    }
}
