import Cocoa
import SafariServices

let EXT_ID = "local.purrslate.app.Extension"

final class AppDelegate: NSObject, NSApplicationDelegate {
    func applicationDidFinishLaunching(_ n: Notification) {
        NSApp.activate(ignoringOtherApps: true)

        let a = NSAlert()
        a.messageText = "Purrslate 🐱"
        a.informativeText = "اختر المتصفح لتفعيل الإضافة:\nChoose your browser to enable the extension."
        a.addButton(withTitle: "Safari")
        a.addButton(withTitle: "Google Chrome")
        a.addButton(withTitle: "إغلاق / Close")

        switch a.runModal() {
        case .alertFirstButtonReturn:
            openSafari()
        case .alertSecondButtonReturn:
            openChromeExtensions()
            revealWebFolder()
            NSApp.terminate(nil)
        default:
            NSApp.terminate(nil)
        }
    }

    func openSafari() {
        // افتح سفاري أولاً
        NSWorkspace.shared.launchApplication("Safari")
        // حاول تفتح إعدادات الإضافة مباشرة
        SFSafariApplication.showPreferencesForExtension(withIdentifier: EXT_ID) { error in
            DispatchQueue.main.async {
                if error != nil {
                    let b = NSAlert()
                    b.messageText = "فعّل Purrslate في سفاري"
                    b.informativeText = """
                    افتح: Safari ← الإعدادات (⌘،) ← الإضافات ← فعّل Purrslate.

                    إذا ما ظهرت الإضافة:
                    Safari ← الإعدادات ← متقدّم ← ✔︎ إظهار قائمة التطوير،
                    ثم قائمة Develop ← ✔︎ Allow Unsigned Extensions.
                    """
                    b.addButton(withTitle: "تمام")
                    b.runModal()
                }
                NSApp.terminate(nil)
            }
        }
    }

    func openChromeExtensions() {
        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/usr/bin/open")
        p.arguments = ["-a", "Google Chrome", "chrome://extensions"]
        try? p.run()
    }

    func revealWebFolder() {
        let res = Bundle.main.bundleURL
            .appendingPathComponent("Contents/PlugIns/Extension.appex/Contents/Resources")
        NSWorkspace.shared.activateFileViewerSelecting([res])
    }
}

let app = NSApplication.shared
let d = AppDelegate()
app.delegate = d
app.setActivationPolicy(.regular)
app.run()
