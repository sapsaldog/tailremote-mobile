# Changelog

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
Entries up to 1.1 come from the original version and are in Russian. / 1.1까지는 원본의 기록이라 러시아어입니다.

## [1.1-sapsaldog.3] — 2026-12-22

### Fixed / 수정

- The gamepad button appears only with the modified Windows host. Game mode does not work with an official host, so the
  button did nothing there. / 게임패드 버튼은 수정된 Windows 호스트에 연결했을 때만 보입니다. 공식 호스트에서는 게임
  모드가 되지 않아서 버튼을 눌러도 반응이 없었습니다.
- "Update host" in the settings opens the update panel, which stayed hidden. / 설정의 '호스트 업데이트'를 누르면 업데이트
  창이 열립니다. 전에는 창이 숨겨진 채로 남아 있었습니다.
- The note about the FPS and bitrate limits appears only when those fields exist. / FPS·비트레이트 범위 안내는 그 입력란이
  있을 때만 나옵니다.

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