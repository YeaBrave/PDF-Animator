#!/bin/bash
# Windows x64 PE and install bundle, cross-compiled. Build tools are not shipped.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../.." && pwd)"
out="${1:-$root/../native-deliverables}"
cache="${NATIVE_WINDOWS_CACHE:-${TMPDIR:-/tmp}/literature-native-windows}"
mkdir -p "$out" "$cache"; out="$(cd "$out" && pwd)"; cache="$(cd "$cache" && pwd)"
jobs="${JOBS:-8}"
fetch() {
  local url="$1" file="$2" digest="$3"
  if ! [ -f "$file" ]; then curl -fLsS --retry 2 "$url" -o "$file.partial"; mv "$file.partial" "$file"; fi
  printf '%s  %s\n' "$digest" "$file" | shasum -a 256 -c - >/dev/null
}
tc="${WIN_CROSS_BIN:-$cache/llvm-mingw-20261117-ucrt-macos-universal/bin}"
if ! [ -x "$tc/x86_64-w64-mingw32-clang++" ]; then
  fetch 'https://github.com/mstorsjo/llvm-mingw/releases/download/20261117/llvm-mingw-20261117-ucrt-macos-universal.tar.xz' "$cache/toolchain.tar.xz" 98d340bbb8d46b09ad6886ffba88bd9d5415e131c316de48e6bd7647377446aa
  tar -xJf "$cache/toolchain.tar.xz" -C "$cache"
fi
export PATH="$tc:$PATH"
fetch 'https://files.pythonhosted.org/packages/fe/7f/8aa446529fa14523e5c18f89e823afc95526689f76a75efe68a82a10d850/pypdfium2-5.15.2-py3-none-win_amd64.whl' "$cache/pdfium.whl" 74d1bace34fb01c660d0b64344d5a4b7d276942b7c6623c88ab59ea21c5acfbd
fetch 'https://ffmpeg.org/releases/ffmpeg-9.0.2.tar.xz' "$cache/ffmpeg-9.0.2.tar.xz" 8c3850283eb25fa026482078a04051e0be17347b09ef81a0849bec15a96e002e
fetch 'https://codeload.github.com/cisco/openh264/tar.gz/refs/tags/v2.6.0' "$cache/openh264-2.6.0.tar.gz" 558544ad358283a7ab2930d69a9ceddf913f4a51ee9bf1bfb9e377322af81a69
[ -d "$cache/ffmpeg-9.0.2" ] || tar -xJf "$cache/ffmpeg-9.0.2.tar.xz" -C "$cache"
[ -d "$cache/openh264-2.6.0" ] || tar -xf "$cache/openh264-2.6.0.tar.gz" -C "$cache"
if ! [ -f "$cache/openh264-prefix/lib/libopenh264.a" ]; then
  make -C "$cache/openh264-2.6.0" -j"$jobs" OS=mingw_nt ARCH=x86_64 USE_ASM=No CC=x86_64-w64-mingw32-clang CXX=x86_64-w64-mingw32-clang++ AR=llvm-ar PREFIX="$cache/openh264-prefix" install-static
fi
fetch 'https://codeload.github.com/FFmpeg/nv-codec-headers/tar.gz/refs/tags/n11.1.5.3' "$cache/nv-codec-headers-n11.1.5.3.tar.gz" 7e7fe9ecd3cb517698a7dde7885935f8616d13c6382dfd722bf3652a985d7fe1
fetch 'https://codeload.github.com/sammycage/lunasvg/tar.gz/refs/tags/v3.5.0' "$cache/lunasvg-3.5.0.tar.gz" 1abf1472ee6c4d19797916e8cc3c2e4b628e0d81178ffac60bdb0d457e32c690
[ -d "$cache/nv-codec-headers-n11.1.5.3" ] || tar xf "$cache/nv-codec-headers-n11.1.5.3.tar.gz" -C "$cache"
make -s -C "$cache/nv-codec-headers-n11.1.5.3" PREFIX="$cache/nv11" install
svg="$cache/lunasvg-3.5.0"; [ -d "$svg" ] || tar xf "$cache/lunasvg-3.5.0.tar.gz" -C "$cache"
mkdir -p "$cache/svg-obj"
if ! [ -f "$cache/svg-obj/libsvg.a" ]; then
  for src in "$svg"/plutovg/source/*.c; do
    x86_64-w64-mingw32-clang -O2 -DPLUTOVG_BUILD_STATIC -I"$svg/plutovg/include" -c "$src" -o "$cache/svg-obj/$(basename "$src").o"
  done
  for src in "$svg"/source/*.cpp; do
    x86_64-w64-mingw32-clang++ -std=c++17 -O2 -DLUNASVG_BUILD_STATIC -DPLUTOVG_BUILD_STATIC -I"$svg/include" -I"$svg/plutovg/include" -c "$src" -o "$cache/svg-obj/$(basename "$src").o"
  done
  llvm-ar rcs "$cache/svg-obj/libsvg.a" "$cache"/svg-obj/*.o
fi
b="$cache/ffmpeg-lgpl-nv11"; mkdir -p "$b"
(
 cd "$b"
 if ! [ -x ffmpeg.exe ] || ! grep -q '#define CONFIG_LIBOPENH264_ENCODER 1' config_components.h; then
  PKG_CONFIG_LIBDIR="$cache/openh264-prefix/lib/pkgconfig:$cache/nv11/lib/pkgconfig" "$cache/ffmpeg-9.0.2/configure" \
   --target-os=mingw32 --arch=x86_64 --cross-prefix=x86_64-w64-mingw32- \
   --cc=x86_64-w64-mingw32-clang --cxx=x86_64-w64-mingw32-clang++ \
   --disable-autodetect --disable-everything --disable-network --disable-doc --disable-debug \
   --disable-ffplay --disable-avdevice --disable-x86asm --enable-mediafoundation --enable-d3d11va \
   --enable-libopenh264 --enable-ffnvcodec --enable-nvenc --pkg-config="$(command -v pkg-config)" --pkg-config-flags=--static \
   --enable-encoder=h264_nvenc,h264_mf,libopenh264,prores_ks --enable-decoder=rawvideo,h264,prores \
   --enable-demuxer=rawvideo,mov --enable-muxer=mp4,mov --enable-protocol=file,pipe \
   --enable-filter=format,scale,buffer,buffersink --extra-ldflags=-static --extra-libs=-lc++
  make -j"$jobs"
 fi
)
stage="$(mktemp -d "$out/.win-stage.XXXXXX")"
trap 'rm -rf "$stage"' EXIT
app="$stage/文献动效工作台"
mkdir -p "$app/Licenses" "$app/runtime"
x86_64-w64-mingw32-windres -I "$here" "$here/version.rc" -O coff -o "$stage/version.o"
x86_64-w64-mingw32-clang++ -std=c++20 -O2 -municode -mwindows -static -DUNICODE -D_UNICODE -D_WIN32_WINNT=0x0A00 \
  -DLUNASVG_BUILD_STATIC -I"$svg/include" -I"$root/desktop-native/core/include" "$here/main.cpp" "$here/render.cpp" "$root/desktop-native/core/src/literature_scene.cpp" \
  "$cache/svg-obj/libsvg.a" "$stage/version.o" -o "$app/文献动效工作台.exe" -ld2d1 -ld3d11 -ldxgi -lwindowscodecs -lgdiplus -lcomctl32 -lcomdlg32 -lole32 -lshell32 -luuid -lgdi32 -luser32 -ladvapi32 -lwinhttp
cp "$b/ffmpeg.exe" "$app/runtime/"
cp "$here/assets/SourceHanSansSC-Regular.otf" "$app/runtime/"
cp "$svg/LICENSE" "$app/Licenses/LunaSVG.txt"; cp "$svg/plutovg/LICENSE" "$app/Licenses/PlutoVG.txt"; cp "$svg/plutovg/source/FTL.TXT" "$app/Licenses/"
cp "$cache/nv-codec-headers-n11.1.5.3/README" "$app/Licenses/NV-codec-headers.txt"
unzip -p "$cache/pdfium.whl" pypdfium2_raw/pdfium.dll > "$app/runtime/pdfium.dll"
unzip -q "$cache/pdfium.whl" 'pypdfium2-*.dist-info/licenses/*' -d "$app/Licenses"
cp "$cache/ffmpeg-9.0.2/COPYING.LGPLv2.1" "$app/Licenses/FFmpeg.txt"
cp "$cache/openh264-2.6.0/LICENSE" "$app/Licenses/OpenH264.txt"
cp "$here/README.md" "$app/README.txt"
cp "$root/LICENSE" "$app/Licenses/PDF-Animator-MIT.txt"
cp "$here/third-party/ReactTimelineEditor-LICENSE.txt" "$here/third-party/Octicons-LICENSE.txt" "$here/third-party/SourceHanSans-OFL.txt" "$app/Licenses/"
cp "$here/build.sh" "$app/Licenses/Build-FFmpeg-and-OpenH264.sh"
(
  cd "$stage"
  python3 - <<'ZIP'
import zipfile,pathlib
with zipfile.ZipFile('PDF-Animator-Windows-x64.zip','w',zipfile.ZIP_DEFLATED) as z:
 for f in pathlib.Path('文献动效工作台').rglob('*'):
  if f.is_file():z.write(f)
ZIP
)
mv "$stage/PDF-Animator-Windows-x64.zip" "$out/文献动效工作台-Windows-x64-便携版.zip"
mkdir -p "$stage/encoder-source"
cp "$cache/ffmpeg-9.0.2.tar.xz" "$cache/openh264-2.6.0.tar.gz" "$cache/nv-codec-headers-n11.1.5.3.tar.gz" "$cache/lunasvg-3.5.0.tar.gz" "$here/build.sh" "$stage/encoder-source/"
(cd "$stage/encoder-source" && zip -q "$out/第三方编码器对应源码.zip" ./*)
if [ -n "${MAKENSIS:-}" ]; then
  "$MAKENSIS" "-DAPP=$app" "-DOUTPUT=$out/文献动效工作台-Windows-x64-安装包.exe" "$here/setup.nsi"
elif command -v makensis >/dev/null; then
  makensis "-DAPP=$app" "-DOUTPUT=$out/文献动效工作台-Windows-x64-安装包.exe" "$here/setup.nsi"
fi
file "$app/文献动效工作台.exe" "$app/runtime/pdfium.dll" "$app/runtime/ffmpeg.exe"
echo "Windows package: $out/文献动效工作台-Windows-x64-便携版.zip"
