/*
 * TailRemote apps — UI texts in English, Korean and Russian.
 *
 * Injected before settings-tab.js and game-mode.js. The app sets window.__trLang
 * ("en", "ko" or "ru") first. The English text is the key, so a missing
 * translation falls back to English.
 *
 *   __trI18n.t('Button {n}', { n: 1 })    text in the current language
 *   __trI18n.follow(label, texts)         a saved label that is one of these texts in
 *                                         any language → that text in the current one
 *   __trI18n.viewer(label)                translates a label of the host's viewer;
 *                                         null when nothing has to be translated
 *
 * tests/i18n-check.js compares the dictionaries with the texts used in the scripts.
 */
(function () {
  'use strict';

  var has = Object.prototype.hasOwnProperty;

  var lang = window.__trLang;
  if (lang !== 'en' && lang !== 'ko' && lang !== 'ru') {
    var system = String(navigator.language || '').slice(0, 2).toLowerCase();
    lang = system === 'ko' || system === 'ru' ? system : 'en';
  }
  if (window.__trI18n && window.__trI18n.lang === lang) return;

  // ---------------------------------------------------------------- dictionaries

  var DICT = {
    ko: {
      // settings-tab.js
      'TailRemote settings': 'TailRemote 설정',
      '1–120 fps': '초당 1–120프레임',
      '1–50 Mbps': '1–50 Mbps',
      'FPS 1–120, bitrate 1–50 Mbps. Changes apply immediately.': 'FPS는 1–120, 비트레이트는 1–50 Mbps까지 설정할 수 있습니다. 값을 바꾸면 바로 적용됩니다.',
      'Stream settings appear here once you connect to a server.': '서버에 연결하면 스트림 설정이 여기에 표시됩니다.',
      'Displays appear here once you connect to a server.': '서버에 연결하면 디스플레이 목록이 여기에 표시됩니다.',
      'Enter a server address': '서버 주소를 입력하세요.',
      'Remove server': '서버 삭제',
      'Nothing here yet. Servers you connect to are saved here.': '저장된 서버가 없습니다. 서버에 연결하면 여기에 저장됩니다.',
      'Settings': '설정',
      'Close': '닫기',
      'Server': '서버',
      'Scan QR code': 'QR 코드 스캔',
      'Connect': '연결',
      'Reconnect': '다시 연결',
      'Tailscale: https://machine-name.ts.net:7443 · Local network: https://ip-address:7444. The token goes in the address: https://address:7444/?token=…': 'Tailscale: https://기기-이름.ts.net:7443 · 로컬 네트워크: https://IP-주소:7444. 토큰은 주소 끝에 붙입니다: https://주소:7444/?token=…',
      'Saved servers': '저장된 서버',
      'Session': '세션',
      'Sound': '소리',
      'Mouse buttons': '마우스 버튼',
      'Update host': '호스트 업데이트',
      'Stream & quality': '스트림 및 화질',
      'Display & resolution': '디스플레이 및 해상도',
      'App': '앱',
      'Keep screen on': '화면 켜짐 유지',
      'Trust self-signed certificates': '자체 서명 인증서 신뢰',
      'When this is on, the app asks before it first connects to a server with a self-signed certificate and remembers the fingerprint. If the fingerprint changes later, the connection is refused and a button lets you trust it again. Needed for local addresses such as https://192.168.x.x:7444.': '켜면 자체 서명 인증서를 쓰는 서버에 처음 연결할 때 허용할지 묻고 인증서 지문을 기억합니다. 나중에 지문이 바뀌면 연결을 거부하고, 다시 신뢰할 수 있는 버튼을 보여 줍니다. https://192.168.x.x:7444 같은 로컬 주소에 연결할 때 필요합니다.',
      'Status': '상태',
      'Connection': '연결 상태',
      'Diagnostics': '진단',
      'Tap “Check server” to see the /api/status response and the state of the video stream.': '‘서버 확인’을 누르면 /api/status 응답과 비디오 스트림 상태를 보여 줍니다.',
      'Check server': '서버 확인',
      'Open in browser': '브라우저에서 열기',
      'About': '앱 정보',
      'TailRemote for {platform} {version} — a wrapper around the TailRemote web viewer.': 'TailRemote 웹 뷰어를 앱으로 쓸 수 있게 만든 {platform}용 TailRemote {version}입니다.',
      'Modified version based on TailRemote Custom by Hamalekk (AGPL-3.0). Source code: github.com/sapsaldog/tailremote-custom': 'Hamalekk의 TailRemote Custom을 바탕으로 수정한 버전입니다(AGPL-3.0). 소스 코드: github.com/sapsaldog/tailremote-custom',
      'Built-in viewer: LewisOrton/tailremote (AGPL-3.0).': '내장 뷰어: LewisOrton/tailremote (AGPL-3.0)',
      'Open project page': '프로젝트 페이지 열기',
      'Page: {url}': '페이지: {url}',
      'Network: online': '네트워크: 온라인',
      'Network: offline': '네트워크: 오프라인',
      'Video: stream active': '비디오: 스트림 있음',
      'Video: no stream': '비디오: 스트림 없음',
      'Connection screen: {text}': '연결 화면: {text}',
      'visible': '표시됨',
      'Last error: {text}': '마지막 오류: {text}',
      'Browser (WebView): {name}': '브라우저(WebView): {name}',
      'GET /api/status → error: {text}': 'GET /api/status → 오류: {text}',
      'Connecting…': '연결 중…',
      'Connected': '연결됨',
      'Server: {url}': '서버: {url}',
      'QR code scanned: {url}': 'QR 코드를 읽었습니다: {url}',

      // game-mode.js
      'Left click (mouse)': '좌클릭',
      'Right click (mouse)': '우클릭',
      'Middle click (mouse)': '휠 클릭',
      'Space': '스페이스',
      'Left click': '좌클릭',
      'Middle click': '휠 클릭',
      'Right click': '우클릭',
      'Mouse {n}': '마우스 {n}',
      'Jump': '점프',
      'Game mode is on (long press for settings)': '게임 모드 켜짐(길게 누르면 설정)',
      'Game mode (long press while on for settings)': '게임 모드(켠 뒤 길게 누르면 설정)',
      'Game mode': '게임 모드',
      'Virtual joystick': '가상 조이스틱',
      'Drag the buttons': '버튼을 끌어 옮기세요',
      'Done': '완료',
      'Game mode settings': '게임 모드 설정',
      'Arrange buttons': '버튼 배치',
      'From keyboard': '키보드로 지정',
      'Press a key…': '키를 누르세요…',
      'Controls & camera': '조작 및 시점',
      'Look sensitivity': '시점 감도',
      'Touch input instead of mouse gestures': '마우스 제스처 대신 터치 입력 사용',
      'Gestures work anywhere on the screen: tap to left-click; touch and hold to hold the left button; hold and move to drag with the left button. Tap three times, holding the last tap, to hold the right button; move while holding to drag with it.': '제스처는 화면 어디서나 쓸 수 있습니다. 탭하면 좌클릭이고, 길게 누르면 왼쪽 버튼을 누르고 있는 상태가 됩니다. 길게 누른 채 움직이면 왼쪽 버튼으로 드래그합니다. 연속으로 세 번 탭하면서 마지막 탭을 떼지 않고 누르고 있으면 오른쪽 버튼을 누르고 있는 상태가 되고, 그대로 움직이면 오른쪽 버튼으로 드래그합니다.',
      'Swipe quickly to look around. The swipe is sent to the PC as relative mouse movement, so the camera does not stop at the screen edges. The higher the sensitivity, the faster the camera turns.': '화면을 빠르게 밀면 시점이 움직입니다. PC에는 상대적인 마우스 이동으로 전달되므로 화면 가장자리에 막히지 않고 계속 돌릴 수 있습니다. 감도가 높을수록 시점이 빨리 돌아갑니다.',
      'If the cursor on the PC is hidden (for example, in a game), a tap or a hold presses the button at the current mouse position without moving the cursor. If the cursor is visible, the click lands where you touch.': 'PC의 커서가 숨겨져 있으면(예: 게임 중) 탭하거나 길게 눌러도 커서가 움직이지 않고, 현재 마우스 위치에서 버튼이 눌립니다. 커서가 보일 때는 탭한 위치에서 버튼이 눌립니다.',
      'Turn on touch input to send your touches to the PC as real finger touches (for apps and games that support touch). By default, mouse gestures are used.': '터치 입력을 켜면 화면을 누른 동작이 PC에 실제 손가락 터치로 전달됩니다(터치를 지원하는 앱과 게임용). 기본값은 마우스 제스처입니다.',
      'Joystick (WASD by default)': '조이스틱(기본값: WASD)',
      'Size': '크기',
      'Opacity': '불투명도',
      'Up key': '위쪽 키',
      'Down key': '아래쪽 키',
      'Left key': '왼쪽 키',
      'Right key': '오른쪽 키',
      'The joystick is in the bottom left corner. Tilting it presses the direction keys.': '조이스틱은 화면 왼쪽 아래에 있습니다. 조이스틱을 기울이면 그 방향의 키가 눌립니다.',
      'On-screen buttons': '화면 버튼',
      'Hold a button on the screen to hold down its key. You can move the buttons in arrange mode. “Hold & drag”: while you hold the button, sliding your finger turns the camera at the look sensitivity set above.': '화면 버튼을 누르고 있으면 지정한 키도 계속 눌립니다. 버튼 위치는 배치 모드에서 끌어 옮길 수 있습니다. ‘누른 채 끌기’를 켜면 버튼을 누른 채 손가락을 밀어 시점을 돌릴 수 있고, 위에서 정한 시점 감도가 적용됩니다.',
      'No buttons yet. Add your first one.': '아직 버튼이 없습니다. 첫 버튼을 추가하세요.',
      'Button {n}': '버튼 {n}',
      'Delete': '삭제',
      'Label': '표시 이름',
      'Key': '키',
      'Hold & drag': '누른 채 끌기',
      '+ Add button': '+ 버튼 추가',
      'Button limit reached: {max}': '버튼은 최대 {max}개까지 추가할 수 있습니다.',
      'Arrange on screen': '화면에서 배치',
      'Stream in game mode': '게임 모드 스트림',
      'These settings apply only in game mode. Leaving it restores your normal stream and buffer settings.': '게임 모드에서만 적용되는 설정입니다. 게임 모드를 끄면 원래 스트림 및 버퍼 설정으로 돌아갑니다.',
      'Lowest latency': '지연 최소화',
      'FPS': 'FPS',
      'Bitrate': '비트레이트',
      '{n} Mbps': '{n} Mbps',
      'Resolution limit': '해상도 제한',
      'Original': '원본',
      'A lower resolution and bitrate reduce data use and delay. Changing the resolution limit reconnects the stream (a short pause). Lowest latency turns off video buffering on this device.': '해상도와 비트레이트를 낮추면 데이터 사용량과 지연이 줄어듭니다. 해상도 제한을 바꾸면 스트림이 다시 연결되어 화면이 잠깐 멈춥니다. ‘지연 최소화’를 켜면 이 기기에서 비디오를 버퍼에 쌓지 않습니다.',
      'Turn on game mode first': '먼저 게임 모드를 켜세요.',
      'Connecting to the viewer…': '뷰어에 연결 중…',
      'The viewer is not ready yet': '뷰어가 아직 준비되지 않았습니다.',
      'Game mode on': '게임 모드를 켰습니다.',
      'Game mode off': '게임 모드를 껐습니다.'
    },

    ru: {
      // settings-tab.js
      'TailRemote settings': 'Настройки TailRemote',
      '1–120 fps': '1–120 кадров/с',
      '1–50 Mbps': '1–50 Мбит/с',
      'FPS 1–120, bitrate 1–50 Mbps. Changes apply immediately.': 'FPS 1–120, битрейт 1–50 Мбит/с. Значения применяются сразу.',
      'Stream settings appear here once you connect to a server.': 'Настройки потока станут доступны после подключения к серверу.',
      'Displays appear here once you connect to a server.': 'Список дисплеев станет доступен после подключения к серверу.',
      'Enter a server address': 'Введите адрес сервера',
      'Remove server': 'Удалить сервер',
      'Nothing here yet. Servers you connect to are saved here.': 'Пока пусто. Подключитесь к серверу — он появится здесь.',
      'Settings': 'Настройки',
      'Close': 'Закрыть',
      'Server': 'Сервер',
      'Scan QR code': 'Сканировать QR-код',
      'Connect': 'Подключиться',
      'Reconnect': 'Переподключить',
      'Tailscale: https://machine-name.ts.net:7443 · Local network: https://ip-address:7444. The token goes in the address: https://address:7444/?token=…': 'Tailscale: https://имя-машины.ts.net:7443 · Локальная сеть: https://ip-адрес:7444. Токен указывается в адресе: https://адрес:7444/?token=…',
      'Saved servers': 'Сохранённые серверы',
      'Session': 'Сеанс',
      'Sound': 'Звук',
      'Mouse buttons': 'Кнопки мыши',
      'Update host': 'Обновить хост',
      'Stream & quality': 'Поток и изображение',
      'Display & resolution': 'Дисплеи и разрешение',
      'App': 'Приложение',
      'Keep screen on': 'Не выключать экран',
      'Trust self-signed certificates': 'Доверять самоподписанным сертификатам',
      'When this is on, the app asks before it first connects to a server with a self-signed certificate and remembers the fingerprint. If the fingerprint changes later, the connection is refused and a button lets you trust it again. Needed for local addresses such as https://192.168.x.x:7444.': 'При включении первое подключение к серверу с самоподписанным сертификатом спросит разрешение и запомнит его отпечаток. Если отпечаток потом изменится — соединение будет отклонено с кнопкой повторного доверия. Нужен для локальных адресов вида https://192.168.x.x:7444.',
      'Status': 'Статус',
      'Connection': 'Соединение',
      'Diagnostics': 'Диагностика',
      'Tap “Check server” to see the /api/status response and the state of the video stream.': 'Нажмите «Проверить сервер» — будут показаны ответ /api/status и состояние видеопотока.',
      'Check server': 'Проверить сервер',
      'Open in browser': 'Открыть адрес в системном браузере',
      'About': 'О приложении',
      'TailRemote for {platform} {version} — a wrapper around the TailRemote web viewer.': 'TailRemote для {platform} {version} — оболочка для веб-просмотрщика TailRemote.',
      'Modified version based on TailRemote Custom by Hamalekk (AGPL-3.0). Source code: github.com/sapsaldog/tailremote-custom': 'Изменённая версия на основе TailRemote Custom от Hamalekk (AGPL-3.0). Исходный код: github.com/sapsaldog/tailremote-custom',
      'Built-in viewer: LewisOrton/tailremote (AGPL-3.0).': 'Встроенный просмотрщик: LewisOrton/tailremote (AGPL-3.0).',
      'Open project page': 'Открыть страницу проекта',
      'Page: {url}': 'Страница: {url}',
      'Network: online': 'Сеть: в сети',
      'Network: offline': 'Сеть: нет сети',
      'Video: stream active': 'Видео: поток есть',
      'Video: no stream': 'Видео: потока нет',
      'Connection screen: {text}': 'Окно подключения: {text}',
      'visible': 'видно',
      'Last error: {text}': 'Последняя ошибка: {text}',
      'Browser (WebView): {name}': 'Браузер (WebView): {name}',
      'GET /api/status → error: {text}': 'GET /api/status → ошибка: {text}',
      'Connecting…': 'Подключение…',
      'Connected': 'Подключено',
      'Server: {url}': 'Сервер: {url}',
      'QR code scanned: {url}': 'QR-код прочитан: {url}',

      // game-mode.js
      'Left click (mouse)': 'ЛКМ (мышь)',
      'Right click (mouse)': 'ПКМ (мышь)',
      'Middle click (mouse)': 'СКМ (мышь)',
      'Space': 'Пробел',
      'Left click': 'ЛКМ',
      'Middle click': 'СКМ',
      'Right click': 'ПКМ',
      'Mouse {n}': 'Мышь {n}',
      'Jump': 'Прыжок',
      'Game mode is on (long press for settings)': 'Игровой режим включён (долгое нажатие — настройки)',
      'Game mode (long press while on for settings)': 'Игровой режим (долгое нажатие в игре — настройки)',
      'Game mode': 'Игровой режим',
      'Virtual joystick': 'Виртуальный джойстик',
      'Drag the buttons': 'Перетащите кнопки',
      'Done': 'Готово',
      'Game mode settings': 'Настройки игрового режима',
      'Arrange buttons': 'Расставить кнопки',
      'From keyboard': 'С клавиатуры',
      'Press a key…': 'Нажмите клавишу…',
      'Controls & camera': 'Управление и обзор',
      'Look sensitivity': 'Чувствительность обзора',
      'Touch input instead of mouse gestures': 'Сенсорный ввод вместо мышиных жестов',
      'Gestures work anywhere on the screen: tap to left-click; touch and hold to hold the left button; hold and move to drag with the left button. Tap three times, holding the last tap, to hold the right button; move while holding to drag with it.': 'Жесты работают на всём экране: тап — клик левой кнопкой мыши; тап и удержание — зажатая левая кнопка; удержание с перемещением пальца — перетаскивание курсора с зажатой ЛКМ; три тапа и удержание — правая кнопка мыши; три тапа и удержание с перемещением — перетаскивание с зажатой ПКМ.',
      'Swipe quickly to look around. The swipe is sent to the PC as relative mouse movement, so the camera does not stop at the screen edges. The higher the sensitivity, the faster the camera turns.': 'Быстрый свайп по экрану — обзор камеры: передаётся на ПК как относительное движение мыши, камера крутится без ограничения по краям. Чем выше чувствительность, тем быстрее поворачивается камера.',
      'If the cursor on the PC is hidden (for example, in a game), a tap or a hold presses the button at the current mouse position without moving the cursor. If the cursor is visible, the click lands where you touch.': 'Если курсор на ПК скрыт (например, в игре), тап и удержание нажимают кнопку в текущем положении мыши, не перемещая курсор. Когда курсор виден, тап нажимает кнопку в точку касания.',
      'Turn on touch input to send your touches to the PC as real finger touches (for apps and games that support touch). By default, mouse gestures are used.': 'Включите сенсорный ввод, чтобы касания передавались на ПК как настоящие нажатия пальцев (для приложений и игр с поддержкой сенсора). По умолчанию управление — мышиными жестами.',
      'Joystick (WASD by default)': 'Джойстик (WASD по умолчанию)',
      'Size': 'Размер',
      'Opacity': 'Прозрачность',
      'Up key': 'Клавиша «Вверх»',
      'Down key': 'Клавиша «Вниз»',
      'Left key': 'Клавиша «Влево»',
      'Right key': 'Клавиша «Вправо»',
      'The joystick is in the bottom left corner. Tilting it presses the direction keys.': 'Джойстик находится в левом нижнем углу. Отклонение ручки имитирует нажатие клавиш направления.',
      'On-screen buttons': 'Экранные кнопки',
      'Hold a button on the screen to hold down its key. You can move the buttons in arrange mode. “Hold & drag”: while you hold the button, sliding your finger turns the camera at the look sensitivity set above.': 'Удерживайте кнопку на экране, чтобы нажать и удерживать назначенную клавишу. Кнопки можно перетаскивать в режиме расстановки. «Нажать и вести» — при зажатой кнопке свайп пальцем по кнопке вращает камеру с основной чувствительностью обзора.',
      'No buttons yet. Add your first one.': 'Кнопок пока нет. Добавьте первую кнопку.',
      'Button {n}': 'Кнопка {n}',
      'Delete': 'Удалить',
      'Label': 'Подпись',
      'Key': 'Клавиша',
      'Hold & drag': 'Нажать и вести',
      '+ Add button': '+ Добавить кнопку',
      'Button limit reached: {max}': 'Достигнут лимит кнопок: {max}',
      'Arrange on screen': 'Расставить на экране',
      'Stream in game mode': 'Поток в игре',
      'These settings apply only in game mode. Leaving it restores your normal stream and buffer settings.': 'Параметры действуют только в игровом режиме. После выхода возвращаются обычные настройки потока и буфера.',
      'Lowest latency': 'Минимальная задержка',
      'FPS': 'FPS в игре',
      'Bitrate': 'Битрейт в игре',
      '{n} Mbps': '{n} Мбит/с',
      'Resolution limit': 'Ограничение разрешения',
      'Original': 'Оригинал',
      'A lower resolution and bitrate reduce data use and delay. Changing the resolution limit reconnects the stream (a short pause). Lowest latency turns off video buffering on this device.': 'Меньше разрешение и битрейт — меньше трафик и задержка. Смена ограничения разрешения переподключает поток (короткая пауза). Минимальная задержка отключает накопление видеобуфера на приёмнике.',
      'Turn on game mode first': 'Сначала включите игровой режим',
      'Connecting to the viewer…': 'Подключение к просмотрщику…',
      'The viewer is not ready yet': 'Просмотрщик ещё не готов',
      'Game mode on': 'Игровой режим включён',
      'Game mode off': 'Игровой режим выключен'
    }
  };

  // ---------------------------------------------------------------- labels of the host's viewer

  // The settings tab embeds two panels of the host's viewer. The viewer has its own
  // Korean pack, so "ko" lists only the labels that pack does not cover. It has no
  // Russian pack, so "ru" lists every known label.
  var VIEWER = {
    ko: {
      text: {
        'Host Encoder': '호스트 인코더',
        'Browser Decoder': '브라우저 디코더',
        'Connection': '연결',
        'Waiting for media…': '미디어 대기 중…',
        'Waiting for encoder…': '인코더 대기 중…',
        'Waiting for network…': '네트워크 대기 중…',
        // only in the viewer of the modified Windows host
        'Bitrate (Mbps)': '비트레이트(Mbps)',
        'Auto': '자동',
        'Applied immediately. Leave bitrate empty for the automatic limit.': '바로 적용됩니다. 비트레이트를 비워 두면 한도가 자동으로 정해집니다.',
        'Applied immediately. FPS 1–120, bitrate 1–50 Mbps. Leave bitrate empty for the automatic limit.': '바로 적용됩니다. FPS는 1–120, 비트레이트는 1–50 Mbps입니다. 비트레이트를 비워 두면 한도가 자동으로 정해집니다.',
        // fixed error messages
        'Request failed. Please try again.': '요청에 실패했습니다. 다시 시도하세요.',
        'The host could not complete the request. Please try again.': '호스트가 요청을 처리하지 못했습니다. 다시 시도하세요.',
        'Host returned an unexpected response.': '호스트에서 예상하지 못한 응답이 왔습니다.',
        'Another device is already controlling this host.': '다른 기기가 이미 이 호스트를 제어하고 있습니다.',
        "Virtual display isn't installed yet. Add it in TailRemote on Windows.": '가상 디스플레이가 아직 설치되지 않았습니다. Windows의 TailRemote에서 추가하세요.'
      },
      patterns: [
        [/^Direct( · .+)?$/, '직접 연결$1'],
        [/^(.+ · )?dropped (\d+)$/, '$1프레임 손실 $2'],
        [/^Request failed \((\d+)\)\.$/, '요청에 실패했습니다($1).'],
        [/^Host returned an unexpected response \((\d+)\)\.$/, '호스트에서 예상하지 못한 응답이 왔습니다($1).']
      ]
    },
    ru: {
      text: {
        'FPS': 'Частота кадров (FPS)',
        'Bitrate (Mbps)': 'Битрейт (Мбит/с)',
        'Auto': 'Авто',
        'Applied immediately. Leave bitrate empty for the automatic limit.': 'Применяется сразу. Оставьте битрейт пустым — ограничение подберётся автоматически.',
        'Stats HUD': 'Статистика поверх видео',
        'Off': 'Выкл.',
        'On': 'Вкл.',
        'Send Ctrl+Alt+Del': 'Отправить Ctrl+Alt+Del',
        'Advanced & diagnostics': 'Дополнительно и диагностика',
        'Codec': 'Кодек',
        'Automatic': 'Автоматически',
        'Host Encoder': 'Кодировщик хоста',
        'Browser Decoder': 'Декодер браузера',
        'Connection': 'Соединение',
        'Waiting for media…': 'Ожидание данных…',
        'Waiting for encoder…': 'Ожидание кодировщика…',
        'Waiting for network…': 'Ожидание сети…',
        'Copy AI fix prompt': 'Скопировать запрос для ИИ',
        'Copied': 'Скопировано',
        'Swap Ctrl / Cmd': 'Поменять местами Ctrl и Cmd',
        'Mode': 'Режим',
        'Maxxing': 'Максимум',
        'Data Saver': 'Экономия трафика',
        'Sharp image with best smoothness when possible. Data Saver uses less bandwidth.': 'Чёткая картинка и максимальная плавность, когда это возможно. Экономия трафика расходует меньше полосы пропускания.',
        'Offline devices on this LAN': 'Выключенные устройства в этой локальной сети',
        'Offline': 'Не в сети',
        'Wake': 'Включить',
        'just now': 'только что',
        'Displays': 'Дисплеи',
        'Scale': 'Масштаб',
        'Fit': 'Вписать',
        'Open in new tab': 'Открыть в новой вкладке',
        'Remove virtual display': 'Удалить виртуальный дисплей',
        '+ Add virtual display': '+ Добавить виртуальный дисплей',
        'Create a virtual display matched 1:1 to this screen': 'Создать виртуальный дисплей под размер этого экрана (1:1)',
        'Setting up virtual display: approve any Windows driver prompt if shown': 'Настройка виртуального дисплея: подтвердите запрос драйвера Windows, если он появится',
        'macOS uses 1× or 2× scaling.': 'macOS использует масштаб 1× или 2×.',
        'Restore': 'Вернуть как было',
        'Use a virtual display': 'Создать виртуальный дисплей',
        'Host resolution': 'Разрешение хоста',
        'Enable Screen Recording on the host to view its desktop.': 'Включите запись экрана на хосте, чтобы видеть его рабочий стол.',
        'This display is no longer connected.': 'Этот дисплей больше не подключён.',
        'No display connected on this device.': 'На этом устройстве нет подключённых дисплеев.'
      },
      patterns: [
        [/^Match my screen$/, 'Под размер экрана'],
        [/^Match my screen \((\d+\s*×\s*\d+)\)$/, 'Под размер экрана ($1)'],
        [/^Matched \((\d+\s*×\s*\d+)\)$/, 'Совпадает ($1)'],
        [/^Automatic \(([^)]+)\)$/, 'Автоматически ($1)'],
        [/^Open (.+) in new tab$/, 'Открыть «$1» в новой вкладке'],
        [/^(\d+)m ago$/, '$1 мин назад'],
        [/^(\d+)h ago$/, '$1 ч назад'],
        [/^(\d+)d ago$/, '$1 дн. назад'],
        [/^Connecting to (.+)…$/, 'Подключение к $1…'],
        [/^Reconnecting to (.+)…$/, 'Переподключение к $1…'],
        [/^Reconnecting…$/, 'Переподключение…'],
        [/^Connection lost$/, 'Соединение потеряно'],
        [/^Connection failed$/, 'Не удалось подключиться'],
        [/^Connected to (.+)$/, 'Подключено к $1']
      ]
    }
  };

  // ---------------------------------------------------------------- lookup

  function t(text, vars) {
    var table = DICT[lang];
    var out = table && has.call(table, text) ? table[text] : text;
    if (!vars) return out;
    return out.replace(/\{(\w+)\}/g, function (match, name) {
      return has.call(vars, name) ? String(vars[name]) : match;
    });
  }

  function follow(label, texts) {
    for (var i = 0; i < texts.length; i++) {
      var text = texts[i];
      if (label === text || label === DICT.ko[text] || label === DICT.ru[text]) return t(text);
    }
    return label;
  }

  function viewer(label) {
    if (!label || typeof label !== 'string') return label;
    var map = VIEWER[lang];
    var lead = /^\s*/.exec(label)[0];
    var trail = /\s*$/.exec(label)[0];
    var core = label.slice(lead.length, label.length - trail.length);
    if (!core) return label;
    if (has.call(map.text, core)) return lead + map.text[core] + trail;
    for (var i = 0; i < map.patterns.length; i++) {
      if (map.patterns[i][0].test(core)) {
        return lead + core.replace(map.patterns[i][0], map.patterns[i][1]) + trail;
      }
    }
    return label;
  }

  // ---------------------------------------------------------------- language of the host's viewer

  // The viewer takes its language from navigator.languages, i.e. from the phone. With the
  // app in English or Russian on a Korean phone it would still turn Korean, also from a
  // pack it saved earlier. Release hosts bundle the viewer into one file, so its
  // setLocale() is out of reach; what every version does is read the list again on
  // "languagechange". Russian needs the English viewer: "ru" above is keyed by English.
  function syncViewerLanguage() {
    var wanted = lang === 'ko' ? 'ko' : 'en';
    try {
      Object.defineProperty(navigator, 'languages', {
        configurable: true,
        get: function () { return [wanted]; }
      });
      if (wanted === 'en') forgetViewerPacks();
      window.dispatchEvent(new Event('languagechange'));
    } catch (e) { /* the viewer keeps its own language */ }
  }

  function forgetViewerPacks() {
    for (var i = localStorage.length - 1; i >= 0; i--) {
      var key = localStorage.key(i);
      if (key && key.indexOf('tailremote.i18n.') === 0) localStorage.removeItem(key);
    }
  }

  window.__trI18n = {
    lang: lang,
    dict: DICT,
    t: t,
    follow: follow,
    viewer: VIEWER[lang] ? viewer : null
  };
  syncViewerLanguage();
})();
