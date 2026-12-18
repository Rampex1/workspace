#!/bin/sh
# Name the bundled Electron "Workspace" and give it our icon, so the Dock, ⌘Tab and the menu bar say Workspace.
# Runs after every npm install (postinstall), since a reinstall puts Electron's own back.
set -e
cd "$(dirname "$0")"
app=node_modules/electron/dist/Electron.app
plist=$app/Contents/Info.plist
/usr/libexec/PlistBuddy -c "Set :CFBundleName Workspace" -c "Set :CFBundleDisplayName Workspace" "$plist"
cp icon.icns "$app/Contents/Resources/electron.icns"
codesign --force --deep --sign - "$app" 2>/dev/null  # an edited bundle needs a fresh ad-hoc signature to launch on Apple silicon
touch "$app"
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$app" 2>/dev/null || true

# The Spotlight launcher from the README keeps its own copy of the icon: give it the current one too.
launcher=$HOME/Applications/Workspace.app
if [ -d "$launcher" ]; then
  cp icon.icns "$launcher/Contents/Resources/applet.icns"
  codesign --force --deep --sign - "$launcher" 2>/dev/null || true
  touch "$launcher"
  /System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$launcher" 2>/dev/null || true
fi
