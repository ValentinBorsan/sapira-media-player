#!/usr/bin/env bash
set -euo pipefail
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
export LC_ALL=C
cd "$ROOT"
ID=com.sapiraplayer.Sapira
RUNTIME=26.08
fail() { printf '[FAIL] %s\n' "$*" >&2; exit 1; }
[[ $(uname -s) == Linux && $(uname -m) == x86_64 ]] || fail 'Use an x86_64 Linux host or the GitHub Actions workflow.'
for cmd in node npm flatpak flatpak-builder sha256sum desktop-file-validate appstreamcli readelf; do command -v "$cmd" >/dev/null || fail "Missing tool: $cmd"; done
[[ -x node_modules/.bin/electron-builder ]] || fail 'Run npm ci first (from a trusted checkout).'
version=$(node -p 'require("./package.json").version')
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail 'Expected a stable version x.y.z.'
[[ -f LICENSE ]] || fail 'Project LICENSE is missing; supply the real upstream license.'
OUT="$ROOT/release-flatpak/v$version"
[[ ! -e "$OUT" ]] || fail "Output already exists: $OUT (use a new version or archive the test output before retrying)."
WORK=$(mktemp -d "${TMPDIR:-/tmp}/sapira-flatpak.XXXXXXXX")
trap 'rm -rf -- "$WORK"' EXIT
cp -a packaging/flatpak/. "$WORK/"
cp LICENSE "$WORK/LICENSE"
flatpak remote-add --user --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo
for ref in "org.freedesktop.Platform//$RUNTIME" "org.freedesktop.Sdk//$RUNTIME" "org.electronjs.Electron2.BaseApp//$RUNTIME"; do
  flatpak remote-info --user --arch=x86_64 flathub "$ref" >/dev/null || fail "Missing runtime/base: $ref"
done
# Compile the same upstream app, but only an unpacked Linux build. No publish.
npm run build
node_modules/.bin/electron-builder --linux dir --x64 --config electron-builder.json \
  --config.directories.output="$WORK/packaged" \
  --config.extraMetadata.desktopName="$ID.desktop" --publish never
[[ -x "$WORK/packaged/linux-unpacked/sapira-media-player" ]] || fail 'Expected executable not found in linux-unpacked.'
[[ -f "$WORK/packaged/linux-unpacked/resources/app.asar" || -f "$WORK/packaged/linux-unpacked/resources/app/package.json" ]] || fail 'Electron application payload not found.'
readelf -h "$WORK/packaged/linux-unpacked/sapira-media-player" | grep -q 'Advanced Micro Devices X86-64' || fail 'Unexpected executable architecture.'
mv "$WORK/packaged/linux-unpacked" "$WORK/electron"
desktop-file-validate "$WORK/$ID.desktop"
# Validate the local metadata; screenshots and full store metadata are a later step.
appstreamcli validate --no-net "$WORK/$ID.metainfo.xml"
(cd "$WORK" && flatpak-builder --user --arch=x86_64 --default-branch=stable --install-deps-from=flathub --disable-rofiles-fuse --repo=repo build "$ID.json")
NAME="Sapira-Media-Player-$version-x86_64.flatpak"
flatpak build-bundle --arch=x86_64 --runtime-repo=https://dl.flathub.org/repo/flathub.flatpakrepo "$WORK/repo" "$WORK/$NAME" "$ID" stable
[[ -s "$WORK/$NAME" ]] || fail 'No Flatpak bundle generated.'
(cd "$WORK" && sha256sum "$NAME" > SHA256SUMS.txt && sha256sum -c SHA256SUMS.txt)
mkdir -p "$ROOT/release-flatpak"
mkdir "$OUT"
mv "$WORK/$NAME" "$WORK/SHA256SUMS.txt" "$OUT/"
printf '[PASS] %s\n' "$OUT/$NAME"
printf 'Next: install and test on a Linux desktop; no publication was performed.\n'
