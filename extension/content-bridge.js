/**
 * BetterBoostcamp v6 — Lot 3 Web <-> Extension Bridge Content Script
 * Runs ONLY on https://beauyolego.github.io/betterboostcamp* and local dev servers.
 * Bridges window.postMessage <-> chrome.runtime.sendMessage safely (idempotent).
 */
(() => {
  'use strict';
  if (window.__bbV6BridgeLoaded) return;
  window.__bbV6BridgeLoaded = true;

  const ALLOWED_TYPES = new Set([
    'BB_BRIDGE_PING',
    'BB_BRIDGE_PULL_SNAPSHOT',
    'BB_BRIDGE_SYNC_BOOSTCAMP',
    'BB_BRIDGE_FETCH_FILE',
    'BB_BRIDGE_SYNC_PLANNING',
    'BB_API_PROXY',
  ]);

  function postToPage(payload) {
    try {
      window.postMessage({ source: 'bb-ext', ...payload }, window.location.origin);
    } catch {
      // Ignore cross-origin edge cases
    }
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || typeof data !== 'object' || data.source !== 'bb-web') return;
    if (!ALLOWED_TYPES.has(data.type)) return;

    const requestId = typeof data.requestId === 'string' ? data.requestId : '';
    const msg = {
      type: data.type,
      ...(data.payload && typeof data.payload === 'object' ? data.payload : {}),
    };

    try {
      chrome.runtime.sendMessage(msg, (response) => {
        const err = chrome.runtime.lastError;
        if (err) {
          postToPage({ requestId, error: err.message || 'Service worker indisponible.' });
          return;
        }
        postToPage({ requestId, payload: response });
      });
    } catch (err) {
      postToPage({ requestId, error: String(err) });
    }
  });

  chrome.runtime.onMessage.addListener((message) => {
    if (!message || typeof message !== 'object') return;
    if (typeof message.type === 'string' && message.type.startsWith('BB_BRIDGE_')) {
      postToPage({ type: message.type, payload: message.payload });
    }
  });

  const announce = () => {
    try {
      const manifest = chrome.runtime.getManifest();
      postToPage({
        type: 'BB_EXT_READY',
        payload: { version: manifest.version, versionName: manifest.version_name || manifest.version },
      });
    } catch {
      // Ignore
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', announce, { once: true });
  } else {
    announce();
  }
  setTimeout(announce, 500);
})();
