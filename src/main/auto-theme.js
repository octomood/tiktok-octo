'use strict';

const logger = require('./logger');
const { isTikTokUrl, isTikTokAuthUrl, isOAuthPopupUrl } = require('./shared');

/**
 * Автотёмная тема Chromium для страниц, которые не читают cookie-тему TikTok.
 *
 * Основной путь — нативные cookie `tiktok_webapp_theme*`: их понимает сам сайт,
 * и он перекрашивает свои компоненты. Но Business Suite, служебные экраны и
 * сторонние поддомены эти cookie игнорируют и остаются белыми. Для них включаем
 * auto dark mode Chromium через CDP: он затемняет светлые поверхности, не
 * инвертируя фотографии и видео.
 *
 * Настройка `Emulation.setAutoDarkModeOverride` живёт в сессии отладчика, поэтому
 * её нельзя включать и сразу отцеплять: тогда режим сбрасывается. Сессию держим
 * открытой, а остальные модули (page-eval, стикеры) переиспользуют её — они уже
 * проверяют `debugger.isAttached()` и не отцепляют чужое подключение.
 */

let desired = false;
let md3Enabled = true;
/** Владение отладчиком по конкретному WebContents (лента и чат раздельно). */
const ownedByWc = new WeakSet();
// Переключения и sync после перезагрузки идут через одну очередь: быстрые
// «выключить → включить» иначе выполняются наперегонки, и отложенный detach
// старого вызова снимает режим уже после того, как новый его включил.
let queue = Promise.resolve();

function defaultTarget() {
  return require('./app-context').ctx.view?.webContents || null;
}

function alive(wc) {
  return Boolean(wc && !wc.isDestroyed?.() && wc.debugger);
}

/**
 * Не держим CDP-отладчик на экранах входа/регистрации, OAuth и основном
 * `www.tiktok.com` (там тему уже включает cookie `tiktok_webapp_theme`):
 * активная сессия отладчика на страницах паспорта мешает навигации и
 * провоцирует ложные срабатывания антибот-проверок.
 */
function shouldAttachForUrl(rawUrl, md3On = md3Enabled) {
  const text = String(rawUrl || '').trim();
  if (!text || /^about:/i.test(text)) return false;
  if (isTikTokAuthUrl(text)) return false;
  if (!isTikTokUrl(text) && isOAuthPopupUrl(text)) return false;
  if (isTikTokUrl(text)) {
    // При активном MD3-оформлении оболочка сама перекрашивает страницы TikTok,
    // включая Studio и Business Suite; встроенный auto dark Chromium в этом
    // случае лишь расходится с getComputedStyle и оставляет чёрный текст.
    if (md3On) return false;
    try {
      const parsed = new URL(text);
      if (parsed.hostname === 'www.tiktok.com' || parsed.hostname === 'm.tiktok.com') {
        return /^\/(?:business-suite|tiktokstudio|ads|legal|safety|privacy|about)(?:\/|$)/i.test(
          parsed.pathname,
        );
      }
    } catch {
      return false;
    }
  }
  return true;
}

function detachOwned(wc) {
  if (!wc || !ownedByWc.has(wc)) return;
  try {
    if (wc.debugger.isAttached()) wc.debugger.detach();
  } catch {
    /* отладчик уже отключён или занят DevTools */
  }
  ownedByWc.delete(wc);
}

/**
 * Применяет или снимает auto dark mode на конкретной странице.
 * @param {Electron.WebContents} [wc]
 * @param {boolean} [on]
 */
function applyNow(wc, on) {
  if (!alive(wc)) {
    if (wc) ownedByWc.delete(wc);
    return false;
  }

  const effectiveOn = Boolean(on) && shouldAttachForUrl(wc.getURL());
  if (!effectiveOn && !ownedByWc.has(wc) && !wc.debugger.isAttached()) {
    return false;
  }

  try {
    if (!wc.debugger.isAttached()) {
      wc.debugger.attach('1.3');
      if (!ownedByWc.has(wc)) {
        ownedByWc.add(wc);
        wc.once('destroyed', () => ownedByWc.delete(wc));
      }
    }
    return wc.debugger
      .sendCommand('Emulation.setAutoDarkModeOverride', { enabled: effectiveOn })
      .then(() => {
        if (!effectiveOn) detachOwned(wc);
        return true;
      })
      .catch((err) => {
        logger.throttled('auto-dark-err', 5000, 'WARN', 'theme', 'auto dark failed', err?.message);
        if (process.env.OCTO_DEBUG) console.warn('[octo] auto dark:', err.message);
        if (ownedByWc.has(wc)) detachOwned(wc);
        return false;
      });
  } catch (err) {
    logger.throttled('auto-dark-err', 5000, 'WARN', 'theme', 'auto dark failed', err?.message);
    if (process.env.OCTO_DEBUG) console.warn('[octo] auto dark:', err.message);
    if (ownedByWc.has(wc)) detachOwned(wc);
    return false;
  }
}

/** Ставит применение в очередь: последний вызов задаёт итоговое состояние. */
function apply(wc = defaultTarget(), on = desired) {
  const next = queue.then(() => applyNow(wc, on)).catch(() => false);
  queue = next;
  return next;
}

/** Повторить текущее состояние после навигации или закрытия DevTools. */
function sync(wc = defaultTarget()) {
  return apply(wc, desired);
}

/** Пользователь включил или выключил «Тёмную тему везде». */
function setEnabled(wc, on) {
  desired = Boolean(on);
  return apply(wc, desired);
}

/** Временно снять режим, не меняя выбор пользователя (например, для DevTools). */
function suspend(wc = defaultTarget()) {
  return apply(wc, false);
}

/** Принудительно отцепить отладчик от конкретного WebContents (при закрытии/смене профиля). */
function detach(wc) {
  if (!wc) return Promise.resolve();
  const next = queue
    .then(() => {
      detachOwned(wc);
    })
    .catch(() => {});
  queue = next;
  return next;
}

/** Сообщить, включено ли перекрашивание MD3 (на доменах TikTok заменяет auto dark). */
function setMd3Enabled(on) {
  md3Enabled = Boolean(on);
}

function isEnabled() {
  return desired;
}

module.exports = { setEnabled, setMd3Enabled, sync, suspend, detach, isEnabled };
