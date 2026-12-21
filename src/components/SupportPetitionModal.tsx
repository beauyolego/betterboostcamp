import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Download, ExternalLink, FileJson, HeartHandshake, ShieldCheck, X } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import {
  buildPrintableSupportHtml,
  buildSupportBreakdown,
  buildSupportExportJson,
  GENESIS_HASH,
} from '@/lib/petition';

interface SupportPetitionModalProps {
  onNavigateSupportPage: () => void;
}

export function SupportPetitionModal({ onNavigateSupportPage }: SupportPetitionModalProps) {
  const open = useAppStore((s) => s.supportModalOpen);
  const setOpen = useAppStore((s) => s.setSupportModalOpen);
  const profile = useAppStore((s) => s.profile);
  const signatures = useAppStore((s) => s.supportSignatures);
  const myReceipt = useAppStore((s) => s.mySignatureReceipt);
  const signSupportPetition = useAppStore((s) => s.signSupportPetition);
  const revokeSupportSignature = useAppStore((s) => s.revokeSupportSignature);
  const showToast = useAppStore((s) => s.showToast);

  const [anonymous, setAnonymous] = useState(false);
  const [qrUrl, setQrUrl] = useState<string>('');

  const verificationUrl = useMemo(() => {
    if (typeof window === 'undefined') return 'https://betterboostcamp.github.io/#/soutien';
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}#/soutien`;
  }, []);

  const headHash =
    signatures.length > 0 ? signatures[signatures.length - 1].chainHash : GENESIS_HASH;
  const breakdown = useMemo(() => buildSupportBreakdown(signatures), [signatures]);

  useEffect(() => {
    if (!open) return;
    void QRCode.toDataURL(verificationUrl, {
      width: 144,
      margin: 1,
      color: { dark: '#111614', light: '#ffffff' },
    }).then(setQrUrl);
  }, [open, verificationUrl]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  if (!open) return null;

  const downloadPrintable = () => {
    const html = buildPrintableSupportHtml({
      signatures,
      qrDataUrl: qrUrl,
      verificationUrl,
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `betterboostcamp-soutien-ece-${signatures.length}.html`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Page de soutien téléchargée (prête à enregistrer en PDF)');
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
    showToast('Registre SHA-256 exporté (.json)');
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="support-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div className="dialog-box" style={{ maxWidth: 620 }}>
        <div className="cmd-input-wrap" style={{ justifyContent: 'space-between', height: 54 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <HeartHandshake className="ic" style={{ color: 'var(--err)' }} />
            <span id="support-modal-title" style={{ fontSize: 15, fontWeight: 600 }}>
              La clé API, c’est contraignant ? Soutiens le projet
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <kbd>Échap</kbd>
            <button className="btn-circle sm" onClick={() => setOpen(false)} aria-label="Fermer">
              <X className="ic-sm" />
            </button>
          </div>
        </div>

        <div className="dialog-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.65, color: 'var(--text-2)' }}>
            BetterBoostcamp est un outil étudiant développé <strong style={{ color: 'var(--text)' }}>sans aucun budget (0 €)</strong>.
            C’est uniquement pour cette raison que chaque étudiant doit aujourd’hui copier sa propre clé API gratuite.
            Pour proposer une <strong style={{ color: 'var(--text)' }}>IA intégrée sans rien configurer</strong> (financement école, BDE ou partenaires),
            il nous faut prouver concrètement que les étudiants de l’ECE utilisent et soutiennent le projet.
          </p>

          {/* Live verified counter + QR preview */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 16,
              padding: '16px 18px',
              borderRadius: 14,
              background: 'var(--recessed)',
              boxShadow: 'inset 0 0 0 1px var(--line)',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1, minWidth: 0 }}>
              <span className="sec-over is-brand">Signatures vérifiées (@edu.ece.fr)</span>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                <span className="mono" style={{ fontSize: 32, fontWeight: 600, color: 'var(--brand)', lineHeight: 1.1 }}>
                  {signatures.length}
                </span>
                <span className="muted" style={{ fontSize: 12.5 }}>
                  étudiant(s)
                  {Object.keys(breakdown).length > 0
                    ? ` · ${Object.entries(breakdown).map(([k, v]) => `${k} (${v})`).join(' · ')}`
                    : ''}
                </span>
              </div>
              <div className="mono dim" style={{ fontSize: 11, marginTop: 4 }}>
                Chaîne SHA-256 : {headHash.slice(0, 22)}…
              </div>
            </div>
            {qrUrl && (
              <div style={{ textAlign: 'center', background: '#ffffff', padding: 6, borderRadius: 10 }}>
                <img src={qrUrl} alt="QR de vérification publique" style={{ width: 68, height: 68, display: 'block' }} />
              </div>
            )}
          </div>

          {/* Anti-tamper explanation */}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 12.5, color: 'var(--text-2)', lineHeight: 1.55 }}>
            <ShieldCheck className="ic" style={{ color: 'var(--brand)', marginTop: 2 }} />
            <div>
              <strong style={{ color: 'var(--text)' }}>Preuve anti-falsification :</strong> une seule signature par adresse{' '}
              <span className="mono">@edu.ece.fr</span> vérifiée, registre append-only chaîné en <span className="mono">SHA-256</span>,
              code de reçu personnel vérifiable sur la page publique et QR code inclus dans le justificatif téléchargé.
            </div>
          </div>

          {/* Sign or Receipt box */}
          {!myReceipt ? (
            <div
              style={{
                padding: '14px 16px',
                borderRadius: 14,
                background: 'var(--recessed)',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ fontSize: 13 }}>
                  Signer en tant que <strong>{profile.firstName} {profile.lastName}</strong>{' '}
                  <span className="mono dim">({profile.email})</span>
                </div>
                <button
                  type="button"
                  onClick={() => setAnonymous((v) => !v)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--text-2)' }}
                >
                  <span className={`chk ${anonymous ? 'checked' : ''}`}>
                    {anonymous && <Check size={10} strokeWidth={3} />}
                  </span>
                  Masquer mon nom sur l’export (anonyme vérifié)
                </button>
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-support-red"
                  onClick={() => void signSupportPetition(anonymous)}
                >
                  Signer la feuille de soutien (1 clic)
                </button>
              </div>
            </div>
          ) : (
            <div
              style={{
                padding: '14px 16px',
                borderRadius: 14,
                background: 'var(--brand-soft)',
                boxShadow: 'inset 0 0 0 1px var(--brand-ring)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--brand)' }}>
                  Merci ! Ta signature est enregistrée et vérifiable.
                </div>
                <div className="mono" style={{ fontSize: 12, marginTop: 3, color: 'var(--text-2)' }}>
                  Ton reçu personnel : <strong>{myReceipt}</strong>
                </div>
              </div>
              <button type="button" className="btn btn-sm btn-danger" onClick={revokeSupportSignature}>
                Révoquer (RGPD)
              </button>
            </div>
          )}
        </div>

        <div className="dialog-foot" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setOpen(false);
              onNavigateSupportPage();
            }}
          >
            Page publique de preuve <ExternalLink className="ic-sm" />
          </button>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-sm" onClick={downloadJson}>
              <FileJson className="ic-sm" /> Registre SHA-256 (.json)
            </button>
            <button type="button" className="btn btn-brand btn-sm" onClick={downloadPrintable}>
              <Download className="ic-sm" /> Télécharger la page (PDF)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
