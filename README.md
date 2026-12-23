# TailRemote Custom

**English** · [한국어](README.ko.md) · [Русский](README.ru.md)

Apps for Android and iPhone for [TailRemote](https://github.com/LewisOrton/tailremote), the remote desktop that runs over Tailscale. The computer (macOS, Windows or Linux) needs only the official TailRemote program, called the host.

> **Unofficial, modified version.** This is a fork of [Hamalekk/tailremote-custom](https://github.com/Hamalekk/tailremote-custom) 1.1, changed on 2026-12-22. It is not affiliated with the TailRemote project. All changes are listed in [CHANGELOG.md](CHANGELOG.md).

## What the apps do

The apps open the TailRemote viewer of your computer and add to it:

- **My Devices:** the home screen lists the computers on your Tailscale network that run TailRemote, each with its status and a Connect button. You can also type an address, scan a QR code or tap a recent connection.
- **Settings on top of the picture:** server, sound, stream and displays in one place.
- **Game mode:** a joystick, buttons and gestures for games. [More below](#game-mode).
- **Languages:** English, Korean and Russian on every screen. The apps follow the phone's language. At the bottom of the home screen you can choose another one (iPhone, Android 13 and newer).
- **Self-signed certificates,** for example of a proxy of your own: the app remembers the fingerprint and blocks the connection if it changes.

### How My Devices finds computers

An app cannot read the device list of the Tailscale app. Instead, it asks the computers it already knows and those that announce themselves on the same Wi-Fi. Each of them answers with the other computers it sees.

So the first time, connect to one computer by address, or open the app on the same Wi-Fi as a computer with the official host. After that the list is saved.

## Game mode

Game mode puts a joystick and buttons over the picture, which press keys and mouse buttons on the computer. Tap the gamepad button to turn it on; then press and hold it to open its settings. The round button below the gamepad decides what a finger on the picture does:

- **Cursor:** the pointer follows the finger, a tap clicks.
- **Camera:** a swipe turns the camera, a tap clicks.

The cursor, the joystick and the buttons are the same with every host. The camera depends on the computer, because the official hosts take positions of the pointer, not distances:

- **Mac:** the camera turns without end, but not while a mouse button is held down. If a game needs both at once, put firing or aiming on a key in the settings of the game.
- **Windows and Linux:** the camera stops when the pointer reaches the edge of the screen. First-person games do not work properly there. Games with a visible pointer and games that need only the keyboard are not affected.

Game mode has not been tried in real games yet. [android/README.md](android/README.md#game-mode) describes it in detail.

## Install

On the computer you need the [official TailRemote](https://github.com/LewisOrton/tailremote#quick-start).

### Android

1. If Hamalekk's original app is on the phone, uninstall it first. It is signed with a different key, so Android does not update it. Its saved servers are lost.
2. Download the APK from the [latest release](https://github.com/sapsaldog/tailremote-custom/releases/latest) and open it on the phone (Android 8 or newer). Allow installation from unknown sources if the system asks. Later releases update the app in place.
3. Turn on Tailscale on the phone and open TailRemote.
4. Tap **Connect** next to a computer. You can also type an address or scan the QR code that the host shows:
   - Tailscale: `https://machine-name.ts.net:7443`
   - Local network: `http://ip-address:7444`, after you have switched TailRemote on the computer to **LAN / VPN**

### iPhone and iPad

There is no ready-made file in the releases. Outside the App Store and TestFlight, an iPhone runs only apps that were signed for that very device, so you build the app yourself with Xcode on a Mac: [ios/README.md](ios/README.md). It needs iOS 17 or newer.

The TailRemote project also has native apps of its own. Its README names iPad, Android, desktop and Steam Deck. You can sign up for the test version (TestFlight) at <https://tailremote.com/apps>.

## Contents

| Folder | Contents |
|---|---|
| [`android/`](android/README.md) | Android app: source, build scripts, tests |
| [`ios/`](ios/README.md) | iPhone and iPad app: Xcode project, source, tests |
| [`shared/`](shared/README.md) | What both apps add to the viewer: settings, game mode, texts |

## Build

**Android, on macOS or Linux.** You need JDK 17 or newer and the Android SDK packages `platforms;android-34` and `build-tools;34.0.0`.

```bash
cd android
./build-apk.sh
# → android/build/TailRemote-1.1-sapsaldog.3.apk
```

**Android, on Windows:** `android\build-apk.ps1` from the original version. It has not been tested with this fork.

Your build is signed with your computer's own Android debug key, so it does not install over a release from here. Uninstall the release first. [android/README.md](android/README.md#build-from-source) explains how to use another key.

**iPhone and iPad:** see [ios/README.md](ios/README.md).

## Differences from the original

- **No modified host.** Hamalekk's version also contains a modified Windows host, which its game mode and its FPS and bitrate settings need. This fork removed it. It is still in the [original repository](https://github.com/Hamalekk/tailremote-custom).
- **Game mode** is rewritten for the official hosts.
- **New:** the iPhone app, My Devices, Korean and English, a build script for macOS and Linux.
- **Icon:** the official TailRemote icon.
- **Signing key:** the key of the original APK is public in its repository, so anyone can sign an update with it. The [releases](https://github.com/sapsaldog/tailremote-custom/releases) here are signed with a private key.

The recent connections, the QR scanner, the settings on top of the picture and the certificate check come from the original.

## Licence

- This repository is under the **AGPL-3.0**, see [LICENSE](LICENSE).
- TailRemote is © LewisOrton, AGPL-3.0. The apps load its viewer from your computer. The app icon and the Korean texts of the viewer also come from TailRemote.
- The original Android app is by Hamalekk, who allows its free use. When you distribute it, keep the AGPL terms of the viewer in mind.
- QR decoder of the Android app: ZXing core, Apache License 2.0.
- The licence texts are in [`android/assets/licenses/`](android/assets/licenses) and inside the APK.
