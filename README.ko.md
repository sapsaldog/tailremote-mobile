# TailRemote Custom

[English](README.md) · **한국어** · [Русский](README.ru.md)

Tailscale 네트워크에서 쓰는 원격 데스크톱 [TailRemote](https://github.com/LewisOrton/tailremote)용 안드로이드 앱과 수정된 Windows 호스트입니다.

> **비공식 수정판입니다.** [Hamalekk/tailremote-custom](https://github.com/Hamalekk/tailremote-custom) 1.1을 포크해 2026-12-22에 고쳤습니다. TailRemote 공식 프로젝트와는 관계가 없습니다. 바뀐 내용은 [CHANGELOG.md](CHANGELOG.md)에 있습니다.

## 이 포크에서 추가한 것

안드로이드 앱을 고쳤습니다. Windows 호스트의 소스는 Hamalekk 버전과 같습니다.

- **언어:** 러시아어만 있던 모든 화면에 한국어와 영어를 넣었습니다. 폰 언어를 따라가고, Android 13 이상에서는 첫 화면 맨 아래에서 직접 고를 수도 있습니다.
- **내 기기:** Tailscale 네트워크에서 TailRemote가 켜진 컴퓨터를 첫 화면에 보여 줍니다. 기기마다 상태와 연결 버튼이 있습니다. 저장된 서버, 주소 입력, QR 스캔은 그대로입니다.
- **아이콘:** 공식 TailRemote 아이콘을 씁니다.
- **빌드 스크립트:** macOS와 Linux용을 추가했습니다.
- **서명 키:** 원본 APK의 서명 키는 저장소에 공개돼 있어서 누구나 그 키로 업데이트를 만들 수 있습니다. 이 포크의 [릴리스](https://github.com/sapsaldog/tailremote-custom/releases)는 공개하지 않은 키로 서명합니다.

### 내 기기 목록이 채워지는 방식

안드로이드 앱은 Tailscale 앱의 기기 목록을 읽을 수 없습니다. 그래서 이미 아는 컴퓨터와, 같은 Wi-Fi에서 자신을 알리는 컴퓨터에 직접 물어봅니다. 그러면 각 컴퓨터가 자기가 보는 다른 컴퓨터들을 알려 줍니다.

처음 한 번은 주소를 입력해 연결하거나, 공식 호스트가 켜진 컴퓨터와 같은 Wi-Fi에서 앱을 열어야 합니다. 그다음부터는 목록이 저장됩니다.

## 폴더 구성

| 폴더 | 내용 |
|---|---|
| [`android/`](android/README.ko.md) | 안드로이드 앱: 소스, 빌드 스크립트, 테스트 |
| [`pc/`](pc/README.ko.md) | 수정된 Windows 호스트: 소스(`src/`), 빌드된 웹 뷰어(`Web/`), 설치 스크립트(`apply-pc.ps1`) |

## 호스트별로 되는 기능

호스트는 접속할 컴퓨터에서 돌아가는 프로그램입니다.

| | 공식 호스트(macOS, Windows, Linux) | 수정된 Windows 호스트(`pc/`) |
|---|:---:|:---:|
| 원격 화면, 내 기기, 저장된 서버, QR 스캔 | ✓ | ✓ |
| FPS(1–120)와 비트레이트(1–50 Mbps) 설정 | – | ✓ |
| 게임 모드 | – | ✓ |

## 설치

### 안드로이드

1. Hamalekk의 원본 앱이 깔려 있으면 먼저 삭제합니다. 서명 키가 달라서 그 위에 업데이트되지 않습니다. 저장된 서버도 함께 지워집니다.
2. [최신 릴리스](https://github.com/sapsaldog/tailremote-custom/releases/latest)에서 APK를 내려받아 폰에서 엽니다(Android 8 이상). 시스템이 물어보면 알 수 없는 출처의 앱 설치를 허용하세요. 그다음 릴리스부터는 그대로 업데이트됩니다.
3. 폰에서 Tailscale을 켜고 TailRemote를 엽니다.
4. 컴퓨터 옆의 **연결**을 누릅니다. 주소를 직접 입력하거나 호스트에 표시된 QR 코드를 스캔해도 됩니다.
   - Tailscale: `https://기기-이름.ts.net:7443`
   - 로컬 네트워크: `https://IP-주소:7444`

게임 모드는 게임패드 버튼을 누르면 켜지고, 길게 누르면 설정이 열립니다. 이 버튼은 수정된 Windows 호스트에 연결했을 때만 보입니다.

### Windows 호스트 (선택)

게임 모드와 FPS·비트레이트 설정을 쓸 때만 필요합니다.

1. 공식 TailRemote 2.3.2 이상을 설치합니다. 스크립트는 설치된 프로그램의 파일을 바꾸는 방식입니다.
2. [`TailRemote.exe`를 빌드](pc/README.ko.md#소스에서-빌드)해서 `pc\`에 넣습니다.
3. `pc\apply-pc.ps1`을 실행합니다. 관리자 권한을 요청한 뒤 기존 파일을 백업하고, `TailRemote.exe`와 `Web`을 교체하고, 모든 파일의 SHA-256을 비교한 다음 서비스를 다시 시작합니다. 중간에 실패하면 백업으로 자동 복구합니다.

## 빌드

**안드로이드 앱, macOS·Linux에서.** JDK 17 이상과 Android SDK 패키지 `platforms;android-34`, `build-tools;34.0.0`이 필요합니다.

```bash
cd android
./build-apk.sh
# → android/build/TailRemote-1.1-sapsaldog.3.apk
```

**안드로이드 앱, Windows에서:** 원본에 있던 `android\build-apk.ps1`을 씁니다. 이 포크에서는 아직 시험해 보지 않았습니다.

**Windows 호스트:** [pc/README.ko.md](pc/README.ko.md#소스에서-빌드)를 보세요.

직접 빌드한 APK는 그 컴퓨터의 안드로이드 디버그 키로 서명되므로 이 저장소의 릴리스 위에는 설치되지 않습니다. 릴리스를 먼저 삭제하세요. 다른 키로 서명하는 방법은 [android/README.ko.md](android/README.ko.md#소스에서-빌드)에 있습니다.

## Hamalekk 버전에서 바뀐 것

공식 TailRemote 2.3.2와 비교한 내용입니다. 자세한 설명은 [`android/README.ko.md`](android/README.ko.md)와 [`pc/README.ko.md`](pc/README.ko.md)에 있습니다.

- **웹 뷰어:** 모드 전환(Maxxing / 데이터 절약) 대신 FPS와 비트레이트 입력란, 상대 마우스 이동, 터치 입력, 커서가 보이는지 알려 주는 신호, 지연과 패킷 손실에 맞춰 조절되는 재생 버퍼.
- **Windows 호스트:** 부드러운 상대 마우스 이동, 최소 4초마다 키프레임, 손실이 많은 연결에서 재전송 줄이기, 항상 어두운 패널, 흰 바탕에 또렷한 검은색 QR 코드.
- **안드로이드 앱:** 최근 연결이 있는 첫 화면, QR 스캐너, 스트림 위에 뜨는 설정 화면, 전체 화면 제스처·가상 조이스틱·화면 버튼이 있는 게임 모드.
- **보안:** 자체 서명 인증서의 지문을 처음 연결할 때 기억하고, 지문이 바뀌면 연결을 막습니다. JavaScript 브리지는 호출마다 출처를 확인합니다.
- **업데이트:** 호스트가 백그라운드에서 스스로 업데이트하지 않습니다. 공식 업데이트가 수정한 내용을 덮어쓰기 때문입니다.

## 라이선스

- TailRemote: © LewisOrton, **AGPL-3.0**. `pc/src/`는 같은 라이선스를 따르는 2차 저작물입니다([LICENSE](LICENSE)). 앱 아이콘과 뷰어의 한국어 문구도 TailRemote에서 가져왔습니다.
- 안드로이드 래퍼(`android/`)는 자유롭게 써도 됩니다. 배포할 때는 뷰어에 적용되는 AGPL 조건을 지켜야 합니다.
- QR 디코더: ZXing core, Apache License 2.0.
- 라이선스 원문은 [`android/assets/licenses/`](android/assets/licenses)와 APK 안에 있습니다.
