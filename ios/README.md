# TailRemote for iPhone and iPad

An app for remote access to your computers. It opens the web viewer of [TailRemote](https://github.com/LewisOrton/tailremote) (© LewisOrton, **AGPL-3.0**) from your own host and adds a home screen, settings and game mode. It does the same as the Android app, so [its README](../android/README.md) also explains the settings and game mode of this one.

The computer needs the official TailRemote host (macOS, Windows or Linux) and nothing else. The iPhone or iPad needs iOS 17 or newer.

## Build and install

You need a Mac with Xcode 26 or newer (tested with 27.2) and an Apple Account. It does not have to be a paid one.

1. Create the file `ios/Local.xcconfig` with your team ID and an app ID of your own. Git ignores this file.

   ```
   DEVELOPMENT_TEAM = ABCDE12345
   PRODUCT_BUNDLE_IDENTIFIER = com.example.tailremote
   ```

   If you do not know your team ID, leave out the first line and choose the team in Xcode: target **TailRemote**, tab **Signing & Capabilities**.
2. Open `ios/TailRemote.xcodeproj`, connect the iPhone with a cable and choose it at the top of the window.
3. On the iPhone, turn on **Settings → Privacy & Security → Developer Mode**. The switch is there as soon as the iPhone has been connected to Xcode.
4. Press **Run**. With a free account, the iPhone then asks you to trust the developer: **Settings → General → VPN & Device Management**.

With a free account the app opens for 7 days. After that, press **Run** again. With a paid account it is a year. Your servers and settings stay.

## First start

1. Turn on Tailscale on the iPhone and open TailRemote.
2. iOS asks for access to devices in the local network. The app uses it to find hosts on the same Wi-Fi and to open addresses like `https://192.168.x.x:7444`.
3. Tap **Connect** next to a computer, type an address or scan the QR code that the host shows.

**My Devices** asks a computer that the app knows for the others in your Tailscale network. If the list is empty, connect to one computer by its address first.

## What is different from Android

- An iPhone has no Back button. **My Devices** at the top of the settings leads back to the home screen.
- **Game mode:** the first swipe from an edge of the screen goes to the game, the second one to iOS. The line at the bottom of the screen stays visible: if the app hid it, iOS would react to the first swipe again.
- **Downloads** open the share sheet, where you can save them to Files. Keep the app open until then.
- iOS pauses the app in the background. The viewer connects again when you come back.
- **Language:** English, Korean or Russian, like the iPhone. The button at the end of the home screen opens the place where you can choose another one for this app.

The app contacts only your own computers. It collects no data.

## Source

| File | Contents |
|---|---|
| `TailRemote/HomeView.swift`, `DeviceFinder.swift`, `Device.swift` | home screen, search for computers |
| `TailRemote/WebScreen.swift`, `Viewer.swift` | the viewer: page, certificates, dialogs, downloads |
| `TailRemote/bridge.js` | connects the app with the scripts in [`shared/`](../shared/README.md) |
| `TailRemote/ScanView.swift` | QR scanner |
| `TailRemote/Store.swift`, `Address.swift` | saved servers and settings, rules for addresses |
| `TailRemote/*.xcstrings` | texts |
| `Config.xcconfig` | all build settings |

New files in `TailRemote/` and `shared/` need no change to the Xcode project. A new script also has to be in the list at the top of `Viewer.swift`.

```bash
ios/tests/run.sh
```

checks the rules for addresses, computers, servers and certificates, and that every text exists in all languages. It needs a Mac with Xcode, but no iPhone.

## Licence

AGPL-3.0, see [LICENSE](../LICENSE). The text is also inside the app.
