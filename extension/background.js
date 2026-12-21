/**
 * BetterBoostcamp v6 — Chrome MV3 Service Worker (stateless)
 * - Ouvre ou réutilise un onglet unique BetterBoostcamp au clic sur l'icône
 * - Planifie la synchronisation silencieuse (chrome.alarms)
 * - Fournit un bus de messages propre (BB_PING, BB_SYNC_STATUS, BB_API_PROXY)
 */

const APP_PATH = 'index.html#/app';

async function openOrFocusAppTab() {
  const targetUrl = chrome.runtime.getURL(APP_PATH);
  const baseUrl = chrome.runtime.getURL('index.html');
  const tabs = await chrome.tabs.query({});
  const existing = tabs.find((t) => t.url && t.url.startsWith(baseUrl));

  if (existing && existing.id !== undefined) {
    await chrome.tabs.update(existing.id, { active: true });
    if (existing.windowId !== undefined) {
      await chrome.windows.update(existing.windowId, { focused: true });
    }
    return;
  }

  await chrome.tabs.create({ url: targetUrl });
}

chrome.action.onClicked.addListener(() => {
  void openOrFocusAppTab();
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create('bb-auto-sync', { periodInMinutes: 15 });
  void chrome.storage.local.set({
    bbExtInstalledAt: new Date().toISOString(),
    bbExtVersion: chrome.runtime.getManifest().version,
  });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'bb-auto-sync') {
    void chrome.storage.local.set({ bbLastAlarmPing: new Date().toISOString() });
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message !== 'object') return false;

  if (message.type === 'BB_PING') {
    const manifest = chrome.runtime.getManifest();
    sendResponse({
      ok: true,
      mode: 'chrome-extension-mv3',
      version: manifest.version,
      versionName: manifest.version_name ?? manifest.version,
    });
    return false;
  }

  if (message.type === 'BB_API_PROXY') {
    const { url, method = 'POST', headers = {}, body } = message;
    if (typeof url !== 'string' || !url.startsWith('https://')) {
      sendResponse({ ok: false, error: 'URL HTTPS requise pour le proxy API.' });
      return false;
    }
    fetch(url, {
      method,
      headers,
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
      .then(async (res) => {
        const text = await res.text();
        sendResponse({ ok: res.ok, status: res.status, text });
      })
      .catch((err) => {
        sendResponse({ ok: false, error: String(err) });
      });
    return true; // async response
  }

  return false;
});
