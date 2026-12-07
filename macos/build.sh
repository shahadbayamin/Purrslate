#!/bin/bash
set -e
cd "$(dirname "$0")"
APP_NAME="Purrslate"
INSTALL_DIR="$HOME/Applications"; mkdir -p "$INSTALL_DIR"
APP="$INSTALL_DIR/$APP_NAME.app"
APP_ID="local.purrslate.app"; EXT_ID="local.purrslate.app.Extension"; EXT_EXEC="PurrslateExtension"
ROOT="$(cd .. && pwd)"   # repo root = the web extension
rm -rf "./$APP_NAME.app" "$APP"
APPC="$APP/Contents"; EXT="$APPC/PlugIns/Extension.appex"; EXTC="$EXT/Contents"
mkdir -p "$APPC/MacOS" "$APPC/Resources" "$EXTC/MacOS" "$EXTC/Resources"
echo "🔨 building app + extension (swiftc)..."
swiftc -O App.swift -o "$APPC/MacOS/$APP_NAME" -framework Cocoa -framework SafariServices
swiftc -O ExtensionHandler.swift -o "$EXTC/MacOS/$EXT_EXEC" -framework Foundation -framework SafariServices -Xlinker -e -Xlinker _NSExtensionMain
cat > "$APPC/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
 <key>CFBundleExecutable</key><string>$APP_NAME</string>
 <key>CFBundleIdentifier</key><string>$APP_ID</string>
 <key>CFBundleName</key><string>$APP_NAME</string>
 <key>CFBundleDisplayName</key><string>Purrslate</string>
 <key>CFBundleIconFile</key><string>AppIcon</string>
 <key>CFBundlePackageType</key><string>APPL</string>
 <key>CFBundleShortVersionString</key><string>2.3.4</string>
 <key>CFBundleVersion</key><string>1</string>
 <key>LSMinimumSystemVersion</key><string>11.0</string>
</dict></plist>
EOF
cat > "$EXTC/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
 <key>CFBundleExecutable</key><string>$EXT_EXEC</string>
 <key>CFBundleIdentifier</key><string>$EXT_ID</string>
 <key>CFBundleName</key><string>Purrslate</string>
 <key>CFBundlePackageType</key><string>XPC!</string>
 <key>CFBundleShortVersionString</key><string>2.3.4</string>
 <key>CFBundleVersion</key><string>1</string>
 <key>LSMinimumSystemVersion</key><string>11.0</string>
 <key>NSExtension</key><dict>
  <key>NSExtensionPointIdentifier</key><string>com.apple.Safari.web-extension</string>
  <key>NSExtensionPrincipalClass</key><string>SafariWebExtensionHandler</string>
 </dict>
</dict></plist>
EOF
echo "📦 copying web extension from repo root..."
for item in manifest.json background.js content-scripts icons popup styles; do
  [ -e "$ROOT/$item" ] && cp -R "$ROOT/$item" "$EXTC/Resources/"
done
echo "🐱 generating app icon..."
if [ -f "AppIcon-1024.png" ]; then
  IS="$(mktemp -d)/AppIcon.iconset"; mkdir -p "$IS"
  for s in 16 32 128 256 512; do sips -z $s $s AppIcon-1024.png --out "$IS/icon_${s}x${s}.png" >/dev/null 2>&1; d=$((s*2)); sips -z $d $d AppIcon-1024.png --out "$IS/icon_${s}x${s}@2x.png" >/dev/null 2>&1; done
  iconutil -c icns "$IS" -o "$APPC/Resources/AppIcon.icns" 2>/dev/null || true
fi
codesign --force --sign - "$EXT" 2>/dev/null || true
codesign --force --deep --sign - "$APP" 2>/dev/null || true
touch "$APP"
open "$APP"
echo "✅ installed to ~/Applications/Purrslate.app"
