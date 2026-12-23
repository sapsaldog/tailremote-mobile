/*
 * Runs in the viewer page before everything else. Viewer.swift calls this function with
 * { lang, viewerTexts, settings, diagnostics }.
 *
 * It makes window.TailRemoteApp, which the scripts in shared/ use to talk to the app. On Android this
 * is a Java object. Here messages go one way only, so the values the page reads are kept in a copy,
 * and the app replaces it with __trAppState() after every change.
 */
(function (app) {
  'use strict';

  var settings = app.settings;
  var diagnostics = app.diagnostics;

  /** A method that hands its arguments to Viewer.swift. */
  function send(name) {
    return function () {
      window.webkit.messageHandlers.app.postMessage([name].concat(Array.prototype.slice.call(arguments)));
    };
  }

  window.__trLang = app.lang;

  window.__trAppState = function (newSettings, newDiagnostics) {
    settings = newSettings;
    diagnostics = newDiagnostics;
  };

  window.TailRemoteApp = {
    getSettingsJson: function () { return JSON.stringify(settings); },
    getDiagnosticsJson: function () { return JSON.stringify(diagnostics); },

    // these two are read again at once, before the app can answer
    forgetServer: function (url) {
      settings.saved = settings.saved.filter(function (server) { return server.url !== url; });
      send('forgetServer')(url);
    },
    setSetting: function (key, value) {
      if (key === 'keepScreenOn' || key === 'ignoreSslErrors') settings[key] = value === '1' || value === 'true';
      send('setSetting')(key, value);
    },

    setServer: send('setServer'),
    reload: send('reload'),
    toast: send('toast'),
    openUrl: send('openUrl'),
    scanQr: send('scanQr'),
    installed: send('installed'),
    gameMode: send('gameMode'),
    home: send('home'),
    overlay: function () {}               // only needed for the Back button of Android
  };

  // The viewer takes its language from here. i18n.js sets the same value, but only after the viewer has started.
  Object.defineProperty(navigator, 'languages', {
    configurable: true,
    get: function () { return [app.lang === 'ko' ? 'ko' : 'en']; }
  });

  // The viewer downloads its Korean texts from dl.tailremote.com. Some networks block that server: answer from here.
  var fetch = window.fetch;
  window.fetch = function (input) {
    var url = String(input && input.url || input);
    if (url.indexOf('https://dl.tailremote.com/i18n/') !== 0) return fetch.apply(window, arguments);
    return Promise.resolve(new Response(JSON.stringify(app.viewerTexts), { headers: { 'Content-Type': 'application/json' } }));
  };

  // Of several downloads started in the same moment, WebKit keeps only the last one. The viewer does that
  // with files that were copied on the computer: start them one after the other.
  var click = HTMLElement.prototype.click;
  var lastDownload = 0;
  HTMLAnchorElement.prototype.click = function () {
    if (!this.download) return click.call(this);
    lastDownload = Math.max(lastDownload + 200, Date.now());
    setTimeout(click.bind(this), lastDownload - Date.now());
  };
})
