# TailRemote for Android

**English** · [한국어](README.ko.md) · [Русский](README.ru.md)

An Android app for remote access to your computers. It loads the web viewer of [TailRemote](https://github.com/LewisOrton/tailremote) (© LewisOrton, **AGPL-3.0**) from your own host and adds native features to it. The viewer itself is not rewritten, so its functions and design stay the same.

The computer needs the official TailRemote host (macOS, Windows or Linux) and nothing else.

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
- **Session:** sound, mouse buttons (on touch screens), and Update host when there is a new version of the host.
- **Stream & quality:** the viewer's own panel: Maxxing or Data Saver, statistics on top of the video, codec and diagnostics, and Ctrl+Alt+Del for Windows.
- **Display & resolution:** the displays of the host, virtual displays. The link that opens a display in a new tab uses the system browser, so the app stays on the stream.
- **App:** Keep screen on; Trust self-signed certificates (see [Connection security](#connection-security)).
- **Status** and **Diagnostics:** connection state, the answer of `/api/status`, video stream, WebView version and the last loading error.
- **About:** version, source code and licences.

If a page does not load, a bar at the top shows the error code and the buttons Retry, Browser and Change server. The connection card stays visible, because it is where you enter an access token if the host asks for one.

## Game mode

Game mode puts a joystick and buttons over the picture, which press keys and mouse buttons on the computer. It works with the official hosts, but the camera has [limits](#what-the-hosts-allow).

The gamepad button is below the settings button and appears as soon as the screen of the computer is visible. Tap it to turn game mode on or off. While game mode is on, press and hold the button (about 0.5 s) to open its settings. Game mode is always off when the app starts.

### Cursor and camera

The round button below the gamepad switches between two ways to use the picture. The app remembers your choice.

| Finger on the picture | Cursor | Camera |
|---|---|---|
| Tap | Left click at that point | Left click where the pointer is |
| Move | The pointer follows the finger | Turns the camera |
| Touch and hold (about 0.4 s) | Holds the left button down; move to drag | – |
| Tap with two fingers | Right click | – |
| Move two fingers | Scrolls | – |

- Two quick taps are a double click, even if the second one is a little beside the first.
- Use the cursor for menus and for games with a visible pointer. Use the camera for games in which the mouse turns the view.
- To hold a mouse button down in camera mode, use the on-screen buttons.
- Fingers on the joystick and the buttons are tracked separately, so you can walk, look around and press a button at the same time.

### Joystick and buttons

The joystick is in the bottom left corner and presses W, A, S and D, two keys at once on a diagonal. The buttons are Left click, Right click, Jump (Space), E, R and Esc. A key stays down as long as your finger is on the button. A short tap still holds it for 50 ms, so that the game does not miss it.

### Settings of game mode

- **Look sensitivity:** 0.2–5×. At 1×, the camera moves by 2.5 points of the computer's screen for every pixel that your finger moves (`LOOK_SENS_SCALE` in `game-mode.js`).
- **Joystick:** size 70–240 px, opacity 15–100%, and the key for each direction.
- **On-screen buttons:** up to 20. Each has a label, a key or mouse button (from the list or with From keyboard), a size of 36–130 px and an opacity of 15–100%. Arrange on screen lets you drag them into place.
- **Hold & drag** (per button, off by default): while you hold the button, your finger also turns the camera, or moves the pointer in cursor mode.

The viewer stores these settings (`localStorage`, `tailremote.gameMode.v1`), separately for every computer address.

The Back button goes back one step at a time: from arranging the buttons to the settings, from the settings to the game, and then out of game mode. When you open the settings, leave the app or lose the connection, all keys and buttons are released.

### What the hosts allow

The app gives clicks, keys and scrolling to the viewer as if they came from a real mouse and keyboard, so they are the same with every host. The camera is different. A game wants to know how far the mouse has moved, but the official hosts take only positions on the screen.

- **Mac:** the camera turns without end. The app sends each step as a move from the middle of the screen, and the Mac tells the game how far that was. While a mouse button is held down, the host leaves the distance out and the camera stands still. If a game needs both at once, set that action to a key in the settings of the game and give the same key to a button here.
- **Windows and Linux:** the camera stops when the pointer reaches the edge of the screen. First-person games do not work properly there. Games with a visible pointer and games that need only the keyboard are not affected.

This was made for TailRemote 2.4.0. If a later version sends its input in another form, the camera stops at the edge on a Mac, too.

**Game mode has not been tried in real games yet.**

## Install

Download the APK from the [latest release](https://github.com/sapsaldog/tailremote-custom/releases/latest) or [build it](#build-from-source). The phone needs Android 8 or newer.

1. Allow installation from unknown sources if the system asks.
2. Android updates an app only when the new APK is signed with the same key. Releases update each other in place. Before you install a release, uninstall the original app (1.0 or 1.1) or a build of your own; the saved servers are lost.
3. Open TailRemote and connect:
   - from My Devices,
   - Tailscale: `https://machine-name.ts.net:7443`
   - local network or VPN: `http://ip-address:7444`, after you have switched TailRemote on the computer to **LAN / VPN**; the QR code there already contains the access code
   - with a token: `http://host:7444/?token=your-token`

To change the server during a session, use the settings button or Change server in the error bar. The QR scanner asks once for the camera permission.

## Connection security

- **Tailscale** (`https`, port 7443): encrypted, with a certificate that Android knows.
- **LAN / VPN** (`http`, port 7444): the official hosts have no encryption for the page and the access code there. Use it only in a network you trust, as the [security notes of TailRemote](https://github.com/LewisOrton/tailremote/blob/main/SECURITY.md) say.
- **Self-signed certificates:** the official hosts have none, but a proxy of your own may. At the first connection the app shows the SHA-256 fingerprint. Compare it with the one of your proxy and confirm. The app remembers it. If it changes later, the connection is **blocked**, with a warning and a button to trust it again. Use that button only if you replaced the certificate yourself. You can turn all this off with Trust self-signed certificates in the settings (on by default).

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
├── assets/licenses/               # licence texts of TailRemote and ZXing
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

The settings on top of the stream, game mode and their texts are scripts in [`shared/`](../shared/README.md), because the iPhone app uses them, too. The build copies them into the APK.

## Licence

- This app is under the **AGPL-3.0**, see [LICENSE](../LICENSE).
- TailRemote web viewer, its Korean texts and the app icon: © LewisOrton, AGPL-3.0, <https://github.com/LewisOrton/tailremote>.
- The original app is by Hamalekk, who allows its free use. When you distribute it, keep the AGPL terms of the viewer in mind.
- QR decoder: ZXing core, Apache License 2.0.
- The licence texts are in `assets/licenses/` and inside the APK.
