import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Check,
  Cloud,
  Download,
  ExternalLink,
  FolderOpen,
  HardDrive,
  Laptop,
  Menu,
  Moon,
  QrCode,
  Search,
  Sparkles,
  Sun,
  User,
  X,
} from 'lucide-react';
import logoPng from '@/assets/logo-betterboostcamp.png';
import { useAppStore } from '@/store/useAppStore';
import { resolveMobileFileSource } from '@/lib/mobileTransfer';
import { MathText } from '@/components/MathText';

interface MobileShellProps {
  isPcDevFrame: boolean;
  onExitPcDevFrame: () => void;
  onGoLanding: () => void;
}

type MobileTab = 'courses' | 'qcm' | 'today' | 'transfer';

export function MobileShell({ isPcDevFrame, onExitPcDevFrame, onGoLanding }: MobileShellProps) {
  const profile = useAppStore((s) => s.profile);
  const subjects = useAppStore((s) => s.subjects);
  const files = useAppStore((s) => s.files);
  const packs = useAppStore((s) => s.packs);
  const schedule = useAppStore((s) => s.schedule);
  const homeworks = useAppStore((s) => s.homeworks);
  const storageSettings = useAppStore((s) => s.storageSettings);
  const theme = useAppStore((s) => s.theme);
  const mobilePreLoginSeen = useAppStore((s) => s.mobilePreLoginSeen);

  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const setCmdOpen = useAppStore((s) => s.setCmdOpen);
  const setOnboardingOpen = useAppStore((s) => s.setOnboardingOpen);
  const setMobilePreLoginSeen = useAppStore((s) => s.setMobilePreLoginSeen);
  const openPdfReader = useAppStore((s) => s.openPdfReader);
  const togglePwaFileCache = useAppStore((s) => s.togglePwaFileCache);
  const toggleHomework = useAppStore((s) => s.toggleHomework);
  const receiveQrTransfer = useAppStore((s) => s.receiveQrTransfer);
  const showToast = useAppStore((s) => s.showToast);

  const [tab, setTab] = useState<MobileTab>('courses');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedSubj, setSelectedSubj] = useState<string>('all');

  // Mobile 1-hand QCM ("Mode métro") + Bottom Sheet citation PDF
  const [activePackId, setActivePackId] = useState<string | null>(null);
  const [qIndex, setQIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [bottomSheetOpen, setBottomSheetOpen] = useState(false);

  const filteredFiles = useMemo(
    () => (selectedSubj === 'all' ? files : files.filter((f) => f.subjectId === selectedSubj)),
    [files, selectedSubj]
  );

  const todayEv = useMemo(
    () => schedule.filter((e) => e.day === 4).sort((a, b) => a.start - b.start),
    [schedule]
  );

  const activePack = activePackId ? packs.find((p) => p.id === activePackId) ?? null : null;
  const activeQ = activePack ? activePack.questions[qIndex] ?? null : null;
  const citeFile = activeQ ? files.find((f) => f.id === (activeQ.fileId ?? activePack?.fileId)) ?? files[0] : null;
  const citePage = citeFile?.contentPages.find((p) => p.page === activeQ?.page) ?? citeFile?.contentPages[0];

  const tabTitles: Record<MobileTab, string> = {
    courses: 'Mes cours',
    qcm: 'Révision QCM',
    today: 'Aujourd’hui',
    transfer: 'Partage & QR',
  };

  const innerContent = !mobilePreLoginSeen ? (
    /* ================= ÉCRAN PRÉ-CONNEXION MOBILE EXPLICITE ================= */
    <div className="mob-prelogin">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <img src={logoPng} alt="BetterBoostcamp" style={{ width: 28, height: 28, borderRadius: 7 }} />
          <div className="sb-wordmark">
            Better<span>Boostcamp</span>
          </div>
        </div>
        <span className="role-pill is-dev">Mobile Web</span>
      </div>

      <div style={{ margin: 'auto 0', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600, letterSpacing: '-0.03em', lineHeight: 1.2 }}>
          Tes cours synchronisés depuis ton PC, dans ta poche.
        </h1>

        <div
          style={{
            padding: 16,
            borderRadius: 16,
            background: 'var(--recessed)',
            boxShadow: 'inset 0 0 0 1px var(--line)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            fontSize: 13,
            color: 'var(--text-2)',
            lineHeight: 1.55,
          }}
        >
          <div style={{ display: 'flex', gap: 10 }}>
            <Laptop className="ic-sm" style={{ color: 'var(--brand)', marginTop: 2 }} />
            <span>
              <strong style={{ color: 'var(--text)' }}>Même compte que sur ton PC :</strong> ce site mobile sert uniquement à consulter tes cours, réviser tes QCM et suivre ton emploi du temps.
            </span>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <Cloud className="ic-sm" style={{ color: 'var(--brand)', marginTop: 2 }} />
            <span>
              La synchronisation automatique Boostcamp se fait sur ordinateur via l’extension Chrome (puis partage OneDrive ECE, cache PWA ou QR code).
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 6 }}>
          <button
            type="button"
            className="btn btn-brand btn-lg"
            style={{ width: '100%' }}
            onClick={() => {
              setMobilePreLoginSeen(true);
              setOnboardingOpen(true);
            }}
          >
            Se connecter avec mon compte ECE
          </button>
          <button
            type="button"
            className="btn btn-lg"
            style={{ width: '100%' }}
            onClick={() => setMobilePreLoginSeen(true)}
          >
            Accéder à mes cours (compte déjà relié)
          </button>
        </div>
      </div>

      <div className="dim" style={{ fontSize: 11.5, textAlign: 'center' }}>
        Astuce : « Ajouter à l’écran d’accueil » pour ouvrir BetterBoostcamp plein écran hors ligne.
      </div>
    </div>
  ) : (
    /* ================= SHELL CHATGPT MOBILE ================= */
    <div className="mob-app-shell">
      {/* Top Bar minimaliste 1 ligne façon ChatGPT mobile */}
      <header className="mob-chatgpt-bar">
        <button
          type="button"
          className="btn-circle sm"
          onClick={() => setDrawerOpen(true)}
          aria-label="Ouvrir le tiroir"
        >
          <Menu className="ic" />
        </button>

        <div style={{ fontSize: 15, fontWeight: 600, letterSpacing: '-0.02em' }}>
          {activePack ? activePack.title.slice(0, 24) : tabTitles[tab]}
        </div>

        <button
          type="button"
          className="btn-circle sm"
          onClick={() => setCmdOpen(true)}
          aria-label="Rechercher dans mes PDF"
        >
          <Search className="ic" />
        </button>
      </header>

      {/* Main Scrollable Content */}
      <div className="mob-scroll-body">
        {activePack && activeQ ? (
          /* Mode Révision métro (1 main + Bottom Sheet PDF) */
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setActivePackId(null);
                  setPicked(null);
                  setBottomSheetOpen(false);
                }}
              >
                <ArrowLeft className="ic-sm" /> Packs
              </button>
              <span className="mono dim" style={{ fontSize: 12 }}>
                {qIndex + 1} / {activePack.questions.length}
              </span>
            </div>

            <div className="seg-progress" style={{ marginBottom: 4 }}>
              {activePack.questions.slice(0, 12).map((q, idx) => (
                <div
                  key={q.id}
                  className={`seg-step ${idx < qIndex ? 'ok' : idx === qIndex ? 'current' : ''}`}
                />
              ))}
            </div>

            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, lineHeight: 1.4 }}>
              <MathText text={activeQ.q} />
            </h2>

            <div className="choices">
              {activeQ.choices.map((c, idx) => {
                const answered = picked !== null;
                let cls = '';
                if (answered) {
                  if (idx === activeQ.answer) cls = 'correct';
                  else if (picked === idx) cls = 'wrong';
                  else cls = 'muted-choice';
                }
                return (
                  <button
                    key={idx}
                    type="button"
                    className={`choice-card ${cls}`}
                    style={{ padding: '13px 14px', fontSize: 13.5 }}
                    disabled={answered}
                    onClick={() => setPicked(idx)}
                  >
                    <span className="choice-key">{idx + 1}</span>
                    <span className="choice-text"><MathText text={c} /></span>
                  </button>
                );
              })}
            </div>

            {picked !== null && (
              <div className="q-reveal" style={{ marginTop: 8, paddingTop: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <strong style={{ color: picked === activeQ.answer ? 'var(--brand)' : 'var(--err)', fontSize: 13.5 }}>
                    {picked === activeQ.answer ? 'Bonne réponse' : 'À revoir'}
                  </strong>
                  <button
                    type="button"
                    className="cite-chip"
                    onClick={() => setBottomSheetOpen(true)}
                  >
                    Cours · p. {activeQ.page} ↗
                  </button>
                </div>
                <p className="verdict-exp" style={{ fontSize: 13 }}>
                  <MathText text={activeQ.explanation} />
                </p>
                <button
                  type="button"
                  className="btn btn-brand"
                  style={{ width: '100%' }}
                  onClick={() => {
                    if (qIndex + 1 < activePack.questions.length) {
                      setQIndex(qIndex + 1);
                      setPicked(null);
                      setBottomSheetOpen(false);
                    } else {
                      setActivePackId(null);
                      setPicked(null);
                      showToast('Session mobile terminée');
                    }
                  }}
                >
                  {qIndex + 1 < activePack.questions.length ? 'Question suivante →' : 'Terminer la session'}
                </button>
              </div>
            )}
          </div>
        ) : tab === 'courses' ? (
          /* Vue Cours Mobile (accès direct aux cours du même compte PC) */
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4 }}>
              <button
                type="button"
                className={`btn btn-sm ${selectedSubj === 'all' ? 'btn-brand' : ''}`}
                onClick={() => setSelectedSubj('all')}
              >
                Tous
              </button>
              {subjects.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`btn btn-sm ${selectedSubj === s.id ? 'btn-brand' : ''}`}
                  onClick={() => setSelectedSubj(s.id)}
                >
                  {s.shortName}
                </button>
              ))}
            </div>

            {filteredFiles.map((f) => {
              const subj = subjects.find((s) => s.id === f.subjectId);
              const src = resolveMobileFileSource(f, storageSettings);
              const isCached = storageSettings.pwaCachedFileIds.includes(f.id);
              return (
                <div
                  key={f.id}
                  style={{
                    padding: '13px 14px',
                    borderRadius: 14,
                    background: 'var(--recessed)',
                    boxShadow: 'inset 0 0 0 1px var(--line-soft)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div
                    style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, cursor: 'pointer' }}
                    onClick={() => openPdfReader(f.id, f.lastPage)}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 600, lineHeight: 1.35 }}>{f.title}</div>
                      <div className="row-sub" style={{ marginTop: 4 }}>
                        <span className="sdot" style={{ ['--dot' as string]: subj?.dot }} />
                        <span>{subj?.shortName}</span>
                        <span>·</span>
                        <span className="mono">p. {f.lastPage}/{f.pages}</span>
                      </div>
                    </div>
                    <span className="ext-pill" style={{ width: 40, flexShrink: 0 }}>{f.ext}</span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span className={`status-txt ${src.mode !== 'boostcamp' ? 'is-brand' : ''}`} style={{ fontSize: 11.5 }}>
                      <i />{src.label}
                    </span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ height: 26, padding: '0 10px', fontSize: 11.5 }}
                        onClick={() => togglePwaFileCache(f.id)}
                      >
                        <Download size={11} /> {isCached ? 'Hors ligne ✓' : 'Mettre PWA'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-brand btn-sm"
                        style={{ height: 26, padding: '0 10px', fontSize: 11.5 }}
                        onClick={() => openPdfReader(f.id, f.lastPage)}
                      >
                        Lire
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : tab === 'qcm' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="muted" style={{ fontSize: 12.5 }}>
              Mode révision à une main · Appuie sur une citation pour ouvrir l’extrait PDF en feuille basse.
            </div>
            {packs.map((p) => {
              const subj = subjects.find((s) => s.id === p.subjectId);
              return (
                <button
                  key={p.id}
                  type="button"
                  style={{
                    padding: '14px 16px',
                    borderRadius: 14,
                    background: 'var(--recessed)',
                    boxShadow: 'inset 0 0 0 1px var(--line-soft)',
                    textAlign: 'left',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                  onClick={() => {
                    setActivePackId(p.id);
                    setQIndex(0);
                    setPicked(null);
                  }}
                >
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{p.title}</div>
                  <div className="row-sub">
                    <span className="sdot" style={{ ['--dot' as string]: subj?.dot }} />
                    <span>{subj?.shortName}</span>
                    <span>·</span>
                    <span className="mono">{p.questions.length} q.</span>
                    <span style={{ marginLeft: 'auto', color: 'var(--brand)' }}>Lancer →</span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : tab === 'today' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <div className="sec-head">
                <h2 className="sec-h2">Cours d’aujourd’hui</h2>
                <span className="mono dim" style={{ fontSize: 11.5 }}>Ven. 18 déc.</span>
              </div>
              {todayEv.map((ev, idx) => (
                <div key={ev.id} className={`row ${idx === 0 ? 'now-row' : ''}`} style={{ margin: '0 0 6px' }}>
                  <div className="row-body">
                    <div className="row-title">{ev.title}</div>
                    <div className="row-sub">
                      <span className="mono">{ev.room}</span>
                      {ev.status === 'moved' && <span className="status-txt is-warn"><i />Déplacé</span>}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div>
              <div className="sec-head">
                <h2 className="sec-h2">À rendre</h2>
              </div>
              {homeworks
                .filter((h) => !h.done)
                .map((h) => (
                  <div key={h.id} className="row" style={{ margin: 0 }}>
                    <button
                      type="button"
                      className={`chk ${h.done ? 'checked' : ''}`}
                      onClick={() => toggleHomework(h.id)}
                      aria-label={h.title}
                    >
                      {h.done && <Check size={10} strokeWidth={3} />}
                    </button>
                    <div className="row-body">
                      <div className="row-title" style={{ fontSize: 13 }}>{h.title}</div>
                      <div className="row-sub mono">{h.dueLabel}</div>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        ) : (
          /* Onglet Transfert & Sources Mobile */
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ padding: 15, borderRadius: 14, background: 'var(--recessed)', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontWeight: 600, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Cloud className="ic-sm" style={{ color: 'var(--brand)' }} />
                OneDrive ECE (1 To)
              </div>
              <div className="muted" style={{ fontSize: 12.5 }}>
                {storageSettings.mobileShareEnabled
                  ? 'Actif depuis ton PC : tes PDF choisis sont synchronisés sur ton OneDrive.'
                  : 'Non activé sur PC (opt-in dans Paramètres → Stockage sur ton ordinateur).'}
              </div>
            </div>

            <div style={{ padding: 15, borderRadius: 14, background: 'var(--recessed)', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontWeight: 600, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 8 }}>
                <HardDrive className="ic-sm" style={{ color: 'var(--brand)' }} />
                Lien Boostcamp + Cache PWA
              </div>
              <div className="muted" style={{ fontSize: 12.5 }}>
                {storageSettings.pwaCachedFileIds.length} cours actuellement enregistrés hors ligne sur ce téléphone.
              </div>
              <a
                href="https://boostcamp.omneseducation.com/"
                target="_blank"
                rel="noreferrer"
                className="btn btn-sm"
                style={{ alignSelf: 'flex-start' }}
              >
                Ouvrir Boostcamp <ExternalLink className="ic-sm" />
              </a>
            </div>

            <div style={{ padding: 15, borderRadius: 14, background: 'var(--recessed)', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontWeight: 600, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 8 }}>
                <QrCode className="ic-sm" style={{ color: 'var(--brand)' }} />
                Transfert direct depuis ton PC
              </div>
              <div className="muted" style={{ fontSize: 12.5 }}>
                Scanne le QR code affiché dans Paramètres → Stockage sur ton ordinateur pour recevoir des PDF sans serveur.
              </div>
              <button
                type="button"
                className="btn btn-brand btn-sm"
                onClick={() => receiveQrTransfer(['f1', 'f3', 'f4'], profile.email)}
              >
                Recevoir les cours du PC (démo QR)
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Sheet Citation PDF (Mode métro QCM) */}
      {bottomSheetOpen && citeFile && citePage && (
        <div
          className="mob-sheet-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setBottomSheetOpen(false);
          }}
        >
          <div className="mob-sheet">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <span className="mono" style={{ fontSize: 12, color: 'var(--brand)' }}>
                {citeFile.title} · p. {citePage.page}
              </span>
              <button type="button" className="btn-circle sm" onClick={() => setBottomSheetOpen(false)} aria-label="Fermer">
                <X className="ic-sm" />
              </button>
            </div>
            <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 8 }}>{citePage.heading}</div>
            <div style={{ fontSize: 13, lineHeight: 1.65, color: 'var(--text-2)' }}>
              {citePage.paragraphs.map((p, i) => (
                <p key={i} style={{ margin: '0 0 8px' }}>
                  {citePage.highlight && p.includes(citePage.highlight) ? (
                    <mark style={{ background: 'var(--brand-soft)', color: 'var(--text)', padding: '2px 4px', borderRadius: 4 }}>
                      <MathText text={p} />
                    </mark>
                  ) : (
                    <MathText text={p} />
                  )}
                </p>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tiroir latéral glissant façon ChatGPT mobile */}
      {drawerOpen && (
        <div
          className="mob-drawer-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div className="mob-drawer">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                <img src={logoPng} alt="BetterBoostcamp" style={{ width: 24, height: 24, borderRadius: 6 }} />
                <div className="sb-wordmark" style={{ fontSize: 16 }}>
                  Better<span>Boostcamp</span>
                </div>
              </div>
              <button type="button" className="btn-circle sm" onClick={() => setDrawerOpen(false)} aria-label="Fermer">
                <X className="ic-sm" />
              </button>
            </div>

            <div className="nav">
              <button type="button" className={`nav-btn ${tab === 'courses' ? 'active' : ''}`} onClick={() => { setTab('courses'); setActivePackId(null); setDrawerOpen(false); }}>
                <FolderOpen className="ic" /> <span className="lbl">Mes cours</span>
              </button>
              <button type="button" className={`nav-btn ${tab === 'qcm' ? 'active' : ''}`} onClick={() => { setTab('qcm'); setDrawerOpen(false); }}>
                <Sparkles className="ic" /> <span className="lbl">Révision QCM</span>
              </button>
              <button type="button" className={`nav-btn ${tab === 'today' ? 'active' : ''}`} onClick={() => { setTab('today'); setActivePackId(null); setDrawerOpen(false); }}>
                <Calendar className="ic" /> <span className="lbl">Aujourd’hui</span>
              </button>
              <button type="button" className={`nav-btn ${tab === 'transfer' ? 'active' : ''}`} onClick={() => { setTab('transfer'); setActivePackId(null); setDrawerOpen(false); }}>
                <QrCode className="ic" /> <span className="lbl">Partage & QR</span>
              </button>
              <div className="nav-sep" />
              <button
                type="button"
                className="nav-btn"
                onClick={() => {
                  setMobilePreLoginSeen(false);
                  setDrawerOpen(false);
                }}
              >
                <User className="ic" /> <span className="lbl">Info pré-connexion</span>
              </button>
              <button type="button" className="nav-btn" onClick={toggleTheme}>
                {theme === 'dark' ? <Sun className="ic" /> : <Moon className="ic" />}
                <span className="lbl">{theme === 'dark' ? 'Passer en clair' : 'Passer en sombre'}</span>
              </button>
              <button
                type="button"
                className="nav-btn"
                onClick={() => {
                  setDrawerOpen(false);
                  onGoLanding();
                }}
              >
                <BookOpen className="ic" /> <span className="lbl">Page vitrine</span>
              </button>
              {isPcDevFrame && (
                <button
                  type="button"
                  className="nav-btn"
                  style={{ color: 'var(--brand)' }}
                  onClick={() => {
                    setDrawerOpen(false);
                    onExitPcDevFrame();
                  }}
                >
                  <Laptop className="ic" /> <span className="lbl">Quitter le mode mobile PC</span>
                </button>
              )}
            </div>

            <div style={{ marginTop: 'auto', paddingTop: 14, borderTop: '1px solid var(--line-soft)', fontSize: 12 }}>
              <div style={{ fontWeight: 600 }}>{profile.firstName} {profile.lastName}</div>
              <div className="mono dim">{profile.email} · {profile.tdGroup}</div>
            </div>
          </div>
        </div>
      )}

      {/* Slim Bottom Nav (4 pouce tabs) */}
      <nav className="mob-bottom-nav" aria-label="Navigation mobile">
        {(
          [
            ['courses', 'Cours', FolderOpen],
            ['qcm', 'QCM', Sparkles],
            ['today', 'Jour', Calendar],
            ['transfer', 'Partage', QrCode],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            className={`mob-tab-btn ${tab === id ? 'active' : ''}`}
            onClick={() => {
              setTab(id);
              if (id !== 'qcm') setActivePackId(null);
            }}
          >
            <Icon className="ic" />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );

  if (isPcDevFrame) {
    return (
      <div className="dev-mobile-stage">
        <div className="dev-mobile-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="role-pill is-dev">Mode Mobile Dev sur PC · 390 × 844</span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setMobilePreLoginSeen(!mobilePreLoginSeen)}
            >
              {mobilePreLoginSeen ? 'Voir écran pré-connexion' : 'Passer à l’app mobile'}
            </button>
          </div>
          <button type="button" className="btn btn-brand btn-sm" onClick={onExitPcDevFrame}>
            <Laptop className="ic-sm" /> Revenir en vue Desktop
          </button>
        </div>
        <div className="dev-phone-frame">{innerContent}</div>
      </div>
    );
  }

  return innerContent;
}
