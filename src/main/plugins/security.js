'use strict';

const path = require('node:path');
const acorn = require('acorn');
const { LIMITS } = require('./constants');
const { describePermissions, baselinePermissions, highestRisk } = require('./permissions');

/**
 * Статический аудит плагина.
 *
 * Это не заменяет ручную проверку каталога, но отсекает очевидное:
 * Node-доступ, eval, прямую сеть, работу с cookie, нативные бинарники,
 * обфускацию и попытки выйти за пределы разрешений. Проверка выполняется
 * до установки и сохраняется в отчёте, который видит пользователь.
 */

const ALLOWED_EXTENSIONS = new Set([
  '.js',
  '.json',
  '.css',
  '.md',
  '.txt',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.svg',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.ico',
]);

const ALLOWED_BASENAMES = new Set(['LICENSE', 'COPYING', 'NOTICE']);

const BLOCKED_EXTENSIONS = new Set([
  '.html',
  '.htm',
  '.wasm',
  '.node',
  '.so',
  '.dll',
  '.dylib',
  '.exe',
  '.msi',
  '.bat',
  '.cmd',
  '.ps1',
  '.sh',
  '.py',
  '.rb',
  '.php',
  '.jar',
  '.class',
  '.app',
  '.dmg',
  '.pkg',
  '.deb',
  '.rpm',
  '.apk',
]);

const HOST_RULES = [
  {
    id: 'node-require',
    severity: 'block',
    re: /\brequire\s*\(/,
    message: 'Node-модули недоступны плагинам: require() запрещён',
  },
  {
    id: 'node-process',
    severity: 'block',
    re: /\bprocess\s*(?:\.|\[)/,
    message: 'Доступ к process запрещён',
  },
  {
    id: 'node-globals',
    severity: 'block',
    re: /\b(?:__dirname|__filename|module\s*\.\s*exports|exports\s*\.)/,
    message: 'CommonJS-глобалы недоступны плагинам',
  },
  {
    id: 'node-buffer',
    severity: 'block',
    re: /\bBuffer\s*(?:\.|from\s*\()/,
    message: 'Buffer недоступен плагинам',
  },
  {
    id: 'eval',
    severity: 'block',
    re: /\beval\s*\(/,
    message: 'eval() запрещён: код должен быть видимым и проверяемым',
  },
  {
    id: 'function-constructor',
    severity: 'block',
    re: /\b(?:new\s+Function|Function\s*\(\s*['"`])/,
    message: 'Конструктор Function запрещён',
  },
  {
    id: 'dynamic-import',
    severity: 'block',
    re: /\bimport\s*\(/,
    message: 'Динамический import() запрещён',
  },
  {
    id: 'import-scripts',
    severity: 'block',
    re: /\bimportScripts\s*\(/,
    message: 'importScripts() запрещён',
  },
  {
    id: 'direct-fetch',
    severity: 'block',
    re: /(?<![\w.])fetch\s*\(/,
    message: 'Прямой fetch() запрещён: используйте octo.net.fetch и разрешение network',
  },
  {
    id: 'xhr',
    severity: 'block',
    re: /\bXMLHttpRequest\b/,
    message: 'XMLHttpRequest запрещён: используйте octo.net.fetch',
  },
  {
    id: 'websocket',
    severity: 'block',
    re: /\bWebSocket\b/,
    message: 'WebSocket запрещён',
  },
  {
    id: 'eventsource',
    severity: 'block',
    re: /\bEventSource\b/,
    message: 'EventSource запрещён',
  },
  {
    id: 'beacon',
    severity: 'block',
    re: /\bnavigator\s*\.\s*sendBeacon\b/,
    message: 'navigator.sendBeacon запрещён',
  },
  {
    id: 'remote-code',
    severity: 'block',
    re: /\b(?:createElement\s*\(\s*['"]script['"]|document\s*\.\s*write(?:ln)?\s*\()/,
    message: 'Подгрузка и вставка скриптов запрещена',
  },
  {
    id: 'window-open',
    severity: 'block',
    re: /\b(?:window\s*\.\s*open|open\s*\(\s*['"]https?:)/,
    message: 'Открывать окна нельзя: используйте octo.openExternal',
  },
  {
    id: 'navigation',
    severity: 'block',
    re: /\b(?:location\s*=|location\s*\.\s*(?:assign|replace|href|host|hostname|protocol|port|search|pathname|hash)\b|top\s*\.\s*location\b|parent\s*\.\s*location\b)/,
    message: 'Навигация из плагина запрещена',
  },
  {
    id: 'cookies',
    severity: 'block',
    re: /\bdocument\s*\.\s*cookie\b/,
    message: 'Доступ к cookie запрещён',
  },
  {
    id: 'web-storage-read',
    severity: 'warn',
    re: /\b(?:localStorage|sessionStorage|indexedDB|caches)\b/,
    message: 'Для данных плагина используйте octo.storage, а не хранилище браузера',
  },
  {
    id: 'clipboard-read',
    severity: 'block',
    re: /\bnavigator\s*\.\s*clipboard\s*\.\s*read(?:Text)?\b/,
    message: 'Чтение буфера обмена запрещено',
  },
  {
    id: 'crypto-mining',
    severity: 'block',
    re: /\b(?:coinhive|cryptonight|minero|webminepool|coinimp|webmine)\b/i,
    message: 'Майнинг и скрытые вычисления запрещены',
  },
  {
    id: 'wasm',
    severity: 'block',
    re: /\bWebAssembly\b/,
    message: 'WebAssembly в плагинах запрещён',
  },
  {
    id: 'workers',
    severity: 'block',
    re: /\bnew\s+(?:Shared)?Worker\s*\(/,
    message: 'Фоновые Worker-потоки запрещены',
  },
  {
    id: 'iframe',
    severity: 'block',
    re: /\bcreateElement\s*\(\s*['"]iframe['"]/,
    message: 'Встраивание iframe запрещено',
  },
  {
    id: 'proto-pollution',
    severity: 'warn',
    re: /\b(?:__proto__|constructor\s*\.\s*prototype)\b/,
    message: 'Похоже на изменение прототипов — проверьте вручную',
  },
  {
    id: 'atob',
    severity: 'warn',
    re: /\batob\s*\(/,
    message: 'atob() часто прячет полезную нагрузку — проверьте вручную',
  },
  {
    id: 'post-message',
    severity: 'warn',
    re: /\bpostMessage\s*\(/,
    message: 'postMessage в плагине обычно не нужен',
  },
  {
    id: 'infinite-loop',
    severity: 'warn',
    re: /\bwhile\s*\(\s*(?:true|1)\s*\)|\bfor\s*\(\s*;\s*;\s*\)/,
    message: 'Похоже на бесконечный цикл — проверьте вручную',
  },
  {
    id: 'devtools-detour',
    severity: 'warn',
    re: /\b(?:ipcRenderer|webFrame|desktopCapturer|shell\s*\.\s*openExternal)\b/,
    message: 'Внутренние API Electron недоступны плагинам',
  },
  {
    id: 'long-line',
    severity: 'warn',
    re: /^.{4001,}$/m,
    message: 'Очень длинная строка: возможно, код минифицирован или обфусцирован',
  },
  {
    id: 'long-base64',
    severity: 'warn',
    re: /[A-Za-z0-9+/]{2000,}={0,2}/,
    message: 'Большой блок base64: проверьте, что именно он декодирует',
  },
  {
    id: 'hex-escapes',
    severity: 'warn',
    re: /(?:\\x[0-9a-fA-F]{2}){20,}/,
    message: 'Много hex- escape-последовательностей: возможна обфускация',
  },
  {
    id: 'unicode-escapes',
    severity: 'warn',
    re: /(?:\\u[0-9a-fA-F]{4}){20,}/,
    message: 'Много unicode- escape-последовательностей: возможна обфускация',
  },
];

const PAGE_RULES = [
  ...HOST_RULES.filter((rule) =>
    [
      'eval',
      'function-constructor',
      'dynamic-import',
      'import-scripts',
      'direct-fetch',
      'xhr',
      'websocket',
      'eventsource',
      'beacon',
      'remote-code',
      'window-open',
      'navigation',
      'cookies',
      'web-storage-read',
      'clipboard-read',
      'crypto-mining',
      'wasm',
      'workers',
      'iframe',
      'proto-pollution',
      'long-base64',
      'hex-escapes',
      'infinite-loop',
    ].includes(rule.id),
  ).map((rule) =>
    rule.id === 'web-storage-read'
      ? {
          ...rule,
          severity: 'block',
          message: 'Доступ к хранилищу сайта запрещён: используйте octo.storage',
        }
      : rule.id === 'infinite-loop'
        ? {
            ...rule,
            severity: 'block',
            message: 'Бесконечный цикл заблокирует страницу',
          }
        : rule,
  ),
  {
    id: 'page-external-resource',
    severity: 'block',
    re: /\b(?:createElement\s*\(\s*['"](?:img|link|audio|video|source)['"]|\.src\s*=\s*['"]https?:)/,
    message: 'Внешние ресурсы со страницы запрещены: используйте octo.net.fetch',
  },
  {
    id: 'page-html-injection',
    severity: 'block',
    re: /(?:\.(?:inner|outer)HTML\s*\+?=|insertAdjacentHTML\s*\()/,
    message: 'Вставка HTML на страницу запрещена: используйте DOM-методы',
  },
];

const CSS_RULES = [
  {
    id: 'css-import',
    severity: 'block',
    re: /@import\b/i,
    message: '@import в CSS запрещён',
  },
  {
    id: 'css-remote-url',
    severity: 'block',
    re: /url\s*\(\s*['"]?(?:https?:)?\/\//i,
    message: 'Внешние url() в CSS запрещены: используйте data: URI',
  },
  {
    id: 'css-expression',
    severity: 'block',
    re: /\bexpression\s*\(/i,
    message: 'CSS expression() запрещён',
  },
  {
    id: 'css-behavior',
    severity: 'block',
    re: /\bbehavior\s*:/i,
    message: 'CSS behavior: запрещён',
  },
  {
    id: 'css-javascript',
    severity: 'block',
    re: /javascript\s*:/i,
    message: 'javascript: в CSS запрещён',
  },
];

/**
 * Снимает экранирование CSS (`\69`, `\\`, `\"`) и комментарии: иначе
 * `@\69mport` или `u\72l(https://…)` проходят мимо регулярных выражений.
 */
function decodeCss(text) {
  return String(text)
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(
      /\\(?:([0-9a-fA-F]{1,6})(?:\r\n|[ \t\n\r\f])?|(\r\n|[\n\r\f])|([\s\S]))/g,
      (_m, hex, newline, char) => {
        if (hex) {
          const code = parseInt(hex, 16);
          const valid = code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff);
          return valid ? String.fromCodePoint(code) : '\uFFFD';
        }
        if (newline) return '';
        return char === '"' || char === "'" ? `\\${char}` : char;
      },
    );
}

/** Адрес из CSS ведёт наружу: схема кроме data:/blob: или `//host`. */
function isRemoteCssUrl(raw) {
  // Так же, как парсер URL: убирает табы и переводы строк, ведущие пробелы и
  // управляющие символы, а `\` считает за `/`.
  const value = String(raw)
    .replace(/[\t\n\r]/g, '')
    .replace(/^[\u0000-\u0020]+/, '')
    .replace(/\\/g, '/');
  if (value.startsWith('//')) return true;
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(value);
  return Boolean(scheme) && !['data', 'blob'].includes(scheme[1].toLowerCase());
}

/** Все адреса картинок и ресурсов в CSS: url(), src() и строки в image-set(). */
function cssUrlTargets(decoded) {
  const targets = [];
  const urlRe = /(?:^|[^\w-])(?:url|src)\s*\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))/gi;
  let match;
  while ((match = urlRe.exec(decoded)) !== null) {
    targets.push({ value: match[1] ?? match[2] ?? match[3] ?? '', index: match.index });
  }
  const setRe = /(?:-webkit-)?image-set\s*\(/gi;
  while ((match = setRe.exec(decoded)) !== null) {
    let depth = 1;
    let end = setRe.lastIndex;
    let quote = '';
    let escaped = false;
    while (end < decoded.length && depth > 0) {
      const ch = decoded[end];
      if (quote) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === quote) quote = '';
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === '(') {
        depth += 1;
      } else if (ch === ')') {
        depth -= 1;
      }
      end += 1;
    }
    const body = decoded.slice(setRe.lastIndex, depth === 0 ? end - 1 : end);
    const stringRe = /"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'/g;
    let item;
    while ((item = stringRe.exec(body)) !== null) {
      const rawStr = (item[1] ?? item[2] ?? '').replace(/\\(["'])/g, '$1');
      targets.push({ value: rawStr, index: match.index });
    }
  }
  return targets;
}

/**
 * Проверка CSS: правила по исходному тексту и по тексту без экранирования,
 * плюс каждый адрес из url()/src()/image-set() — только data:, blob: или
 * относительный путь на сайте.
 */
function scanCss(text, fileName, findings) {
  const source = String(text || '');
  scanText(source, fileName, CSS_RULES, findings);
  const decoded = decodeCss(source);
  if (decoded !== source) {
    const extra = [];
    scanText(decoded, fileName, CSS_RULES, extra);
    for (const item of extra) {
      if (!findings.some((found) => found.rule === item.rule)) findings.push(item);
    }
  }
  const remote = cssUrlTargets(decoded).find((target) => isRemoteCssUrl(target.value));
  if (remote && !findings.some((found) => found.rule === 'css-remote-url')) {
    findings.push({
      severity: 'block',
      rule: 'css-remote-url',
      message: 'Внешние адреса в CSS (url(), image-set()) запрещены: используйте data: URI',
      file: fileName,
      line: lineOf(decoded, remote.index),
      snippet: snippetOf(decoded, remote.index, 80),
    });
  }
}

const SVG_RULES = [
  {
    id: 'svg-script',
    severity: 'block',
    re: /<script\b|<foreignObject\b|\bon[a-z]+\s*=|javascript\s*:/i,
    message: 'Скрипты внутри SVG запрещены',
  },
  {
    id: 'svg-external',
    severity: 'warn',
    re: /\b(?:href|xlink:href)\s*=\s*['"]https?:/i,
    message: 'SVG ссылается на внешний ресурс',
  },
];

function lineOf(text, index) {
  let line = 1;
  for (let cursor = 0; cursor < index && cursor < text.length; cursor += 1) {
    if (text.charCodeAt(cursor) === 10) line += 1;
  }
  return line;
}

function snippetOf(text, index, length) {
  const start = Math.max(0, index - 30);
  const end = Math.min(text.length, index + Math.max(1, length) + 30);
  return text.slice(start, end).replace(/\s+/g, ' ').trim().slice(0, 160);
}

function scanText(text, fileName, rules, findings) {
  for (const rule of rules) {
    const flags = rule.re.flags.includes('g') ? rule.re.flags : `${rule.re.flags}g`;
    let re;
    try {
      re = new RegExp(rule.re.source, flags);
    } catch {
      continue;
    }
    let match;
    let count = 0;
    while ((match = re.exec(text)) !== null && count < 5) {
      findings.push({
        severity: rule.severity,
        rule: rule.id,
        message: rule.message,
        file: fileName,
        line: lineOf(text, match.index),
        snippet: snippetOf(text, match.index, match[0].length),
      });
      count += 1;
      if (match[0].length === 0) re.lastIndex += 1;
    }
    if (findings.length >= 100) return;
  }
}

function staticString(node, depth = 0) {
  if (!node || depth > 20) return null;
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node.type === 'BinaryExpression' && node.operator === '+') {
    const left = staticString(node.left, depth + 1);
    const right = staticString(node.right, depth + 1);
    if (left !== null && right !== null) return left + right;
  }
  return null;
}

function pathOf(node) {
  const parts = [];
  let current = node;
  while (current && current.type === 'MemberExpression') {
    if (current.computed) {
      const prop = staticString(current.property);
      if (prop === null) return null;
      parts.unshift(prop);
    } else if (current.property.type === 'Identifier') {
      parts.unshift(current.property.name);
    } else {
      return null;
    }
    current = current.object;
  }
  if (!current || current.type !== 'Identifier') return null;
  parts.unshift(current.name);
  return parts;
}

function walkAst(node, visit, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 200) return;
  if (Array.isArray(node)) {
    for (const item of node) walkAst(item, visit, depth + 1);
    return;
  }
  if (typeof node.type === 'string') visit(node);
  for (const [key, value] of Object.entries(node)) {
    if (['type', 'start', 'end', 'loc', 'range', 'raw', 'value', 'regex'].includes(key)) {
      continue;
    }
    walkAst(value, visit, depth + 1);
  }
}

function startOf(path, prefix) {
  return prefix.every((part, index) => path[index] === part);
}

function stripJsComments(code, { sourceType = 'script', allowReturnOutsideFunction = false } = {}) {
  const comments = [];
  try {
    acorn.parse(code, {
      ecmaVersion: 'latest',
      sourceType,
      allowHashBang: true,
      allowReturnOutsideFunction,
      onComment: (_isBlock, _text, start, end) => {
        comments.push([start, end]);
      },
    });
  } catch {
    return code;
  }
  if (!comments.length) return code;
  const chars = code.split('');
  for (const [start, end] of comments) {
    for (let index = start; index < end && index < chars.length; index += 1) {
      if (chars[index] !== '\n' && chars[index] !== '\r') chars[index] = ' ';
    }
  }
  return chars.join('');
}

const RAW_TEXT_RULE_IDS = new Set(['long-line', 'long-base64', 'hex-escapes', 'unicode-escapes']);

function scanJsText(rawCode, fileName, rules, findings, parseOptions) {
  const cleanCode = stripJsComments(rawCode, parseOptions);
  const rawRules = rules.filter((rule) => RAW_TEXT_RULE_IDS.has(rule.id));
  const codeRules = rules.filter((rule) => !RAW_TEXT_RULE_IDS.has(rule.id));
  if (codeRules.length) scanText(cleanCode, fileName, codeRules, findings);
  if (rawRules.length) scanText(rawCode, fileName, rawRules, findings);
}

const API_PERMISSION_RULES = [
  {
    prefix: ['octo', 'page', 'run'],
    permission: 'page:script',
    re: /\bocto\s*\.\s*page\s*\.\s*run\s*\(/,
    message: 'Код вызывает octo.page.run(), но в манифесте нет разрешения page:script',
  },
  {
    prefix: ['octo', 'page', 'getMediaInfo'],
    permission: 'page:script',
    re: /\bocto\s*\.\s*page\s*\.\s*getMediaInfo\s*\(/,
    message: 'Код вызывает octo.page.getMediaInfo(), но в манифесте нет разрешения page:script',
  },
  {
    prefix: ['octo', 'page', 'watch'],
    permission: 'page:script',
    re: /\bocto\s*\.\s*page\s*\.\s*watch\s*\(/,
    message: 'Код вызывает octo.page.watch(), но в манифесте нет разрешения page:script',
  },
  {
    prefix: ['octo', 'page', 'injectCSS'],
    permission: 'page:css',
    re: /\bocto\s*\.\s*page\s*\.\s*injectCSS\s*\(/,
    message: 'Код вызывает octo.page.injectCSS(), но в манифесте нет разрешения page:css',
  },
  {
    prefix: ['octo', 'page', 'setCSS'],
    permission: 'page:css',
    re: /\bocto\s*\.\s*page\s*\.\s*setCSS\s*\(/,
    message: 'Код вызывает octo.page.setCSS(), но в манифесте нет разрешения page:css',
  },
  {
    prefix: ['octo', 'page', 'removeCSS'],
    permission: 'page:css',
    re: /\bocto\s*\.\s*page\s*\.\s*removeCSS\s*\(/,
    message: 'Код вызывает octo.page.removeCSS(), но в манифесте нет разрешения page:css',
  },
  {
    prefix: ['octo', 'net', 'fetch'],
    permission: 'network',
    re: /\bocto\s*\.\s*net\s*\.\s*fetch\s*\(/,
    message: 'Код вызывает octo.net.fetch(), но в манифесте нет разрешения network',
  },
  {
    prefix: ['octo', 'navigate'],
    permission: 'navigation',
    re: /\bocto\s*\.\s*navigate\s*\(/,
    message: 'Код вызывает octo.navigate(), но в манифесте нет разрешения navigation',
  },
  {
    prefix: ['octo', 'shortcuts', 'add'],
    permission: 'shortcuts',
    re: /\bocto\s*\.\s*shortcuts\s*\.\s*add\s*\(/,
    message: 'Код вызывает octo.shortcuts.add(), но в манифесте нет разрешения shortcuts',
  },
  {
    prefix: ['octo', 'openExternal'],
    permission: 'links',
    re: /\bocto\s*\.\s*openExternal\s*\(/,
    message: 'Код вызывает octo.openExternal(), но в манифесте нет разрешения links',
  },
  {
    prefix: ['octo', 'playback', 'status'],
    permission: 'playback',
    re: /\bocto\s*\.\s*playback\s*\.\s*(?:status|playPause|seek|setVolume|setSpeed|onChange)\s*\(/,
    message: 'Код вызывает octo.playback, но в манифесте нет разрешения playback',
  },
  {
    prefix: ['octo', 'playback', 'playPause'],
    permission: 'playback',
    message: 'Код вызывает octo.playback, но в манифесте нет разрешения playback',
  },
  {
    prefix: ['octo', 'playback', 'seek'],
    permission: 'playback',
    message: 'Код вызывает octo.playback, но в манифесте нет разрешения playback',
  },
  {
    prefix: ['octo', 'playback', 'setVolume'],
    permission: 'playback',
    message: 'Код вызывает octo.playback, но в манифесте нет разрешения playback',
  },
  {
    prefix: ['octo', 'playback', 'setSpeed'],
    permission: 'playback',
    message: 'Код вызывает octo.playback, но в манифесте нет разрешения playback',
  },
  {
    prefix: ['octo', 'playback', 'onChange'],
    permission: 'playback',
    message: 'Код вызывает octo.playback, но в манифесте нет разрешения playback',
  },
  {
    prefix: ['octo', 'feed', 'next'],
    permission: 'feed',
    re: /\bocto\s*\.\s*feed\s*\.\s*(?:next|prev)\s*\(/,
    message: 'Код вызывает octo.feed, но в манифесте нет разрешения feed',
  },
  {
    prefix: ['octo', 'feed', 'prev'],
    permission: 'feed',
    message: 'Код вызывает octo.feed, но в манифесте нет разрешения feed',
  },
  {
    prefix: ['octo', 'downloads', 'add'],
    permission: 'downloads',
    re: /\bocto\s*\.\s*downloads\s*\.\s*add\s*\(/,
    message: 'Код вызывает octo.downloads.add(), но в манифесте нет разрешения downloads',
  },
  {
    prefix: ['octo', 'ui', 'overlay', 'show'],
    permission: 'overlay',
    re: /\bocto\s*\.\s*ui\s*\.\s*overlay\s*\.\s*(?:show|hide)\s*\(/,
    message: 'Код вызывает octo.ui.overlay, но в манифесте нет разрешения overlay',
  },
  {
    prefix: ['octo', 'ui', 'overlay', 'hide'],
    permission: 'overlay',
    message: 'Код вызывает octo.ui.overlay, но в манифесте нет разрешения overlay',
  },
  {
    prefix: ['octo', 'i18n', 'get'],
    permission: 'i18n',
    re: /\bocto\s*\.\s*i18n\s*\.\s*get\s*\(/,
    message: 'Код вызывает octo.i18n.get(), но в манифесте нет разрешения i18n',
  },
  {
    prefix: ['octo', 'clipboard', 'write'],
    permission: 'clipboard',
    re: /\bocto\s*\.\s*clipboard\s*\.\s*write\s*\(/,
    message: 'Код вызывает octo.clipboard.write(), но в манифесте нет разрешения clipboard',
  },
  {
    prefix: ['octo', 'os', 'notify'],
    permission: 'os:notify',
    re: /\bocto\s*\.\s*os\s*\.\s*notify\s*\(/,
    message: 'Код вызывает octo.os.notify(), но в манифесте нет разрешения os:notify',
  },
];

/**
 * AST-проверка вместо одних регулярных выражений.
 *
 * Ловит опасные вызовы и обращения, которые легко спрятать в строках или
 * комментариях: require(), process, eval, document.cookie, location.*,
 * innerHTML, Worker, WebSocket и т.п. Если код не парсится, установка
 * блокируется: непроверенный JavaScript мы не запускаем.
 */
function scanAst(code, fileName, manifest, findings, { allowReturnOutsideFunction = false } = {}) {
  const sourceType = manifest?.module === true && !allowReturnOutsideFunction ? 'module' : 'script';
  let ast;
  try {
    ast = acorn.parse(code, {
      ecmaVersion: 'latest',
      sourceType,
      allowHashBang: true,
      allowReturnOutsideFunction,
      locations: true,
    });
  } catch (err) {
    findings.push({
      severity: 'block',
      rule: 'parse-error',
      message: `JavaScript не разбирается: ${err.message}`,
      file: fileName,
      line: err.loc?.line || 0,
      snippet: '',
    });
    return;
  }

  const add = (severity, rule, message, node) => {
    findings.push({
      severity,
      rule,
      message,
      file: fileName,
      line: node?.loc?.start?.line || 0,
      snippet: node ? snippetOf(code, node.start, node.end - node.start) : '',
    });
  };

  walkAst(ast, (node) => {
    if (node.type === 'ImportExpression') {
      add('block', 'dynamic-import', 'Динамический import() запрещён', node);
      return;
    }

    if (
      (node.type === 'ImportDeclaration' ||
        node.type === 'ExportNamedDeclaration' ||
        node.type === 'ExportAllDeclaration') &&
      node.source
    ) {
      const target = typeof node.source.value === 'string' ? node.source.value : '';
      if (!/^\.\.?\//.test(target) || !target.endsWith('.js') || /[:\0\\]/.test(target)) {
        add(
          'block',
          'external-import',
          'В ES-модулях разрешены только относительные импорты .js (./file.js)',
          node,
        );
      }
      return;
    }

    if (node.type === 'NewExpression' || node.type === 'CallExpression') {
      const callee = node.callee;
      if (callee.type === 'Identifier') {
        const name = callee.name;
        if (name === 'eval') add('block', 'eval', 'eval() запрещён', node);
        else if (name === 'Function') {
          add('block', 'function-constructor', 'Конструктор Function запрещён', node);
        } else if (name === 'require') {
          add('block', 'node-require', 'require() запрещён', node);
        } else if (name === 'fetch') {
          add('block', 'direct-fetch', 'Прямой fetch() запрещён', node);
        } else if (name === 'XMLHttpRequest') {
          add('block', 'xhr', 'XMLHttpRequest запрещён', node);
        } else if (name === 'WebSocket') {
          add('block', 'websocket', 'WebSocket запрещён', node);
        } else if (name === 'EventSource') {
          add('block', 'eventsource', 'EventSource запрещён', node);
        } else if (name === 'Worker' || name === 'SharedWorker') {
          add('block', 'workers', 'Worker-потоки запрещены', node);
        } else if (name === 'importScripts') {
          add('block', 'import-scripts', 'importScripts() запрещён', node);
        }
        if (
          node.type === 'CallExpression' &&
          (name === 'setTimeout' || name === 'setInterval') &&
          node.arguments[0]?.type === 'Literal' &&
          typeof node.arguments[0].value === 'string'
        ) {
          add('block', 'string-eval', 'setTimeout/setInterval со строкой запрещён', node);
        }
      }

      const pathParts = pathOf(callee);
      if (pathParts) {
        const last = pathParts[pathParts.length - 1];
        if (last === 'eval' && ['window', 'globalThis', 'self'].includes(pathParts[0])) {
          add('block', 'eval', 'eval() запрещён', node);
        }
        if (last === 'fetch' && ['window', 'globalThis', 'self'].includes(pathParts[0])) {
          add('block', 'direct-fetch', 'Прямой fetch() запрещён', node);
        }
        if (
          startOf(pathParts, ['document', 'write']) ||
          startOf(pathParts, ['document', 'writeln'])
        ) {
          add('block', 'remote-code', 'document.write запрещён', node);
        }
        if (startOf(pathParts, ['navigator', 'sendBeacon'])) {
          add('block', 'beacon', 'navigator.sendBeacon запрещён', node);
        }
        if (
          startOf(pathParts, ['navigator', 'clipboard', 'read']) ||
          startOf(pathParts, ['navigator', 'clipboard', 'readText'])
        ) {
          add('block', 'clipboard-read', 'Чтение буфера обмена запрещено', node);
        }
        if (pathParts[0] === 'process') {
          add('block', 'node-process', 'Доступ к process запрещён', node);
        }
        if (
          pathParts[0] === 'localStorage' ||
          pathParts[0] === 'sessionStorage' ||
          pathParts[0] === 'indexedDB'
        ) {
          add(
            'warn',
            'web-storage-read',
            'Используйте octo.storage вместо хранилища браузера',
            node,
          );
        }
        if (pathParts[0] === 'WebAssembly') {
          add('block', 'wasm', 'WebAssembly запрещён', node);
        }
        if (pathParts[0] === 'octo') {
          for (const rule of API_PERMISSION_RULES) {
            if (startOf(pathParts, rule.prefix)) {
              permissionFinding(manifest, findings, rule.permission, rule.message);
              break;
            }
          }
        }
      }
    }

    if (node.type === 'MemberExpression') {
      const pathParts = pathOf(node);
      if (!pathParts) return;
      if (startOf(pathParts, ['document', 'cookie'])) {
        add('block', 'cookies', 'Доступ к cookie запрещён', node);
      }
      if (pathParts[0] === 'process') {
        add('block', 'node-process', 'Доступ к process запрещён', node);
      }
    }

    if (node.type === 'AssignmentExpression') {
      const pathParts = pathOf(node.left) || [];
      const property = pathParts[pathParts.length - 1];
      const isLocation =
        pathParts[0] === 'location' ||
        (['window', 'globalThis', 'document'].includes(pathParts[0]) &&
          pathParts[1] === 'location');
      if (isLocation) {
        add('block', 'navigation', 'Навигация из плагина запрещена', node);
      }
      if (property === 'innerHTML' || property === 'outerHTML') {
        add('block', 'html-injection', 'Вставка HTML запрещена: используйте DOM-методы', node);
      }
    }
  });
}

function dedupeFindings(findings) {
  const seen = new Set();
  return findings.filter((finding) => {
    const key = `${finding.rule}|${finding.file}|${finding.line}|${finding.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function extensionOf(fileName) {
  return path.posix.extname(fileName).toLowerCase();
}

function isTextFile(fileName) {
  return ['.js', '.json', '.css', '.md', '.txt', '.svg'].includes(extensionOf(fileName));
}

function hasBinaryNul(buffer) {
  const limit = Math.min(buffer.length, 4096);
  for (let index = 0; index < limit; index += 1) {
    if (buffer[index] === 0) return true;
  }
  return false;
}

function permissionFinding(manifest, findings, permission, message) {
  if ((manifest.permissions || []).includes(permission)) return;
  findings.push({
    severity: 'block',
    rule: `missing-permission:${permission}`,
    message,
    file: manifest.main || 'index.js',
    line: 0,
    snippet: '',
  });
}

function collectApiFindings(manifest, files, findings) {
  let apiText = '';
  const sourceType = manifest?.module === true ? 'module' : 'script';
  for (const [name, buffer] of files) {
    if (extensionOf(name) !== '.js') continue;
    apiText += `\n${stripJsComments(buffer.toString('utf8'), { sourceType })}`;
  }

  for (const rule of API_PERMISSION_RULES) {
    if (rule.re && rule.re.test(apiText)) {
      permissionFinding(manifest, findings, rule.permission, rule.message);
    }
  }
}

/**
 * Проверяет набор файлов до установки.
 * @param {Map<string, Buffer>} files
 * @param {object} manifest нормализованный манифест
 */
function scanFiles(files, manifest) {
  const findings = [];
  let totalBytes = 0;

  if (files.size > LIMITS.files) {
    findings.push({
      severity: 'block',
      rule: 'too-many-files',
      message: `В пакете больше ${LIMITS.files} файлов`,
      file: '',
      line: 0,
      snippet: '',
    });
  }

  for (const [name, buffer] of files) {
    totalBytes += buffer.length;
    const lower = name.toLowerCase();

    if (lower === 'plugin.json') {
      if (buffer.length > LIMITS.manifestBytes) {
        findings.push({
          severity: 'block',
          rule: 'manifest-size',
          message: 'plugin.json слишком большой',
          file: name,
          line: 0,
          snippet: '',
        });
      }
      continue;
    }

    if (BLOCKED_EXTENSIONS.has(extensionOf(name))) {
      findings.push({
        severity: 'block',
        rule: 'blocked-file-type',
        message: `Файлы ${extensionOf(name)} в плагинах запрещены`,
        file: name,
        line: 0,
        snippet: '',
      });
      continue;
    }

    const ext = extensionOf(name);
    const basename = path.posix.basename(name).toUpperCase();
    const allowedLicense = ext === '' && ALLOWED_BASENAMES.has(basename);
    if (!ALLOWED_EXTENSIONS.has(ext) && !allowedLicense) {
      findings.push({
        severity: 'block',
        rule: 'unknown-file-type',
        message: `Неизвестный тип файла «${ext || 'без расширения'}»`,
        file: name,
        line: 0,
        snippet: '',
      });
      continue;
    }

    if (buffer.length > LIMITS.fileBytes) {
      findings.push({
        severity: 'block',
        rule: 'file-size',
        message: `Файл больше ${Math.round(LIMITS.fileBytes / 1024 / 1024)} МБ`,
        file: name,
        line: 0,
        snippet: '',
      });
      continue;
    }

    if (isTextFile(name) && hasBinaryNul(buffer)) {
      findings.push({
        severity: 'block',
        rule: 'binary-in-text',
        message: 'В текстовом файле найдены нулевые байты',
        file: name,
        line: 0,
        snippet: '',
      });
      continue;
    }

    if (extensionOf(name) === '.js') {
      const text = buffer.toString('utf8');
      const before = findings.length;
      const sourceType = manifest?.module === true ? 'module' : 'script';
      scanJsText(text, name, HOST_RULES, findings, { sourceType });
      scanAst(text, name, manifest, findings);
      // Точка входа — обычный скрипт в хосте; остальные .js тоже исполняемые.
      if (findings.length === before && !text.trim()) {
        findings.push({
          severity: 'warn',
          rule: 'empty-script',
          message: 'Пустой JavaScript-файл',
          file: name,
          line: 0,
          snippet: '',
        });
      }
    } else if (extensionOf(name) === '.css') {
      scanCss(buffer.toString('utf8'), name, findings);
    } else if (extensionOf(name) === '.svg') {
      scanText(buffer.toString('utf8'), name, SVG_RULES, findings);
    }
  }

  if (totalBytes > LIMITS.totalBytes) {
    findings.push({
      severity: 'block',
      rule: 'package-too-big',
      message: 'Распакованный пакет слишком большой',
      file: '',
      line: 0,
      snippet: '',
    });
  }

  collectApiFindings(manifest, files, findings);

  const unique = dedupeFindings(findings);
  const blocked = unique.filter((item) => item.severity === 'block');
  const warnings = unique.filter((item) => item.severity === 'warn');
  const verdict = blocked.length ? 'blocked' : warnings.length ? 'review' : 'safe';

  return {
    verdict,
    score: blocked.length * 100 + warnings.length * 5,
    findings: [...blocked, ...warnings.slice(0, 100)],
    blocked: blocked.length,
    warnings: warnings.length,
    files: files.size,
    bytes: totalBytes,
    permissions: describePermissions(manifest.permissions),
    baseline: baselinePermissions(),
    risk: highestRisk(manifest.permissions),
    scannedAt: new Date().toISOString(),
  };
}

/** Проверка скрипта, который плагин собирается выполнить на странице. */
function scanPageScript(code) {
  const text = String(code || '');
  if (text.length > LIMITS.pageScriptBytes) {
    return {
      ok: false,
      findings: [
        {
          severity: 'block',
          rule: 'page-script-size',
          message: 'Скрипт для страницы слишком большой',
          file: 'page',
          line: 0,
          snippet: '',
        },
      ],
    };
  }

  const findings = [];
  scanJsText(text, 'page', PAGE_RULES, findings, {
    sourceType: 'script',
    allowReturnOutsideFunction: true,
  });
  // Проверяем ещё и AST, чтобы обфускация вроде window['fe'+'tch'] или
  // document['coo'+'kie'] не проходила в octo.page.run().
  scanAst(
    text,
    'page',
    {
      permissions: [
        'page:script',
        'page:css',
        'network',
        'navigation',
        'shortcuts',
        'links',
        'playback',
        'feed',
        'downloads',
        'overlay',
        'i18n',
        'clipboard',
        'os:notify',
      ],
    },
    findings,
    { allowReturnOutsideFunction: true },
  );
  return { ok: !findings.some((item) => item.severity === 'block'), findings };
}

/** CSS можно вставлять на страницу только без внешних загрузок и выражений. */
function validateCss(css) {
  const text = String(css || '');
  if (text.length > LIMITS.cssBytes) {
    return { ok: false, error: `CSS больше ${Math.round(LIMITS.cssBytes / 1024)} КБ` };
  }
  const findings = [];
  scanCss(text, 'inline.css', findings);
  const blocked = findings.find((item) => item.severity === 'block');
  return blocked ? { ok: false, error: blocked.message, findings } : { ok: true, findings };
}

/** Итоговое решение по установке с учётом настроек и подписи. */
function installDecision({ report, signature, settings, update = false }) {
  if (report.verdict === 'blocked') {
    return {
      ok: false,
      reason: 'blocked',
      message: 'Проверка безопасности нашла запрещённые конструкции.',
    };
  }
  if (signature === 'invalid') {
    return {
      ok: false,
      reason: 'signature',
      message: 'Подпись не совпадает с содержимым пакета.',
    };
  }
  if (settings.requireSignatures && signature !== 'verified') {
    return {
      ok: false,
      reason: 'signature-required',
      message: 'Включён режим «только подписанные плагины».',
    };
  }
  if (!settings.allowUnsigned && signature === 'unsigned') {
    return {
      ok: false,
      reason: 'unsigned-disabled',
      message: 'Неподписанные плагины запрещены в настройках.',
    };
  }
  return { ok: true, update };
}

module.exports = {
  ALLOWED_EXTENSIONS,
  BLOCKED_EXTENSIONS,
  HOST_RULES,
  PAGE_RULES,
  CSS_RULES,
  scanFiles,
  scanPageScript,
  validateCss,
  installDecision,
};
