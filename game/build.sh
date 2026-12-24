#!/bin/sh
# Tests the game and builds it to public/game/nine-lives.wasm, which is committed, so the deploy needs no Blood.
# Needs Blood (blood-lang.org) and wasm-ld (`brew install lld`).
set -eu
cd "$(dirname "$0")"
blood test
mkdir -p ../public/game
# `nine-lives` is the package, and `cdylib` a module without a main.
blood build nine-lives --target wasm32-unknown-unknown --emit cdylib -o ../public/game/nine-lives.wasm
rm -f ../public/game/*.h
ls -l ../public/game
