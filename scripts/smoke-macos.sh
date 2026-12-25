#!/usr/bin/env bash
# Opens the app straight from its disk image and checks that it stays open.
# Usage: smoke-macos.sh <dmg> <x86_64|arm64>
set -euo pipefail
dmg=$1
arch=$2
mount=$(mktemp -d)

hdiutil verify -quiet "$dmg"
hdiutil attach -quiet -nobrowse -readonly -mountpoint "$mount" "$dmg"
trap 'kill "${pid:-}" 2>/dev/null || true; sleep 1; hdiutil detach -quiet -force "$mount" || true' EXIT

app="$mount/HUSHSCAPE.app"
binary="$app/Contents/MacOS/hushscape"
codesign --verify --deep --strict "$app"
[ "$(lipo -archs "$binary")" = "$arch" ] || { echo "Wrong architecture: $(lipo -archs "$binary")"; exit 1; }

# Intel builds are made on Apple Silicon runners, where they need Rosetta.
if [ "$arch" = x86_64 ] && [ "$(uname -m)" = arm64 ]; then
  arch -x86_64 /usr/bin/true 2>/dev/null || softwareupdate --install-rosetta --agree-to-license
fi

"$binary" &
pid=$!
sleep 25
kill -0 "$pid" 2>/dev/null || { echo "The app closed by itself"; exit 1; }
screencapture -x smoke.png || echo "No screenshot available on this runner"
echo "The app opened and stayed open ($arch)"
