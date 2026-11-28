#!/bin/bash
set -euo pipefail
root=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
destination=${1:?Usage: build-macos.sh output-directory [universal|arm64|x86_64]}
mode=${2:-universal}
case "$mode" in universal) architectures=(arm64 x86_64);; arm64|x86_64) architectures=("$mode");; *) exit 2;; esac
mkdir -p "$destination"
destination=$(cd "$destination" && pwd)
work=$(mktemp -d "${TMPDIR:-/tmp}/pdf-animator-build.XXXXXX")
trap 'rm -r "$work"' EXIT
app="$work/PDF Animator.app"
appTarget="$destination/PDF Animator.app"
[ ! -e "$appTarget" ] || { echo "Output already exists: $appTarget" >&2; exit 1; }
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cat > "$app/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
 <key>CFBundleExecutable</key><string>PDFAnimator</string>
 <key>CFBundleIdentifier</key><string>com.pdfanimator.workbench.native</string>
 <key>CFBundleName</key><string>PDF Animator</string>
 <key>CFBundleDisplayName</key><string>PDF Animator</string>
 <key>CFBundlePackageType</key><string>APPL</string>
 <key>CFBundleDevelopmentRegion</key><string>en</string>
 <key>CFBundleLocalizations</key><array><string>en</string><string>zh-Hans</string><string>ja</string><string>de</string><string>fr</string><string>es</string></array>
 <key>CFBundleShortVersionString</key><string>0.5.0</string>
 <key>CFBundleVersion</key><string>5</string>
 <key>CFBundleIconFile</key><string>AppIcon</string>
 <key>LSMinimumSystemVersion</key><string>13.0</string>
 <key>NSHighResolutionCapable</key><true/>
 <key>NSPrincipalClass</key><string>NSApplication</string>
 <key>CFBundleDocumentTypes</key><array><dict>
  <key>CFBundleTypeName</key><string>PDF</string>
  <key>CFBundleTypeRole</key><string>Viewer</string>
  <key>LSHandlerRank</key><string>Alternate</string>
  <key>LSItemContentTypes</key><array><string>com.adobe.pdf</string><string>public.jpeg</string><string>public.png</string><string>public.svg-image</string></array>
 </dict></array>
</dict></plist>
PLIST
icon="$root/macos/Resources/AppIcon.png"
mkdir "$work/AppIcon.iconset"
for size in 16 32 128 256 512; do
 sips -z "$size" "$size" "$icon" --out "$work/AppIcon.iconset/icon_${size}x${size}.png" >/dev/null
 scale=$((size*2))
 sips -z "$scale" "$scale" "$icon" --out "$work/AppIcon.iconset/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns -o "$app/Contents/Resources/AppIcon.icns" "$work/AppIcon.iconset"
cp "$root/macos/Resources/PDFAnimatorMark.png" "$root/macos/Resources/GitHubMark.svg" "$root/macos/Resources/Octicons-LICENSE.txt" "$app/Contents/Resources/"
cp "$root/../LICENSE" "$app/Contents/Resources/PDF-Animator-LICENSE.txt"
for arch in "${architectures[@]}"; do
 target="$arch-apple-macosx13.0"
 xcrun clang++ -target "$target" -std=c++17 -O2 -Wall -Wextra -Werror -I "$root/core/include" -c "$root/core/src/literature_scene.cpp" -o "$work/$arch.o"
 xcrun swiftc -target "$target" -swift-version 5 -O -import-objc-header "$root/core/include/literature_scene.h" "$root"/macos/App/*.swift "$root"/macos/Renderer/*.swift "$work/$arch.o" -lc++ -o "$work/PDFAnimator-$arch"
done
if [ "$mode" = universal ]; then
 lipo -create "$work/PDFAnimator-arm64" "$work/PDFAnimator-x86_64" -output "$app/Contents/MacOS/PDFAnimator"
else
 cp "$work/PDFAnimator-$mode" "$app/Contents/MacOS/PDFAnimator"
fi
codesign --force --sign "${PDF_ANIMATOR_SIGN_ID:--}" "$app"
codesign --verify --strict "$app"
mv "$app" "$appTarget"
lipo -archs "$appTarget/Contents/MacOS/PDFAnimator"
printf 'BUILT %s\n' "$appTarget"
