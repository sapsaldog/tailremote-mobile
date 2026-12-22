# TailRemote for Android

**English** · [한국어](README.ko.md) · [Русский](README.ru.md)

An Android app for remote access to your computers. It loads the web viewer of [TailRemote](https://github.com/LewisOrton/tailremote) (© LewisOrton, **AGPL-3.0**) from your own host and adds native features to it. The viewer itself is not rewritten, so its functions and design stay the same.

The computer needs a TailRemote host: the official one (macOS, Windows, Linux) or the modified Windows host in [`pc/`](../pc/README.md). Game mode and the FPS and bitrate fields need the modified host.

## Home screen

- **My Devices:** the computers on your Tailscale network that run TailRemote, with status, latency and a Connect button. Computers that are switched off stay in the list with the time they were last seen, and disappear after 30 days.
- **Recent connections:** the last three servers. Tap one to connect, tap ✕ to remove it.
- **Server address:** type it or scan a QR code.
- **Language:** follows the phone. Android 13 and newer can also use another language for this app only.

The app never starts a stream by itself when you open it again.

## QR scanner

The scanner button is next to the address field, on the home screen and in the settings. Point the camera at a QR code with a server address, and the address is filled in.

- The preview follows the sensor orientation and fits the screen without stretching. The main rear camera is used; the Camera button switches to another one.
- Focus is continuous (`continuous-picture` / `continuous-video`). After a single `autoFocus()` the camera returns to it through `cancelAutoFocus()`, otherwise the focus would stick. Without continuous focus, `AUTO` is restarted at intervals. Tap the picture to focus on that point.
- Decoding runs on a background thread, so it does not block focus or touches.

## Settings

The button in the top right corner opens the settings on top of the stream. The viewer's own toolbar is hidden, because its contents are here. There is no full-screen button: the app always runs full screen.

- **Server:** address (with an optional `?token=`), QR scanner, Connect and Reconnect.
- **Saved servers:** connect or remove.
- **Session:** sound, mouse buttons (on touch screens), Update host. **Do not use Update host with the modified Windows host:** it installs the official update and overwrites the changes (see section 8 in [`pc/README.md`](../pc/README.md)).
- **Stream & quality:** the viewer's own panel. With the modified host: FPS 1–120 and bitrate 1–50 Mbps; values outside these limits are set to the nearest one. Also statistics on top of the video, Ctrl+Alt+Del, codec and diagnostics.
- **Display & resolution:** the displays of the host, virtual displays. The link that opens a display in a new tab uses the system browser, so the app stays on the stream.
- **App:** Keep screen on; Trust self-signed certificates (see [HTTPS security](#https-security)).
- **Status** and **Diagnostics:** connection state, the answer of `/api/status`, video stream, WebView version and the last loading error.
- **About:** version, source code and licences.

If a page does not load, a bar at the top shows the error code and the buttons Retry, Browser and Change server. The connection card stays visible, because it is where you enter an access token if the host asks for one.

## Game mode

Works only with the modified Windows host; with an official host the gamepad button does not appear. The button is under the settings button and turns game mode on and off. Press and hold it (about 0.5 s) while game mode is on to open its settings. Game mode is always off when the app starts.

### Gestures

The toolbar, the mouse dock and the on-screen keyboard are hidden, and the whole screen takes gestures:

| Gesture | What it does |
|---|---|
| Tap | Left click at that point |
| Touch and hold (about 0.4 s) | Holds the left button down |
| Hold and move | Drags with the left button. If the cursor is hidden (in a game), turns the camera instead |
| Three taps, holding the last one | Holds the right button down |
| The same, then move | Drags with the right button, with the same rule for a hidden cursor |
| Quick swipe | Turns the camera with relative mouse movement (binary tag 0x07), without stopping at the screen edges |

- **Hidden cursor:** the host checks `GetCursorInfo` every 200 ms and sends `cursor-visible`, also when the data channel opens. While the cursor is hidden, a tap or a hold presses the button at the current mouse position without moving the cursor (`noMove`: bit `0x80` in the modifier byte of messages 0x02 and 0x03). While it is visible, a tap moves the cursor to that point and clicks.
- Only touches on the video count as gestures. Fingers on the joystick and the buttons are tracked separately, so you can use both at once.
- **Touch input instead of mouse gestures** (off by default) sends your touches to the PC as real touch input (binary tag 0x08, `InjectTouchInput`, up to 10 fingers), for apps and games that support touch. The gestures above are off then.

### Joystick and buttons

A virtual joystick is in the bottom left corner (WASD by default). The default buttons are Left click, Jump (Space), E and R.

### Game mode settings

- **Look sensitivity:** 0.2–5×. Every swipe is also multiplied by `LOOK_SENS_SCALE = 2.5` in `game-mode.js`, five times the value of the first version.
- **Joystick:** size 70–240 px, opacity 15–100%, and the key for each direction.
- **On-screen buttons:** up to 20. Each has a label, a key or mouse button (from the list or with From keyboard), a size of 36–130 px and an opacity of 15–100%. Arrange on screen lets you drag them into place.
- **Hold & drag** (per button, off by default): while you hold the button, your finger also turns the camera. Useful for aiming while you shoot.
- **Stream in game mode:**
  - Lowest latency: the playback buffer stays at zero on a clean local connection and grows to 12–25 ms when round-trip time or packet loss go up.
  - FPS 30–120, bitrate 2–50 Mbps, resolution limit on the long side (original, 1280, 1600, 1920, 2560). FPS and bitrate change at once; a new resolution limit reconnects the stream.
  - When you leave game mode, your normal stream settings and controls come back.

The Back button closes the settings or the arrange mode. The settings are stored in `localStorage` (`tailremote.gameMode.v1`).

## Install

Download the APK from the [latest release](https://github.com/sapsaldog/tailremote-custom/releases/latest) or [build it](#build-from-source). The phone needs Android 8 or newer.

1. Allow installation from unknown sources if the system asks.
2. Android updates an app only when the new APK is signed with the same key. Releases update each other in place. Before you install a release, uninstall the original app (1.0 or 1.1) or a build of your own; the saved servers are lost.
3. Open TailRemote and connect:
   - from My Devices,
   - Tailscale: `https://machine-name.ts.net:7443`
   - local network or VPN: `https://ip-address:7444`
   - with a token: `https://host:7444/?token=your-token`

To change the server during a session, use the settings button or Change server in the error bar. The QR scanner asks once for the camera permission.

## HTTPS security

The app trusts a self-signed certificate on first use. When you first connect to such a server, it shows the SHA-256 fingerprint. Compare it with the one on the host (TailRemote panel → LAN / VPN tab) and confirm. The app remembers the fingerprint. If it changes later, the connection is **blocked**, with a warning and a button to trust it again. Use that button only if you replaced the certificate yourself.

You can turn this off with Trust self-signed certificates in the settings (on by default).

## Build from source

You need a JDK (17 or newer) and the Android SDK packages `platforms;android-34` and `build-tools;34.0.0`. Gradle and Android Studio are not needed.

**macOS or Linux:**

```bash
./build-apk.sh
# → build/TailRemote-1.1-sapsaldog.3.apk
```

The version comes from `AndroidManifest.xml`; `--version` and `--version-code` replace it. `./build-apk.sh --help` lists all options.

**Windows** (script of the original version, not tested with this fork; needs the tools in `%LOCALAPPDATA%\TailRemoteBuild`):

```powershell
powershell -ExecutionPolicy Bypass -File android\build-apk.ps1 -Version 1.1-sapsaldog.3 -VersionCode 1003
```

- The version code must grow with every release.
- **Signing key:** both scripts use your computer's own Android debug key (`.android/debug.keystore` in your home folder) and make one if it does not exist. To sign with another key, set `KEYSTORE`, `KEYSTORE_PASS` and `KEY_ALIAS` for `build-apk.sh`. Keep that key outside the repository and back it up: without it, you cannot update an app that others have installed.
- The scripts verify the signature and run the tests first. A failing test stops the build.
- R8/ProGuard is left out on purpose. It would need its own rules for the `@JavascriptInterface` bridge and ZXing, and there is nothing to hide in an open repository.

## Files

```
android/
├── AndroidManifest.xml
├── build-apk.sh                   # build on macOS and Linux
├── build-apk.ps1                  # build on Windows
├── assets/
│   ├── licenses/                  # licence texts of TailRemote and ZXing
│   ├── i18n.js                    # texts of the injected scripts: English, Korean, Russian
│   ├── viewer-ko.json             # Korean texts of the TailRemote viewer
│   ├── settings-tab.js            # settings on top of the stream
│   └── game-mode.js               # game mode: gestures, joystick, buttons
├── libs/zxing-core.jar            # QR decoder (ZXing 3.5.3)
├── res/                           # icon, layouts, texts (values, values-ko, values-ru)
├── tests/                         # tests that run without Android
└── src/com/tailremote/app/
    ├── HomeActivity.java          # home screen
    ├── DeviceFinder.java          # finds the computers for My Devices
    ├── Device.java                # one computer, rules for the list
    ├── MainActivity.java          # WebView, certificates, downloads, full screen
    ├── ScanActivity.java          # camera preview and QR decoding
    └── WebAppBridge.java          # bridge between Java and JavaScript
```

## Licence

- TailRemote web viewer, its Korean texts and the app icon: © LewisOrton, **AGPL-3.0**, <https://github.com/LewisOrton/tailremote>.
- QR decoder: ZXing core, Apache License 2.0.
- The licence texts are in `assets/licenses/` and inside the APK.
- The wrapper in this folder may be used freely. When you distribute it, keep the AGPL terms of the viewer in mind.
