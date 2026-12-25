#!/usr/bin/env bash
# Publishes the installers in a folder as the GitHub Release for $TAG.
# The release stays a draft until every file is attached, so nobody ever sees
# a half-finished one. Running it again replaces the files, not the text.
set -euo pipefail
cd "$1"

for file in HUSHSCAPE-macOS-Intel.dmg HUSHSCAPE-macOS-Apple-Silicon.dmg HUSHSCAPE-Windows-x64-Setup.exe; do
  [ -s "$file" ] || { echo "::error::$file is missing"; exit 1; }
done
sha256sum HUSHSCAPE-* > SHA256SUMS.txt
cat SHA256SUMS.txt

if ! gh release view "$TAG" > /dev/null 2>&1; then
  # docs/releases/<tag>.md if there is one, otherwise GitHub's list of changes.
  notes="$GITHUB_WORKSPACE/docs/releases/$TAG.md"
  install="$GITHUB_WORKSPACE/docs/releases/install.md"
  if [ -f "$notes" ]; then
    { cat "$notes"; echo; cat "$install"; } > /tmp/notes.md
    extra=()
  else
    cp "$install" /tmp/notes.md
    extra=(--generate-notes)
  fi
  # A tag like v2.0.0-beta.1 is a prerelease; v2.0.0 is stable.
  case "$TAG" in *-*) extra+=(--prerelease) ;; esac
  gh release create "$TAG" --draft --verify-tag --title "HUSHSCAPE $TAG" --notes-file /tmp/notes.md "${extra[@]}"
fi

gh release upload "$TAG" HUSHSCAPE-* SHA256SUMS.txt --clobber
gh release edit "$TAG" --draft=false
gh release view "$TAG" --json url,isDraft,isPrerelease,assets --jq '.url, "draft: \(.isDraft)  prerelease: \(.isPrerelease)", (.assets[] | "\(.name)  \(.size) bytes")'
