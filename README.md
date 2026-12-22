# TailRemote Custom – 한국어·영어 포크 / Korean & English fork

> **비공식 수정판입니다. This is an unofficial, modified version.**
> 원본 / Based on: [Hamalekk/tailremote-custom](https://github.com/Hamalekk/tailremote-custom) 1.1,
> [LewisOrton/tailremote](https://github.com/LewisOrton/tailremote) (© LewisOrton). 라이선스 / Licence: AGPL-3.0.
> 고친 날짜 / Modified: 2026-12-22. 고친 내용 / Changes: `android/`, [CHANGELOG.md](CHANGELOG.md).

## 한국어

안드로이드 앱(`android/`)만 고쳤습니다. PC용 파일(`pc/`)은 원본 그대로입니다.

- **언어**: 러시아어만 있던 화면에 한국어와 영어를 넣었습니다. 폰 언어를 따라가고, Android 13 이상에서는
  첫 화면 맨 아래에서 직접 고를 수도 있습니다.
- **내 기기**: TailRemote가 켜진 컴퓨터를 Tailscale 네트워크에서 찾아 첫 화면에 보여 주고, 기기마다
  연결 버튼을 둡니다. 저장된 서버, 주소 입력, QR 스캔은 그대로 있습니다.
- **아이콘**: 공식 TailRemote 아이콘을 씁니다.
- **빌드 스크립트**: macOS와 Linux에서 쓰는 `android/build-apk.sh`를 추가했습니다.

내 기기 목록은 이렇게 채워집니다. 안드로이드 앱은 Tailscale 앱의 기기 목록을 읽을 수 없어서, 이미 아는 컴퓨터나
같은 Wi-Fi에서 스스로를 알리는 컴퓨터에 물어봅니다(`/api/device`, `/api/peers`). 그래서 처음 한 번은
주소를 직접 입력해 연결하거나, 컴퓨터와 같은 Wi-Fi에서 앱을 열어야 합니다. 그다음부터는 목록이 저장됩니다.

## English

Only the Android app (`android/`) is changed. The PC files (`pc/`) are the same as in the original.

- **Languages**: Korean and English next to Russian. The app follows the phone's language; on Android 13 and
  newer you can also choose it at the bottom of the home screen.
- **My Devices**: the home screen lists the computers on your Tailscale network that run TailRemote, each with
  a Connect button. Saved servers, the address field and the QR scanner work as before.
- **Icon**: the official TailRemote icon.
- **Build script** for macOS and Linux: `android/build-apk.sh`.

How the list is filled: an Android app cannot read the device list of the Tailscale app, so it asks the computers it
already knows, or those that announce themselves on the same Wi-Fi (`/api/device`, `/api/peers`). The first time,
connect to one computer by address or open the app on the same Wi-Fi. After that the list is remembered.

## 빌드 / Build

```bash
cd android
./build-apk.sh --version 1.1-sapsaldog.1 --version-code 1001   # → android/build/
```

JDK 17+, Android SDK `platforms;android-34`, `build-tools;34.0.0`. 기본 서명 키는 저장소에 공개된
`debug.keystore`라서 원본 1.1 위에 그대로 업데이트됩니다. / By default the APK is signed with the public
`debug.keystore` of this repository, so it installs over the original 1.1 as an update.

---

*아래는 원본 README입니다 (러시아어). / The original README follows (Russian).*

# TailRemote Custom — версия 1.1

Кастомная сборка [TailRemote](https://github.com/LewisOrton/tailremote) —
программы для удалённого доступа к ПК — для двух платформ: **ПК (Windows)**
и **Android**. Версия релиза: **1.1** (история изменений — `CHANGELOG.md`).

**Оригинальный репозиторий этой программы:**
<https://github.com/LewisOrton/tailremote> (© LewisOrton, **AGPL-3.0**).
Данный репозиторий — кастомная надстройка над оригиналом: исходники хоста с
изменениями, готовая сборка для Windows и Android-приложение (WebView-обёртка
над официальным веб-просмотрщиком с игровым режимом).

## Состав

| Папка       | Что внутри                                                                                        |
|-------------|--------------------------------------------------------------------------------------------------|
| `pc/`       | Готовая сборка хоста для Windows (`TailRemote.exe`, `Web/`, `apply-pc.ps1`), исходники с изменениями (`pc/src/`) и подробный README |
| `android/`  | Исходники Android-приложения, скрипт сборки `build-apk.ps1`, готовый `TailRemote-1.1.apk` и README |

## Что изменено (кратко)

Подробности — в `pc/README.md` и `android/README.md`.

- **Веб-просмотрщик**: настройки FPS (1–120) и битрейта (1–50 Мбит/с) вместо
  переключателя Mode (Maxxing / Data Saver); тёмная тема панели всегда; чёткий
  QR-код чёрным на белом квадрате; относительное движение мыши (тег 0x07),
  сенсорная инъекция (тег 0x08), метод `moveTo`, сигнал видимости курсора
  `cursor-visible`, ступенчатый буфер воспроизведения под RTT и потери.
- **Хост (Windows)**: исправлен пропуск бинарных тегов 0x07/0x08; сглаживание
  относительных движений (буфер + рабочий поток, тик 5 мс); ограничение интервала
  ключевых кадров ≤4 с; ретрансляции с окном 600 мс при потерях ≥10%; проверка
  FPS 1–120 и битрейта 1–50 Мбит/с.
- **Android-приложение**: главное меню с последними подключениями; сканер QR-кода;
  вкладка настроек поверх трансляции; **игровой режим** — жесты на весь экран
  (тап, удержание, три тапа, свайп-обзор с учётом видимости курсора), виртуальный
  джойстик (WASD), экранные кнопки с настройкой «Нажать и вести», чувствительность
  обзора 0.2–5× (базовая в 5 раз выше оригинальной), поток с авто-буфером под
  RTT/потери, FPS/битрейт/ограничение разрешения.
- **Версия 1.1 — безопасность**: фиксация отпечатка сертификата (TOFU) для
  HTTPS с самоподписанным сертификатом — первый диалог подтверждения, при
  подмене сертификата соединение блокируется; все методы JS-моста проверены на
  origin; отладка WebView только в debug-сборках; резервное копирование
  приложения отключено; восстановление после падения renderer.
- **Версия 1.1 — протокол**: признак noMove (бит 0x80) — при скрытом курсоре
  на ПК тап/удержание/три тапа нажимают кнопку без перемещения курсора
  (обратная совместимость: старый хост бит игнорирует, старый просмотрщик
  ведёт себя как раньше).
- **Версия 1.1 — устойчивость**: фоновое автообновление хоста отключено
  (иначе апстрим затёр бы правки); `apply-pc.ps1` проверяет версию, сверяет
  SHA-256 всех файлов и автоматически откатывается при ошибке; скрипт сборки
  APK проверяет подпись; тесты нормализации URL и проверки входных данных.

## Установка

### ПК (Windows)

1. Установите оригинальный TailRemote v2.3.2 или новее (релизы оригинального
   репозитория) — скрипт применения заменяет файлы установленной программы.
2. Запустите `pc\apply-pc.ps1` (потребует права администратора). Скрипт
   проверит установленную версию, сделает резервную копию, остановит службу
   `TailRemote`, заменит `TailRemote.exe` и `Web\*` в `C:\Program Files\TailRemote`
   (сверив SHA-256 каждого файла) и перезапустит службу; при ошибке выполнит
   автоматический откат из копии.
3. Подробности и откат — в `pc\README.md`.

### Android

1. Скопируйте `android\TailRemote-1.1.apk` на телефон и установите его
   (разрешив установку из неизвестных источников, если система спросит).
   **Если уже установлена версия 1.0 — сначала удалите её**: 1.0 и 1.1
   подписаны разными ключами (подробнее — `android\README.md`).
2. Запустите «TailRemote», введите адрес хоста (Tailscale `https://имя-машины.ts.net:7443`
   или LAN `https://ip-адрес:7444`) или отсканируйте QR-код из панели хоста.
3. Для игрового режима нажмите кнопку с иконкой геймпада; его настройки —
   долгим нажатием на эту кнопку.

## Сборка из исходников

- **ПК**: см. раздел «Пересборка из исходников» в `pc/README.md`
  (Visual Studio 2022 Build Tools, CMake ≥ 3.24, Node.js + esbuild 0.28.2, Python 3).
- **Android**: `android\build-apk.ps1 -Version 1.1 -VersionCode 2` — нужны JDK 17
  и Android SDK (platform 34, build-tools 34.0.0) в `%LOCALAPPDATA%\TailRemoteBuild`;
  результат — `android\TailRemote-1.1.apk` (подпись и проверка кода версии —
  внутри скрипта).

## Лицензии

- Оригинальный TailRemote: **AGPL-3.0**, © LewisOrton. Исходники в `pc/src/` —
  производная работа от него и распространяются на тех же условиях (см. `LICENSE`).
- Android-обёртка (`android/`): используйте свободно; при распространении помните
  об AGPL для кода просмотрщика — он не переписывается, а загружается с вашего
  хоста по сети.
- QR-декодер: ZXing core, Apache License 2.0.