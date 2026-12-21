import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  Flag,
  Layers,
  PanelRightClose,
  PanelRightOpen,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { MathText } from '@/components/MathText';
import { buildStrict15Prompt, isEligibleForTdShare, parseBbqcmText } from '@/lib/schemas';
import { computeFsrsPlans } from '@/lib/fsrs';
import { generateStrict15Qcm, hasConfiguredApiKey, runAiMicroPrompt } from '@/lib/aiClient';
import type { QcmPack } from '@/lib/types';

interface QcmViewProps {
  isMobileMode?: boolean;
}

export function QcmView({ isMobileMode = false }: QcmViewProps) {
  const packs = useAppStore((s) => s.packs);
  const subjects = useAppStore((s) => s.subjects);
  const files = useAppStore((s) => s.files);
  const exams = useAppStore((s) => s.exams);
  const activeQcm = useAppStore((s) => s.activeQcm);
  const apiSettings = useAppStore((s) => s.apiSettings);
  const flags = useAppStore((s) => s.flags);

  const startQcmSession = useAppStore((s) => s.startQcmSession);
  const exitQcmSession = useAppStore((s) => s.exitQcmSession);
  const answerQcm = useAppStore((s) => s.answerQcm);
  const nextQcmQuestion = useAppStore((s) => s.nextQcmQuestion);
  const prevQcmQuestion = useAppStore((s) => s.prevQcmQuestion);
  const toggleQcmPdf = useAppStore((s) => s.toggleQcmPdf);
  const pulseQcmCitation = useAppStore((s) => s.pulseQcmCitation);
  const setQcmMicroPrompt = useAppStore((s) => s.setQcmMicroPrompt);
  const cacheQuestionMicroPrompt = useAppStore((s) => s.cacheQuestionMicroPrompt);
  const toggleQuestionReview = useAppStore((s) => s.toggleQuestionReview);
  const reportQcmQuestion = useAppStore((s) => s.reportQcmQuestion);
  const addQcmPack = useAppStore((s) => s.addQcmPack);
  const deleteQcmPack = useAppStore((s) => s.deleteQcmPack);
  const mergePacks = useAppStore((s) => s.mergePacks);
  const sharePackToTd = useAppStore((s) => s.sharePackToTd);
  const openPdfReader = useAppStore((s) => s.openPdfReader);
  const setView = useAppStore((s) => s.setView);
  const showToast = useAppStore((s) => s.showToast);

  const [tab, setTab] = useState<'packs' | 'generate' | 'import'>('packs');
  const effectiveTab = isMobileMode ? 'packs' : tab;
  const [filterSubj, setFilterSubj] = useState<string>('all');
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeIds, setMergeIds] = useState<string[]>([]);
  const [mergeTitle, setMergeTitle] = useState('');

  // Generator state (real 8 + 7 = 15 API call)
  const [genFileId, setGenFileId] = useState(files[0]?.id ?? '');
  const [genProfile, setGenProfile] = useState<'sciences' | 'code' | 'theory'>('sciences');
  const [genProgress, setGenProgress] = useState<null | string>(null);
  const [genError, setGenError] = useState<string | null>(null);
  const [microLoading, setMicroLoading] = useState<string | null>(null);

  // Importer state
  const [impSubjId, setImpSubjId] = useState(subjects[0]?.id ?? 'general');
  const [impText, setImpText] = useState('');
  const [impError, setImpError] = useState<string | null>(null);

  // Flashcards flip state
  const [cardFlipped, setCardFlipped] = useState(false);

  const fsrsPlans = useMemo(() => computeFsrsPlans(exams, packs), [exams, packs]);
  const totalQuestions = useMemo(() => packs.reduce((acc, p) => acc + p.questions.length, 0), [packs]);
  const flaggedCount = useMemo(
    () => packs.reduce((acc, p) => acc + p.questions.filter((q) => q.flaggedForReview).length, 0),
    [packs]
  );

  const activePack = activeQcm ? packs.find((p) => p.id === activeQcm.packId) : null;
  const activeQuestion = activePack && activeQcm ? activePack.questions[activeQcm.index] : null;

  // Keyboard shortcuts inside active QCM session (1-4, Enter, C)
  useEffect(() => {
    if (!activeQcm || !activePack || !activeQuestion || activeQcm.completed) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (['1', '2', '3', '4'].includes(e.key) && activeQcm.mode !== 'flashcards') {
        answerQcm(activeQuestion.id, Number(e.key) - 1);
      } else if (e.key === 'Enter') {
        if (activeQcm.mode === 'flashcards') {
          if (!cardFlipped) setCardFlipped(true);
          else {
            setCardFlipped(false);
            nextQcmQuestion();
          }
        } else if (activeQcm.answers[activeQuestion.id] !== undefined) {
          nextQcmQuestion();
        }
      } else if (e.key.toLowerCase() === 'c') {
        toggleQcmPdf();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeQcm, activePack, activeQuestion, cardFlipped, answerQcm, nextQcmQuestion, toggleQcmPdf]);

  // =========================================================================
  // ACTIVE QCM SESSION (Edge-to-Edge Split Canvas — 1px vertical hairline)
  // =========================================================================
  if (activeQcm && activePack) {
    const subj = subjects.find((s) => s.id === activePack.subjectId);
    const pdfFile = files.find((f) => f.id === activeQcm.activePdfFileId) ?? files[0];
    const pdfPage =
      pdfFile?.contentPages.find((p) => p.page === activeQcm.activePdfPage) ?? pdfFile?.contentPages[0];

    if (activeQcm.completed) {
      let ok = 0;
      for (const q of activePack.questions) {
        if (activeQcm.answers[q.id] === q.answer) ok += 1;
      }
      const note20 = ((ok / activePack.questions.length) * 20).toFixed(2).replace('.', ',');

      return (
        <div className="page-wrap" style={{ maxWidth: 740 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={exitQcmSession} style={{ marginBottom: 18 }}>
            <ArrowLeft className="ic-sm" /> Retour aux packs
          </button>
          <div className="panel">
            <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <span className="sec-over is-brand">Bilan de session</span>
              <h1 className="page-h1">{activePack.title}</h1>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 16 }}>
                <span className="mono" style={{ fontSize: 40, fontWeight: 600, color: 'var(--brand)' }}>
                  {ok} / {activePack.questions.length}
                </span>
                <span className="mono muted" style={{ fontSize: 18 }}>soit {note20}/20</span>
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-brand"
                  onClick={() => startQcmSession(activePack.id, activeQcm.mode)}
                >
                  Recommencer
                </button>
                <button type="button" className="btn" onClick={exitQcmSession}>
                  Retour aux packs
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (!activeQuestion) return null;
    const picked = activeQcm.answers[activeQuestion.id];
    const answered = picked !== undefined;
    const isCorrect = answered && picked === activeQuestion.answer;
    const activeMicro = activeQcm.activeMicroPrompt[activeQuestion.id] ?? null;

    return (
      <div className={`canvas-session ${activeQcm.showPdf && !isMobileMode ? 'with-pdf' : ''}`}>
        <div className="canvas-left">
          <div className="canvas-bar">
            <div className="canvas-bar-left">
              <button type="button" className="btn btn-ghost btn-sm" onClick={exitQcmSession}>
                <ArrowLeft className="ic-sm" /> Quitter
              </button>
              <span className="canvas-title">{activePack.title}</span>
            </div>
            <div className="canvas-bar-right">
              <button
                type="button"
                className="btn-circle sm"
                onClick={toggleQcmPdf}
                title={activeQcm.showPdf ? 'Masquer le cours (C)' : 'Afficher le cours (C)'}
                aria-label="Afficher ou masquer le cours PDF"
              >
                {activeQcm.showPdf ? <PanelRightClose className="ic-sm" /> : <PanelRightOpen className="ic-sm" />}
              </button>
            </div>
          </div>

          <div className="canvas-center">
            {/* Segmented progress bar */}
            <div className="seg-progress" aria-label="Progression">
              {activePack.questions.slice(0, 20).map((q, idx) => {
                const ans = activeQcm.answers[q.id];
                let cls = '';
                if (idx === activeQcm.index) cls = 'current';
                else if (ans !== undefined) {
                  cls = activeQcm.mode === 'exam' ? 'picked' : ans === q.answer ? 'ok' : 'err';
                }
                return <div key={q.id} className={`seg-step ${cls}`} />;
              })}
            </div>

            <div className="q-meta">
              <span className="sdot" style={{ ['--dot' as string]: subj?.dot }} />
              <span>{subj?.name}</span>
              <span>·</span>
              <span className="mono">
                {activeQcm.index + 1} / {activePack.questions.length}
              </span>
              {activeQcm.mode === 'exam' && <span className="role-pill">Examen /20</span>}
            </div>

            {activeQcm.mode === 'flashcards' ? (
              <div className="flashcard" onClick={() => setCardFlipped((v) => !v)}>
                <div className="sec-over" style={{ marginBottom: 12 }}>
                  {cardFlipped ? 'Réponse & explication' : 'Recto — cliquer ou Entrée pour retourner'}
                </div>
                <div style={{ fontSize: 19, fontWeight: 600, lineHeight: 1.45 }}>
                  <MathText
                    text={
                      cardFlipped
                        ? activeQuestion.choices[activeQuestion.answer]
                        : activeQuestion.q
                    }
                  />
                </div>
                {cardFlipped && (
                  <p className="verdict-exp" style={{ marginTop: 14 }}>
                    <MathText text={activeQuestion.explanation} />
                  </p>
                )}
              </div>
            ) : (
              <>
                <h2 className="q-prompt">
                  <MathText text={activeQuestion.q} />
                </h2>

                <div className="choices">
                  {activeQuestion.choices.map((choice, idx) => {
                    let cls = '';
                    let state: 'ok' | 'err' | null = null;
                    if (answered) {
                      if (activeQcm.mode === 'exam') {
                        cls = picked === idx ? 'selected' : 'muted-choice';
                      } else if (idx === activeQuestion.answer) {
                        cls = 'correct';
                        state = 'ok';
                      } else if (picked === idx) {
                        cls = 'wrong';
                        state = 'err';
                      } else {
                        cls = 'muted-choice';
                      }
                    }
                    return (
                      <button
                        key={idx}
                        type="button"
                        className={`choice-card ${cls}`}
                        disabled={answered && activeQcm.mode === 'train'}
                        onClick={() => answerQcm(activeQuestion.id, idx)}
                      >
                        <span className="choice-key">{idx + 1}</span>
                        <span className="choice-text">
                          <MathText text={choice} />
                        </span>
                        {state === 'ok' && (
                          <span className="choice-state ok" aria-label="Bonne réponse">
                            <Check size={12} strokeWidth={3} />
                          </span>
                        )}
                        {state === 'err' && (
                          <span className="choice-state err" aria-label="Mauvaise réponse">
                            <X size={12} strokeWidth={3} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {/* Progressive disclosure: reveal grounding & AI micro-prompts ONLY after answer */}
            {((answered && activeQcm.mode === 'train') || (activeQcm.mode === 'flashcards' && cardFlipped)) && (
              <div className="q-reveal">
                <div className="verdict-top">
                  <div
                    className="verdict-head"
                    style={{ color: activeQcm.mode === 'flashcards' || isCorrect ? 'var(--brand)' : 'var(--err)' }}
                  >
                    {activeQcm.mode === 'flashcards'
                      ? 'Point clé vérifié'
                      : isCorrect
                        ? 'Bonne réponse'
                        : 'À retravailler'}
                  </div>
                  <button
                    type="button"
                    className="cite-chip"
                    onClick={() =>
                      pulseQcmCitation(activeQuestion.fileId ?? activePack.fileId ?? 'f1', activeQuestion.page)
                    }
                  >
                    Cours · p. {activeQuestion.page} ↗
                  </button>
                </div>

                {activeQcm.mode !== 'flashcards' && (
                  <p className="verdict-exp">
                    <MathText text={activeQuestion.explanation} />
                  </p>
                )}

                <div className="ai-prompts">
                  {(
                    [
                      ['example', 'Exemple concret'],
                      ['whyWrong', 'Pourquoi les autres sont faux ?'],
                      ['similar', 'Question similaire'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      className={`ai-chip ${activeMicro === key ? 'active' : ''}`}
                      onClick={() => {
                        setQcmMicroPrompt(activeQuestion.id, key);
                        if (!activeQuestion.microPrompts?.[key] && hasConfiguredApiKey(apiSettings)) {
                          setMicroLoading(key);
                          const ctx = pdfPage ? `${pdfPage.heading}\n${pdfPage.paragraphs.join('\n')}` : activeQuestion.highlight;
                          void runAiMicroPrompt({
                            question: activeQuestion,
                            kind: key,
                            contextText: ctx,
                            settings: apiSettings,
                          })
                            .then((reply) => {
                              cacheQuestionMicroPrompt(activePack.id, activeQuestion.id, key, reply);
                            })
                            .catch((e) => {
                              showToast(e instanceof Error ? e.message : 'Micro-prompt indisponible');
                            })
                            .finally(() => setMicroLoading(null));
                        }
                      }}
                    >
                      {microLoading === key ? 'Génération…' : label}
                    </button>
                  ))}

                  <button
                    type="button"
                    className={`ai-chip ${activeQuestion.flaggedForReview ? 'active' : ''}`}
                    onClick={() => toggleQuestionReview(activePack.id, activeQuestion.id)}
                  >
                    <Bookmark size={12} style={{ display: 'inline', marginRight: 5 }} />
                    {activeQuestion.flaggedForReview ? 'Dans À revoir' : 'À revoir'}
                  </button>

                  <button
                    type="button"
                    className="ai-chip"
                    onClick={() => reportQcmQuestion(activePack.id, activeQuestion.id)}
                  >
                    <Flag size={12} style={{ display: 'inline', marginRight: 5 }} />
                    {activeQuestion.reported ? 'Signalée' : 'Signaler'}
                  </button>
                </div>

                {activeMicro && (
                  <div className="ai-reply">
                    <MathText
                      text={
                        microLoading === activeMicro
                          ? 'Génération du micro-prompt en cours via ton fournisseur IA…'
                          : activeQuestion.microPrompts?.[activeMicro] ||
                            'Configure une clé API gratuite dans Paramètres sur PC pour générer cet approfondissement à la demande.'
                      }
                    />
                  </div>
                )}
              </div>
            )}

            <div className="q-actions" style={{ marginTop: 22 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {activeQcm.index > 0 && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setCardFlipped(false);
                      prevQcmQuestion();
                    }}
                  >
                    ← Précédente
                  </button>
                )}
                <span className="dim" style={{ fontSize: 11.5 }}>
                  Clavier : <kbd>1–4</kbd> <kbd>Entrée</kbd> <kbd>C</kbd>
                </span>
              </div>

              {(answered || activeQcm.mode === 'flashcards') && (
                <button
                  type="button"
                  className="btn btn-brand"
                  onClick={() => {
                    setCardFlipped(false);
                    nextQcmQuestion();
                  }}
                >
                  {activeQcm.index + 1 >= activePack.questions.length ? 'Voir le bilan' : 'Suivante →'}
                </button>
              )}
            </div>
          </div>
        </div>

        {activeQcm.showPdf && pdfFile && !isMobileMode && (
          <aside className="canvas-pdf" aria-label="Cours PDF source">
            <div className="pdf-top-bar">
              <span style={{ fontSize: 13, fontWeight: 500, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {pdfFile.title}
              </span>
              <button type="button" className="btn-circle sm" onClick={toggleQcmPdf} aria-label="Fermer le PDF">
                <X className="ic-sm" />
              </button>
            </div>
            <div className="pdf-meta-line">
              <span>{subj?.name}</span>
              <span className="mono">Hors ligne · p. {pdfPage?.page ?? activeQcm.activePdfPage} / {pdfFile.pages}</span>
            </div>
            <div className="pdf-scroll">
              {pdfPage && (
                <article className="pdf-doc">
                  <h4>{pdfPage.heading}</h4>
                  {pdfPage.paragraphs.map((para, idx) => {
                    const isCite =
                      activeQuestion.highlight &&
                      (para.includes(activeQuestion.highlight) || activeQuestion.highlight.includes(para.slice(0, 35)));
                    return (
                      <p key={idx}>
                        {isCite ? (
                          <mark key={activeQcm.pulseStamp} className={activeQcm.pulseStamp ? 'pulsing' : ''}>
                            <MathText text={para} />
                          </mark>
                        ) : (
                          <MathText text={para} />
                        )}
                      </p>
                    );
                  })}
                  <div className="pdf-doc-foot">
                    <span>{pdfFile.title}</span>
                    <span>Page {pdfPage.page} / {pdfFile.pages}</span>
                  </div>
                </article>
              )}
            </div>
          </aside>
        )}

        {/* Mobile QCM PDF Bottom Sheet (ChatGPT / mobile-first) */}
        {activeQcm.showPdf && pdfFile && isMobileMode && pdfPage && (
          <div
            className="mob-sheet-backdrop"
            onClick={(e) => {
              if (e.target === e.currentTarget) toggleQcmPdf();
            }}
          >
            <div className="mob-sheet">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <span className="mono" style={{ fontSize: 12, color: 'var(--brand)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {pdfFile.title} · p. {pdfPage.page}
                </span>
                <button type="button" className="btn-circle sm" onClick={toggleQcmPdf} aria-label="Fermer le PDF">
                  <X className="ic-sm" />
                </button>
              </div>
              <div style={{ fontWeight: 600, fontSize: 14.5, marginBottom: 8 }}>{pdfPage.heading}</div>
              <div style={{ fontSize: 13.5, lineHeight: 1.65, color: 'var(--text-2)' }}>
                {pdfPage.paragraphs.map((para, idx) => {
                  const isCite =
                    activeQuestion.highlight &&
                    (para.includes(activeQuestion.highlight) || activeQuestion.highlight.includes(para.slice(0, 35)));
                  return (
                    <p key={idx} style={{ margin: '0 0 10px' }}>
                      {isCite ? (
                        <mark key={activeQcm.pulseStamp} style={{ background: 'var(--brand-soft)', color: 'var(--text)', padding: '2px 5px', borderRadius: 5 }}>
                          <MathText text={para} />
                        </mark>
                      ) : (
                        <MathText text={para} />
                      )}
                    </p>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // QCM LIBRARY, GENERATOR (8+7=15) & IMPORTER (.bbqcm + 1-click Chatbot Bridge)
  // =========================================================================
  const filteredPacks = filterSubj === 'all' ? packs : packs.filter((p) => p.subjectId === filterSubj);
  const impSubjName = subjects.find((s) => s.id === impSubjId)?.name ?? 'Matière ECE';
  const strictPrompt = buildStrict15Prompt(impSubjName, genProfile);
  const pdfFiles = useMemo(() => files.filter((f) => f.contentPages.length > 0), [files]);
  const selectedGenFile = pdfFiles.find((f) => f.id === genFileId) ?? pdfFiles[0] ?? null;
  const apiReady = hasConfiguredApiKey(apiSettings);

  const runRealGenerate15 = async () => {
    if (!selectedGenFile) {
      setGenError('Importe d’abord un support PDF lisible dans l’onglet Cours.');
      return;
    }
    if (!apiReady) {
      setGenError('Aucune clé API configurée. Ajoute une clé gratuite (Gemini, Groq ou GitHub Models) dans Paramètres.');
      return;
    }
    setGenError(null);
    setGenProgress('Préparation de l’extraction [PAGE N]…');
    try {
      const subjName = subjects.find((s) => s.id === selectedGenFile.subjectId)?.name ?? 'Cours ECE';
      const result = await generateStrict15Qcm({
        file: selectedGenFile,
        subjectName: subjName,
        profile: genProfile,
        settings: apiSettings,
        onProgress: setGenProgress,
      });
      addQcmPack(result.pack);
      showToast(
        `${result.pack.questions.length} QCM générés · ${result.verifiedCount} citations vérifiées${result.failedOver ? ' (bascule clé secours)' : ''}`
      );
      setGenProgress(null);
      setTab('packs');
    } catch (e) {
      setGenProgress(null);
      setGenError(e instanceof Error ? e.message : 'Erreur lors de la génération API.');
    }
  };

  const handleImportParse = () => {
    const res = parseBbqcmText(impText);
    if (!res.ok) {
      setImpError(res.error);
      return;
    }
    setImpError(null);
    const created: QcmPack = {
      id: `p-imp-${Date.now()}`,
      title: res.pack.title,
      subjectId: impSubjId,
      source: 'imported',
      mastery: 0,
      fileId: files.find((f) => f.subjectId === impSubjId)?.id,
      questions: res.pack.questions.map((q, idx) => ({
        id: q.id ?? `iq-${Date.now()}-${idx}`,
        q: q.q,
        choices: q.choices,
        answer: q.answer,
        explanation: q.explanation,
        page: q.page,
        highlight: q.highlight,
      })),
    };
    addQcmPack(created);
    setImpText('');
    setTab('packs');
  };

  const openChatbotBridge = (url: string, name: string) => {
    void navigator.clipboard?.writeText(strictPrompt);
    showToast(`Prompt strict 15 QCM copié — colle-le dans ${name}`);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="page-wrap">
      <header className="page-head">
        <div className="page-head-left">
          <h1 className="page-h1">QCM</h1>
          {isMobileMode ? (
            <span className="muted" style={{ fontSize: 12.5 }}>
              Révise tes packs déjà importés ou générés sur PC
            </span>
          ) : (
            <div className="seg">
              <button type="button" className={effectiveTab === 'packs' ? 'active' : ''} onClick={() => setTab('packs')}>
                Mes packs
              </button>
              <button type="button" className={effectiveTab === 'generate' ? 'active' : ''} onClick={() => setTab('generate')}>
                Créer par API
              </button>
              <button type="button" className={effectiveTab === 'import' ? 'active' : ''} onClick={() => setTab('import')}>
                Importer (.bbqcm)
              </button>
              <button
                type="button"
                className="soon-tab"
                onClick={() => showToast('Bibliothèque de promo : canal officiel réservé aux devs (bientôt)')}
              >
                Bibliothèque promo · Bientôt
              </button>
            </div>
          )}
        </div>

        <div className="page-head-right">
          {!isMobileMode && (
            <button type="button" className="btn" disabled={packs.length < 2} onClick={() => setMergeOpen(true)}>
              <Layers className="ic-sm" /> Fusionner
            </button>
          )}
          {packs.length > 0 && (
            <button
              type="button"
              className="btn"
              onClick={() => startQcmSession(packs[0].id, 'train')}
            >
              Erreurs ({flaggedCount})
            </button>
          )}
          {!isMobileMode && (
            <button type="button" className="btn btn-brand" onClick={() => setTab('generate')}>
              + Lot de 15
            </button>
          )}
        </div>
      </header>

      {/* FSRS Auto Exam Revision Plan Strip */}
      {fsrsPlans.length > 0 && effectiveTab === 'packs' && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: 14,
            marginBottom: 24,
          }}
        >
          {fsrsPlans.map((pl) => {
            const subj = subjects.find((s) => s.id === pl.subjectId);
            return (
              <div
                key={pl.examTitle}
                style={{
                  padding: '13px 16px',
                  borderRadius: 14,
                  background: 'var(--recessed)',
                  boxShadow: 'inset 0 0 0 1px var(--line-soft)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13, fontWeight: 600 }}>
                    <span className="sdot" style={{ ['--dot' as string]: subj?.dot }} />
                    <span>Plan FSRS · {pl.examTitle}</span>
                    <span className="mono" style={{ color: 'var(--brand)', fontSize: 12 }}>J-{pl.daysLeft}</span>
                  </div>
                  <div className="dim" style={{ fontSize: 12, marginTop: 3 }}>
                    Objectif conseillé : <strong style={{ color: 'var(--text)' }}>{pl.dailyTarget} cartes/jour</strong> · Maîtrise {pl.currentMastery} %
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    const p = packs.find((x) => x.subjectId === pl.subjectId) ?? packs[0];
                    startQcmSession(p.id, 'flashcards');
                  }}
                >
                  Réviser
                </button>
              </div>
            );
          })}
        </div>
      )}

      {effectiveTab === 'packs' && (
        <>
          {subjects.length > 0 && (
            <div className="toolbar-grp" style={{ marginBottom: 20 }}>
              <button
                type="button"
                className={`btn btn-sm ${filterSubj === 'all' ? 'btn-brand' : ''}`}
                onClick={() => setFilterSubj('all')}
              >
                Toutes ({packs.length})
              </button>
              {subjects.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`btn btn-sm ${filterSubj === s.id ? 'btn-brand' : ''}`}
                  onClick={() => setFilterSubj(s.id)}
                >
                  {s.name}
                </button>
              ))}
            </div>
          )}

          <div className="sec-head">
            <h2 className="sec-h2">Packs de révision</h2>
            <span className="mono dim" style={{ fontSize: 12 }}>
              {totalQuestions} questions
            </span>
          </div>

          {filteredPacks.length === 0 ? (
            <div className="panel panel-pad" style={{ maxWidth: 640, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontWeight: 600 }}>Aucun pack QCM enregistré</div>
              <p className="muted" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6 }}>
                {isMobileMode
                  ? 'Génère ou importe tes packs .bbqcm depuis ton PC : ils seront immédiatement jouables ici sur téléphone.'
                  : 'Importe un pack JSON (.bbqcm) depuis ChatGPT / Gemini / Claude ou génère un lot de 15 questions directement à partir de tes PDF avec ta clé API.'}
              </p>
              {!isMobileMode && (
                <div className="toolbar-grp">
                  <button type="button" className="btn btn-brand btn-sm" onClick={() => setTab('import')}>
                    Importer (.bbqcm)
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => setTab('generate')}>
                    Créer par API
                  </button>
                </div>
              )}
            </div>
          ) : (
            filteredPacks.map((pack) => {
              const subj = subjects.find((s) => s.id === pack.subjectId);
              const eligible = isEligibleForTdShare(pack.questions.length);
              return (
                <div key={pack.id} className="qcm-pack-row">
                  <div style={{ minWidth: 0 }}>
                    <div className="row-title">{pack.title}</div>
                    <div className="row-sub">
                      <span className="sdot" style={{ ['--dot' as string]: subj?.dot ?? 'var(--brand)' }} />
                      <span>{subj?.name ?? 'Général'}</span>
                      <span>·</span>
                      <span className="mono">{pack.questions.length} q.</span>
                      <span>·</span>
                      <span>
                        {pack.source === 'generated'
                          ? 'Généré'
                          : pack.source === 'merged'
                            ? 'Fusionné'
                            : 'Importé'}
                      </span>
                      {pack.fileId && (
                        <>
                          <span>·</span>
                          <button
                            type="button"
                            className="sec-link"
                            style={{ color: 'var(--brand)' }}
                            onClick={() => openPdfReader(pack.fileId!, 1)}
                          >
                            Ouvrir le PDF
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 5 }}>
                      <span className="dim">Maîtrise</span>
                      <span className="mono">{pack.mastery}%</span>
                    </div>
                    <div className="bar">
                      <i style={{ width: `${pack.mastery}%` }} />
                    </div>
                  </div>

                  <div className="toolbar-grp">
                    <button
                      type="button"
                      className="btn btn-brand btn-sm"
                      onClick={() => startQcmSession(pack.id, 'train')}
                    >
                      Entraînement
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => startQcmSession(pack.id, 'flashcards')}
                    >
                      Flashcards
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => startQcmSession(pack.id, 'exam')}
                    >
                      Examen /20
                    </button>
                    {!isMobileMode && (
                      <>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={!eligible}
                          title={
                            eligible
                              ? 'Partager ce pack complet dans le Canal TD'
                              : 'Palier minimum de 50 questions requis (utiliser Fusionner)'
                          }
                          onClick={() => sharePackToTd(pack.id)}
                        >
                          {pack.sharedToTd ? 'Partagé TD ✓' : eligible ? 'Partager TD' : 'Palier 50+'}
                        </button>
                        <button
                          type="button"
                          className="btn-circle sm"
                          onClick={() => deleteQcmPack(pack.id)}
                          aria-label={`Supprimer ${pack.title}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </>
      )}

      {effectiveTab === 'generate' && (
        <div className="equal-col">
          <div className="panel">
            <div className="panel-head">
              <span style={{ fontWeight: 600 }}>Générer un lot strict de 15 QCM (8 + 7)</span>
              <span className="mono dim" style={{ fontSize: 11.5 }}>Provider : {apiSettings.primaryProvider}</span>
            </div>
            <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="field">
                <label htmlFor="gen-file">Support de cours PDF source</label>
                {pdfFiles.length === 0 ? (
                  <div className="dim" style={{ fontSize: 13 }}>
                    Aucun PDF importé pour l’instant.{' '}
                    <button type="button" className="sec-link" style={{ color: 'var(--brand)' }} onClick={() => setView('courses')}>
                      Importer un PDF dans Cours →
                    </button>
                  </div>
                ) : (
                  <select
                    id="gen-file"
                    className="select"
                    value={selectedGenFile?.id ?? ''}
                    onChange={(e) => setGenFileId(e.target.value)}
                  >
                    {pdfFiles.map((f) => (
                      <option key={f.id} value={f.id}>{f.title} ({f.pages} p.)</option>
                    ))}
                  </select>
                )}
              </div>

              <div className="field">
                <label>Profil pédagogique ECE</label>
                <div className="seg quiet">
                  <button type="button" className={genProfile === 'sciences' ? 'active' : ''} onClick={() => setGenProfile('sciences')}>
                    Sciences & Calcul
                  </button>
                  <button type="button" className={genProfile === 'code' ? 'active' : ''} onClick={() => setGenProfile('code')}>
                    Info & Code
                  </button>
                  <button type="button" className={genProfile === 'theory' ? 'active' : ''} onClick={() => setGenProfile('theory')}>
                    Théorie & Synthèse
                  </button>
                </div>
              </div>

              <div style={{ fontSize: 12.5, color: 'var(--text-2)', padding: '12px 14px', borderRadius: 12, background: 'var(--recessed)' }}>
                <strong>Pipeline anti-troncature :</strong> 2 sous-appels réels chaînés <span className="mono">8 + 7 = 15 QCM</span> +
                vérification locale que chaque citation existe dans la page PDF + bascule auto clé de secours (<span className="mono">HTTP 429</span>) + mode multimodal Gemini ({flags.geminiMultimodal ? 'actif' : 'inactif'}).
              </div>

              {genError && <div className="status-txt is-err"><i />{genError}</div>}

              {genProgress ? (
                <div className="status-txt is-brand"><i />{genProgress}</div>
              ) : (
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-brand"
                    disabled={!selectedGenFile || !apiReady}
                    onClick={() => void runRealGenerate15()}
                  >
                    <Sparkles className="ic-sm" /> Générer 15 QCM (API)
                  </button>
                  <button type="button" className="btn" onClick={() => setView('settings')}>
                    {apiReady ? 'Gérer ma clé API' : 'Configurer ma clé gratuite'}
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="panel">
            <div className="panel-head">
              <span style={{ fontWeight: 600 }}>Garde-fous qualité ECE inclus</span>
            </div>
            <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13, color: 'var(--text-2)' }}>
              <div>• <strong>Zéro hallucination :</strong> chaque question cite le numéro de page et la phrase verbatim vérifiée localement.</div>
              <div>• <strong>Formules KaTeX propres :</strong> intégrales, matrices, circuits et lois physiques rendus hors ligne.</div>
              <div>• <strong>Micro-prompts à la demande :</strong> exemple concret et explication des pièges générés uniquement si tu cliques.</div>
              <div>• <strong>Clé de secours automatique :</strong> bascule silencieuse sur ta clé secondaire en cas de quota temporaire (HTTP 429).</div>
            </div>
          </div>
        </div>
      )}

      {effectiveTab === 'import' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
          <div
            style={{
              padding: '16px 20px',
              borderRadius: 16,
              background: 'var(--recessed)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 14,
              flexWrap: 'wrap',
            }}
          >
            <div>
              <div style={{ fontWeight: 600, fontSize: 14 }}>Pont 1-clic vers ton chatbot (zéro clé API)</div>
              <div className="dim" style={{ fontSize: 12.5 }}>
                Copie automatiquement le prompt de 15 QCM puis importe la réponse JSON dans BetterBoostcamp.
              </div>
            </div>
            <div className="toolbar-grp">
              <button
                type="button"
                className="btn btn-brand btn-sm"
                onClick={() => openChatbotBridge('https://chatgpt.com/', 'ChatGPT')}
              >
                Ouvrir ChatGPT <ExternalLink className="ic-sm" />
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => openChatbotBridge('https://gemini.google.com/', 'Gemini')}
              >
                Gemini <ExternalLink className="ic-sm" />
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => openChatbotBridge('https://claude.ai/', 'Claude')}
              >
                Claude <ExternalLink className="ic-sm" />
              </button>
            </div>
          </div>

          <div className="equal-col">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h2 className="sec-h2">1. Prompt strict (lot de 15 QCM)</h2>
              <div className="field">
                <label htmlFor="imp-subj">Matière cible</label>
                <select id="imp-subj" className="select" value={impSubjId} onChange={(e) => setImpSubjId(e.target.value)}>
                  <option value="general">Général</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <textarea className="textarea mono" rows={10} readOnly value={strictPrompt} style={{ fontSize: 12 }} />
              <div>
                <button
                  type="button"
                  className="btn btn-brand"
                  onClick={() => {
                    void navigator.clipboard?.writeText(strictPrompt);
                    showToast('Prompt strict 15 QCM copié');
                  }}
                >
                  <Copy className="ic-sm" /> Copier le prompt (15 QCM)
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
                <h2 className="sec-h2">2. Coller la réponse ou importer un fichier</h2>
                <button
                  type="button"
                  className="sec-link"
                  onClick={() =>
                    setImpText(
                      JSON.stringify(
                        {
                          format: 'bbqcm',
                          version: 2,
                          title: 'Lot importé — Validation croisée',
                          subject: impSubjName,
                          questions: [
                            {
                              type: 'qcm',
                              q: 'Pourquoi ajuste-t-on la normalisation uniquement sur les plis d’entraînement en k-fold ?',
                              choices: [
                                'Pour éviter la fuite de données (data leakage) du pli de validation',
                                'Pour accélérer l’affichage graphique',
                                'Parce que la moyenne du jeu de test est toujours nulle',
                                'Pour diviser le nombre de plis par deux',
                              ],
                              answer: 0,
                              explanation: 'Utiliser la moyenne/variance du pli de validation biaise artificiellement le score.',
                              page: 3,
                              highlight:
                                'La normalisation des variables doit impérativement être ajustée uniquement sur les plis d’entraînement pour éviter toute fuite de données (data leakage).',
                            },
                          ],
                        },
                        null,
                        2
                      )
                    )
                  }
                >
                  Insérer un exemple
                </button>
              </div>

              <textarea
                className="textarea mono"
                rows={10}
                value={impText}
                onChange={(e) => setImpText(e.target.value)}
                placeholder="Colle toute la réponse de ChatGPT, Claude ou Gemini…"
                style={{ fontSize: 12 }}
              />
              {impError && <div className="status-txt is-err"><i />{impError}</div>}

              <div className="toolbar-grp">
                <button type="button" className="btn btn-brand" onClick={handleImportParse}>
                  Analyser & importer (Zod)
                </button>
                <label className="btn" style={{ cursor: 'pointer' }}>
                  <Upload className="ic-sm" /> Fichier .bbqcm
                  <input
                    type="file"
                    accept=".bbqcm,.json"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      void file.text().then(setImpText);
                    }}
                  />
                </label>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Merge packs modal (50 / 100 / 250 / 1000 TD sharing) */}
      {mergeOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMergeOpen(false);
          }}
        >
          <div className="dialog-box sm">
            <div className="panel-head">
              <span style={{ fontWeight: 600 }}>Fusionner des packs (paliers TD 50 / 100 / 250)</span>
              <button type="button" className="btn-circle sm" onClick={() => setMergeOpen(false)} aria-label="Fermer">
                <X className="ic-sm" />
              </button>
            </div>
            <div className="dialog-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="field">
                <label htmlFor="merge-title">Nom du pack fusionné</label>
                <input
                  id="merge-title"
                  className="input"
                  value={mergeTitle}
                  onChange={(e) => setMergeTitle(e.target.value)}
                  placeholder="Ex. Révisions complètes Partiel S3"
                />
              </div>
              {packs.map((p) => {
                const checked = mergeIds.includes(p.id);
                return (
                  <div
                    key={p.id}
                    className="row clickable"
                    onClick={() =>
                      setMergeIds((prev) =>
                        prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]
                      )
                    }
                  >
                    <span className={`chk ${checked ? 'checked' : ''}`}>
                      {checked && <Check size={10} strokeWidth={3} />}
                    </span>
                    <div className="row-body">
                      <div className="row-title">{p.title}</div>
                      <div className="row-sub mono">{p.questions.length} questions</div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="dialog-foot">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMergeOpen(false)}>
                Annuler
              </button>
              <button
                type="button"
                className="btn btn-brand btn-sm"
                disabled={mergeIds.length < 2}
                onClick={() => {
                  mergePacks(mergeIds, mergeTitle);
                  setMergeIds([]);
                  setMergeTitle('');
                  setMergeOpen(false);
                }}
              >
                Fusionner ({mergeIds.length})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
