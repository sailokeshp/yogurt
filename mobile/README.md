# Tiger Note Taker for Android

An Android wrapper around the Tiger Note Taker web app (`../web`) that can keep
recording **with the screen off**.

- The app opens `https://yogurt.sailokeshparimi.workers.dev` (see `capacitor.config.json`),
  so UI and AI changes deploy by pushing to `main`; the APK itself rarely needs rebuilding.
- Recording runs in a native **foreground service** (`RecorderService.java`) with a
  "Recording" notification (Pause / Stop buttons) and a partial wake lock.
- Audio is cut into 90 second AAC segments. Each is uploaded to `/api/transcribe` while you
  keep recording. Stop sends the transcript to `/api/meetings` for notes. This happens inside
  the service, so it works while the app is in the background or the screen is off.
- In a normal browser the web app falls back to its own recorder.

## Install (Samsung / any Android)

1. Download `releases/tiger-note-taker-1.2.0.apk` to the phone.
2. Open it and allow "install unknown apps" for your browser/Files app when asked.
3. If Play Protect warns, choose "Install anyway" (the app is signed with a personal key).
4. Open the app, tap Record, allow the microphone and notifications.
5. In the app: Settings > Background recording > open battery settings and set the app to
   **Unrestricted** (Samsung: Battery > Background usage limits > Never sleeping apps).

## Build

Needs JDK 21, Node 20+ and the Android SDK (platform 35, build-tools 35.0.0).

```sh
cd mobile
npm install
echo "sdk.dir=/path/to/android-sdk" > android/local.properties
cd android
./gradlew assembleDebug            # debug APK
TIGER_KEYSTORE=/path/key.jks TIGER_STORE_PASS=... ./gradlew assembleRelease   # signed APK
```

The signing key is **not** in this repo. Updates must be signed with the same key, otherwise
Android refuses to install them over the old app.

## Notes

- Needs an internet connection (transcription and notes run on Cloudflare Workers AI).
- If you put the site behind Cloudflare Access, the native recorder's uploads will be
  rejected because they carry no login cookie. Use an Access bypass or service token for `/api/*`.
