# TailRemote for Windows, modified host

**English** · [한국어](README.ko.md) · [Русский](README.ru.md)

The Windows host of [TailRemote **2.3.2**](https://github.com/LewisOrton/tailremote) (© LewisOrton, AGPL-3.0) with changes to the web viewer, the host and the Windows panel. The changed source is in `src/`, and the program still reports version `2.3.2`. It comes from [Hamalekk's version 1.1](https://github.com/Hamalekk/tailremote-custom); this fork did not change it.

There is no ready-made `TailRemote.exe` in this repository. [Build it](#build-from-source), then [install it](#install) over the official TailRemote.

## What is changed

### 1. FPS and bitrate in the web viewer

The Stream panel (the quality button in the viewer's toolbar) has two fields again instead of the Mode switch (Maxxing / Data Saver):

- **FPS:** a whole number from 1 to 120.
- **Bitrate (Mbps):** a whole number from 1 to 50. Empty means an automatic limit.

New values apply at once (`POST /api/sessions/<id>/stream` with `{fps, updateBitrate: true, maxBitrateMbps}`), are stored in `localStorage` (`fps`, `fpsManual`, `maxBitrateMbps`) and are shown on the quality button (`60 fps, 25 Mbps`).

In the host (`windows/host/HostSessionRoutes.cpp`), `parseFrameRate` accepts every whole number from **1 to 120**. Before, only 30, 60, 90 and 120 worked, and any other value ended the connection. `parseBitrateLimit` limits the bitrate to **1–50 Mbps**. Data Saver (30 fps, 3 Mbps) is still offered when the network is weak (Enable Data Saver). Stats HUD, Ctrl+Alt+Del and the advanced settings (codec, HDR, statistics) are still in the Stream panel.

Changed files: `web/app.js`, `web/panels.js`, `web/session.js`, `web/style.css`, `web/input.js`, `web/codec.js`, `windows/host/HostSessionRoutes.cpp`. The web bundle in `pc/Web/` is made with `scripts/minify-web.py` (esbuild 0.28.2).

### 2. The panel is always dark

`windows/panel/PanelRender.cpp` (`initThemeColors`) always uses the dark palette and a dark title bar, whatever the light or dark app mode of Windows is. The high contrast mode of Windows still applies.

### 3. Sharp QR code on a white square

`windows/panel/PanelDraw.cpp` draws the QR codes of the Tailscale and LAN / VPN tabs

- on a solid white square,
- with plain black modules: no rounding, no styled corners, no smoothing, edges on whole pixels,
- with a quiet zone of 4 modules on every side.

`windows/panel/PanelLayout.cpp`: the QR area grew from 88×88 to 112×112.

### 4. Low latency and less traffic for game mode

The web viewer has a `window.__trViewer` interface (`prefs`, `input`, `panels`, `session` and more), which the game mode of the Android app uses:

- **Playback buffer:** while `window.__trLowLatency` is set, `createJitterBufferController` in `web/codec.js` keeps the delay as low as the connection allows (`playoutDelayHint` / `jitterBufferTarget`): 0 ms on a clean connection, 12 ms from a round-trip time (RTT) of 80 ms, 25 ms from 150 ms, and at least 20 ms when 1% or more of the packets are lost. It measures every 5 s after a short start phase (400/900 ms). The `tr-low-latency` event on `window` makes it recalculate at once. Outside game mode the logic is unchanged (30–50 ms, depending on RTT).
- **Resolution limit:** `prefs.resolutionCap` is the length of the longer side in pixels, 0 for no limit. It goes into the session offer. The host already supported `maxWidth` and `maxHeight`, so a lower limit reduces both encoder load and traffic. Changing it reconnects the session.
- **Changing the stream while it runs:** `panels.updateLiveStream({fps, updateBitrate: true, maxBitrateMbps})` applies FPS and bitrate without reconnecting.
- **Holding keys:** `input.keyDown(code)` and `input.keyUp(code)` hold keys down (joystick, on-screen buttons), also together with `mouseButtonDown/Up`, `dragTrackpad` and normal touches in direct touch mode (`prefs.touch = 'direct'`).
- **Gestures:** `input.moveTo(clientX, clientY)` moves the cursor to a point on the screen, `input.dragRelative(dx, dy)` turns the camera (binary tag 0x07), and `input.sendTouch` passes touches through (tag 0x08). If the cursor is hidden, `game-mode.js` sets the `noMove` flag, so that the host presses the button without moving the cursor (section 5).

Game mode starts with 60 FPS, 8 Mbps and a limit of 1280 px on the longer side. You can change this in the game mode settings on the phone. When you leave game mode, your normal stream settings come back.

### 5. Host fixes for game mode

- **Binary tags 0x07 and 0x08 get through** (`windows/host/rtc/Session.cpp`, `onDataChannelMessageCb`): the host dropped every message above tag 0x06, so relative mouse movement and touch input did not work. The limit is now `<= 0x08`.
- **Cursor visibility** (`windows/host/rtc/RtcMedia.cpp`, `Session.cpp`): the capture loop checks `GetCursorInfo` every 200 ms and sends `{"type":"cursor-visible","visible":bool}` over the data channel when it changes, and once when the channel opens. The viewer keeps the state (`session.isCursorVisible()`) and sets it back to visible when a session starts or stops.
- **`noMove` for mouse buttons** (`windows/host/rtc/Input.cpp`, `web/input-sender.js`, `web/input.js`, `android/assets/game-mode.js`): the top bit `0x80` of the modifier byte in messages 0x02 and 0x03 (mouse down and up) means "do not move the cursor". In JSON messages it is `"noMove": true`. The bit is optional in both directions: old viewers do not send it, and old hosts ignore it.
- **One `SendInput` at a time, touch input prepared once** (`windows/host/rtc/Input.cpp`): `sendMutex_` keeps the message thread and the smoothing thread from calling `SendInput` at the same moment (lock order `mutex_` → `sendMutex_`; `relMutex_` is released before sending). `InitializeTouchInjection(10, TOUCH_FEEDBACK_INDIRECT)` runs once per instance instead of on every touch.

### 6. Smooth camera movement

`windows/host/rtc/Input.cpp`, `Input.h`: relative mouse movement (tag 0x07) is no longer sent to Windows at once. It is collected in a buffer (`relPendX_` / `relPendY_`, at most ±600 px), and the `relWorker()` thread applies about 35% of it every 5 ms (`relSmoothStep`). When the network delivers several messages at once, the camera still turns evenly.

The price is a small delay: the end of a movement catches up with a time constant of about 10–15 ms. A remainder below one pixel is dropped, so very small movements can get lost. After a long network stall, everything above the buffer limit is dropped too, so the camera does not keep turning for seconds.

### 7. Connections with packet loss

For connections over the internet with a ping of 100–300 ms and up to 50% loss:

- **Key frames more often** (`windows/host/media/Encoder.cpp`): the interval for HEVC is `min(7200, max(30, fps·4))` frames, which is 4 s at 60 fps instead of 120 s. After a loss, the picture recovers within seconds.
- **Fewer retransmissions** (`tailrtc/src/tailrtc_media.c`): from 10% loss (`heavy_loss`), packets older than 600 ms are not sent again (2000 ms before), and bursts and the number of retransmitted packets are halved. A packet that arrives after its frame was due is useless and only fills the connection.
- **Playback buffer that follows RTT and loss** (`web/codec.js`): see section 4.

The Stats HUD shows whether the connection is direct or goes through a relay (`relay:...`). Over the internet this matters most: a relay alone can add 100–300 ms, while a direct WebRTC connection over Tailscale should take between a few and a few dozen milliseconds.

### 8. No automatic updates

The official host checks `https://updates.tailremote.com/latest.json` in the background about every 30 minutes and can offer to install the official version. That would overwrite all changes, so the three background checks in `windows/host/Host.cpp` are off.

The manual update still exists (`POST /api/updates/check`, `POST /api/updates/install`, and the Update host button in the viewer's settings). **Do not use it:** it replaces the modified `TailRemote.exe` and `Web` with the official version. To update, build and install again from this repository.

## Install

You need the official TailRemote 2.3.2 or newer on the PC, because the script replaces files of the installed program.

1. [Build `TailRemote.exe`](#build-from-source) and copy it to `pc\`, next to `Web` and `apply-pc.ps1`. The script stops with an error if the file is missing.
2. Run the script:

```powershell
powershell -ExecutionPolicy Bypass -File pc\apply-pc.ps1
```

It asks for administrator rights and then

1. checks the installed version (`-Force` skips this check),
2. backs up the installed `TailRemote.exe` and `Web` to `C:\ProgramData\TailRemote\backup-YYYYMMDD-HHMMSS\`,
3. stops the `TailRemote` service and all `TailRemote.exe` processes,
4. copies the new files to `C:\Program Files\TailRemote` and compares the SHA-256 of `TailRemote.exe` and of **every** file in `Web`,
5. starts the service, and the app in your user session without administrator rights.

If something fails after the backup, the script **restores the old files by itself** and starts the service again. The exit code is 0 on success.

Options: `-SourceDir` (a folder with `TailRemote.exe` and `Web`), `-InstallDir`, `-BackupRoot`, `-RunAsUser`, `-Force`. Log: `C:\ProgramData\TailRemote\apply-pc.log`. The messages of the script are in Russian.

If the panel does not open, click the TailRemote icon in the notification area or start TailRemote from the Start menu. Now the panel is dark, the QR code is black on white, and the quality button of the viewer shows the FPS and Bitrate fields.

### Go back to the official version

Stop the service and the app, copy the files from the backup folder to `C:\Program Files\TailRemote`, and start both again.

## Build from source

You need Windows with Visual Studio 2022 Build Tools (C++ x64 and the Windows SDK), CMake 3.24 or newer, Python 3, and Node.js with esbuild 0.28.2 (`npm install -g --ignore-scripts esbuild@0.28.2`). Run this in the `pc` folder:

```powershell
$env:Path = 'C:\Program Files\CMake\bin;' + $env:Path
src\windows\build.ps1 -Architecture x64 -Version 2.3.2 `
  -Cache "$env:TEMP\opencode\build-cache"

# copy the result next to Web and apply-pc.ps1
Copy-Item "$env:TEMP\opencode\build-cache\build-x64\Release\TailRemote.exe" .
```

The built web viewer is already in `Web/`. You only need to build it again after changing `src\web`:

```powershell
$env:ESBUILD_PATH = "$(npm root -g)\esbuild\node_modules\@esbuild\win32-x64\esbuild.exe"
$env:ESBUILD_VERSION = '0.28.2'
python src\scripts\minify-web.py <copy-of-src\web>   # changes the files in place
```

When a new official version comes out, the changes have to be moved to it by hand: update `src/`, repeat the changes, build and install again.
