#!/bin/sh
set -eu
dest="$(pwd)/dist"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cd "$tmp"
npm install --ignore-scripts --no-audit --no-fund motion@12.23.24 canvas-confetti@1.9.3 esbuild@0.25.12
echo "import {animate} from 'motion/mini'; import confetti from 'canvas-confetti'; window.ratioFx={animate,confetti}" > effects.mjs
./node_modules/.bin/esbuild effects.mjs --bundle --minify --target=safari15 --outfile="$dest/effects.js"
for pkg in motion motion-dom motion-utils framer-motion canvas-confetti; do
 echo "$pkg"
 cat node_modules/$pkg/LICENSE*
 echo
done > "$dest/effects-licenses.txt"
