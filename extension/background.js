/**
 * BetterBoostcamp v6 — Lot 3 Chrome MV3 Service Worker (Stateless)
 * - Auto-injects content scripts into already-open Boostcamp / Outlook / BetterBoostcamp tabs
 *   using chrome.scripting.executeScript so users never have to reload open tabs.
 * - Point d'entrée officiel Boostcamp → Site Web (https://beauyolego.github.io/betterboostcamp/)
 * - Téléchargement binaire authentifié (filefetch.js) → IndexedDB du Site Web
 * - Migration auto v5 → v6, flux Planning Omnes (.ics) & proxy API IA sans CORS
 */

const WEB_APP_URL = 'https://beauyolego.github.io/betterboostcamp/#/app';
const EXT_APP_PATH = 'index.html#/app';
const BOOSTCAMP_ORIGIN = 'https://boostcamp.omneseducation.com';
const BOOSTCAMP_CATALOG_URL =
  'https://boostcamp.omneseducation.com/course/format/omnes_parcours/my_parcours.php?tab=ongoing&display=semester';
const MAX_BRIDGE_FILE_BYTES = 50 * 1024 * 1024;

async function injectScriptIntoTab(tabId, file) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: [file],
    });
    return true;
  } catch {
    return false;
  }
}

async function injectIntoAlreadyOpenTabs() {
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (tab.id === undefined || !tab.url) continue;
    if (tab.url.startsWith(`${BOOSTCAMP_ORIGIN}/`)) {
      void injectScriptIntoTab(tab.id, 'content-boostcamp.js');
    } else if (tab.url.startsWith('https://campusonline.inseec.net/note/')) {
      void injectScriptIntoTab(tab.id, 'content-grades.js');
    } else if (
      tab.url.startsWith('https://outlook.office.com/') ||
      tab.url.startsWith('https://outlook.office365.com/') ||
      tab.url.startsWith('https://outlook.cloud.microsoft/')
    ) {
      void injectScriptIntoTab(tab.id, 'content-outlook.js');
    } else if (
      tab.url.startsWith('https://beauyolego.github.io/betterboostcamp') ||
      tab.url.startsWith('http://localhost:') ||
      tab.url.startsWith('http://127.0.0.1:')
    ) {
      void injectScriptIntoTab(tab.id, 'content-bridge.js');
    }
  }
}

async function openOrFocusBetterBoostcamp(preferExtensionPage = false) {
  const tabs = await chrome.tabs.query({});
  const target = preferExtensionPage ? chrome.runtime.getURL(EXT_APP_PATH) : WEB_APP_URL;
  const existing = tabs.find(
    (t) =>
      t.url &&
      (t.url.startsWith('https://beauyolego.github.io/betterboostcamp') ||
        t.url.startsWith(chrome.runtime.getURL('index.html')))
  );

  if (existing && existing.id !== undefined) {
    await chrome.tabs.update(existing.id, { active: true });
    if (existing.windowId !== undefined) {
      await chrome.windows.update(existing.windowId, { focused: true });
    }
    return;
  }

  await chrome.tabs.create({ url: target });
}

chrome.action.onClicked.addListener(() => {
  void openOrFocusBetterBoostcamp(false);
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create('bb-auto-sync', { periodInMinutes: 20 });
  void chrome.storage.local.set({
    bbExtInstalledAt: new Date().toISOString(),
    bbExtVersion: chrome.runtime.getManifest().version,
  });
  void injectIntoAlreadyOpenTabs();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'bb-auto-sync') {
    void chrome.storage.local.set({ bbLastAlarmPing: new Date().toISOString() });
  }
});

async function broadcastToWebApps(type, payload) {
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (!tab.id || !tab.url) continue;
    if (
      tab.url.startsWith('https://beauyolego.github.io/betterboostcamp') ||
      tab.url.startsWith('http://localhost:') ||
      tab.url.startsWith('http://127.0.0.1:')
    ) {
      chrome.tabs.sendMessage(tab.id, { type, payload }).catch(() => {});
    }
  }
  chrome.runtime.sendMessage({ type, payload }).catch(() => {});
}

function isAllowedBoostcampFileUrl(raw, relative = BOOSTCAMP_ORIGIN) {
  try {
    const u = new URL(raw, relative);
    if (u.origin !== BOOSTCAMP_ORIGIN || u.username || u.password) return null;
    if (
      u.pathname === '/pluginfile.php' ||
      u.pathname.startsWith('/pluginfile.php/') ||
      u.pathname === '/webservice/pluginfile.php' ||
      u.pathname.startsWith('/webservice/pluginfile.php/')
    ) {
      u.hash = '';
      u.search = '';
      return u.href;
    }
    if (u.pathname === '/mod/resource/view.php' && /^\d+$/.test(u.searchParams.get('id') || '')) {
      return `${BOOSTCAMP_ORIGIN}${u.pathname}?id=${u.searchParams.get('id')}`;
    }
  } catch {
    return null;
  }
  return null;
}

function extractPluginfileLinksFromHtml(html, relativeUrl) {
  const urls = new Set();
  const re = /(?:href|src|data)\s*=\s*["']([^"']*pluginfile\.php[^"']*)["']/gi;
  let match;
  while ((match = re.exec(html)) !== null) {
    const candidate = isAllowedBoostcampFileUrl(match[1], relativeUrl);
    if (candidate && candidate.includes('pluginfile.php')) urls.add(candidate);
  }
  return [...urls];
}

function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function parseFilename(disposition, finalUrl, isPdf) {
  let name = '';
  const ext = disposition.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  const basic = disposition.match(/filename\s*=\s*(?:"([^"]+)"|([^;]+))/i);
  try {
    if (ext) name = decodeURIComponent(ext[1]);
    else if (basic) name = (basic[1] || basic[2]).trim();
    else if (new URL(finalUrl).pathname.includes('pluginfile.php')) {
      name = decodeURIComponent(new URL(finalUrl).pathname.split('/').pop() || '');
    }
  } catch {
    name = '';
  }
  name = (name || 'Document').trim().replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 180) || 'Document';
  if (isPdf && !/\.pdf$/i.test(name)) name += '.pdf';
  return name;
}

async function fetchBoostcampBinary(startUrl) {
  let current = isAllowedBoostcampFileUrl(startUrl);
  if (!current) throw new Error('Lien de fichier Boostcamp invalide.');

  const seen = new Set();
  for (let hop = 0; hop < 3; hop += 1) {
    if (seen.has(current)) break;
    seen.add(current);

    const res = await fetch(current, {
      credentials: 'include',
      redirect: 'follow',
      signal: AbortSignal.timeout(45000),
    });
    if (!res.ok) throw new Error(`Boostcamp a répondu HTTP ${res.status}.`);
    const finalUrl = res.url || current;
    if (!isAllowedBoostcampFileUrl(finalUrl)) {
      throw new Error('Redirection hors Boostcamp — connecte-toi d’abord à Boostcamp dans Chrome.');
    }

    const contentLength = Number(res.headers.get('content-length') || 0);
    if (contentLength > MAX_BRIDGE_FILE_BYTES) {
      throw new Error('Fichier supérieur à 50 Mo (ouvre-le directement depuis Boostcamp).');
    }

    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength === 0) throw new Error('Fichier vide.');
    if (buf.byteLength > MAX_BRIDGE_FILE_BYTES) {
      throw new Error('Fichier supérieur à 50 Mo.');
    }

    const headText = new TextDecoder().decode(buf.subarray(0, 512));
    const isPdf = headText.includes('%PDF-');
    const contentType = res.headers.get('content-type') || '';

    if (!isPdf && (/html/i.test(contentType) || /^\s*(?:<!doctype\s+html|<html\b)/i.test(headText))) {
      const fullHtml = new TextDecoder().decode(buf);
      const links = extractPluginfileLinksFromHtml(fullHtml, finalUrl).filter((x) => !seen.has(x));
      if (links.length === 1) {
        current = links[0];
        continue;
      }
      throw new Error('Page HTML renvoyée au lieu du fichier (vérifie ta session Boostcamp).');
    }

    const fileName = parseFilename(res.headers.get('content-disposition') || '', finalUrl, isPdf);
    return {
      ok: true,
      base64: bytesToBase64(buf),
      fileName,
      mimeType: isPdf ? 'application/pdf' : contentType || 'application/octet-stream',
      isPdf,
    };
  }
  throw new Error('Impossible de résoudre ce lien Boostcamp.');
}

async function fetchCampusOnlineGradesHtml(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const u = new URL(rawUrl);
    if (u.origin !== 'https://campusonline.inseec.net' || !u.pathname.startsWith('/note/')) return null;
    const res = await fetch(u.href, { credentials: 'include', signal: AbortSignal.timeout(18000) });
    if (!res.ok) return null;
    const html = await res.text();
    if (!html || !/<table\b/i.test(html)) return null;
    await chrome.storage.local.set({
      bbV6CampusOnlineGradesHtml: html,
      bbV6CampusOnlineGradesAt: new Date().toISOString(),
    });
    return html;
  } catch {
    return null;
  }
}

async function buildCombinedSnapshot(refreshCampusGrades = false) {
  const all = await chrome.storage.local.get(null);
  const v6 = all.bbV6SyncData || {
    syncedAt: new Date().toISOString(),
    courses: [],
    announcements: [],
    homeworks: [],
    campusOnlineGradesUrl: null,
    boostcampOverviewGrades: [],
    detectedTdGroup: null,
  };

  let campusOnlineGradesHtml = typeof all.bbV6CampusOnlineGradesHtml === 'string' ? all.bbV6CampusOnlineGradesHtml : null;
  if (v6.campusOnlineGradesUrl && (refreshCampusGrades || !campusOnlineGradesHtml)) {
    const freshHtml = await fetchCampusOnlineGradesHtml(v6.campusOnlineGradesUrl);
    if (freshHtml) campusOnlineGradesHtml = freshHtml;
  }

  const courseMap = new Map((v6.courses || []).map((c) => [c.id, c]));
  let legacyV5Count = 0;

  for (const [key, val] of Object.entries(all)) {
    if (!val || typeof val !== 'object') continue;
    if (key.startsWith('course:') || key.startsWith('page:')) {
      legacyV5Count += 1;
      const id = String(val.id || key.replace(/^(?:course|page):/, ''));
      if (!courseMap.has(id)) {
        courseMap.set(id, {
          id,
          title: String(val.title || `Cours ${id}`),
          url: String(val.url || `${BOOSTCAMP_ORIGIN}/course/view.php?id=${id}`),
          space: val.space || (key.startsWith('page:') ? 'page' : 'cours'),
          parentId: val.parentId,
          resources: Array.isArray(val.resources) ? val.resources : [],
          updated: val.updated || Date.now(),
        });
      }
    }
  }

  const courses = [...courseMap.values()];
  const outlookMails = Array.isArray(all.bbV6OutlookMails) ? all.bbV6OutlookMails : [];

  return {
    payload: {
      syncedAt: v6.syncedAt || new Date().toISOString(),
      courses,
      announcements: Array.isArray(v6.announcements) ? v6.announcements : [],
      outlookMails,
      homeworks: Array.isArray(v6.homeworks) ? v6.homeworks : [],
      campusOnlineGradesUrl: v6.campusOnlineGradesUrl || null,
      campusOnlineGradesHtml,
      boostcampOverviewGrades: Array.isArray(v6.boostcampOverviewGrades) ? v6.boostcampOverviewGrades : [],
      detectedTdGroup: v6.detectedTdGroup || null,
      migratedFromV5: legacyV5Count > 0 && (v6.courses || []).length === 0,
    },
    legacyV5Count,
  };
}

async function waitForTabComplete(tabId, timeoutMs = 15000) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(onUpdated);
      resolve();
    }, timeoutMs);
    function onUpdated(id, info) {
      if (id === tabId && info.status === 'complete') {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(onUpdated);
        setTimeout(resolve, 600);
      }
    }
    chrome.tabs.onUpdated.addListener(onUpdated);
  });
}

async function sendBoostcampSyncMessage(tabId) {
  try {
    return await chrome.tabs.sendMessage(tabId, { type: 'BB_BOOSTCAMP_RUN_SYNC' });
  } catch {
    // Tab was probably already open before extension install/reload -> inject script now and retry!
    const injected = await injectScriptIntoTab(tabId, 'content-boostcamp.js');
    if (!injected) return null;
    await new Promise((r) => setTimeout(r, 250));
    return await chrome.tabs.sendMessage(tabId, { type: 'BB_BOOSTCAMP_RUN_SYNC' });
  }
}

async function runSyncOnBoostcampTab(openTabIfMissing = true) {
  const tabs = await chrome.tabs.query({ url: 'https://boostcamp.omneseducation.com/*' });
  let targetTab = tabs.find((t) => t.id !== undefined && !t.url?.includes('/login'));
  let openedTab = false;

  if (!targetTab && openTabIfMissing) {
    targetTab = await chrome.tabs.create({
      url: BOOSTCAMP_CATALOG_URL,
      active: false,
    });
    openedTab = true;
    if (targetTab.id !== undefined) {
      await waitForTabComplete(targetTab.id);
    }
  }

  if (!targetTab || targetTab.id === undefined) {
    const { payload } = await buildCombinedSnapshot();
    if (payload.courses.length > 0) {
      return { ok: true, payload, openedTab: false };
    }
    return {
      ok: false,
      error: 'Ouvre un onglet Boostcamp connecté (boostcamp.omneseducation.com) puis relance la synchronisation.',
    };
  }

  try {
    const res = await sendBoostcampSyncMessage(targetTab.id);
    if (res?.ok) {
      const { payload } = await buildCombinedSnapshot(true);
      void broadcastToWebApps('BB_BRIDGE_PUSH_SNAPSHOT', payload);
      return { ok: true, payload, openedTab };
    }
    return {
      ok: false,
      error: res?.error || 'Impossible de lire la page Boostcamp (vérifie que tu es bien connecté).',
    };
  } catch (err) {
    const { payload } = await buildCombinedSnapshot();
    if (payload.courses.length > 0) {
      return { ok: true, payload, openedTab };
    }
    return {
      ok: false,
      error:
        err instanceof Error && err.message
          ? err.message
          : 'Connecte-toi sur boostcamp.omneseducation.com puis relance la synchronisation.',
    };
  }
}

async function fetchPlanningIcs(rawUrl) {
  const u = new URL(rawUrl);
  if (
    u.protocol !== 'https:' ||
    !(
      u.hostname === 'planning-paris.omneseducation.com' ||
      u.hostname.endsWith('.omneseducation.com') ||
      u.hostname.endsWith('.ece.fr')
    )
  ) {
    throw new Error('Seules les URL HTTPS Omnes Education / ECE sont autorisées.');
  }

  const res = await fetch(u.href, { credentials: 'include', signal: AbortSignal.timeout(18000) });
  if (!res.ok) throw new Error(`Planning Omnes HTTP ${res.status}`);
  const text = await res.text();

  if (text.includes('BEGIN:VCALENDAR')) {
    return { ok: true, icsText: text };
  }

  const icsMatch = text.match(/https?:\/\/[^"'<> ]+\.ics(?:\?[^"'<> ]*)?/i);
  if (icsMatch) {
    const icsRes = await fetch(icsMatch[0], { credentials: 'include', signal: AbortSignal.timeout(15000) });
    if (icsRes.ok) {
      const icsText = await icsRes.text();
      if (icsText.includes('BEGIN:VCALENDAR')) {
        return { ok: true, icsText };
      }
    }
  }

  throw new Error(
    'Cette URL renvoie une page HTML sans flux .ics direct. Exporte le fichier .ics depuis Planning Omnes (icône iCal) et importe-le ici.'
  );
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message !== 'object') return false;

  if (message.type === 'BB_OPEN_WEB_APP') {
    void openOrFocusBetterBoostcamp(false);
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === 'BB_INTERNAL_PROGRESS') {
    void broadcastToWebApps('BB_BRIDGE_PROGRESS', message.payload);
    return false;
  }

  if (message.type === 'BB_INTERNAL_SNAPSHOT_UPDATED') {
    buildCombinedSnapshot()
      .then(({ payload }) => broadcastToWebApps('BB_BRIDGE_PUSH_SNAPSHOT', payload))
      .catch(() => {});
    return false;
  }

  if (message.type === 'BB_PING' || message.type === 'BB_BRIDGE_PING') {
    buildCombinedSnapshot()
      .then(({ payload, legacyV5Count }) => {
        const manifest = chrome.runtime.getManifest();
        const filesCount = payload.courses.reduce((n, c) => n + (c.resources?.length || 0), 0);
        sendResponse({
          ok: true,
          mode: 'chrome-extension-mv3',
          version: manifest.version,
          versionName: manifest.version_name ?? manifest.version,
          cachedCoursesCount: payload.courses.length,
          cachedFilesCount: filesCount,
          cachedAnnouncementsCount: (payload.announcements?.length || 0) + (payload.outlookMails?.length || 0),
          detectedTdGroup: payload.detectedTdGroup || null,
          legacyV5CoursesCount: legacyV5Count,
          lastBoostcampSyncAt: payload.courses.length > 0 ? payload.syncedAt : null,
        });
      })
      .catch(() => {
        const manifest = chrome.runtime.getManifest();
        sendResponse({ ok: true, version: manifest.version });
      });
    return true;
  }

  if (message.type === 'BB_BRIDGE_PULL_SNAPSHOT') {
    buildCombinedSnapshot()
      .then(({ payload }) => sendResponse({ ok: true, payload }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (message.type === 'BB_BRIDGE_SYNC_BOOSTCAMP') {
    runSyncOnBoostcampTab(message.openTabIfMissing !== false)
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (message.type === 'BB_BRIDGE_FETCH_FILE') {
    fetchBoostcampBinary(String(message.url || ''))
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }));
    return true;
  }

  if (message.type === 'BB_BRIDGE_SYNC_PLANNING') {
    fetchPlanningIcs(String(message.url || ''))
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }));
    return true;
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
    return true;
  }

  return false;
});
