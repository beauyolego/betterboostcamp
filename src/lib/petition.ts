import type { SupportSignature } from './types';

export const GENESIS_HASH = '0000000000000000000000000000000000000000000000000000000000000000';

/**
 * Déduit Prénom Nom depuis une adresse prenom.nom@edu.ece.fr (sans gestion des accents).
 */
export function deriveNameFromEmail(email: string): { firstName: string; lastName: string } {
  const local = email.trim().toLowerCase().split('@')[0] ?? '';
  const parts = local
    .replace(/[^a-z0-9._-]/g, '')
    .split(/[._-]+/)
    .filter(Boolean);

  const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
  const firstName = cap(parts[0] ?? 'Etudiant');
  const lastName = parts.slice(1).map(cap).join(' ') || 'ECE';
  return { firstName, lastName };
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function formatReceiptCode(chainHash: string): string {
  const upper = chainHash.toUpperCase();
  return `BB-${upper.slice(0, 4)}-${upper.slice(4, 8)}`;
}

export async function createChainedSignature(params: {
  email: string;
  promo: string;
  anonymous: boolean;
  prevHash: string;
  timestamp?: string;
}): Promise<SupportSignature> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const timestamp = params.timestamp ?? new Date().toISOString();
  const emailHash = await sha256Hex(`ece-support-v1:${normalizedEmail}`);
  const chainHash = await sha256Hex(`${params.prevHash}|${emailHash}|${params.promo}|${timestamp}`);
  const { firstName, lastName } = deriveNameFromEmail(normalizedEmail);

  return {
    id: `sig-${chainHash.slice(0, 10)}`,
    emailHash,
    displayLabel: params.anonymous ? 'Étudiant ECE vérifié (anonyme)' : `${firstName} ${lastName}`,
    promo: params.promo,
    anonymous: params.anonymous,
    timestamp,
    prevHash: params.prevHash,
    chainHash,
    receiptCode: formatReceiptCode(chainHash),
  };
}

export async function verifyLedgerIntegrity(signatures: SupportSignature[]): Promise<{
  valid: boolean;
  headHash: string;
  brokenAtIndex: number | null;
}> {
  let expectedPrev = GENESIS_HASH;
  for (let i = 0; i < signatures.length; i += 1) {
    const sig = signatures[i];
    if (sig.prevHash !== expectedPrev) {
      return { valid: false, headHash: expectedPrev, brokenAtIndex: i };
    }
    const recomputed = await sha256Hex(`${sig.prevHash}|${sig.emailHash}|${sig.promo}|${sig.timestamp}`);
    if (recomputed !== sig.chainHash) {
      return { valid: false, headHash: expectedPrev, brokenAtIndex: i };
    }
    expectedPrev = sig.chainHash;
  }
  return { valid: true, headHash: expectedPrev, brokenAtIndex: null };
}

export function buildSupportBreakdown(signatures: SupportSignature[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const sig of signatures) {
    counts[sig.promo] = (counts[sig.promo] ?? 0) + 1;
  }
  return counts;
}

export function buildSupportExportJson(signatures: SupportSignature[], verificationUrl: string): string {
  const headHash = signatures.length > 0 ? signatures[signatures.length - 1].chainHash : GENESIS_HASH;
  return JSON.stringify(
    {
      document: 'BetterBoostcamp — Justificatif de soutien étudiant ECE',
      generatedAtUtc: new Date().toISOString(),
      verificationUrl,
      totalVerifiedSignatures: signatures.length,
      breakdownByPromo: buildSupportBreakdown(signatures),
      chainHeadSha256: headHash,
      integrityNote:
        'Chaque signature est unique par hash SHA-256 d’une adresse @edu.ece.fr vérifiée et chaînée cryptographiquement à la précédente (append-only).',
      ledger: signatures.map((s) => ({
        receiptCode: s.receiptCode,
        promo: s.promo,
        displayLabel: s.displayLabel,
        timestamp: s.timestamp,
        prevHash: s.prevHash,
        chainHash: s.chainHash,
      })),
    },
    null,
    2
  );
}

export function buildPrintableSupportHtml(params: {
  signatures: SupportSignature[];
  qrDataUrl: string;
  verificationUrl: string;
}): string {
  const { signatures, qrDataUrl, verificationUrl } = params;
  const headHash = signatures.length > 0 ? signatures[signatures.length - 1].chainHash : GENESIS_HASH;
  const breakdown = buildSupportBreakdown(signatures);
  const nowStr = new Date().toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });

  const breakdownRows = Object.entries(breakdown)
    .sort((a, b) => b[1] - a[1])
    .map(([promo, count]) => `<tr><td>${promo}</td><td style="text-align:right;font-family:monospace;font-weight:600">${count}</td></tr>`)
    .join('');

  const recentRows = signatures
    .slice(-12)
    .reverse()
    .map(
      (s) =>
        `<tr><td style="font-family:monospace">${s.receiptCode}</td><td>${s.displayLabel}</td><td>${s.promo}</td><td style="font-family:monospace;font-size:11px">${s.chainHash.slice(0, 16)}…</td></tr>`
    )
    .join('');

  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<title>BetterBoostcamp — Justificatif de soutien étudiant ECE</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Inter', sans-serif; color: #111614; max-width: 800px; margin: 36px auto; padding: 0 24px; line-height: 1.55; }
  h1 { font-size: 24px; margin: 0 0 6px; letter-spacing: -0.02em; }
  .sub { color: #525d58; margin: 0 0 24px; font-size: 14px; }
  .hero { display: flex; justify-content: space-between; align-items: center; gap: 24px; padding: 20px; border: 1px solid #d9dfdc; border-radius: 14px; margin-bottom: 24px; }
  .big { font-family: ui-monospace, monospace; font-size: 40px; font-weight: 700; color: #048a55; line-height: 1; }
  .hash { font-family: ui-monospace, monospace; font-size: 11px; word-break: break-all; background: #f2f4f3; padding: 10px 12px; border-radius: 8px; }
  table { width: 100%; border-collapse: collapse; margin: 14px 0 24px; font-size: 13px; }
  th, td { border-bottom: 1px solid #e4e8e6; padding: 8px 6px; text-align: left; }
  th { font-size: 11px; text-transform: uppercase; color: #525d58; }
  .qr { text-align: center; flex-shrink: 0; }
  .qr img { width: 112px; height: 112px; display: block; margin: 0 auto 6px; }
  @media print { .no-print { display: none; } body { margin: 12px auto; } }
</style>
</head>
<body>
  <div class="no-print" style="margin-bottom:18px;display:flex;justify-content:flex-end;gap:10px">
    <button onclick="window.print()" style="background:#048a55;color:#fff;border:none;padding:9px 18px;border-radius:999px;font-weight:600;cursor:pointer">Enregistrer en PDF / Imprimer</button>
  </div>
  <h1>BetterBoostcamp — Feuille de soutien étudiant ECE</h1>
  <p class="sub">Projet étudiant indépendant développé sans budget (0 €) · Demande de soutien institutionnel pour un accès IA intégré sans clé API personnelle · Généré le ${nowStr}</p>
  <div class="hero">
    <div>
      <div class="big">${signatures.length}</div>
      <div style="font-size:14px;font-weight:600;margin-top:6px">signatures uniques vérifiées (@edu.ece.fr)</div>
      <div style="font-size:12px;color:#525d58;margin-top:4px">Registre append-only chaîné SHA-256 · Révocable · Conforme RGPD</div>
    </div>
    <div class="qr">
      <img src="${qrDataUrl}" alt="QR Code vérification" />
      <div style="font-size:10.5px;color:#525d58">Scanner pour vérifier</div>
    </div>
  </div>
  <h2 style="font-size:15px;margin:0 0 8px">Empreinte cryptographique du registre (Head SHA-256)</h2>
  <div class="hash">${headHash}</div>
  <p style="font-size:12px;color:#525d58;margin-top:8px">Page publique de vérification en direct : ${verificationUrl}</p>
  <h2 style="font-size:15px;margin:22px 0 8px">Répartition par promotion</h2>
  <table><thead><tr><th>Promotion / Niveau</th><th style="text-align:right">Signataires</th></tr></thead><tbody>${breakdownRows}</tbody></table>
  <h2 style="font-size:15px;margin:22px 0 8px">Extrait des derniers reçus vérifiables</h2>
  <table><thead><tr><th>Reçu</th><th>Signataire</th><th>Promo</th><th>Empreinte</th></tr></thead><tbody>${recentRows}</tbody></table>
</body>
</html>`;
}
