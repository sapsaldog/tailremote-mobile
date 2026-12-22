/*
 * Checks the texts of the injected scripts. No packages needed:
 *
 *   node shared/tests/i18n-check.js
 *
 * Exit code 1 if a text has no translation, a translation is no longer used,
 * placeholders differ, or a script contains untranslated Russian or Korean text.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SHARED = path.join(__dirname, '..');
const SCRIPTS = ['settings-tab.js', 'host-input.js', 'game-mode.js'];
const LANGS = ['ko', 'ru'];

const errors = [];
const fail = (message) => errors.push(message);
const read = (name) => fs.readFileSync(path.join(SHARED, name), 'utf8');

// ------------------------------------------------------------------ JavaScript tokens

/** Splits a script into strings, words, regular expressions and single characters. Comments are dropped. */
function tokenize(source) {
  const tokens = [];
  const rules = [
    ['space', /\s+/y],
    ['comment', /\/\/[^\n]*|\/\*[\s\S]*?\*\//y],
    ['string', /'(?:[^'\\\n]|\\[\s\S])*'|"(?:[^"\\\n]|\\[\s\S])*"|`(?:[^`\\]|\\[\s\S])*`/y],
    ['regex', /\/(?:[^/\\[\n]|\\.|\[(?:[^\]\\\n]|\\.)*\])+\/[a-z]*/y],
    ['word', /[\p{L}\p{N}_$]+/uy],
    ['char', /[\s\S]/y]
  ];
  let pos = 0;
  let line = 1;
  while (pos < source.length) {
    for (const [type, rule] of rules) {
      const last = tokens[tokens.length - 1];
      // A slash after a value is a division, not the start of a regular expression.
      if (type === 'regex' && last && !(last.type === 'char' && !')]}'.includes(last.text)) && last.text !== 'return') continue;
      rule.lastIndex = pos;
      const match = rule.exec(source);
      if (!match) continue;
      const text = match[0];
      if (type !== 'space' && type !== 'comment') tokens.push({ type, text, line });
      line += text.split('\n').length - 1;
      pos += text.length;
      break;
    }
  }
  return tokens;
}

const valueOf = (literal) => vm.runInNewContext(literal);

// ------------------------------------------------------------------ the dictionaries

/** Runs i18n.js the way the app does, with a minimal page around it. */
function loadI18n(lang) {
  const window = { __trLang: lang, dispatchEvent() {} };
  const context = {
    window,
    navigator: {},
    localStorage: { length: 0, key() {}, removeItem() {} },
    Event: function () {}
  };
  vm.runInNewContext(read('i18n.js'), context);
  const first = window.__trI18n;
  vm.runInNewContext(read('i18n.js'), context);
  if (window.__trI18n !== first) fail(`i18n.js [${lang}]: running it twice must change nothing`);
  return first;
}

const i18n = { en: loadI18n('en'), ko: loadI18n('ko'), ru: loadI18n('ru') };
const dict = i18n.en.dict;
const placeholders = (text) => (text.match(/\{\w+\}/g) || []).sort().join(' ');

for (const lang of LANGS) {
  for (const [key, text] of Object.entries(dict[lang])) {
    const where = `i18n.js [${lang}] '${key}'`;
    if (!text) fail(`${where}: empty translation`);
    if (placeholders(key) !== placeholders(text)) fail(`${where}: placeholders differ: '${text}'`);
    // Some of the texts are put into innerHTML and into attributes.
    if (/[<>"]/.test(text)) fail(`${where}: <, > and " are not allowed: '${text}'`);
  }
}

// ------------------------------------------------------------------ the scripts

const used = new Set();

for (const name of SCRIPTS) {
  const source = read(name);
  const tokens = tokenize(source);

  tokens.forEach((token, i) => {
    const where = `${name}:${token.line}`;

    if (token.type === 'string' && /[\p{Script=Cyrillic}\p{Script=Hangul}]/u.test(token.text)) {
      fail(`${where}: text outside i18n.js: ${token.text}`);
    }

    const isCall = token.text === 'T' && tokens[i + 1].text === '(' && tokens[i - 1].text !== 'function';
    if (!isCall) return;
    const next = tokens[i + 3].text;
    if (tokens[i + 2].type !== 'string' || (next !== ',' && next !== ')')) {
      fail(`${where}: T() needs one plain string`);
      return;
    }
    const key = valueOf(tokens[i + 2].text);
    used.add(key);
    if (Boolean(placeholders(key)) !== (next === ',')) fail(`${where}: placeholders and arguments do not match: '${key}'`);
    for (const lang of LANGS) {
      if (!Object.prototype.hasOwnProperty.call(dict[lang], key)) fail(`${where}: no ${lang} translation for '${key}'`);
    }
  });
}

for (const lang of LANGS) {
  for (const key of Object.keys(dict[lang])) {
    if (!used.has(key)) fail(`i18n.js [${lang}]: not used: '${key}'`);
  }
}

// ------------------------------------------------------------------ labels of the on-screen buttons

const MAX_LABEL = 24; // game-mode.js cuts longer ones
const labels = /var DEFAULT_LABELS = (\{[\s\S]*?\});/.exec(read('game-mode.js'));
if (!labels) {
  fail('game-mode.js: DEFAULT_LABELS not found');
} else {
  for (const texts of Object.values(valueOf(`(${labels[1]})`))) {
    for (const text of texts) {
      const versions = [text, dict.ko[text], dict.ru[text]];
      if (versions.includes(undefined)) fail(`game-mode.js: DEFAULT_LABELS: no translation for '${text}'`);
      for (const version of versions) {
        if (version && version.length > MAX_LABEL) fail(`button label longer than ${MAX_LABEL} characters: '${version}'`);
        for (const lang of Object.keys(i18n)) {
          const shown = i18n[lang].follow(version, texts);
          if (!texts.some((t) => i18n[lang].t(t) === shown)) fail(`button label '${version}' does not follow the language ${lang}`);
        }
      }
    }
    if (i18n.ko.follow('My label', texts) !== 'My label') fail('a typed button label must stay as it is');
  }
}

// ------------------------------------------------------------------ labels of the host's viewer

if (i18n.en.viewer !== null) fail('i18n.js: nothing to translate in the viewer when the app is in English');
for (const lang of LANGS) {
  const { viewer } = i18n[lang];
  for (const label of ['Host Encoder', ' Connection ', 'Waiting for media…']) {
    const once = viewer(label);
    if (once === label) fail(`i18n.js [${lang}]: viewer label not translated: '${label}'`);
    if (viewer(once) !== once) fail(`i18n.js [${lang}]: viewer label translated twice: '${label}'`);
  }
}

const pack = JSON.parse(read('viewer-ko.json'));
if (!Object.keys(pack).length || Object.values(pack).some((v) => typeof v !== 'string')) {
  fail('viewer-ko.json: expected an object of strings');
}

// ------------------------------------------------------------------ result

if (errors.length) {
  console.error(errors.join('\n'));
  console.error(`\n${errors.length} problem(s)`);
  process.exit(1);
}
console.log(`OK: ${used.size} texts in ${LANGS.join(', ')}; ${Object.keys(pack).length} viewer texts in ko`);
