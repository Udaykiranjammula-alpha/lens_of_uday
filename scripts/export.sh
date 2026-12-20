#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
destination=${1:?Pass a new .tar.gz path outside the repository}
if [[ -e "$destination" || -L "$destination" ]]; then
  echo 'Choose an unused export path.' >&2
  exit 1
fi
sha256sum --check --quiet SHA256SUMS
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
tar -czf "$tmp/archive.tar.gz" photos photos.json SHA256SUMS _archive images assets index.html app.js postcard.js gallery.js museum.js style.css sw.js scripts package.json package-lock.json .github README.md LICENSE .gitignore
tar -xzf "$tmp/archive.tar.gz" -C "$tmp"
(cd "$tmp" && sha256sum --check --quiet SHA256SUMS)
cp -n "$tmp/archive.tar.gz" "$destination"
sha256sum "$destination"
