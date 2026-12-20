import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { ArrowLeft, CheckCircle2, Download, FileJson, Search, ShieldCheck } from 'lucide-react';
import logoPng from '@/assets/logo-betterboostcamp.png';
import { useAppStore } from '@/store/useAppStore';
import {
  buildPrintableSupportHtml,
  buildSupportBreakdown,
  buildSupportExportJson,
  GENESIS_HASH,
  verifyLedgerIntegrity,
} from '@/lib/petition';

interface SupportPublicPageProps {
  onBack: () => void;
  onOpenApp: () => void;
}

export function SupportPublicPage({ onBack, onOpenApp }: SupportPublicPageProps) {
  const signatures = useAppStore((s) => s.supportSignatures);
  const myReceipt = useAppStore((s) => s.mySignatureReceipt);
  const signSupportPetition = useAppStore((s) => s.signSupportPetition);
  const showToast = useAppStore((s) => s.showToast);

  const [integrity, setIntegrity] = useState<{ valid: boolean; headHash: string }>({
    valid: true,
    headHash: GENESIS_HASH,
  });
  const [qrUrl, setQrUrl] = useState('');
  const [receiptQuery, setReceiptQuery] = useState('');
  const [anonymous, setAnonymous] = useState(false);

  const verificationUrl = useMemo(() => {
    if (typeof window === 'undefined') return 'https://betterboostcamp.github.io/#/soutien';
    return `${window.location.origin}${window.location.pathname}#/soutien`;
  }, []);

  const breakdown = useMemo(() => buildSupportBreakdown(signatures), [signatures]);

  useEffect(() => {
    void verifyLedgerIntegrity(signatures).then((res) =>
      setIntegrity({ valid: res.valid, headHash: res.headHash })
    );
    void QRCode.toDataURL(verificationUrl, {
      width: 144,
      margin: 1,
      color: { dark: '#111614', light: '#ffffff' },
    }).then(setQrUrl);
  }, [signatures, verificationUrl]);

  const matchedReceipt = useMemo(() => {
    const clean = receiptQuery.trim().toUpperCase();
    if (!clean) return null;
    return signatures.find((s) => s.receiptCode === clean) ?? 'not-found';
  }, [receiptQuery, signatures]);

  const downloadPrintable = () => {
    const html = buildPrintableSupportHtml({ signatures, qrDataUrl: qrUrl, verificationUrl });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `betterboostcamp-soutien-ece-${signatures.length}.html`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Justificatif téléchargé (enregistrer en PDF)');
  };

  const downloadJson = () => {
    const json = buildSupportExportJson(signatures, verificationUrl);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `betterboostcamp-registre-sha256-${signatures.length}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Registre SHA-256 exporté');
  };

  return (
    <div className="pub-shell">
      <header className="pub-nav">
        <div className="pub-nav-inner">
          <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>
            <ArrowLeft className="ic-sm" /> Retour
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <img src={logoPng} alt="BetterBoostcamp" style={{ width: 24, height: 24, borderRadius: 6 }} />
            <span style={{ fontWeight: 600 }}>Soutien étudiant vérifié</span>
          </div>
          <button type="button" className="btn btn-brand btn-sm" onClick={onOpenApp}>
            Ouvrir l’app
          </button>
        </div>
      </header>

      <main className="pub-wrap" style={{ maxWidth: 920, paddingTop: 40, paddingBottom: 72 }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 20, flexWrap: 'wrap', marginBottom: 28 }}>
          <div>
            <span className={`status-txt ${integrity.valid ? 'is-brand' : 'is-err'}`}>
              <ShieldCheck className="ic-sm" />
              {integrity.valid
                ? 'Chaîne SHA-256 vérifiée · Aucune falsification détectée'
                : 'Alerte : rupture d’intégrité détectée'}
            </span>
            <h1 className="page-h1" style={{ fontSize: 30, marginTop: 8 }}>
              Feuille de soutien — IA intégrée sans clé API
            </h1>
            <p className="muted" style={{ margin: '8px 0 0', maxWidth: 620 }}>
              Registre vérifiable des étudiants ECE soutenant le financement d’une infrastructure IA intégrée dans BetterBoostcamp.
            </p>
          </div>
          <div className="toolbar-grp">
            <button type="button" className="btn btn-sm" onClick={downloadJson}>
              <FileJson className="ic-sm" /> JSON SHA-256
            </button>
            <button type="button" className="btn btn-brand btn-sm" onClick={downloadPrintable}>
              <Download className="ic-sm" /> Télécharger (PDF)
            </button>
          </div>
        </div>

        <div className="equal-col" style={{ gap: 24 }}>
          <div className="col-stack" style={{ gap: 20 }}>
            {/* Counter + QR */}
            <div className="panel panel-pad" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20 }}>
              <div>
                <div className="sec-over is-brand">Total vérifié (@edu.ece.fr)</div>
                <div className="mono" style={{ fontSize: 44, fontWeight: 600, color: 'var(--brand)', lineHeight: 1.1, marginTop: 4 }}>
                  {signatures.length}
                </div>
                <div className="dim" style={{ fontSize: 12.5, marginTop: 6 }}>
                  1 signature unique max par adresse ECE vérifiée
                </div>
              </div>
              {qrUrl && (
                <div style={{ background: '#ffffff', padding: 8, borderRadius: 12, textAlign: 'center' }}>
                  <img src={qrUrl} alt="QR Code vérification" style={{ width: 92, height: 92, display: 'block' }} />
                </div>
              )}
            </div>

            {/* Sign CTA */}
            <div className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h2 className="sec-h2">Ajouter ma signature</h2>
              {!myReceipt ? (
                <>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--text-2)', cursor: 'pointer' }}>
                    <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
                    Signer anonymement (comptabilisé + vérifié, nom masqué sur le PDF)
                  </label>
                  <div>
                    <button type="button" className="btn btn-support-red" onClick={() => void signSupportPetition(anonymous)}>
                      Signer la feuille de soutien
                    </button>
                  </div>
                </>
              ) : (
                <div className="status-txt is-brand">
                  <CheckCircle2 className="ic-sm" /> Signé · Ton reçu vérifiable : <strong className="mono">{myReceipt}</strong>
                </div>
              )}
            </div>

            {/* Breakdown */}
            <div className="panel panel-pad">
              <h2 className="sec-h2" style={{ marginBottom: 12 }}>Répartition par promotion</h2>
              {Object.entries(breakdown)
                .sort((a, b) => b[1] - a[1])
                .map(([promo, count]) => (
                  <div key={promo} className="row lined">
                    <span className="row-body">{promo}</span>
                    <span className="mono" style={{ fontWeight: 600 }}>{count}</span>
                  </div>
                ))}
            </div>
          </div>

          <div className="col-stack" style={{ gap: 20 }}>
            {/* Receipt Verifier */}
            <div className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h2 className="sec-h2">Vérifier un reçu individuel</h2>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                Chaque signataire peut vérifier que sa voix figure bien dans le registre sans exposer son identité.
              </p>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input mono"
                  value={receiptQuery}
                  onChange={(e) => setReceiptQuery(e.target.value)}
                  placeholder="Ex. BB-7F3A-9C12"
                />
                <span className="btn-circle bordered" aria-hidden="true">
                  <Search className="ic-sm" />
                </span>
              </div>
              {matchedReceipt === 'not-found' && (
                <div className="status-txt is-err"><i />Reçu introuvable dans le registre actuel.</div>
              )}
              {matchedReceipt && matchedReceipt !== 'not-found' && (
                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: 12,
                    background: 'var(--brand-soft)',
                    boxShadow: 'inset 0 0 0 1px var(--brand-ring)',
                    fontSize: 12.5,
                  }}
                >
                  <strong style={{ color: 'var(--brand)' }}>Reçu confirmé ✓</strong> — {matchedReceipt.promo} ·{' '}
                  <span className="mono">{matchedReceipt.chainHash.slice(0, 18)}…</span>
                </div>
              )}
            </div>

            {/* Cryptographic Head Hash + Recent Entries */}
            <div className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h2 className="sec-h2">Registre chaîné SHA-256</h2>
              <div
                className="mono"
                style={{
                  fontSize: 11.5,
                  wordBreak: 'break-all',
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: 'var(--recessed)',
                }}
              >
                Head : {integrity.headHash}
              </div>
              {signatures
                .slice(-6)
                .reverse()
                .map((s) => (
                  <div key={s.id} className="row lined">
                    <span className="mono" style={{ fontSize: 12, color: 'var(--brand)', width: 112 }}>{s.receiptCode}</span>
                    <div className="row-body">
                      <div style={{ fontSize: 13, fontWeight: 500 }}>{s.displayLabel}</div>
                      <div className="mono dim" style={{ fontSize: 11 }}>{s.promo} · {s.chainHash.slice(0, 14)}…</div>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
