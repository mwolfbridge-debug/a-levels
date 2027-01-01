# A-Levels Relational for Android

The A-Levels Relational app uses its own Android application ID, `life.poi.alevels`. It installs alongside Cross-domain Worlds. Use Android 8 or later and an up-to-date Android System WebView.

## Playback

Open **Subject** to pick Physics, Maths, Biology or Chemistry. In **Customise**, select the built-in voices and automatic timing. If offered, **Use locked-screen settings** adjusts incompatible options. Tap **Play** and wait for the first trial and the **Android audio** indicator before locking the phone. The media service mixes the queued voices and measures consumed audio frames. The WebView supplies the premises, settings, responses and history. Three-way mode aligns all three clauses of a premise. The next premise waits for the longest voice.

Start music in another app before or after training. The trainer leaves audio focus with that app. The **Master volume** slider controls premises, optional digits, Imagi Loci cues and number trials together. The standalone Sentience trainer has its own volume. Device volume buttons affect all media. Device narration, spoken custom keys and previews require the foreground. Headset buttons may control the other player when both are running.

**Export history** opens the Android document picker. Select a destination to save JSON. The APK has no internet, storage or microphone permission. Settings and history are local to each installation.

## Build

Use JDK 17, Python 3, zip, Android platform 35 and build tools 35.0.1. Set `ANDROID_HOME` and run from the repository root with the web voice bank present. To regenerate the bank use `python3 scripts/build-voices.py` with its listed dependencies.

```sh
export WORLDS_OUT="$(mktemp -d)"
bash android/build.sh
python3 scripts/build-offline.py --check
```

The regular build creates an unsigned `$WORLDS_OUT/game.apk`. Sign releases outside the source tree. An in-place update requires the original signing identity and a higher version code. Each `--test` build uses a fresh signing key which is discarded afterwards. Export history before replacing a build with a different signing identity because Android requires uninstalling the previous installation.

## Tests

```sh
export WORLDS_OUT="$(mktemp -d)"
javac -d "$WORLDS_OUT" android/src/life/poi/alevels/PcmQueue.java android/tests/PcmQueueTest.java
java -cp "$WORLDS_OUT" life.poi.alevels.PcmQueueTest
node --test android/tests/bridge.test.js
bash android/build.sh --test
```

The test build produces a game and a separate instrumentation APK signed together. On a fresh Android 15 emulator with no lock credentials, set `ANDROID_SERIAL` to its adb serial and run `bash android/test-screen-off.sh`. This checks the start screen and Android Back navigation, locks and unlocks the emulator, checks original and random physics trials, exercises a second audio player, measures number volume and checks headset control of Sentience. It cannot assess audio quality or manufacturer-specific power management.
