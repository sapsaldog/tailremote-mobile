# Changelog

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
Entries up to 1.1 come from the original version and are in Russian. / 1.1까지는 원본의 기록이라 러시아어입니다.

## [Unreleased]

### Changed / 변경

- The repository is called `tailremote-mobile` now. The old address leads to the new one. / 저장소 이름이
  `tailremote-mobile`로 바뀌었습니다. 옛 주소로 들어와도 새 주소로 연결됩니다.

## [1.1-sapsaldog.3] — 2026-12-22

Game mode works with the official hosts now, so the app no longer needs the modified Windows host and this fork removed
it. There is also an app for the iPhone and iPad. / 이제 공식 호스트에서도 게임 모드가 됩니다. 수정된 Windows 호스트는
필요가 없어져서 이 포크에서 뺐습니다. 아이폰·아이패드용 앱도 생겼습니다.

### Added / 추가

- Game mode works with the official hosts; before, the gamepad button did nothing there. A round button below it
  switches between cursor and camera. On a Mac the camera turns without end, but not while a mouse button is held down.
  On Windows and Linux it stops at the edge of the screen. Not tried in real games yet. / 공식 호스트에서 게임 모드가
  됩니다. 전에는 게임패드 버튼을 눌러도 반응이 없었습니다. 그 아래의 둥근 버튼으로 커서와 시점을 바꿉니다. Mac에서는
  시점을 끝없이 돌릴 수 있지만 마우스 버튼을 누르고 있는 동안에는 돌아가지 않습니다. Windows와 Linux에서는 화면
  끝에서 멈춥니다. 아직 실제 게임에서 시험해 보지는 않았습니다.
- Game mode: tap with two fingers to right-click, move two fingers to scroll, and on-screen buttons for Right click and
  Esc. / 게임 모드에서 두 손가락으로 탭하면 우클릭, 밀면 스크롤합니다. 우클릭과 Esc 버튼도 생겼습니다.
- An app for the iPhone and iPad in `ios/`. You build it yourself with Xcode. / `ios/`에 아이폰·아이패드용 앱. Xcode로
  직접 빌드해야 합니다.
- `shared/tests/bench/` tests game mode in the official viewer, with a simulated host. / 공식 뷰어와 가상 호스트로 게임
  모드를 시험하는 `shared/tests/bench/`.

### Changed / 변경

- The Back button leaves game mode first. Before, it ended the connection. / 뒤로 버튼을 누르면 먼저 게임 모드가
  꺼집니다. 전에는 연결이 끊겼습니다.
- A short tap on an on-screen button holds its key for at least 50 ms, so that games do not miss it. / 화면 버튼을 짧게
  눌러도 키가 최소 50 ms 동안 눌려 있어서 게임이 입력을 놓치지 않습니다.
- The scripts that the app adds to the viewer are in `shared/`, because both apps use them. / 앱이 뷰어에 더하는
  스크립트는 두 앱이 함께 쓰도록 `shared/`로 옮겼습니다.

### Removed / 삭제

- The modified Windows host (`pc/`). It is still in the
  [original repository](https://github.com/Hamalekk/tailremote-custom). / 수정된 Windows 호스트(`pc/`). 원본 저장소에는
  그대로 있습니다.
- What only that host could do: the FPS and bitrate fields, the stream settings of game mode, and touch input in place
  of mouse gestures. / 그 호스트에서만 되던 기능: FPS·비트레이트 입력란, 게임 모드의 스트림 설정, 마우스 제스처 대신
  쓰는 터치 입력.

### Fixed / 수정

- "Update host" in the settings opens the update panel, which stayed hidden. / 설정의 '호스트 업데이트'를 누르면 업데이트
  창이 열립니다. 전에는 창이 숨겨진 채로 남아 있었습니다.
- The settings have space between the cards again, and on wide screens they are in the middle. / 설정 화면의 카드 사이에
  여백이 없던 문제를 고쳤습니다. 넓은 화면에서는 설정이 가운데에 나옵니다.
- The app accepts the QR code of TailRemote's LAN / VPN mode, which it refused before. A local address (port 7444) typed
  without `http://` or `https://` gets `http`, as the official hosts need it; the help texts were wrong, too. /
  TailRemote의 LAN / VPN 모드에 나오는 QR 코드를 이제 읽습니다. 전에는 주소가 잘못됐다고 거부했습니다. 로컬 주소(포트
  7444)를 `http://`나 `https://` 없이 입력하면 공식 호스트에 맞게 `http`로 연결합니다. 잘못 적혀 있던 안내도 고쳤습니다.
- The names in My Devices no longer change for a moment during a search. / 내 기기 목록을 새로 찾는 동안 이름이 잠깐
  바뀌던 문제를 고쳤습니다.

## [1.1-sapsaldog.2] — 2026-12-22

The first release with a ready-made APK. The app itself works like 1.1-sapsaldog.1. / APK를 배포하는 첫 릴리스입니다.
앱의 기능은 1.1-sapsaldog.1과 같습니다.

### Changed / 변경

- Releases are signed with a private key. The original app and 1.1-sapsaldog.1 have a different key, so uninstall them
  first. / 릴리스를 공개하지 않은 키로 서명합니다. 원본 앱과 1.1-sapsaldog.1은 키가 달라서 먼저 삭제해야 합니다.
- The build scripts sign with the computer's own Android debug key unless you set another one. / 빌드 스크립트는 따로
  정하지 않으면 그 컴퓨터의 안드로이드 디버그 키로 서명합니다.

### Added / 추가

- The licence texts of TailRemote and ZXing, also inside the APK (`android/assets/licenses/`). / TailRemote와 ZXing의
  라이선스 원문. APK 안에도 들어 있습니다.

### Removed / 삭제

- The public signing key `android/debug.keystore`. / 저장소에 공개돼 있던 서명 키.

## [1.1-sapsaldog.1] — 2026-12-22

Fork of 1.1 (sapsaldog/tailremote-custom). The changes are in the Android app; the source of the Windows host is the
same. / 1.1을 고친 포크입니다. 안드로이드 앱이 바뀌었고 Windows 호스트의 소스는 그대로입니다.

### Added / 추가

- Korean and English for every screen: home, errors, certificate dialogs, QR scanner, settings, game mode and the
  viewer itself. Russian stays. The app follows the phone's language; Android 13+ also has a choice on the home screen
  and in the system settings. / 모든 화면의 한국어·영어, 언어 선택.
- **My Devices** on the home screen: computers on the tailnet that run TailRemote, with status, latency and a
  Connect button. / 첫 화면의 내 기기 목록과 연결 버튼.
- `android/build-apk.sh`: the build for macOS and Linux, with the same steps as `build-apk.ps1`.
- Tests for the device list (`android/tests/DeviceTest.java`) and for the translations (`android/tests/i18n-check.js`).
- READMEs in English (main), Korean and Russian. / README를 영어(기본), 한국어, 러시아어로 제공.

### Changed / 변경

- App icon: the official TailRemote icon (© LewisOrton, AGPL-3.0), also as a themed icon. / 공식 TailRemote 아이콘.

### Removed / 삭제

- The ready-made APK and EXE files (`android/TailRemote-1.0.apk`, `android/TailRemote-1.1.apk`, `pc/TailRemote.exe`).
  Build them from source; the READMEs explain how. / 완성된 APK와 EXE 파일. 소스에서 빌드하는 방법은 README에 있습니다.

## [1.1] — 2026-12-21

Версия подготовлена по итогам ревью сборки 1.0: устранены все замечания
приоритета P0–P2 (безопасность, устойчивость, надёжность установки).

### Добавлено

- **Android: TOFU-фиксация отпечатка сертификата** — при первом подключении к
  HTTPS-серверу с самоподписанным сертификатом показывается диалог с
  отпечатком SHA-256; при изменении отпечатка (подмена сертификата) соединение
  блокируется с предупреждением и кнопкой повторного доверия.
- **Протокол: признак noMove** — бит `0x80` в байте модификаторов сообщений
  0x02/0x03 (и поле `"noMove"` в JSON-сообщениях): при скрытом курсоре на ПК
  тап/удержание/три тапа нажимают кнопку без перемещения курсора. Обратная
  совместимость сохранена: старый хост бит игнорирует, старый просмотрщик
  работает как раньше.
- **Хост: курсор-visible отправляется сразу** при открытии data channel
  (ранее — только по таймеру 200 мс), состояние видимость курсора атомарно.
- **apply-pc.ps1: проверка версии** установленной сборки (≥ 2.3.2, обход —
  `-Force`), SHA-256 сверяется для **каждого** файла `Web`, запуск задачи в
  сеансе пользователя с проверкой кода возврата, **автоматический откат** из
  резервной копии при любой ошибке, ключ `-RunAsUser`.
- **build-apk.ps1: параметры `-Version`/`-VersionCode`**, проверка подписи
  `apksigner verify --print-certs` и совпадения versionCode после сборки,
  тест `UrlNormalizeTest` перед упаковкой.
- **Android: adaptive icon**, строки ресурсами (`strings.xml`), переиспользуемые
  NV21-буферы камеры (без аллокаций на кадр), `OnBackInvokedDispatcher` (API 33+).
- Тесты нормализации URL (`android/tests/UrlNormalizeTest.java`, 16 проверок).

### Изменено

- **Автообновление хоста отключено**: фоновые проверки `updates.tailremote.com`
  (три места вызова в `Host.cpp`) убраны — официальное обновление затёрло бы
  кастомные правки. Ручные API-маршруты обновления оставлены для совместимости,
  но применять их не следует (см. `pc/README.md`, раздел 8).
- **Android: origin-guard** — все методы `WebAppBridge` проверяют, что вызов
  пришёл с доверенного origin; отладка WebView включается только в
  FLAG_DEBUGGABLE-сборках; `allowBackup=false`; `MIXED_CONTENT_NEVER_ALLOW`
  (исключения — явные `http://`-адреса).
- **Android: устойчивость** — восстановление после падения renderer («Повторить»),
  нормализация и валидация вводимых URL (схемы, порт, токен), корректная
  отмена системного chooser, guard `rangeCompatible()` для вкладки настроек.
- **Хост: сериализация `SendInput`** мьютексом, ленивая инициализация
  `InitializeTouchInjection` — устранены гонки при параллельной инъекции.
- `pc/README.md`: документированы noMove, cursor-visible, сериализация
  SendInput, отключённое автообновление и новый apply-pc.

### Исправлено

- Нормализация вводимого адреса: пробельные символы вырезаются
  (`stripWhitespace`), явные чужие схемы (`ftp://` и т.п.) отклоняются;
  покрыто тестом `UrlNormalizeTest` (16 проверок).
- Удалён мёртвый код `buttonPos` (константа, геттер, ветка `setSetting`,
  JS-обработчик) — дублировал настройки игрового режима.
- Опечатки в комментариях игрового режима («мкс» → «мс»).
- Загрузки: Cookie и User-Agent не передавались в DownloadManager — исправлено;
  при отказе в разрешении на запись (API 26–28) загрузка больше не терялась.

### Прочее

- Версия Android-приложения: **1.1** (versionCode 2, versionName «1.1»);
  APK подписан постоянным ключом `android/debug.keystore` (в репозитории).
  **Внимание:** версии 1.0 и 1.1 подписаны разными ключами — обновление
  1.0 → 1.1 требует удаления старого приложения; все сборки с 1.1 ставятся
  поверх без удаления.
- Внутренняя версия `TailRemote.exe` — 2.3.2 (как в оригинале).
- Добавлены `.gitattributes` (EOL + бинарные файлы) и CHANGELOG.

## [1.0] — 2026-12-21

Первый релиз кастомной сборки.

### Добавлено

- **ПК (Windows)**: кастомная сборка хоста поверх оригинального TailRemote
  v2.3.2 (© LewisOrton, AGPL-3.0):
  - веб-просмотрщик с настройками FPS (1–120) и битрейта (1–50 Мбит/с)
    вместо переключателя Mode;
  - относительное движение мыши (бинарный тег 0x07), сенсорная инъекция
    (0x08), метод `moveTo`, сигнал видимости курсора `cursor-visible`;
  - сглаживание относительных движений (буфер + рабочий поток, тик 5 мс);
  - ограничение интервала ключевых кадров ≤ 4 с; ретрансляции с окном 600 мс
    при потерях ≥ 10%; ступенчатый буфер воспроизведения под RTT и потери;
  - проверка FPS 1–120 и битрейта 1–50 Мбит/с на хосте;
  - тёмная тема панели просмотра всегда; QR-код чёрным на белом.
- **Android**: WebView-обёртка над официальным веб-просмотрщиком:
  - главное меню с последними подключениями, сканер QR-кода (ZXing);
  - вкладка настроек поверх трансляции;
  - **игровой режим**: жесты на весь экран (тап, удержание, три тапа,
    свайп-обзор с учётом видимости курсора), виртуальный джойстик (WASD),
    экранные кнопки, чувствительность обзора 0.2–5×;
  - поток с авто-буфером под RTT/потери, FPS/битрейт/ограничение разрешения.
- `apply-pc.ps1` — применение сборки к установленному оригинальному хосту
  с резервной копией и откатом вручную.

[1.1]: https://github.com/Hamalekk/tailremote-custom/releases/tag/v1.1
[1.0]: https://github.com/Hamalekk/tailremote-custom/releases/tag/v1.0