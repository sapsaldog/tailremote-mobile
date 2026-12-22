# TailRemote Custom

**English** · [한국어](README.ko.md) · [Русский](README.ru.md)

An Android app and a modified Windows host for [TailRemote](https://github.com/LewisOrton/tailremote), the remote desktop that runs over Tailscale.

> **Unofficial, modified version.** This is a fork of [Hamalekk/tailremote-custom](https://github.com/Hamalekk/tailremote-custom) 1.1, changed on 2026-12-22. It is not affiliated with the TailRemote project. All changes are listed in [CHANGELOG.md](CHANGELOG.md).

## What this fork adds

The changes are in the Android app. The source of the Windows host is the same as in Hamalekk's version.

- **Languages:** Korean and English next to Russian, on every screen. The app follows the phone's language. On Android 13 and newer you can also choose a language at the bottom of the home screen.
- **My Devices:** the home screen lists the computers on your Tailscale network that run TailRemote, each with its status and a Connect button. Saved servers, the address field and the QR scanner work as before.
- **Icon:** the official TailRemote icon.
- **Build script** for macOS and Linux.
- **No ready-made APK or EXE files:** they were removed from the repository. You [build them from source](#build).

### How My Devices finds computers

An Android app cannot read the device list of the Tailscale app. Instead, it asks the computers it already knows and those that announce themselves on the same Wi-Fi. Each of them answers with the other computers it sees.

So the first time, connect to one computer by address, or open the app on the same Wi-Fi as a computer with the official host. After that the list is saved.

## Contents

| Folder | Contents |
|---|---|
| [`android/`](android/README.md) | Android app: source, build scripts, tests |
| [`pc/`](pc/README.md) | Modified Windows host: source (`src/`), built web viewer (`Web/`), install script (`apply-pc.ps1`) |

## What works with which host

The host is the program that runs on the computer you connect to.

| | Official host (macOS, Windows, Linux) | Modified Windows host (`pc/`) |
|---|:---:|:---:|
| Remote desktop, My Devices, saved servers, QR scanner | ✓ | ✓ |
| FPS (1–120) and bitrate (1–50 Mbps) | – | ✓ |
| Game mode | – | ✓ |

## Install

### Android

1. [Build the APK](#build) and install it. It installs over version 1.1 of the original app and keeps the saved servers. Version 1.0 was signed with a different key, so uninstall that one first.
2. Turn on Tailscale on the phone and open TailRemote.
3. Tap **Connect** next to a computer. You can also type an address or scan the QR code that the host shows:
   - Tailscale: `https://machine-name.ts.net:7443`
   - Local network: `https://ip-address:7444`

For game mode, tap the gamepad button. Press and hold it to open its settings.

### Windows host (optional)

You need this only for game mode and for the FPS and bitrate settings.

1. Install the official TailRemote 2.3.2 or newer. The script replaces files of the installed program.
2. [Build `TailRemote.exe`](pc/README.md#build-from-source) and copy it to `pc\`.
3. Run `pc\apply-pc.ps1`. It asks for administrator rights, backs up the installed files, replaces `TailRemote.exe` and `Web`, compares the SHA-256 of every file and restarts the service. If something fails, it restores the backup by itself.

## Build

**Android, on macOS or Linux.** You need JDK 17 or newer and the Android SDK packages `platforms;android-34` and `build-tools;34.0.0`.

```bash
cd android
./build-apk.sh --version 1.1-sapsaldog.1 --version-code 1001
# → android/build/TailRemote-1.1-sapsaldog.1.apk
```

**Android, on Windows:** `android\build-apk.ps1` from the original version. It has not been tested with this fork.

**Windows host:** see [pc/README.md](pc/README.md#build-from-source).

The APK is signed with `android/debug.keystore`. That key is public, so anybody can sign an APK with it. Use your own key for builds you give to others.

## What Hamalekk's version changed

Compared with the official TailRemote 2.3.2. Details are in [`android/README.md`](android/README.md) and [`pc/README.md`](pc/README.md).

- **Web viewer:** fields for FPS and bitrate instead of the Mode switch (Maxxing / Data Saver), relative mouse movement, touch input, a signal that tells whether the cursor is visible, and a playback buffer that follows round-trip time and packet loss.
- **Windows host:** smoothed relative mouse movement, a key frame at least every 4 seconds, fewer retransmissions on lossy connections, a panel that is always dark, and a sharp black-on-white QR code.
- **Android app:** home screen with recent connections, QR scanner, settings on top of the stream, and a game mode with full-screen gestures, a virtual joystick and on-screen buttons.
- **Security:** the fingerprint of a self-signed certificate is remembered on first use, and the connection is blocked if it changes. The JavaScript bridge checks the origin of every call.
- **Updates:** the host no longer updates itself in the background, because an official update would overwrite the changes.

## Licence

- TailRemote is © LewisOrton, **AGPL-3.0**. `pc/src/` is a derivative work under the same licence, see [LICENSE](LICENSE). The app icon and the Korean texts of the viewer also come from TailRemote.
- The Android wrapper (`android/`) may be used freely. When you distribute it, keep the AGPL terms of the viewer in mind.
- QR decoder: ZXing core, Apache License 2.0.
