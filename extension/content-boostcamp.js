/**
 * BetterBoostcamp v6 — Lot 3 Boostcamp Content Script (Universal, idempotent)
 * Uses verified Omnes Boostcamp endpoints:
 *   - /course/format/omnes_parcours/my_parcours.php?tab=ongoing&display=semester
 *   - /user/profile.php (full enrolled courses + Toolbox + TD hints)
 *   - /home/student & /course/view.php?id=... (sections, tabs & /mod/folder expansion)
 */
(() => {
  'use strict';

  const BASE = 'https://boostcamp.omneseducation.com';
  const CATALOG_PATH = '/course/format/omnes_parcours/my_parcours.php?tab=ongoing&display=semester';
  if (location.origin !== BASE) return;
  if (window.__bbV6BoostcampLoaded) return;
  window.__bbV6BoostcampLoaded = true;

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
      .replace(/\s+(?:PDF|Fichier|Dossier)$/i, '')
      .trim();
  }

  function tidyCourseCardTitle(raw) {
    const firstLine =
      String(raw || '')
        .split(/\r?\n/)
        .map((l) => clean(l))
        .find((l) => l.length >= 2 && !/^\d{1,3}\s*%$/.test(l)) || clean(raw);

    let s = firstLine
      .replace(/\s*\d{1,3}\s*%$/g, '')
      .replace(
        /([\p{L}\p{N})])(?:Sciences\s*&\s*Ing[ée]nierie|Sciences\s+Politiques|Humanit[ée]s|Responsabilit[ée]\s+soci[ée]tale|Relations\s+internationales|Management\s*&\s*Business|Finance\s*&\s*Banque|Communication\s*&\s*M[ée]dias|Digital\s*&\s*Tech).*$/iu,
        '$1'
      );

    const colonIdx = s.indexOf(':');
    if (colonIdx >= 3) {
      const before = s.slice(0, colonIdx).trim();
      if (before.length >= 3) s = before;
    }

    return s
      .replace(/[_|]+/g, ' ')
      .replace(/\b20\d{2}\s*[-/ ]\s*20\d{2}\b/g, ' ')
      .replace(/([\p{L}]{4,})(\d)\b/gu, '$1 $2')
      .replace(/\s{2,}/g, ' ')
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

  function extractFileLinks(doc = document, pageUrl = location.href, includeFolders = false) {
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
      if (!target) continue;
      if (!includeFolders && target.kind === 'folder') continue;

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
      const title = usable || target.filename || (target.kind === 'folder' ? `Dossier ${target.id}` : `Ressource ${target.id}`) || 'Document';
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
      if (u.searchParams.has('section') || u.searchParams.has('lang')) continue;
      const firstInnerLine =
        typeof a.innerText === 'string' && a.innerText.trim()
          ? a.innerText
              .split(/\r?\n/)
              .map(clean)
              .find((l) => l.length >= 2 && !/^\d{1,3}\s*%$/.test(l))
          : '';
      const headingText = a.querySelector('h1,h2,h3,h4,.coursename,.multiline,.card-title')?.textContent || '';
      const options = [
        headingText,
        firstInnerLine,
        a.getAttribute('title'),
        a.getAttribute('aria-label'),
        a.textContent,
      ].map((t) => tidyCourseCardTitle(t));
      const title =
        options.find((t) => t && t.length >= 2 && t.length < 220 && !/^(?:ouvrir|voir|accéder|en savoir plus|voir tous les parcours)$/i.test(t)) ||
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
      if (a.closest('.langmenu, .usermenu, footer')) continue;
      try {
        const u = new URL(a.getAttribute('href'), pageUrl);
        if (u.origin !== BASE || u.searchParams.has('lang')) continue;
        if (u.pathname === '/course/view.php' && u.searchParams.get('id') === courseId) {
          const sec = u.searchParams.get('section');
          if (validId(sec)) {
            const url = `${BASE}/course/view.php?id=${courseId}&section=${sec}`;
            if (!sections.has(sec)) {
              sections.set(sec, { n: sec, url, title: clean(a.textContent || a.title) || `Section ${sec}` });
            }
          }
        } else if (u.pathname === '/course/section.php' && validId(u.searchParams.get('id'))) {
          const sid = u.searchParams.get('id');
          const url = `${BASE}/course/section.php?id=${sid}`;
          if (!sections.has(`s:${sid}`)) {
            sections.set(`s:${sid}`, { n: `s:${sid}`, url, title: clean(a.textContent || a.title) || `Section ${sid}` });
          }
        }
      } catch {
        // ignore
      }
    }
    return [...sections.values()].slice(0, 24);
  }

  function extractCourseTabLinks(doc, courseId, pageUrl) {
    const tabs = new Map();
    for (const a of doc.querySelectorAll('a[href]')) {
      if (a.closest('header,footer,.usermenu,.breadcrumb,.langmenu')) continue;
      try {
        const u = new URL(a.getAttribute('href'), pageUrl);
        if (u.origin !== BASE || u.pathname !== '/course/view.php' || u.searchParams.get('id') !== courseId) continue;
        if (u.searchParams.has('lang')) continue;
        const tab = u.searchParams.get('tab');
        if (validId(tab) && !tabs.has(tab)) {
          tabs.set(tab, { tab, url: `${BASE}/course/view.php?id=${courseId}&tab=${tab}`, title: clean(a.textContent) || `Onglet ${tab}` });
        }
      } catch {
        // ignore
      }
    }
    return [...tabs.values()];
  }

  function extractChildCourseLinks(doc, courseId, pageUrl) {
    const main = doc.querySelector('#region-main') || doc.querySelector('main') || doc.body;
    if (!main) return [];
    const found = new Map();
    for (const a of main.querySelectorAll('a[href]')) {
      if (a.closest('header,footer,nav,.breadcrumb,[role="navigation"],.langmenu')) continue;
      try {
        const u = new URL(a.getAttribute('href'), pageUrl);
        const id = u.searchParams.get('id');
        if (u.origin !== BASE || u.pathname !== '/course/view.php' || !validId(id) || id === courseId || u.searchParams.has('section') || u.searchParams.has('lang')) {
          continue;
        }
        const title = tidyCourseCardTitle(a.textContent || a.getAttribute('title') || '');
        if (title && title.length >= 2 && !found.has(id)) {
          found.set(id, { id, title, url: `${BASE}/course/view.php?id=${id}` });
        }
      } catch {
        // ignore
      }
    }
    return [...found.values()].slice(0, 6);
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

    for (const li of doc.querySelectorAll('.block_news_items li.post, .block_news_items .post')) {
      const title = clean(li.querySelector('.info a, .head a, a')?.textContent);
      const author =
        clean(li.querySelector('.name, .author')?.textContent) ||
        (courseTitle ? `Annonce · ${courseTitle}` : 'Annonce Boostcamp');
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

  function extractCampusOnlineGradesUrl(doc = document) {
    const link = doc.querySelector('a[href*="campusonline.inseec.net/note/"]');
    if (!link) return null;
    try {
      const u = new URL(link.getAttribute('href'), location.href);
      if (u.origin === 'https://campusonline.inseec.net' && u.pathname.startsWith('/note/')) {
        return u.href;
      }
    } catch {
      return null;
    }
    return null;
  }

  function extractUpcomingHomeworks(doc) {
    const out = [];
    const seen = new Set();
    for (const card of doc.querySelectorAll('[data-type="event"]')) {
      const rawTitle = clean(card.querySelector('h3, .name, [data-event-title]')?.textContent || '');
      if (!rawTitle) continue;
      const title = rawTitle
        .replace(/\s+(?:doit\s+[êe]tre\s+rendu|se\s+termine|s['’]ouvre)\s*$/i, '')
        .trim();
      const key = norm(title);
      if (!key || seen.has(key)) continue;
      seen.add(key);

      const dateText = clean(card.querySelector('a[href*="calendar/view.php?view=day"], .row .col-11')?.textContent || '');
      const courseLink = card.querySelector('a[href*="/course/view.php"]');
      const courseName = clean(courseLink?.textContent || '');
      let courseId = '';
      try {
        if (courseLink) {
          courseId = new URL(courseLink.getAttribute('href'), BASE).searchParams.get('id') || '';
        }
      } catch {
        courseId = '';
      }
      const actionLink = card.querySelector('.card-footer a[href], a[href*="/mod/"]');
      const actionUrl = actionLink ? actionLink.getAttribute('href') || '' : '';

      out.push({
        id: `hw-bc-${card.getAttribute('data-event-id') || out.length}`,
        title,
        dueLabel: dateText || 'À venir',
        courseId: validId(courseId) ? courseId : undefined,
        courseName: courseName || undefined,
        actionUrl: actionUrl || undefined,
      });
    }
    return out.slice(0, 40);
  }

  function extractOverviewGrades(doc) {
    const out = [];
    for (const tr of doc.querySelectorAll('table tr')) {
      const cells = [...tr.querySelectorAll('td')].map((td) => clean(td.textContent));
      if (cells.length >= 2 && cells[0] && cells[1] && cells[1] !== '-') {
        out.push({ courseName: cells[0], gradeText: cells[1] });
      }
    }
    return out.slice(0, 50);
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
    const finalUrl = new URL(res.url);
    if (finalUrl.origin !== BASE || finalUrl.pathname.startsWith('/login')) {
      throw new Error('Session Boostcamp expirée — reconnecte-toi sur Boostcamp.');
    }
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

    const hwMap = new Map((prev.homeworks || []).map((h) => [norm(h.title), h]));
    for (const h of patch.homeworks || []) {
      hwMap.set(norm(h.title), h);
    }

    const next = {
      syncedAt: new Date().toISOString(),
      courses: [...courseMap.values()],
      announcements: [...annMap.values()].slice(0, 60),
      homeworks: [...hwMap.values()].slice(0, 60),
      campusOnlineGradesUrl: patch.campusOnlineGradesUrl || prev.campusOnlineGradesUrl || null,
      boostcampOverviewGrades:
        Array.isArray(patch.boostcampOverviewGrades) && patch.boostcampOverviewGrades.length > 0
          ? patch.boostcampOverviewGrades
          : prev.boostcampOverviewGrades || [],
      detectedTdGroup: patch.detectedTdGroup || prev.detectedTdGroup || null,
    };

    await chrome.storage.local.set({ bbV6SyncData: next });
    return next;
  }

  async function passiveScanCurrentPage() {
    try {
      if (/^\/(?:login|mentions-legales)(?:\/|$)/.test(location.pathname)) return;
      const url = new URL(location.href);
      const cid = url.pathname === '/course/view.php' ? url.searchParams.get('id') : null;
      const courses = [];
      const detectedTdGroup = extractTdGroup(document.body?.innerText?.slice(0, 4000) || '');
      const campusOnlineGradesUrl = extractCampusOnlineGradesUrl(document);

      if (validId(cid)) {
        const title = extractCourseTitle(document) || `Cours ${cid}`;
        const resources = extractFileLinks(document, location.href, false);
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

      if (courses.length > 0 || announcements.length > 0 || detectedTdGroup || campusOnlineGradesUrl) {
        const merged = await mergeAndPersistSyncData({
          courses,
          announcements,
          detectedTdGroup,
          campusOnlineGradesUrl,
        });
        chrome.runtime.sendMessage({ type: 'BB_INTERNAL_SNAPSHOT_UPDATED', payload: merged }).catch(() => {});
      }
    } catch {
      // Silent passive scan
    }
  }

  async function crawlSingleCourse(courseInfo, checkpoints, allAnnouncements, detectedTdRef) {
    const res = await fetchSameOriginDoc(courseInfo.url);
    if (res.notModified || !res.doc) return null;

    const doc = res.doc;
    const title = extractCourseTitle(doc) || courseInfo.title;
    const teachers = extractTeachers(doc);
    const resourcesMap = new Map();
    const foldersToExpand = [];

    const ingestDocResources = (targetDoc, targetUrl, fallbackSection = '') => {
      for (const item of extractFileLinks(targetDoc, targetUrl, true)) {
        if (item.kind === 'folder') {
          if (!foldersToExpand.some((f) => f.url === item.url)) {
            foldersToExpand.push({ url: item.url, title: item.title, section: item.section || fallbackSection });
          }
        } else if (!resourcesMap.has(item.url)) {
          resourcesMap.set(item.url, { ...item, section: item.section || fallbackSection });
        }
      }
    };

    ingestDocResources(doc, res.url);
    allAnnouncements.push(...extractAnnouncements(doc, title));
    if (!detectedTdRef.value) {
      detectedTdRef.value = extractTdGroup(doc.body?.textContent?.slice(0, 4000) || '');
    }

    // 1. Crawl weekly sections with HTTP conditional validators
    const secLinks = extractWeeklySectionLinks(doc, courseInfo.id, res.url);
    for (const sec of secLinks.slice(0, 14)) {
      const ckKey = `${courseInfo.id}:${sec.n}`;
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
          const secFiles = extractFileLinks(secRes.doc, secRes.url, true);
          const directFiles = [];
          for (const item of secFiles) {
            if (item.kind === 'folder') {
              if (!foldersToExpand.some((f) => f.url === item.url)) {
                foldersToExpand.push({ url: item.url, title: item.title, section: item.section || sec.title });
              }
            } else {
              const row = { ...item, section: item.section || sec.title };
              directFiles.push(row);
              if (!resourcesMap.has(row.url)) resourcesMap.set(row.url, row);
            }
          }
          checkpoints[ckKey] = {
            at: Date.now(),
            etag: secRes.etag,
            modified: secRes.modified,
            resources: directFiles,
          };
        }
      } catch {
        // Skip inaccessible section
      }
    }

    // 2. Crawl Omnes course tabs (&tab=2 Épisodes, &tab=5 Ressources, or discovered tabs)
    const tabs = extractCourseTabLinks(doc, courseInfo.id, res.url);
    const tabUrls =
      tabs.length > 0
        ? tabs.slice(0, 5)
        : secLinks.length === 0
          ? [
              { tab: '2', url: `${BASE}/course/view.php?id=${courseInfo.id}&tab=2`, title: 'Épisodes' },
              { tab: '5', url: `${BASE}/course/view.php?id=${courseInfo.id}&tab=5`, title: 'Ressources' },
            ]
          : [];

    for (const t of tabUrls) {
      try {
        const tRes = await fetchSameOriginDoc(t.url);
        if (!tRes.notModified && tRes.doc) {
          ingestDocResources(tRes.doc, tRes.url, t.title);
          allAnnouncements.push(...extractAnnouncements(tRes.doc, title));
        }
      } catch {
        // Ignore missing tab
      }
    }

    // 3. Expand Moodle folders (/mod/folder/view.php) into individual downloadable files
    for (const folder of foldersToExpand.slice(0, 12)) {
      try {
        const fRes = await fetchSameOriginDoc(folder.url);
        if (!fRes.notModified && fRes.doc) {
          const folderSection = [folder.section, folder.title].filter(Boolean).join(' / ');
          for (const item of extractFileLinks(fRes.doc, fRes.url, false)) {
            if (!resourcesMap.has(item.url)) {
              resourcesMap.set(item.url, { ...item, section: folderSection || item.section });
            }
          }
        }
      } catch {
        // Skip locked folder
      }
    }

    // 4. Child course links (1 level max, e.g. parcours -> semester course)
    const children = extractChildCourseLinks(doc, courseInfo.id, res.url);
    const isToolbox = /toolbox|bo[iî]te\s*[àa]\s*outils/i.test(`${courseInfo.url} ${title}`);

    return {
      course: {
        id: courseInfo.id,
        title,
        url: courseInfo.url,
        space: isToolbox ? 'toolbox' : 'cours',
        parentId: courseInfo.parentId,
        teachers,
        resources: [...resourcesMap.values()],
        updated: Date.now(),
      },
      children,
    };
  }

  async function runFullBoostcampSync() {
    const reportProgress = (percent, message) => {
      chrome.runtime.sendMessage({ type: 'BB_INTERNAL_PROGRESS', payload: { percent, message } }).catch(() => {});
    };

    reportProgress(10, 'Lecture de tes parcours Boostcamp en cours…');

    const discoveredMap = new Map();
    const addDiscovered = (list) => {
      for (const c of list) {
        if (!discoveredMap.has(c.id)) discoveredMap.set(c.id, c);
      }
    };

    // 1. Primary official Omnes ongoing courses catalog (verified SSR 200)
    try {
      const cat = await fetchSameOriginDoc(`${BASE}${CATALOG_PATH}`);
      if (!cat.notModified && cat.doc) {
        addDiscovered(extractCourseLinks(cat.doc, cat.url));
      }
    } catch {
      // Fallback below
    }

    // 2. Profile page (all enrolled courses, Toolbox & TD group hints)
    reportProgress(20, 'Récupération du profil Boostcamp & détection du groupe de TD…');
    const detectedTdRef = { value: extractTdGroup(document.body?.innerText?.slice(0, 5000) || '') };
    try {
      const prof = await fetchSameOriginDoc(`${BASE}/user/profile.php`);
      if (!prof.notModified && prof.doc) {
        const profText = prof.doc.body?.textContent || '';
        detectedTdRef.value = extractTdGroup(profText) || detectedTdRef.value;
        addDiscovered(extractCourseLinks(prof.doc, prof.url));
      }
    } catch {
      // Ignore
    }

    // 3. Also include courses visible on current tab (/home/student or /course/view.php)
    addDiscovered(extractCourseLinks(document, location.href));
    const currentCid = location.pathname === '/course/view.php' ? new URL(location.href).searchParams.get('id') : null;
    if (validId(currentCid) && !discoveredMap.has(currentCid)) {
      discoveredMap.set(currentCid, {
        id: currentCid,
        title: extractCourseTitle(document) || `Cours ${currentCid}`,
        url: `${BASE}/course/view.php?id=${currentCid}`,
      });
    }

    const queue = [...discoveredMap.values()].slice(0, 45);
    if (queue.length === 0) {
      throw new Error('Aucun cours détecté — vérifie que tu es bien connecté sur boostcamp.omneseducation.com.');
    }

    const syncedCourses = [];
    const allAnnouncements = [...extractAnnouncements(document)];
    const ckStore = await chrome.storage.local.get(['bbV6SectionCheckpoints']);
    const checkpoints = ckStore.bbV6SectionCheckpoints || {};
    const seenIds = new Set(queue.map((c) => c.id));

    // Crawl with light concurrency (3 at a time) for fast, smooth sync
    let completed = 0;
    const totalEstimate = () => Math.max(1, queue.length);

    async function worker() {
      while (completed < queue.length) {
        const idx = completed;
        completed += 1;
        const item = queue[idx];
        const pct = Math.min(92, 24 + Math.round(((idx + 1) / totalEstimate()) * 66));
        reportProgress(pct, `Indexation (${idx + 1}/${queue.length}) : ${item.title}`);

        try {
          const result = await crawlSingleCourse(item, checkpoints, allAnnouncements, detectedTdRef);
          if (result) {
            syncedCourses.push(result.course);
            if (!item.parentId && queue.length < 60) {
              for (const child of result.children) {
                if (!seenIds.has(child.id)) {
                  seenIds.add(child.id);
                  queue.push({ ...child, parentId: item.id });
                }
              }
            }
          }
        } catch {
          syncedCourses.push({
            id: item.id,
            title: item.title,
            url: item.url,
            space: /toolbox|bo[iî]te\s*[àa]\s*outils/i.test(item.title) ? 'toolbox' : 'cours',
            parentId: item.parentId,
            resources: [],
            updated: Date.now(),
          });
        }
      }
    }

    await Promise.all([worker(), worker(), worker()]);

    // Fetch upcoming assignments (/calendar/view.php?view=upcoming) & grades (/grade/report/overview/index.php + CampusOnline link)
    reportProgress(94, 'Récupération des devoirs à rendre & relevé de notes…');
    let homeworks = [];
    let boostcampOverviewGrades = [];
    let campusOnlineGradesUrl = extractCampusOnlineGradesUrl(document);

    try {
      const calRes = await fetchSameOriginDoc(`${BASE}/calendar/view.php?view=upcoming`);
      if (!calRes.notModified && calRes.doc) {
        homeworks = extractUpcomingHomeworks(calRes.doc);
      }
    } catch {
      // Ignore if calendar unavailable
    }

    try {
      const grRes = await fetchSameOriginDoc(`${BASE}/grade/report/overview/index.php`);
      if (!grRes.notModified && grRes.doc) {
        boostcampOverviewGrades = extractOverviewGrades(grRes.doc);
      }
    } catch {
      // Ignore
    }

    if (!campusOnlineGradesUrl) {
      for (const path of ['/home/student/grades', '/home/student']) {
        try {
          const homeRes = await fetchSameOriginDoc(`${BASE}${path}`);
          if (!homeRes.notModified && homeRes.doc) {
            campusOnlineGradesUrl = extractCampusOnlineGradesUrl(homeRes.doc);
            if (campusOnlineGradesUrl) break;
          }
        } catch {
          // Ignore
        }
      }
    }

    await chrome.storage.local.set({ bbV6SectionCheckpoints: checkpoints });
    const merged = await mergeAndPersistSyncData({
      courses: syncedCourses,
      announcements: allAnnouncements,
      homeworks,
      boostcampOverviewGrades,
      campusOnlineGradesUrl,
      detectedTdGroup: detectedTdRef.value,
    });

    const totalFiles = merged.courses.reduce((n, c) => n + (c.resources?.length || 0), 0);
    reportProgress(100, `${merged.courses.length} cours, ${totalFiles} fichiers et ${merged.homeworks.length} devoir(s) synchronisés`);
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

  // Discreet Shadow DOM quick launcher pill on Boostcamp pages (including /home/student!)
  if (!/^\/(?:login|mentions-legales)(?:\/|$)/.test(location.pathname) && !document.getElementById('betterboostcamp-v6-pill')) {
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
