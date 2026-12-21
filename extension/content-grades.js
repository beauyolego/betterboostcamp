/**
 * BetterBoostcamp v6 — CampusOnline Relevé de notes Passive Reader (Local only)
 * Captures `table.releve_note` HTML whenever the student opens their official grade sheet
 * on campusonline.inseec.net/note/note.php so BetterBoostcamp displays all subjects,
 * coefficients, weights and grades directly without any PDF download.
 */
(() => {
  'use strict';
  if (window.__bbV6GradesLoaded) return;
  window.__bbV6GradesLoaded = true;

  function captureGradesTable() {
    const table = document.querySelector('table.releve_note') || document.querySelector('table');
    if (!table) return;
    const html = table.outerHTML;
    if (!html || html.length < 120) return;
    chrome.storage.local
      .set({
        bbV6CampusOnlineGradesHtml: html,
        bbV6CampusOnlineGradesAt: new Date().toISOString(),
      })
      .then(() => {
        chrome.runtime.sendMessage({ type: 'BB_INTERNAL_SNAPSHOT_UPDATED' }).catch(() => {});
      })
      .catch(() => {});
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', captureGradesTable, { once: true });
  } else {
    captureGradesTable();
  }
  setTimeout(captureGradesTable, 800);
})();
