import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, X } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { loadFileBlob } from '@/adapters/db';
import { renderPdfPageToCanvas } from '@/lib/pdfEngine';
import { MathText } from './MathText';

export function PdfReaderModal() {
  const active = useAppStore((s) => s.activePdfModal);
  const close = useAppStore((s) => s.closePdfReader);
  const files = useAppStore((s) => s.files);
  const subjects = useAppStore((s) => s.subjects);
  const updateFileLastPage = useAppStore((s) => s.updateFileLastPage);

  const [page, setPage] = useState(1);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const file = active ? files.find((f) => f.id === active.fileId) ?? null : null;

  useEffect(() => {
    if (!active) return;
    setPage(Math.max(1, active.page));
    setRenderError(null);
    let cancelled = false;
    void loadFileBlob(active.fileId).then((rec) => {
      if (!cancelled) setBlob(rec?.blob ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, [active]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, close]);

  useEffect(() => {
    if (!file || !blob || file.ext !== 'PDF' || !canvasRef.current) return;
    let cancelled = false;
    setRenderError(null);
    void renderPdfPageToCanvas(blob, page, canvasRef.current, 1.35)
      .then(() => {
        if (!cancelled) updateFileLastPage(file.id, page);
      })
      .catch(() => {
        if (!cancelled) setRenderError('Rendu canvas indisponible — affichage de l’extrait texte.');
      });
    return () => {
      cancelled = true;
    };
  }, [file, blob, page, updateFileLastPage]);

  if (!active || !file) return null;

  const subj = subjects.find((s) => s.id === file.subjectId);
  const pageObj = file.contentPages.find((p) => p.page === page) ?? file.contentPages[0];
  const isBinaryPdf = Boolean(blob && file.ext === 'PDF' && !renderError);

  const downloadBlob = () => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.title;
    a.click();
    URL.revokeObjectURL(url);
  };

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
      <div className="dialog-box" style={{ maxWidth: 820 }}>
        <div className="panel-head">
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {file.title}
            </div>
            <div className="dim mono" style={{ fontSize: 11.5 }}>
              {subj?.name ?? 'Cours'} · {file.offline ? 'Cache local IndexedDB' : 'En ligne'} · p. {page}/{file.pages}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            {file.pages > 1 && (
              <>
                <button
                  type="button"
                  className="btn-circle sm bordered"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="Page précédente"
                >
                  <ChevronLeft className="ic-sm" />
                </button>
                <button
                  type="button"
                  className="btn-circle sm bordered"
                  disabled={page >= file.pages}
                  onClick={() => setPage((p) => Math.min(file.pages, p + 1))}
                  aria-label="Page suivante"
                >
                  <ChevronRight className="ic-sm" />
                </button>
              </>
            )}
            {blob && (
              <button type="button" className="btn btn-sm" onClick={downloadBlob}>
                <Download className="ic-sm" /> Télécharger
              </button>
            )}
            <button type="button" className="btn-circle sm" onClick={close} aria-label="Fermer le lecteur">
              <X className="ic-sm" />
            </button>
          </div>
        </div>

        <div className="dialog-body" style={{ background: 'var(--sidebar)', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          {isBinaryPdf ? (
            <div style={{ overflow: 'auto', maxWidth: '100%', borderRadius: 12, background: '#ffffff', boxShadow: 'var(--pop-shadow)' }}>
              <canvas ref={canvasRef} style={{ display: 'block', maxWidth: '100%', height: 'auto' }} />
            </div>
          ) : pageObj ? (
            <article className="pdf-doc" style={{ width: '100%' }}>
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
            <div className="panel panel-pad" style={{ textAlign: 'center', maxWidth: 460 }}>
              <p className="muted" style={{ margin: '0 0 12px' }}>
                Format <span className="mono">{file.ext}</span> stocké localement. Télécharge-le pour l’ouvrir dans son application native.
              </p>
              {blob && (
                <button type="button" className="btn btn-brand btn-sm" onClick={downloadBlob}>
                  <Download className="ic-sm" /> Télécharger {file.title}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
