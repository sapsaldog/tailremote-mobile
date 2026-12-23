# TailRemote Mobile

[English](README.md) · **한국어** · [Русский](README.ru.md)

Tailscale 네트워크에서 쓰는 원격 데스크톱 [TailRemote](https://github.com/LewisOrton/tailremote)용 안드로이드·아이폰 앱입니다. 컴퓨터(macOS, Windows, Linux)에는 공식 TailRemote만 설치하면 됩니다. 컴퓨터에서 돌아가는 이 프로그램을 호스트라고 부릅니다.

> **비공식 수정판입니다.** [Hamalekk/tailremote-custom](https://github.com/Hamalekk/tailremote-custom) 1.1을 포크해 2026-12-22에 고쳤습니다. TailRemote 공식 프로젝트와는 관계가 없습니다. 바뀐 내용은 [CHANGELOG.md](CHANGELOG.md)에 있습니다.

## 앱으로 할 수 있는 것

앱은 컴퓨터에 있는 TailRemote 뷰어를 열고, 여기에 다음 기능을 더합니다.

- **내 기기:** Tailscale 네트워크에서 TailRemote가 켜진 컴퓨터를 첫 화면에 보여 줍니다. 기기마다 상태와 연결 버튼이 있습니다. 주소를 입력하거나, QR 코드를 스캔하거나, 최근 연결을 눌러도 됩니다.
- **화면 위에 뜨는 설정:** 서버, 소리, 스트림, 디스플레이를 한곳에서 바꿉니다.
- **게임 모드:** 조이스틱, 버튼, 제스처로 게임을 조작합니다. [아래](#게임-모드)에 설명이 있습니다.
- **언어:** 모든 화면이 영어, 한국어, 러시아어로 나옵니다. 폰 언어를 따라가고, 첫 화면 맨 아래에서 다른 언어를 고를 수도 있습니다(아이폰, Android 13 이상).
- **자체 서명 인증서**(예: 호스트 앞에 직접 둔 프록시): 앱이 지문을 기억하고, 지문이 바뀌면 연결을 막습니다.

### 내 기기 목록이 채워지는 방식

앱은 Tailscale 앱의 기기 목록을 읽을 수 없습니다. 그래서 이미 아는 컴퓨터와, 같은 Wi-Fi에서 자신을 알리는 컴퓨터에 직접 물어봅니다. 그러면 각 컴퓨터가 자기가 보는 다른 컴퓨터들을 알려 줍니다.

처음 한 번은 주소를 입력해 연결하거나, 공식 호스트가 켜진 컴퓨터와 같은 Wi-Fi에서 앱을 열어야 합니다. 그다음부터는 목록이 저장됩니다.

## 게임 모드

게임 모드를 켜면 화면 위에 조이스틱과 버튼이 나오고, 이걸로 컴퓨터의 키와 마우스 버튼을 누릅니다. 게임패드 버튼을 누르면 켜지고, 켠 뒤에 길게 누르면 설정이 열립니다. 화면을 만졌을 때의 동작은 게임패드 아래의 둥근 버튼으로 바꿉니다.

- **커서:** 커서가 손가락을 따라가고, 탭하면 클릭합니다.
- **시점:** 화면을 밀면 시점이 돌아가고, 탭하면 클릭합니다.

커서, 조이스틱, 버튼은 어느 호스트에서나 똑같이 됩니다. 시점은 컴퓨터에 따라 다릅니다. 공식 호스트는 마우스가 움직인 거리가 아니라 커서의 위치만 받기 때문입니다.

- **Mac:** 시점을 끝없이 돌릴 수 있습니다. 다만 마우스 버튼을 누르고 있는 동안에는 돌아가지 않습니다. 둘을 동시에 써야 하는 게임이라면 게임 설정에서 발사나 조준을 키보드 키로 바꾸세요.
- **Windows, Linux:** 커서가 화면 끝에 닿으면 시점도 멈춥니다. 그래서 1인칭 게임은 제대로 되지 않습니다. 커서가 보이는 게임이나 키보드만 쓰는 게임에는 영향이 없습니다.

아직 실제 게임에서 시험해 보지는 않았습니다. 자세한 설명은 [android/README.ko.md](android/README.ko.md#게임-모드)에 있습니다.

## 설치

컴퓨터에는 [공식 TailRemote](https://github.com/LewisOrton/tailremote#quick-start)를 설치합니다.

### 안드로이드

1. Hamalekk의 원본 앱이 깔려 있으면 먼저 삭제합니다. 서명 키가 달라서 그 위에 업데이트되지 않습니다. 저장된 서버도 함께 지워집니다.
2. [최신 릴리스](https://github.com/sapsaldog/tailremote-mobile/releases/latest)에서 APK를 내려받아 폰에서 엽니다(Android 8 이상). 시스템이 물어보면 알 수 없는 출처의 앱 설치를 허용하세요. 그다음 릴리스부터는 그대로 업데이트됩니다.
3. 폰에서 Tailscale을 켜고 TailRemote를 엽니다.
4. 컴퓨터 옆의 **연결**을 누릅니다. 주소를 직접 입력하거나 호스트에 표시된 QR 코드를 스캔해도 됩니다.
   - Tailscale: `https://기기-이름.ts.net:7443`
   - 로컬 네트워크: `http://IP-주소:7444` (먼저 컴퓨터의 TailRemote를 **LAN / VPN**으로 바꿔야 합니다)

### 아이폰과 아이패드

릴리스에 바로 설치할 수 있는 파일은 없습니다. App Store나 TestFlight를 거치지 않은 앱은 그 기기용으로 서명해야만 아이폰에서 실행되기 때문입니다. 그래서 Mac의 Xcode로 직접 빌드해야 합니다. 방법은 [ios/README.md](ios/README.md)(영어)에 있고, iOS 17 이상이 필요합니다.

TailRemote 공식 프로젝트에도 자체 앱이 있습니다. 공식 README에는 iPad, 안드로이드, 데스크톱, Steam Deck용이 나와 있고, 시험판(TestFlight)은 <https://tailremote.com/apps>에서 신청할 수 있습니다.

## 폴더 구성

| 폴더 | 내용 |
|---|---|
| [`android/`](android/README.ko.md) | 안드로이드 앱: 소스, 빌드 스크립트, 테스트 |
| [`ios/`](ios/README.md) | 아이폰·아이패드 앱: Xcode 프로젝트, 소스, 테스트 |
| [`shared/`](shared/README.md) | 두 앱이 뷰어에 더하는 것: 설정, 게임 모드, 문구 |

## 빌드

**안드로이드 앱, macOS·Linux에서.** JDK 17 이상과 Android SDK 패키지 `platforms;android-34`, `build-tools;34.0.0`이 필요합니다.

```bash
cd android
./build-apk.sh
# → android/build/TailRemote-1.1-sapsaldog.3.apk
```

**안드로이드 앱, Windows에서:** 원본에 있던 `android\build-apk.ps1`을 씁니다. 이 포크에서는 아직 시험해 보지 않았습니다.

직접 빌드한 APK는 그 컴퓨터의 안드로이드 디버그 키로 서명되므로 이 저장소의 릴리스 위에는 설치되지 않습니다. 릴리스를 먼저 삭제하세요. 다른 키로 서명하는 방법은 [android/README.ko.md](android/README.ko.md#소스에서-빌드)에 있습니다.

**아이폰·아이패드 앱:** [ios/README.md](ios/README.md)를 보세요.

## 원본과 다른 점

- **수정된 호스트가 없습니다.** Hamalekk 버전에는 수정된 Windows 호스트도 들어 있고, 그 버전의 게임 모드와 FPS·비트레이트 설정은 이 호스트에서만 됩니다. 이 포크에서는 뺐습니다. 필요하면 [원본 저장소](https://github.com/Hamalekk/tailremote-custom)에서 받을 수 있습니다.
- **게임 모드:** 공식 호스트에서 되도록 다시 만들었습니다.
- **새로 넣은 것:** 아이폰 앱, 내 기기, 한국어와 영어, macOS·Linux용 빌드 스크립트.
- **아이콘:** 공식 TailRemote 아이콘을 씁니다.
- **서명 키:** 원본 APK의 서명 키는 저장소에 공개돼 있어서 누구나 그 키로 업데이트를 만들 수 있습니다. 이 포크의 [릴리스](https://github.com/sapsaldog/tailremote-mobile/releases)는 공개하지 않은 키로 서명합니다.

최근 연결, QR 스캐너, 화면 위에 뜨는 설정, 인증서 확인은 원본에서 온 기능입니다.

## 라이선스

- 이 저장소에는 **AGPL-3.0**이 적용됩니다([LICENSE](LICENSE)).
- TailRemote: © LewisOrton, AGPL-3.0. 앱은 컴퓨터에 있는 TailRemote 뷰어를 불러옵니다. 앱 아이콘과 뷰어의 한국어 문구도 TailRemote에서 가져왔습니다.
- 원본 안드로이드 앱은 Hamalekk이 만들었고, 자유롭게 쓰도록 허용했습니다. 배포할 때는 뷰어에 적용되는 AGPL 조건을 지켜야 합니다.
- 안드로이드 앱의 QR 디코더: ZXing core, Apache License 2.0.
- 라이선스 원문은 [`android/assets/licenses/`](android/assets/licenses)와 APK 안에 있습니다.
