/**
 * BetterBoostcamp v6 — Lot 3 Outlook Web Passive Reader (Local only)
 * Plan B when Microsoft Graph Mail.Read is restricted by campus IT:
 * Reads visible inbox headers/snippets locally and stores them in chrome.storage.local
 * for P1/P2/P3 triage & schedule diff inside BetterBoostcamp. Zero external upload.
 */
(() => {
  'use strict';

  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();

  function captureVisibleOutlookMails() {
    const items = [];
    const seen = new Set();

    // Outlook Web React inbox list items carry role="option" and aria-label or data-convid
    const rows = document.querySelectorAll('[role="option"][data-convid], [role="listbox"] [role="option"]');
    for (const row of rows) {
      const convId = row.getAttribute('data-convid') || '';
      const aria = clean(row.getAttribute('aria-label') || '');
      const spans = [...row.querySelectorAll('span[title], span')]
        .map((s) => clean(s.textContent))
        .filter((t) => t.length >= 2 && t.length <= 220);

      let sender = '';
      let subject = '';
      let snippet = '';
      let at = '';

      if (spans.length >= 2) {
        sender = spans[0];
        subject = spans.find((t, idx) => idx > 0 && t !== sender && t.length >= 4) || '';
        snippet = spans.find((t) => t !== sender && t !== subject && t.length >= 12) || aria;
        at = spans.find((t) => /^\d{1,2}:\d{2}$|^(?:lun|mar|mer|jeu|ven|sam|dim)\b/i.test(t)) || '';
      } else if (aria.length > 10) {
        const parts = aria.split(/\s{2,}|,\s+/).filter(Boolean);
        sender = parts[0] || 'Outlook ECE';
        subject = parts[1] || aria.slice(0, 90);
        snippet = aria;
      }

      if (!subject || subject.length < 3) continue;
      const key = `${sender.toLowerCase()}|${subject.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);

      items.push({
        id: convId ? `olw-${convId.slice(-14)}` : undefined,
        sender: sender || 'Outlook ECE',
        subject: subject.slice(0, 160),
        body: (snippet || subject).slice(0, 500),
        source: 'Outlook',
        at: at || new Date().toISOString(),
      });

      if (items.length >= 30) break;
    }

    if (items.length > 0) {
      chrome.storage.local.set({
        bbV6OutlookMails: items,
        bbV6OutlookSyncedAt: new Date().toISOString(),
      }).catch(() => {});
    }
  }

  let timer = null;
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(captureVisibleOutlookMails, 1200);
  };

  if (document.body) {
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    schedule();
  }
})();
