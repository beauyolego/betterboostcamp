/**
 * BetterBoostcamp v6 — Lot 3 Boostcamp Content Script (Universal, zero ING1 hardcode)
 * Ported & modernized from v5 content.js + library.js + section-sync.js:
 * - Indexes enrolled courses, downloadable files, weekly sections & HTTP checkpoints
 * - Extracts Boostcamp announcements for the unified Boîte mail
 * - Detects & verifies the student's ECE TD group from profile/course metadata
 * - Supports full active sync triggered from BetterBoostcamp Web App via background.js
 */
(() => {
  'use strict';

  const BASE = 'https://boostcamp.omneseducation.com';
  if (location.origin !== BASE) return;

  const validId = (id) => /^\d+$/.test(String(id || ''));
  const clean = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  const norm = (s) =>
    String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();

  const GENERIC_TITLES =
    /^(?:ouvrir|télécharger|telecharger|ressource|fichier|pdf|voir|download|open|accéder|acceder)(?:\s+(?:le|la|un|une|fichier|pdf|ressource|document))*$/i;

  function tidyTitle(t) {
    return clean(t)
      .replace(/^\d+\s*[.:-]?\s*/, '')
      .replace(/\s+(?:PDF|Fichier)$/i, '')
      .trim();
  }

  function parseFileLink(raw, pageUrl) {
    try {
      const u = new URL(raw, pageUrl);
      if (u.origin !== BASE || u.username || u.password) return null;
      if (
        u.pathname === '/pluginfile.php' ||
        u.pathname.startsWith('/pluginfile.php/') ||
        u.pathname === '/webservice/pluginfile.php' ||
        u.pathname.startsWith('/webservice/pluginfile.php/')
      ) {
        const url = BASE + u.pathname;
        let filename = '';
        try {
          filename = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || '');
        } catch {
          filename = '';
        }
        return { kind: 'file', url, id: '', filename, type: 'Fichier' };
      }
      const id = u.searchParams.get('id');
      if (u.pathname === '/mod/resource/view.php' && validId(id)) {
        return { kind: 'resource', id, url: `${BASE}${u.pathname}?id=${id}`, type: 'Fichier Moodle' };
      }
      if (u.pathname === '/mod/folder/view.php' && validId(id)) {
        return { kind: 'folder', id, url: `${BASE}${u.pathname}?id=${id}`, type: 'Dossier Moodle' };
      }
    } catch {
      return null;
    }
    return null;
  }

  function sectionOf(el, doc = document) {
    const sec = el.closest(
      'li.section,[data-for=section],.course-section,[id^=section-],.course-content>ul>li,.course-content>div'
    );
    if (sec) {
      const t = clean(sec.querySelector('.sectionname,.section-title,h2,h3,h4')?.textContent);
      if (t) return t.slice(0, 140);
    }
    const block = el.closest('.block');
    if (block) {
      const t = clean(block.querySelector('.card-title,.block-title,h3,h4')?.textContent);
      if (t) return t.slice(0, 140);
    }
    const root = doc.querySelector('#region-main') || doc.querySelector('main') || doc.body;
    if (root && root.contains(el)) {
      let heading = '';
      for (const h of root.querySelectorAll('h1,h2,h3,h4')) {
        if (h === el || h.contains(el)) break;
        if (h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) heading = clean(h.textContent);
        else break;
      }
      if (heading) return heading.slice(0, 140);
    }
    return '';
  }

  function extractFileLinks(doc = document, pageUrl = location.href) {
    const found = new Map();
    const nodes = doc.querySelectorAll('a[href],iframe[src],embed[src],object[data]');
    for (const el of nodes) {
      if (
        el.closest(
          '.disabled,[aria-disabled="true"],[disabled],[hidden],nav,header,footer,.breadcrumb,[role="navigation"],.navbar,.moremenu,.usermenu'
        )
      ) {
        continue;
      }
      const raw = el.getAttribute('href') || el.getAttribute('src') || el.getAttribute('data');
      const target = parseFileLink(raw, pageUrl);
      if (!target || target.kind === 'folder') continue;

      const options = [];
      for (const t of [
        el.querySelector?.('.instancename,.activityname')?.textContent,
        el.textContent,
        el.getAttribute('aria-label'),
        el.getAttribute('title'),
      ]) {
        if (t) options.push(tidyTitle(t));
      }
      if (target.filename) {
        options.push(tidyTitle(target.filename.replace(/\.[a-z0-9+]{1,8}$/i, '')));
        options.push(target.filename);
      }

      const usable = options.find(
        (t) =>
          t.length >= 2 &&
          t.length <= 180 &&
          /[\p{L}\p{N}]/u.test(t) &&
          !GENERIC_TITLES.test(t) &&
          !/https?:|sesskey|token=/i.test(t)
      );
      const title = usable || target.filename || `Ressource ${target.id}` || 'Document';
      const section = sectionOf(el, doc);
      const row = {
        title,
        url: target.url,
        id: target.id,
        type: target.type,
        kind: target.kind,
        ...(target.filename ? { filename: target.filename } : {}),
        ...(section ? { section } : {}),
      };

      const old = found.get(target.url);
      if (!old || GENERIC_TITLES.test(old.title) || (old.title.length < 4 && title.length >= 4)) {
        found.set(target.url, row);
      }
    }
    return [...found.values()];
  }

  function extractCourseLinks(doc = document, pageUrl = location.href) {
    const links = new Map();
    for (const a of doc.querySelectorAll('a[href], [data-href], [data-url]')) {
      let u;
      try {
        u = new URL(a.getAttribute('href') || a.getAttribute('data-href') || a.getAttribute('data-url'), pageUrl);
      } catch {
        continue;
      }
      const id = u.searchParams.get('id');
      if (u.origin !== BASE || u.pathname !== '/course/view.php' || !validId(id)) continue;
      if (u.searchParams.has('section')) continue;
      const options = [
        a.querySelector('h2,h3,h4,.coursename,.multiline')?.textContent,
        a.textContent,
        a.getAttribute('aria-label'),
        a.getAttribute('title'),
      ].map(clean);
      const title =
        options.find((t) => t && t.length >= 2 && t.length < 240 && !/^(?:ouvrir|voir|accéder|en savoir plus)$/i.test(t)) ||
        `Cours ${id}`;
      const old = links.get(id);
      if (!old || old.title === `Cours ${id}`) {
        links.set(id, { id, title, url: `${BASE}/course/view.php?id=${id}` });
      }
    }
    return [...links.values()];
  }

  function extractWeeklySectionLinks(doc, courseId, pageUrl) {
    const sections = new Map();
    for (const a of doc.querySelectorAll('a[href]')) {
      if (a.matches('.disabled,[aria-disabled="true"],[disabled],[hidden]')) continue;
      try {
        const u = new URL(a.getAttribute('href'), pageUrl);
        if (u.origin !== BASE) continue;
        if (u.pathname === '/course/view.php' && u.searchParams.get('id') === courseId) {
          const sec = u.searchParams.get('section');
          if (validId(sec)) {
            const url = `${BASE}/course/view.php?id=${courseId}&section=${sec}`;
            if (!sections.has(sec)) {
              sections.set(sec, { n: sec, url, title: clean(a.textContent || a.title) || `Section ${sec}` });
            }
          }
        }
      } catch {
        // ignore
      }
    }
    return [...sections.values()].slice(0, 24);
  }

  function extractCourseTitle(doc = document) {
    const heading = clean(doc.querySelector('#page-header h1,.page-header-headings h1,h1')?.textContent);
    const raw = clean(
      (doc.title || '').replace(/^Cours\s*:\s*/i, '').replace(/\s*[|·]\s*BOOSTCAMP.*$/i, '')
    );
    if (heading && !/^Section\s*:/i.test(heading)) return heading;
    return raw || heading || '';
  }

  function extractTeachers(doc = document) {
    const list = new Set();
    for (const el of doc.querySelectorAll('.teachers a, .course-contacts a, [data-region="course-contacts"] a')) {
      const name = clean(el.textContent);
      if (name && name.length >= 3 && name.length <= 80) list.add(name);
    }
    return [...list].slice(0, 6);
  }

  function extractTdGroup(rawText) {
    const text = clean(rawText);
    if (!text) return null;
    const patterns = [
      /\b(?:ING\d|B\d|M\d|PGE\d|PREPA\d?)\s*[-_/ ]\s*TD\s*[-_ ]?0?(\d{1,2})\b/i,
      /\b(?:groupe|gr\.?|classe)\s*(?:de\s*)?TD\s*[-_:# ]?0?(\d{1,2})\b/i,
      /\bTD\s*[-_:# ]?0?(\d{1,2})\b/i,
    ];
    for (const re of patterns) {
      const m = text.match(re);
      if (m && m[1]) {
        const n = Number(m[1]);
        if (n >= 1 && n <= 40) return `TD ${String(n).padStart(2, '0')}`;
      }
    }
    return null;
  }

  function extractAnnouncements(doc = document, courseTitle = '') {
    const items = [];
    const seen = new Set();

    // Moodle "Latest announcements" block
    for (const li of doc.querySelectorAll('.block_news_items li.post, .block_news_items .post')) {
      const title = clean(li.querySelector('.info a, .head a, a')?.textContent);
      const author = clean(li.querySelector('.name, .author')?.textContent) || (courseTitle ? `Annonce · ${courseTitle}` : 'Annonce Boostcamp');
      const date = clean(li.querySelector('.date, time')?.textContent);
      if (!title || seen.has(norm(title))) continue;
      seen.add(norm(title));
      items.push({
        sender: author,
        subject: title,
        body: courseTitle ? `[${courseTitle}] ${title}` : title,
        source: 'Boostcamp',
        at: date || new Date().toISOString(),
        courseTitle,
      });
    }

    // Forum posts on /mod/forum/view.php or /mod/forum/discuss.php
    for (const post of doc.querySelectorAll('.forumpost, tr.discussion')) {
      const subject = clean(post.querySelector('h3, .subject, .topic a, td.topic a')?.textContent);
      const author = clean(post.querySelector('.author a, .author, td.author')?.textContent) || 'Enseignant Boostcamp';
      const body = clean(post.querySelector('.post-content-container, .posting')?.textContent) || subject;
      const date = clean(post.querySelector('time, .date')?.textContent);
      if (!subject || seen.has(norm(subject))) continue;
      seen.add(norm(subject));
      items.push({
        sender: author,
        subject,
        body: body.slice(0, 600),
        source: 'Boostcamp',
        at: date || new Date().toISOString(),
        courseTitle,
      });
    }

    return items.slice(0, 25);
  }

  function parseHtmlInert(html) {
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    return tpl.content;
  }

  async function fetchSameOriginDoc(url, validators = {}) {
    const headers = {};
    if (validators.etag) headers['If-None-Match'] = validators.etag;
    if (validators.modified) headers['If-Modified-Since'] = validators.modified;

    const res = await fetch(url, {
      credentials: 'same-origin',
      redirect: 'follow',
      headers,
      signal: AbortSignal.timeout(18000),
    });

    if (res.status === 304) return { notModified: true, url: res.url };
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    if (new URL(res.url).origin !== BASE) throw new Error('Redirection hors Boostcamp (session expirée).');
    const html = await res.text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return {
      notModified: false,
      doc,
      url: res.url,
      etag: res.headers.get('etag') || '',
      modified: res.headers.get('last-modified') || '',
    };
  }

  async function mergeAndPersistSyncData(patch) {
    const stored = await chrome.storage.local.get(['bbV6SyncData']);
    const prev = stored.bbV6SyncData || {
      syncedAt: new Date().toISOString(),
      courses: [],
      announcements: [],
      detectedTdGroup: null,
    };

    const courseMap = new Map((prev.courses || []).map((c) => [c.id, c]));
    for (const c of patch.courses || []) {
      const old = courseMap.get(c.id);
      if (!old) {
        courseMap.set(c.id, c);
      } else {
        const resMap = new Map([...(old.resources || []), ...(c.resources || [])].map((r) => [r.url, r]));
        courseMap.set(c.id, {
          ...old,
          ...c,
          title: c.title && c.title !== `Cours ${c.id}` ? c.title : old.title,
          teachers: Array.from(new Set([...(old.teachers || []), ...(c.teachers || [])])),
          resources: [...resMap.values()],
          updated: Date.now(),
        });
      }
    }

    const annMap = new Map((prev.announcements || []).map((a) => [norm(`${a.sender}|${a.subject}`), a]));
    for (const a of patch.announcements || []) {
      annMap.set(norm(`${a.sender}|${a.subject}`), a);
    }

    const next = {
      syncedAt: new Date().toISOString(),
      courses: [...courseMap.values()],
      announcements: [...annMap.values()].slice(0, 60),
      detectedTdGroup: patch.detectedTdGroup || prev.detectedTdGroup || null,
    };

    await chrome.storage.local.set({ bbV6SyncData: next });
    return next;
  }

  // Passive scan whenever the student browses Boostcamp naturally
  async function passiveScanCurrentPage() {
    try {
      if (/^\/(?:home|login|mentions-legales)(?:\/|$)/.test(location.pathname)) return;
      const url = new URL(location.href);
      const cid = url.pathname === '/course/view.php' ? url.searchParams.get('id') : null;
      const courses = [];
      let detectedTdGroup = extractTdGroup(document.body?.innerText?.slice(0, 4000) || '');

      if (validId(cid)) {
        const title = extractCourseTitle(document) || `Cours ${cid}`;
        const resources = extractFileLinks(document, location.href);
        const teachers = extractTeachers(document);
        const isToolbox = /toolbox|bo[iî]te\s*[àa]\s*outils/i.test(`${location.href} ${title}`);
        courses.push({
          id: cid,
          title,
          url: `${BASE}/course/view.php?id=${cid}`,
          space: isToolbox ? 'toolbox' : 'cours',
          teachers,
          resources,
          updated: Date.now(),
        });
      } else {
        const discovered = extractCourseLinks(document, location.href);
        for (const d of discovered) {
          courses.push({
            id: d.id,
            title: d.title,
            url: d.url,
            space: /toolbox|bo[iî]te\s*[àa]\s*outils/i.test(d.title) ? 'toolbox' : 'cours',
            resources: [],
            updated: Date.now(),
          });
        }
      }

      const announcements = extractAnnouncements(document, validId(cid) ? extractCourseTitle(document) : '');

      if (courses.length > 0 || announcements.length > 0 || detectedTdGroup) {
        const merged = await mergeAndPersistSyncData({ courses, announcements, detectedTdGroup });
        chrome.runtime.sendMessage({ type: 'BB_INTERNAL_SNAPSHOT_UPDATED', payload: merged }).catch(() => {});
      }
    } catch {
      // Never disturb Boostcamp UI
    }
  }

  // Active full synchronization triggered by BetterBoostcamp Web App
  async function runFullBoostcampSync() {
    const reportProgress = (percent, message) => {
      chrome.runtime.sendMessage({ type: 'BB_INTERNAL_PROGRESS', payload: { percent, message } }).catch(() => {});
    };

    reportProgress(12, 'Lecture de la liste des cours Boostcamp…');

    const discoveredMap = new Map();
    for (const c of extractCourseLinks(document, location.href)) {
      discoveredMap.set(c.id, c);
    }

    // Fetch /my_parcours.php and /my/ to catch all enrolled courses regardless of current page
    for (const entryPath of ['/my_parcours.php', '/my/']) {
      try {
        const fetched = await fetchSameOriginDoc(`${BASE}${entryPath}`);
        if (!fetched.notModified && fetched.doc) {
          for (const c of extractCourseLinks(fetched.doc, fetched.url)) {
            if (!discoveredMap.has(c.id)) discoveredMap.set(c.id, c);
          }
        }
      } catch {
        // Endpoint may not exist on all Omnes themes; continue cleanly
      }
    }

    // Detect verified TD group from /user/profile.php
    reportProgress(24, 'Vérification du groupe de TD sur ton profil Boostcamp…');
    let detectedTdGroup = extractTdGroup(document.body?.innerText?.slice(0, 5000) || '');
    try {
      const profRes = await fetchSameOriginDoc(`${BASE}/user/profile.php`);
      if (!profRes.notModified && profRes.doc) {
        const profText = profRes.doc.body?.textContent || '';
        detectedTdGroup = extractTdGroup(profText) || detectedTdGroup;
        for (const c of extractCourseLinks(profRes.doc, profRes.url)) {
          if (!discoveredMap.has(c.id)) discoveredMap.set(c.id, c);
        }
      }
    } catch {
      // Ignore if profile page redirected
    }

    const courseList = [...discoveredMap.values()].slice(0, 28);
    const syncedCourses = [];
    const allAnnouncements = [...extractAnnouncements(document)];

    const ckStore = await chrome.storage.local.get(['bbV6SectionCheckpoints']);
    const checkpoints = ckStore.bbV6SectionCheckpoints || {};

    for (let i = 0; i < courseList.length; i += 1) {
      const c = courseList[i];
      const pct = Math.min(92, 30 + Math.round(((i + 1) / Math.max(1, courseList.length)) * 60));
      reportProgress(pct, `Indexation (${i + 1}/${courseList.length}) : ${c.title}`);

      try {
        const res = await fetchSameOriginDoc(c.url);
        if (res.notModified || !res.doc) continue;
        const doc = res.doc;
        const title = extractCourseTitle(doc) || c.title;
        const teachers = extractTeachers(doc);
        const resourcesMap = new Map(extractFileLinks(doc, res.url).map((r) => [r.url, r]));
        allAnnouncements.push(...extractAnnouncements(doc, title));
        if (!detectedTdGroup) {
          detectedTdGroup = extractTdGroup(doc.body?.textContent?.slice(0, 4000) || '');
        }

        // Crawl weekly sections with HTTP conditional validators (section-sync.js pattern)
        const secLinks = extractWeeklySectionLinks(doc, c.id, res.url);
        for (const sec of secLinks.slice(0, 14)) {
          const ckKey = `${c.id}:${sec.n}`;
          const prevCk = checkpoints[ckKey];
          if (prevCk && Date.now() - prevCk.at < 3_600_000 && Array.isArray(prevCk.resources)) {
            for (const r of prevCk.resources) {
              if (!resourcesMap.has(r.url)) resourcesMap.set(r.url, r);
            }
            continue;
          }
          try {
            const secRes = await fetchSameOriginDoc(sec.url, prevCk || {});
            if (secRes.notModified && prevCk?.resources) {
              checkpoints[ckKey] = { ...prevCk, at: Date.now() };
              for (const r of prevCk.resources) {
                if (!resourcesMap.has(r.url)) resourcesMap.set(r.url, r);
              }
            } else if (secRes.doc) {
              const secFiles = extractFileLinks(secRes.doc, secRes.url).map((r) => ({
                ...r,
                section: r.section || sec.title,
              }));
              for (const r of secFiles) {
                if (!resourcesMap.has(r.url)) resourcesMap.set(r.url, r);
              }
              checkpoints[ckKey] = {
                at: Date.now(),
                etag: secRes.etag,
                modified: secRes.modified,
                resources: secFiles,
              };
            }
          } catch {
            // Skip inaccessible section
          }
        }

        const isToolbox = /toolbox|bo[iî]te\s*[àa]\s*outils/i.test(`${c.url} ${title}`);
        syncedCourses.push({
          id: c.id,
          title,
          url: c.url,
          space: isToolbox ? 'toolbox' : 'cours',
          teachers,
          resources: [...resourcesMap.values()],
          updated: Date.now(),
        });
      } catch {
        // Keep course shell even if one page timed out
        syncedCourses.push({
          id: c.id,
          title: c.title,
          url: c.url,
          space: 'cours',
          resources: [],
          updated: Date.now(),
        });
      }
    }

    await chrome.storage.local.set({ bbV6SectionCheckpoints: checkpoints });
    const merged = await mergeAndPersistSyncData({
      courses: syncedCourses,
      announcements: allAnnouncements,
      detectedTdGroup,
    });

    reportProgress(100, `${merged.courses.length} cours synchronisés avec BetterBoostcamp`);
    return merged;
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message !== 'object') return false;
    if (message.type === 'BB_BOOSTCAMP_RUN_SYNC') {
      runFullBoostcampSync()
        .then((payload) => sendResponse({ ok: true, payload }))
        .catch((err) => sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }));
      return true;
    }
    return false;
  });

  // Discreet Shadow DOM quick launcher button on Boostcamp pages
  if (!/^\/(?:home|login|mentions-legales)(?:\/|$)/.test(location.pathname)) {
    const host = document.createElement('div');
    host.id = 'betterboostcamp-v6-pill';
    host.style.cssText = 'position:fixed;bottom:18px;right:18px;z-index:2147483645';
    const shadow = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = `
      button {
        font: 600 12.5px system-ui, -apple-system, sans-serif;
        color: #f4f7f5;
        background: #0a0c0e;
        border: 1px solid rgba(16, 185, 129, 0.45);
        border-radius: 999px;
        padding: 9px 14px;
        box-shadow: 0 6px 22px rgba(0, 0, 0, 0.35);
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 7px;
      }
      button:hover { background: #14181b; border-color: #10b981; }
      .dot { width: 7px; height: 7px; border-radius: 50%; background: #10b981; }
    `;
    const btn = document.createElement('button');
    btn.innerHTML = '<span class="dot"></span>BetterBoostcamp v6';
    btn.title = 'Synchroniser et ouvrir BetterBoostcamp v6';
    btn.addEventListener('click', () => {
      void passiveScanCurrentPage().finally(() => {
        chrome.runtime.sendMessage({ type: 'BB_OPEN_WEB_APP' }).catch(() => {});
      });
    });
    shadow.append(style, btn);
    document.body?.append(host);
  }

  let debounceTimer = null;
  const schedulePassive = () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => void passiveScanCurrentPage(), 600);
  };

  if (document.body) {
    const obs = new MutationObserver(schedulePassive);
    obs.observe(document.body, { childList: true, subtree: true });
    schedulePassive();
  }
})();
