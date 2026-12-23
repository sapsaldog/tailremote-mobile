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
      'Stream settings appear here once you connect to a server.': '서버에 연결하면 스트림 설정이 여기에 표시됩니다.',
      'Displays appear here once you connect to a server.': '서버에 연결하면 디스플레이 목록이 여기에 표시됩니다.',
      'Enter a server address': '서버 주소를 입력하세요.',
      'Remove server': '서버 삭제',
      'Nothing here yet. Servers you connect to are saved here.': '저장된 서버가 없습니다. 서버에 연결하면 여기에 저장됩니다.',
      'Settings': '설정',
      'My Devices': '내 기기',
      'Close': '닫기',
      'Server': '서버',
      'Scan QR code': 'QR 코드 스캔',
      'Connect': '연결',
      'Reconnect': '다시 연결',
      'Tailscale: https://machine-name.ts.net:7443 · Local network: http://ip-address:7444. The token goes in the address: http://address:7444/?token=…': 'Tailscale: https://기기-이름.ts.net:7443 · 로컬 네트워크: http://IP-주소:7444. 토큰은 주소 끝에 붙입니다: http://주소:7444/?token=…',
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
      'When this is on, the app asks before it first connects to a server with a self-signed certificate and remembers the fingerprint. If the fingerprint changes later, the connection is refused and a button lets you trust it again. The official hosts have no such certificate; you need this only for a proxy of your own.': '켜면 자체 서명 인증서를 쓰는 서버에 처음 연결할 때 허용할지 묻고 인증서 지문을 기억합니다. 나중에 지문이 바뀌면 연결을 거부하고, 다시 신뢰할 수 있는 버튼을 보여 줍니다. 공식 호스트는 이런 인증서를 쓰지 않으므로, 호스트 앞에 직접 프록시를 둔 경우에만 필요합니다.',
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
      'Switch between cursor and camera': '커서와 시점 전환',
      'Cursor: tap where you want to click': '커서: 누른 곳을 클릭합니다',
      'Camera: swipe to look around': '시점: 화면을 밀면 시점이 돌아갑니다',
      'The round button below the gamepad switches between cursor and camera.': '게임패드 아래의 둥근 버튼으로 커서와 시점을 전환합니다.',
      'Cursor: tap to click; touch and hold to keep the left button down, then move to drag. Tap with two fingers to right-click, move two fingers to scroll.': '커서: 탭하면 클릭합니다. 길게 누르면 왼쪽 버튼을 누르고 있는 상태가 되고, 그대로 움직이면 드래그합니다. 두 손가락으로 탭하면 우클릭하고, 두 손가락으로 밀면 스크롤합니다.',
      'Camera: swipe to look around, tap to click.': '시점: 화면을 밀면 시점이 돌아가고, 탭하면 클릭합니다.',
      'On a Mac the camera turns without end, but it stands still while a mouse button is held down. If a game needs both at once, set that action to a key in the settings of the game and give the same key to a button here.': 'Mac에서는 시점을 끝없이 돌릴 수 있습니다. 다만 마우스 버튼을 누르고 있는 동안에는 시점이 돌아가지 않습니다. 둘을 동시에 써야 하는 게임이라면 게임 설정에서 그 동작을 키보드 키로 바꾸고, 여기 버튼에도 같은 키를 지정하세요.',
      'On this computer the camera stops when the cursor reaches the edge of the screen. Only a Mac can turn it without end.': '이 컴퓨터에서는 커서가 화면 끝에 닿으면 시점도 멈춥니다. 시점을 끝없이 돌리는 기능은 Mac에서만 됩니다.',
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
      'Turn on game mode first': '먼저 게임 모드를 켜세요.',
      'Game mode is on. Hold the gamepad button for settings.': '게임 모드를 켰습니다. 게임패드 버튼을 길게 누르면 설정이 열립니다.',
      'Game mode off': '게임 모드를 껐습니다.'
    },

    ru: {
      // settings-tab.js
      'TailRemote settings': 'Настройки TailRemote',
      'Stream settings appear here once you connect to a server.': 'Настройки потока станут доступны после подключения к серверу.',
      'Displays appear here once you connect to a server.': 'Список дисплеев станет доступен после подключения к серверу.',
      'Enter a server address': 'Введите адрес сервера',
      'Remove server': 'Удалить сервер',
      'Nothing here yet. Servers you connect to are saved here.': 'Пока пусто. Подключитесь к серверу — он появится здесь.',
      'Settings': 'Настройки',
      'My Devices': 'Мои устройства',
      'Close': 'Закрыть',
      'Server': 'Сервер',
      'Scan QR code': 'Сканировать QR-код',
      'Connect': 'Подключиться',
      'Reconnect': 'Переподключить',
      'Tailscale: https://machine-name.ts.net:7443 · Local network: http://ip-address:7444. The token goes in the address: http://address:7444/?token=…': 'Tailscale: https://имя-машины.ts.net:7443 · Локальная сеть: http://ip-адрес:7444. Токен указывается в адресе: http://адрес:7444/?token=…',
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
      'When this is on, the app asks before it first connects to a server with a self-signed certificate and remembers the fingerprint. If the fingerprint changes later, the connection is refused and a button lets you trust it again. The official hosts have no such certificate; you need this only for a proxy of your own.': 'При включении первое подключение к серверу с самоподписанным сертификатом спросит разрешение и запомнит его отпечаток. Если отпечаток потом изменится — соединение будет отклонено с кнопкой повторного доверия. У официальных хостов таких сертификатов нет: это нужно только для вашего собственного прокси.',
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
      'Switch between cursor and camera': 'Переключить курсор и обзор',
      'Cursor: tap where you want to click': 'Курсор: тап — клик в этом месте',
      'Camera: swipe to look around': 'Обзор: свайп поворачивает камеру',
      'The round button below the gamepad switches between cursor and camera.': 'Круглая кнопка под геймпадом переключает курсор и обзор.',
      'Cursor: tap to click; touch and hold to keep the left button down, then move to drag. Tap with two fingers to right-click, move two fingers to scroll.': 'Курсор: тап — клик; удержание — левая кнопка остаётся нажатой, а с движением пальца — перетаскивание. Тап двумя пальцами — правый клик, движение двумя пальцами — прокрутка.',
      'Camera: swipe to look around, tap to click.': 'Обзор: свайп поворачивает камеру, тап — клик.',
      'On a Mac the camera turns without end, but it stands still while a mouse button is held down. If a game needs both at once, set that action to a key in the settings of the game and give the same key to a button here.': 'На Mac камера поворачивается без ограничений, но стоит на месте, пока нажата кнопка мыши. Если в игре нужно и то и другое сразу, назначьте это действие на клавишу в настройках игры и выберите ту же клавишу для кнопки здесь.',
      'On this computer the camera stops when the cursor reaches the edge of the screen. Only a Mac can turn it without end.': 'На этом компьютере обзор останавливается, когда курсор доходит до края экрана. Без ограничений камера поворачивается только на Mac.',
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
      'Turn on game mode first': 'Сначала включите игровой режим',
      'Game mode is on. Hold the gamepad button for settings.': 'Игровой режим включён. Удерживайте кнопку геймпада, чтобы открыть настройки.',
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
