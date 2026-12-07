import SafariServices

@objc(SafariWebExtensionHandler)
final class SafariWebExtensionHandler: NSObject, NSExtensionRequestHandling {
    func beginRequest(with context: NSExtensionContext) {
        let response = NSExtensionItem()
        response.userInfo = [ "message": [ "ok": true ] ]
        context.completeRequest(returningItems: [response], completionHandler: nil)
    }
}
