#!/bin/sh
# Checks the rules that need no iPhone: addresses, device list, saved servers, certificates, texts.
# Runs on a Mac with Xcode: ios/tests/run.sh
set -e
cd "$(dirname "$0")/.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
swiftc -swift-version 6 -default-isolation MainActor -o "$out/tests" \
    TailRemote/Address.swift TailRemote/Device.swift TailRemote/Store.swift tests/main.swift
"$out/tests" "$PWD/TailRemote"
