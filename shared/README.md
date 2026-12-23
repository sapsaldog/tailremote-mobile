# Scripts for the viewer

Both apps open the web viewer of a TailRemote host and add these scripts to the page. The files of the viewer stay as they are. The Android build copies the scripts into the APK, the Xcode project takes them from this folder.

| File | What it is for |
|---|---|
| `i18n.js` | texts of the scripts in English, Korean and Russian, and labels of the viewer that it does not translate itself |
| `settings-tab.js` | the settings button and the settings on top of the picture |
| `host-input.js` | sends the mouse, the wheel and keys to an official host; its header explains how the camera works |
| `game-mode.js` | game mode: joystick, buttons, gestures and their settings |
| `viewer-ko.json` | the viewer's own Korean texts, from TailRemote; the apps answer its download with this file |

The app sets `window.__trLang` to `en`, `ko` or `ru` and then runs the scripts in this order: `i18n.js`, `settings-tab.js`, `host-input.js`, `game-mode.js`. They run only on the address that the user connected to.

## Between the page and the app

The app provides `window.TailRemoteApp`:

| Method | What it does |
|---|---|
| `getSettingsJson()` | returns `{server, saved: [{url, name, last}], keepScreenOn, ignoreSslErrors, version, platform}` as a JSON string |
| `getDiagnosticsJson()` | returns `{server, lastError, failBarVisible}` as a JSON string |
| `setServer(url)`, `forgetServer(url)` | connects to a server, removes a saved one |
| `setSetting(key, value)` | sets `keepScreenOn` or `ignoreSslErrors` to `'1'` or `'0'` |
| `overlay(open)` | something covers the picture, and the Back button should close it |
| `gameMode(on)` | game mode is on: a thumb at the edge of the screen must not start a gesture of the system |
| `home()` | goes to the home screen; only the iPhone has it, because it has no Back button |
| `installed()` | the scripts found the viewer, so the page is not an error page |
| `reload()`, `scanQr()`, `openUrl(url)`, `toast(text)` | what the names say; `openUrl` uses the browser |

The scripts skip a method that an app does not have. The app calls two functions of the page: `window.__trCloseSettings()` for the Back button and `window.__trOnQrScanned(url)` after a scan.

## Tests

They need Node.js, but no packages.

```bash
node shared/tests/i18n-check.js
node shared/tests/bench/run.mjs <checkout of TailRemote> [case …]
```

`i18n-check.js` finds missing, unused and untranslated texts. The bench opens the official viewer in headless Google Chrome, adds the scripts, touches the screen with several fingers and checks what a Mac, Windows or Linux host would do with the input. The host is simulated, so nothing on a real computer moves. It needs a checkout of [TailRemote](https://github.com/LewisOrton/tailremote) 2.4.0. `--webkit` opens the viewer in WebKit, the engine of the iPhone app, in the build that Playwright makes for tests (`npx playwright install webkit`); Chrome is still needed for the simulated host. `--shots <folder>` saves pictures. The header of `run.mjs` names the other options.
