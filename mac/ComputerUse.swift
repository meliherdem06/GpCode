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
        guard let entries = CGWindowListCopyWindowInfo(.optionIncludingWindow, id) as? [[String: Any]],
              let info = entries.first,
              info[kCGWindowNumber as String] as? CGWindowID == id,
              info[kCGWindowIsOnscreen as String] as? Bool == true,
              let pid = info[kCGWindowOwnerPID as String] as? pid_t,
              let app = NSRunningApplication(processIdentifier: pid),
              let started = app.launchDate,
              let dictionary = info[kCGWindowBounds as String] as? [String: Any],
              let bounds = CGRect(dictionaryRepresentation: dictionary as CFDictionary),
              bounds.width > 0, bounds.height > 0 else {
            throw Failure("The selected window is no longer visible. Bring it back or select another window in GpCode.")
        }
        self.pid = pid
        self.owner = "\(pid):\(started.timeIntervalSince1970)"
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
        let window = try Window(request.window)
        if request.action == "inspect" {
            return ["pid": window.pid, "owner": window.owner]
        }
        guard request.owner == window.owner else {
            throw Failure("The selected window changed owner. Select the window again in GpCode.")
        }

        if request.action == "screenshot" {
            return try await capture(request.window, window)
        }
        guard request.action == "click" || request.action == "fill",
              let x = request.x, let y = request.y, x >= 0, y >= 0, x < 1, y < 1,
              request.geometry == window.geometry else {
            throw Failure("The window changed size or position. Take a fresh screenshot.")
        }
        guard AXIsProcessTrusted() else {
            throw Failure("Allow Accessibility for GpCode in macOS System Settings before using window actions.")
        }
        let application = AXUIElementCreateApplication(window.pid)
        guard NSWorkspace.shared.frontmostApplication?.processIdentifier == window.pid,
              let focused = elementAttribute(application, kAXFocusedWindowAttribute),
              let focusedFrame = frame(focused), sameFrame(focusedFrame, window.bounds) else {
            throw Failure("Bring the shared window to the front before using window actions.")
        }

        var hit: AXUIElement?
        let screenX = window.bounds.minX + x * window.bounds.width
        let screenY = window.bounds.minY + y * window.bounds.height
        guard AXUIElementCopyElementAtPosition(application, Float(screenX), Float(screenY), &hit) == .success else {
            throw Failure("No accessible control was found at that position.")
        }
        for _ in 0..<15 {
            guard let target = hit, !CFEqual(target, focused) else { break }
            var targetPid: pid_t = 0
            guard AXUIElementGetPid(target, &targetPid) == .success, targetPid == window.pid,
                  let targetWindow = elementAttribute(target, kAXWindowAttribute), CFEqual(targetWindow, focused) else { break }

            if request.action == "click" {
                var actions: CFArray?
                if AXUIElementCopyActionNames(target, &actions) == .success,
                   (actions as? [String])?.contains(kAXPressAction) == true {
                    guard AXUIElementPerformAction(target, kAXPressAction as CFString) == .success else {
                        throw Failure("The selected control refused the click.")
                    }
                    return [:]
                }
            } else if let role = attribute(target, kAXRoleAttribute) as? String,
                      [kAXTextFieldRole, kAXTextAreaRole, kAXComboBoxRole].contains(role),
                      let text = request.text, text.utf16.count <= 4000 {
                guard attribute(target, kAXSubroleAttribute) as? String != kAXSecureTextFieldSubrole else {
                    throw Failure("Password fields are excluded from window actions.")
                }
                var settable = DarwinBoolean(false)
                guard AXUIElementIsAttributeSettable(target, kAXValueAttribute as CFString, &settable) == .success,
                      settable.boolValue,
                      AXUIElementSetAttributeValue(target, kAXValueAttribute as CFString, text as CFString) == .success else {
                    throw Failure("The selected field does not accept text through Accessibility.")
                }
                return [:]
            }

            hit = elementAttribute(target, kAXParentAttribute)
        }
        throw Failure("No supported control was found at that position in the selected window.")
    }

    @MainActor
    private static func capture(_ id: CGWindowID, _ window: Window) async throws -> [String: Any] {
        guard CGPreflightScreenCaptureAccess() else {
            throw Failure("Allow Screen Recording for GpCode in macOS System Settings before sharing the window.")
        }
        let content = try await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: true)
        guard let target = content.windows.first(where: {
            $0.windowID == id && $0.owningApplication?.processID == window.pid && sameFrame($0.frame, window.bounds)
        }) else { throw Failure("The selected window is unavailable for capture.") }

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
            throw Failure("The selected window changed during capture. Try again.")
        }
        return ["image": png.base64EncodedString(), "width": image.width, "height": image.height, "geometry": window.geometry]
    }
}
