'use strict';

const { app } = require('electron');
const { ctx } = require('./app-context');
const { isOAuthPopupUrl } = require('./shared');
const { openExternal } = require('./links');
const docsWindow = require('./plugins/docs-window');
const logger = require('./logger');

/**
 * Общие ограничения для всех webContents.
 *
 * Главное здесь — popup'ы OAuth: они создаются самим Electron по
 * action: 'allow' в view.js и регистрируются через registerOAuthPopup(),
 * чтобы не смешивать их с главным окном оболочки, дочерними окнами и
 * песочницами плагинов. Для всех неуправляемых локальных окон и плагинов
 * навигация и открытие новых окон блокируются полностью, без openExternal().
 */

const oauthPopups = new WeakSet();

function registerOAuthPopup(wc) {
  if (wc && !wc.isDestroyed()) oauthPopups.add(wc);
}

function isManagedContents(wc) {
  return (
    wc === ctx.view?.webContents ||
    wc === ctx.chatView?.webContents ||
    docsWindow.isDocsContents(wc)
  );
}

function isMainFrameNav(wc, event, isMainFrame) {
  const isMain =
    typeof event?.isMainFrame === 'boolean' ? event.isMainFrame : isMainFrame !== false;
  return isMain && (!event?.frame || event.frame === wc.mainFrame);
}

/** Навигация, разрешённая внутри popup'а: сам TikTok и экраны OAuth. */
function isPopupUrl(url) {
  return isOAuthPopupUrl(url);
}

function installWebContentsGuards() {
  app.on('web-contents-created', (_event, wc) => {
    // Встраиваемые <webview> не нужны: сайт живёт в WebContentsView.
    wc.on('will-attach-webview', (event) => {
      logger.warn('hardening', 'blocked webview attach');
      event.preventDefault();
    });

    // Новые окна из popup'ов не открываем: ссылки OAuth ведём в том же popup,
    // а сторонние ссылки — в системный браузер. Остальным окнам/плагинам запрещаем.
    wc.setWindowOpenHandler(({ url }) => {
      if (isManagedContents(wc)) return { action: 'deny' };
      if (oauthPopups.has(wc)) {
        const allowed = isPopupUrl(url);
        logger.info('hardening', 'popup windowOpen intercepted', {
          url: logger.sanitizeUrl(url),
          allowedHost: allowed,
        });
        if (allowed && /^https:/i.test(url || '')) {
          wc.loadURL(url).catch(() => {});
        } else if (!allowed) {
          openExternal(url);
        }
        return { action: 'deny' };
      }
      logger.warn('hardening', 'windowOpen blocked on restricted webContents', {
        url: logger.sanitizeUrl(url),
      });
      return { action: 'deny' };
    });

    wc.on('will-navigate', (event, url, _isInPlace, isMainFrame) => {
      if (wc.isDestroyed() || isManagedContents(wc)) return;
      if (oauthPopups.has(wc)) {
        if (!isMainFrameNav(wc, event, isMainFrame) || isPopupUrl(url)) return;
        logger.warn('hardening', 'popup will-navigate blocked -> external', {
          url: logger.sanitizeUrl(url),
        });
        event.preventDefault();
        openExternal(url);
        return;
      }
      logger.warn('hardening', 'will-navigate blocked on shell/aux/plugin', {
        url: logger.sanitizeUrl(url),
      });
      event.preventDefault();
    });

    wc.on('will-redirect', (event, url, _isInPlace, isMainFrame) => {
      if (wc.isDestroyed() || isManagedContents(wc)) return;
      if (oauthPopups.has(wc)) {
        if (!isMainFrameNav(wc, event, isMainFrame) || isPopupUrl(url)) return;
        logger.warn('hardening', 'popup will-redirect blocked -> external', {
          url: logger.sanitizeUrl(url),
        });
        event.preventDefault();
        openExternal(url);
        return;
      }
      logger.warn('hardening', 'will-redirect blocked on shell/aux/plugin', {
        url: logger.sanitizeUrl(url),
      });
      event.preventDefault();
    });
  });
}

module.exports = { installWebContentsGuards, registerOAuthPopup };
