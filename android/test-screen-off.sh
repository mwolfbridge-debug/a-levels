#!/usr/bin/env bash
# Target an already-running disposable Android emulator, never a physical device.
set -euo pipefail
out=${WORLDS_OUT:-/tmp/worlds-build}
export PATH="$ANDROID_HOME/platform-tools:$PATH"
if [[ ! "${ANDROID_SERIAL:-}" =~ ^emulator-[0-9]+$ ]]; then
    echo "Set ANDROID_SERIAL to the ID of a fresh, unlocked Android emulator." >&2
    exit 1
fi
timeout 60 adb wait-for-device
adb install "$out/game.apk"
adb install -t "$out/smoke.apk"
timeout 560 adb shell am instrument -w -r life.poi.alevels.smoke/.Smoke | tee "$out/result.log"
grep -q 'INSTRUMENTATION_RESULT: physics=PASS' "$out/result.log"
grep -q 'INSTRUMENTATION_CODE: -1' "$out/result.log"
