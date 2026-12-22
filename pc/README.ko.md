# TailRemote 수정된 Windows 호스트

[English](README.md) · **한국어** · [Русский](README.ru.md)

[TailRemote **2.3.2**](https://github.com/LewisOrton/tailremote)(© LewisOrton, AGPL-3.0)의 Windows 호스트에서 웹 뷰어, 호스트, Windows 패널을 고친 버전입니다. 고친 소스는 `src/`에 있고, 프로그램에 표시되는 버전은 `2.3.2` 그대로입니다. [Hamalekk의 1.1](https://github.com/Hamalekk/tailremote-custom)에서 가져왔으며 이 포크에서 따로 고친 것은 없습니다.

저장소에 완성된 `TailRemote.exe`는 없습니다. [직접 빌드](#소스에서-빌드)한 다음 공식 TailRemote 위에 [설치](#설치)하세요.

## 바뀐 점

### 1. 웹 뷰어의 FPS·비트레이트 설정

스트림 패널(뷰어 도구 모음의 화질 버튼)에 모드 전환(Maxxing / 데이터 절약) 대신 입력란 두 개가 다시 생겼습니다.

- **FPS:** 1–120 사이의 정수.
- **비트레이트(Mbps):** 1–50 사이의 정수. 비워 두면 자동으로 제한합니다.

값은 바로 적용되고(`POST /api/sessions/<id>/stream`, `{fps, updateBitrate: true, maxBitrateMbps}`), `localStorage`(`fps`, `fpsManual`, `maxBitrateMbps`)에 저장되며, 화질 버튼에도 표시됩니다(`60 fps, 25 Mbps`).

호스트(`windows/host/HostSessionRoutes.cpp`)의 `parseFrameRate`는 **1–120** 사이의 모든 정수를 받습니다. 전에는 30, 60, 90, 120만 됐고 다른 값을 넣으면 연결이 끊겼습니다. `parseBitrateLimit`는 비트레이트를 **1–50 Mbps**로 제한합니다. 데이터 절약(30 fps, 3 Mbps)은 네트워크가 약할 때 나오는 안내의 ‘데이터 절약 켜기’로 켤 수 있습니다. Stats HUD, Ctrl+Alt+Del, 고급 설정(코덱, HDR, 통계)은 스트림 패널에 그대로 있습니다.

고친 파일: `web/app.js`, `web/panels.js`, `web/session.js`, `web/style.css`, `web/input.js`, `web/codec.js`, `windows/host/HostSessionRoutes.cpp`. `pc/Web/`의 웹 번들은 `scripts/minify-web.py`(esbuild 0.28.2)로 만들었습니다.

### 2. 항상 어두운 패널

`windows/panel/PanelRender.cpp`(`initThemeColors`)가 Windows의 앱 모드(밝게/어둡게)와 상관없이 항상 어두운 색과 어두운 제목 표시줄을 씁니다. Windows의 고대비 모드는 그대로 적용됩니다.

### 3. 흰 바탕의 선명한 QR 코드

`windows/panel/PanelDraw.cpp`가 Tailscale 탭과 LAN / VPN 탭의 QR 코드를 이렇게 그립니다.

- 흰색으로 꽉 찬 사각형 위에
- 둥근 모서리, 꾸민 모서리 패턴, 부드럽게 하는 처리 없이 검은 칸만, 픽셀에 딱 맞춰
- 사방에 4칸씩 여백을 두고

`windows/panel/PanelLayout.cpp`: QR 영역을 88×88에서 112×112로 키웠습니다.

### 4. 게임 모드용 저지연과 트래픽 절약

웹 뷰어에 `window.__trViewer` 인터페이스(`prefs`, `input`, `panels`, `session` 등)가 생겼고, 안드로이드 앱의 게임 모드가 이것을 씁니다.

- **재생 버퍼:** `window.__trLowLatency`가 켜져 있으면 `web/codec.js`의 `createJitterBufferController`가 지연을 연결 상태가 허락하는 만큼 줄입니다(`playoutDelayHint` / `jitterBufferTarget`). 상태가 좋으면 0 ms, 왕복 시간(RTT)이 80 ms 이상이면 12 ms, 150 ms 이상이면 25 ms이고, 패킷 손실이 1% 이상이면 최소 20 ms입니다. 짧은 시작 단계(400/900 ms)가 지나면 5초마다 잽니다. `window`에 `tr-low-latency` 이벤트를 보내면 바로 다시 계산합니다. 게임 모드가 아닐 때는 예전과 같습니다(RTT에 따라 30–50 ms).
- **해상도 제한:** `prefs.resolutionCap`은 긴 변의 픽셀 수이며 0이면 제한이 없습니다. 이 값은 세션을 시작할 때 호스트로 갑니다. 호스트는 원래 `maxWidth`와 `maxHeight`를 지원했기 때문에, 값을 낮추면 인코더 부하와 트래픽이 함께 줄어듭니다. 값을 바꾸면 세션이 다시 연결됩니다.
- **실행 중 스트림 변경:** `panels.updateLiveStream({fps, updateBitrate: true, maxBitrateMbps})`로 다시 연결하지 않고 FPS와 비트레이트를 바꿉니다.
- **키 누르고 있기:** `input.keyDown(code)`와 `input.keyUp(code)`로 키를 누른 상태를 만듭니다(조이스틱, 화면 버튼). `mouseButtonDown/Up`, `dragTrackpad`, 직접 터치 모드(`prefs.touch = 'direct'`)의 일반 터치와 함께 쓸 수 있습니다.
- **제스처:** `input.moveTo(clientX, clientY)`는 커서를 화면의 한 지점으로 옮기고, `input.dragRelative(dx, dy)`는 시점을 돌리며(바이너리 태그 0x07), `input.sendTouch`는 터치를 그대로 전달합니다(태그 0x08). 커서가 숨겨져 있으면 `game-mode.js`가 `noMove` 표시를 붙여서, 호스트가 커서를 옮기지 않고 버튼만 누릅니다(5번).

게임 모드의 기본값은 60 FPS, 8 Mbps, 긴 변 1280 px이며 폰의 게임 모드 설정에서 바꿀 수 있습니다. 게임 모드를 끄면 원래 스트림 설정으로 돌아갑니다.

### 5. 게임 모드를 위한 호스트 수정

- **바이너리 태그 0x07, 0x08 통과**(`windows/host/rtc/Session.cpp`, `onDataChannelMessageCb`): 호스트가 0x06보다 큰 태그를 모두 버려서 상대 마우스 이동과 터치 입력이 동작하지 않았습니다. 이제 `<= 0x08`까지 받습니다.
- **커서 표시 상태**(`windows/host/rtc/RtcMedia.cpp`, `Session.cpp`): 화면을 캡처하면서 200 ms마다 `GetCursorInfo`를 확인하고, 상태가 바뀌면 데이터 채널로 `{"type":"cursor-visible","visible":bool}`을 보냅니다. 채널이 열릴 때도 한 번 보냅니다. 뷰어는 이 상태를 기억하고(`session.isCursorVisible()`), 세션을 시작하거나 끝낼 때 ‘보임’으로 되돌립니다.
- **마우스 버튼의 `noMove`**(`windows/host/rtc/Input.cpp`, `web/input-sender.js`, `web/input.js`, `android/assets/game-mode.js`): 메시지 0x02와 0x03(마우스 누름/뗌)의 수정자 바이트에서 맨 위 비트 `0x80`은 ‘커서를 옮기지 말 것’이라는 뜻입니다. JSON 메시지에서는 `"noMove": true`입니다. 꼭 필요한 값은 아니어서 예전 뷰어는 보내지 않고 예전 호스트는 무시합니다.
- **`SendInput`은 한 번에 하나, 터치 준비는 한 번만**(`windows/host/rtc/Input.cpp`): `sendMutex_`로 메시지 스레드와 시점 스레드가 동시에 `SendInput`을 부르지 못하게 했습니다(잠금 순서 `mutex_` → `sendMutex_`, `relMutex_`는 보내기 전에 해제). `InitializeTouchInjection(10, TOUCH_FEEDBACK_INDIRECT)`는 터치할 때마다가 아니라 인스턴스마다 한 번만 실행됩니다.

### 6. 부드러운 시점 이동

`windows/host/rtc/Input.cpp`, `Input.h`: 상대 마우스 이동(태그 0x07)을 Windows에 바로 보내지 않고 버퍼(`relPendX_` / `relPendY_`, 최대 ±600 px)에 모은 뒤, `relWorker()` 스레드가 5 ms마다 약 35%씩 적용합니다(`relSmoothStep`). 네트워크 때문에 메시지가 한꺼번에 와도 시점이 고르게 돌아갑니다.

대신 지연이 조금 생깁니다. 움직임의 끝부분이 약 10–15 ms의 시간 상수로 따라옵니다. 1픽셀보다 작은 나머지는 버리므로 아주 작은 움직임은 사라질 수 있습니다. 네트워크가 오래 멈췄다가 돌아오면 버퍼 한도를 넘은 움직임도 버려서, 시점이 몇 초씩 뒤늦게 돌아가지 않습니다.

### 7. 패킷 손실이 있는 연결

핑이 100–300 ms이고 손실이 50%까지 나는 인터넷 연결을 위한 변경입니다.

- **키 프레임을 더 자주**(`windows/host/media/Encoder.cpp`): HEVC의 키 프레임 간격이 `min(7200, max(30, fps·4))` 프레임입니다. 60 fps에서 120초가 아니라 4초입니다. 손실이 나도 몇 초 안에 화면이 돌아옵니다.
- **재전송 줄이기**(`tailrtc/src/tailrtc_media.c`): 손실이 10% 이상이면(`heavy_loss`) 600 ms가 지난 패킷은 다시 보내지 않고(전에는 2000 ms), 한 번에 보내는 양과 재전송 패킷 수도 절반으로 줄입니다. 재생 시점보다 늦게 도착한 패킷은 쓸모가 없고 연결만 채웁니다.
- **RTT와 손실에 맞춘 재생 버퍼**(`web/codec.js`): 4번을 보세요.

Stats HUD에서 연결이 직접 연결인지 중계 서버를 거치는지(`relay:...`) 볼 수 있습니다. 인터넷에서는 이 차이가 가장 큽니다. 중계만으로 100–300 ms가 더해질 수 있고, Tailscale을 통한 직접 WebRTC 연결은 몇 ms에서 몇십 ms면 충분합니다.

### 8. 자동 업데이트 없음

공식 호스트는 약 30분마다 백그라운드에서 `https://updates.tailremote.com/latest.json`을 확인하고 공식 버전 설치를 권할 수 있습니다. 그러면 수정한 내용이 모두 덮어써지므로 `windows/host/Host.cpp`의 백그라운드 확인 세 곳을 껐습니다.

수동 업데이트는 남아 있습니다(`POST /api/updates/check`, `POST /api/updates/install`, 뷰어 설정의 호스트 업데이트 버튼). **쓰지 마세요.** 수정된 `TailRemote.exe`와 `Web`이 공식 버전으로 바뀝니다. 업데이트하려면 이 저장소에서 다시 빌드해 설치하세요.

## 설치

스크립트가 설치된 프로그램의 파일을 바꾸는 방식이라, PC에 공식 TailRemote 2.3.2 이상이 먼저 있어야 합니다.

1. [`TailRemote.exe`를 빌드](#소스에서-빌드)해 `pc\` 폴더의 `Web`, `apply-pc.ps1` 옆에 복사합니다. 파일이 없으면 스크립트가 오류를 내고 멈춥니다.
2. 스크립트를 실행합니다.

```powershell
powershell -ExecutionPolicy Bypass -File pc\apply-pc.ps1
```

관리자 권한을 요청한 뒤 다음 순서로 진행합니다.

1. 설치된 버전을 확인합니다(`-Force`를 붙이면 건너뜁니다).
2. 설치된 `TailRemote.exe`와 `Web`을 `C:\ProgramData\TailRemote\backup-YYYYMMDD-HHMMSS\`에 백업합니다.
3. `TailRemote` 서비스와 `TailRemote.exe` 프로세스를 모두 멈춥니다.
4. 새 파일을 `C:\Program Files\TailRemote`에 복사하고 `TailRemote.exe`와 `Web`의 **모든** 파일을 SHA-256으로 비교합니다.
5. 서비스를 시작하고, 앱은 관리자 권한 없이 사용자 세션에서 실행합니다.

백업 뒤에 문제가 생기면 스크립트가 **예전 파일로 알아서 되돌리고** 서비스를 다시 시작합니다. 성공하면 종료 코드는 0입니다.

옵션: `-SourceDir`(`TailRemote.exe`와 `Web`이 있는 폴더), `-InstallDir`, `-BackupRoot`, `-RunAsUser`, `-Force`. 로그: `C:\ProgramData\TailRemote\apply-pc.log`. 스크립트의 메시지는 러시아어입니다.

패널이 열리지 않으면 알림 영역의 TailRemote 아이콘을 누르거나 시작 메뉴에서 TailRemote를 실행하세요. 설치가 끝나면 패널은 어둡고, QR 코드는 흰 바탕에 검은색이며, 뷰어의 화질 버튼에 FPS와 비트레이트 입력란이 있습니다.

### 공식 버전으로 되돌리기

서비스와 앱을 멈추고, 백업 폴더의 파일을 `C:\Program Files\TailRemote`에 복사한 다음 다시 시작합니다.

## 소스에서 빌드

Windows에 Visual Studio 2022 Build Tools(C++ x64와 Windows SDK), CMake 3.24 이상, Python 3, Node.js와 esbuild 0.28.2(`npm install -g --ignore-scripts esbuild@0.28.2`)가 필요합니다. `pc` 폴더에서 실행하세요.

```powershell
$env:Path = 'C:\Program Files\CMake\bin;' + $env:Path
src\windows\build.ps1 -Architecture x64 -Version 2.3.2 `
  -Cache "$env:TEMP\opencode\build-cache"

# 결과물을 Web, apply-pc.ps1 옆으로 복사
Copy-Item "$env:TEMP\opencode\build-cache\build-x64\Release\TailRemote.exe" .
```

빌드된 웹 뷰어는 `Web/`에 이미 있습니다. `src\web`을 고쳤을 때만 다시 만들면 됩니다.

```powershell
$env:ESBUILD_PATH = "$(npm root -g)\esbuild\node_modules\@esbuild\win32-x64\esbuild.exe"
$env:ESBUILD_VERSION = '0.28.2'
python src\scripts\minify-web.py <src\web-사본>   # 파일을 그 자리에서 바꿉니다
```

공식 새 버전이 나오면 수정 사항을 손으로 옮겨야 합니다. `src/`를 새 버전으로 바꾸고, 수정 사항을 다시 넣은 뒤 빌드해서 설치하세요.
