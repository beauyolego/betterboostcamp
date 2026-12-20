import { useEffect } from 'react';
import { X } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { MathText } from './MathText';

export function PdfReaderModal() {
  const active = useAppStore((s) => s.activePdfModal);
  const close = useAppStore((s) => s.closePdfReader);
  const files = useAppStore((s) => s.files);
  const subjects = useAppStore((s) => s.subjects);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, close]);

  if (!active) return null;
  const file = files.find((f) => f.id === active.fileId);
  if (!file) return null;
  const subj = subjects.find((s) => s.id === file.subjectId);
  const pageObj = file.contentPages.find((p) => p.page === active.page) ?? file.contentPages[0];

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={file.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="dialog-box" style={{ maxWidth: 740 }}>
        <div className="panel-head">
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {file.title}
            </div>
            <div className="dim mono" style={{ fontSize: 11.5 }}>
              {subj?.name} · {file.offline ? 'Cache hors ligne' : 'En ligne'} · p. {pageObj?.page ?? active.page}/{file.pages}
            </div>
          </div>
          <button className="btn-circle sm" onClick={close} aria-label="Fermer le lecteur">
            <X className="ic-sm" />
          </button>
        </div>
        <div className="dialog-body" style={{ background: 'var(--sidebar)' }}>
          {pageObj ? (
            <article className="pdf-doc">
              <h4>{pageObj.heading}</h4>
              {pageObj.paragraphs.map((para, idx) => {
                const isHighlight = pageObj.highlight && para.includes(pageObj.highlight);
                return (
                  <p key={idx}>
                    {isHighlight ? (
                      <mark>
                        <MathText text={para} />
                      </mark>
                    ) : (
                      <MathText text={para} />
                    )}
                  </p>
                );
              })}
              <div className="pdf-doc-foot">
                <span>{file.title}</span>
                <span>Page {pageObj.page} / {file.pages}</span>
              </div>
            </article>
          ) : (
            <p className="muted">Aperçu local non extrait pour ce support.</p>
          )}
        </div>
      </div>
    </div>
  );
}
