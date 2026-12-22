import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  DoorOpen,
  Download,
  ExternalLink,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Users,
  Utensils,
  Wrench,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import {
  CAMPUS_BUILDINGS,
  createCampusAlertCloud,
  createForumPostCloud,
  createForumReplyCloud,
  detectPromoLevel,
  fetchCampusAlertsCloud,
  fetchForumPostsCloud,
  fetchPromoQcmPacksCloud,
  formatCampusLabel,
  PROMO_LEVELS,
  publishPromoQcmPackCloud,
  toggleForumPostResolvedCloud,
  updateCampusAlertStatusCloud,
} from '@/lib/communityClient';
import type {
  CampusAlertCategory,
  CampusAlertItem,
  CampusBuilding,
  ForumPostItem,
  PromoLevel,
  PromoQcmItem,
} from '@/lib/types';

type ForumTab = 'qcm' | 'qa' | 'alerts';

const ALERT_META: Record<CampusAlertCategory, { label: string; placeholder: string; levels?: string[] }> = {
  free_room: {
    label: 'Salle libre',
    placeholder: 'Ex. E401 libre jusqu’à 17h30, prises disponibles',
  },
  study_crowd: {
    label: 'Affluence salle de révision',
    placeholder: 'Ex. Bibliothèque calme, ~15 places libres',
    levels: ['Calme', 'Moyen', 'Complet'],
  },
  dining_crowd: {
    label: 'Affluence salle pour manger',
    placeholder: 'Ex. File micro-ondes rapide, tables libres',
    levels: ['Fluide', 'Moyen', 'Bondé'],
  },
  gear_loan: {
    label: 'Prêt matériel',
    placeholder: 'Ex. Cherche câble USB-C / STM32 / calculatrice jusqu’à 16h',
  },
};

function fmtAgo(iso: string): string {
  const diffMin = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return 'À l’instant';
  if (diffMin < 60) return `Il y a ${diffMin} min`;
  const h = Math.floor(diffMin / 60);
  if (h < 24) return `Il y a ${h} h`;
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

export function ForumView() {
  const profile = useAppStore((s) => s.profile);
  const cloudUserId = useAppStore((s) => s.cloudUserId);
  const cloudConnected = useAppStore((s) => s.cloudConnected);
  const subjects = useAppStore((s) => s.subjects);
  const packs = useAppStore((s) => s.packs);
  const addQcmPack = useAppStore((s) => s.addQcmPack);
  const setOnboardingOpen = useAppStore((s) => s.setOnboardingOpen);
  const showToast = useAppStore((s) => s.showToast);

  const [promo, setPromo] = useState<PromoLevel>(() => detectPromoLevel(profile.promo));
  const [tab, setTab] = useState<ForumTab>('alerts');
  const [loading, setLoading] = useState(false);

  // Q&A state
  const [posts, setPosts] = useState<ForumPostItem[]>([]);
  const [addingPost, setAddingPost] = useState(false);
  const [postSubject, setPostSubject] = useState(subjects[0]?.name || 'Général');
  const [postTitle, setPostTitle] = useState('');
  const [postBody, setPostBody] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // Campus Alerts state
  const [alerts, setAlerts] = useState<CampusAlertItem[]>([]);
  const [campusFilter, setCampusFilter] = useState<'all' | CampusBuilding>('all');
  const [addingAlert, setAddingAlert] = useState(false);
  const [alertCat, setAlertCat] = useState<CampusAlertCategory>('free_room');
  const [alertCampus, setAlertCampus] = useState<CampusBuilding>('Eiffel 1');
  const [alertLoc, setAlertLoc] = useState('');
  const [alertCrowd, setAlertCrowd] = useState('Calme');
  const [alertDetails, setAlertDetails] = useState('');

  // Promo QCM state
  const [promoPacks, setPromoPacks] = useState<PromoQcmItem[]>([]);
  const [sharingPackId, setSharingPackId] = useState('');

  const authorName = `${profile.firstName} ${profile.lastName}`.trim() || 'Étudiant ECE';

  const loadData = useCallback(async () => {
    if (!cloudConnected) return;
    setLoading(true);
    try {
      const [nextPosts, nextAlerts, nextPacks] = await Promise.all([
        fetchForumPostsCloud(promo),
        fetchCampusAlertsCloud(),
        fetchPromoQcmPacksCloud(promo),
      ]);
      setPosts(nextPosts);
      setAlerts(nextAlerts);
      setPromoPacks(nextPacks);
    } finally {
      setLoading(false);
    }
  }, [cloudConnected, promo]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handlePublishPost = async () => {
    if (!postTitle.trim() || !postBody.trim()) return;
    if (cloudConnected && cloudUserId) {
      const res = await createForumPostCloud({
        authorId: cloudUserId,
        authorName,
        promo,
        subjectName: postSubject || 'Général',
        title: postTitle,
        body: postBody,
      });
      if (!res.ok) {
        showToast(res.error || 'Erreur lors de la publication');
        return;
      }
      await loadData();
    } else {
      setPosts((prev) => [
        {
          id: `local-p-${Date.now()}`,
          authorName,
          promo,
          subjectName: postSubject || 'Général',
          title: postTitle.trim(),
          body: postBody.trim(),
          resolved: false,
          upvotes: 0,
          createdAt: new Date().toISOString(),
          replies: [],
        },
        ...prev,
      ]);
    }
    setPostTitle('');
    setPostBody('');
    setAddingPost(false);
    showToast('Question publiée sur le forum');
  };

  const handleReply = async (postId: string) => {
    const body = (replyDrafts[postId] || '').trim();
    if (!body) return;
    if (cloudConnected && cloudUserId) {
      const res = await createForumReplyCloud({ postId, authorId: cloudUserId, authorName, body });
      if (!res.ok) {
        showToast(res.error || 'Erreur lors de la réponse');
        return;
      }
      await loadData();
    } else {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? {
                ...p,
                replies: [
                  ...p.replies,
                  { id: `lr-${Date.now()}`, postId, authorName, body, upvotes: 0, createdAt: new Date().toISOString() },
                ],
              }
            : p
        )
      );
    }
    setReplyDrafts((d) => ({ ...d, [postId]: '' }));
  };

  const handleCreateAlert = async () => {
    if (!alertDetails.trim()) return;
    const crowdVal = ALERT_META[alertCat].levels ? alertCrowd : '';
    if (cloudConnected && cloudUserId) {
      const res = await createCampusAlertCloud({
        authorId: cloudUserId,
        authorName,
        category: alertCat,
        campus: alertCampus,
        locationLabel: alertLoc,
        crowdLevel: crowdVal,
        details: alertDetails,
      });
      if (!res.ok) {
        showToast(res.error || 'Erreur lors de la publication');
        return;
      }
      await loadData();
    } else {
      setAlerts((prev) => [
        {
          id: `la-${Date.now()}`,
          authorName,
          category: alertCat,
          campus: alertCampus,
          locationLabel: alertLoc.trim(),
          crowdLevel: crowdVal,
          details: alertDetails.trim(),
          status: 'active',
          confirmations: 1,
          expiresAt: new Date(Date.now() + 3 * 3600_000).toISOString(),
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
    }
    setAlertLoc('');
    setAlertDetails('');
    setAddingAlert(false);
    showToast('Alerte campus publiée (expire automatiquement dans 3 h)');
  };

  const handleShareMyPack = async () => {
    const chosen = packs.find((p) => p.id === sharingPackId);
    if (!chosen) return;
    const subjName = subjects.find((s) => s.id === chosen.subjectId)?.name || 'Général';
    if (cloudConnected && cloudUserId) {
      const res = await publishPromoQcmPackCloud({
        authorId: cloudUserId,
        authorName,
        promo,
        subjectName: subjName,
        pack: chosen,
      });
      if (!res.ok) {
        showToast(res.error || 'Erreur lors du partage');
        return;
      }
      await loadData();
    } else {
      setPromoPacks((prev) => [
        {
          id: `lpq-${Date.now()}`,
          authorName,
          promo,
          subjectName: subjName,
          title: chosen.title,
          questionCount: chosen.questions.length,
          pack: chosen,
          downloads: 0,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
    }
    setSharingPackId('');
    showToast(`Pack « ${chosen.title} » partagé en ${promo}`);
  };

  const filteredAlerts = campusFilter === 'all' ? alerts : alerts.filter((a) => a.campus === campusFilter);

  return (
    <div className="page-wrap centered">
      <header className="page-head">
        <div className="page-head-left">
          <h1 className="page-h1">Forum ECE</h1>
          <span className="muted" style={{ fontSize: 13 }}>
            QCM par promo · Entraide matières · Alertes salles & campus en direct
          </span>
        </div>
        <div className="page-head-right">
          <a
            href="https://web.whatsapp.com/"
            target="_blank"
            rel="noreferrer"
            className="btn btn-sm"
            title="Ouvrir le groupe WhatsApp de la promo"
          >
            WhatsApp Promo <ExternalLink className="ic-sm" />
          </a>
          <button type="button" className="btn btn-sm" onClick={() => void loadData()} disabled={loading}>
            <RefreshCw className="ic-sm" /> {loading ? 'Maj…' : 'Actualiser'}
          </button>
        </div>
      </header>

      {!cloudConnected && (
        <div className="home-sync-card" style={{ marginBottom: 20, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ fontSize: 13 }}>
            <strong>Connecte ton compte `@edu.ece.fr`</strong> pour voir et publier les alertes, QCM et questions partagés en direct avec ta promo.
          </div>
          <button type="button" className="btn btn-brand btn-sm" onClick={() => setOnboardingOpen(true)}>
            Se connecter
          </button>
        </div>
      )}

      {/* Promo Selector + Sub-tabs */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 24 }}>
        <div className="seg quiet">
          {PROMO_LEVELS.map((lvl) => (
            <button key={lvl} type="button" className={promo === lvl ? 'active' : ''} onClick={() => setPromo(lvl)}>
              {lvl}
            </button>
          ))}
        </div>

        <div className="seg quiet">
          <button type="button" className={tab === 'alerts' ? 'active' : ''} onClick={() => setTab('alerts')}>
            Alertes Campus ({alerts.length})
          </button>
          <button type="button" className={tab === 'qcm' ? 'active' : ''} onClick={() => setTab('qcm')}>
            QCM {promo} ({promoPacks.length})
          </button>
          <button type="button" className={tab === 'qa' ? 'active' : ''} onClick={() => setTab('qa')}>
            Entraide Q&A ({posts.length})
          </button>
        </div>
      </div>

      {/* ======================== TAB 1: ALERTES CAMPUS (3h) ======================== */}
      {tab === 'alerts' && (
        <div className="editorial-stack">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <div className="toolbar-grp">
              <button
                type="button"
                className={`btn btn-sm ${campusFilter === 'all' ? 'btn-brand' : ''}`}
                onClick={() => setCampusFilter('all')}
              >
                Tous les campus
              </button>
              {CAMPUS_BUILDINGS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`btn btn-sm ${campusFilter === c ? 'btn-brand' : ''}`}
                  onClick={() => setCampusFilter(c)}
                >
                  {formatCampusLabel(c)}
                </button>
              ))}
            </div>
            <button type="button" className="btn btn-brand btn-sm" onClick={() => setAddingAlert((v) => !v)}>
              <Plus className="ic-sm" /> Publier une alerte
            </button>
          </div>

          {addingAlert && (
            <div className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
                <div className="field">
                  <label htmlFor="al-cat">Type d’alerte</label>
                  <select
                    id="al-cat"
                    className="select"
                    value={alertCat}
                    onChange={(e) => {
                      const next = e.target.value as CampusAlertCategory;
                      setAlertCat(next);
                      const lvls = ALERT_META[next].levels;
                      if (lvls) setAlertCrowd(lvls[0]);
                    }}
                  >
                    <option value="free_room">Salle libre</option>
                    <option value="study_crowd">Affluence salle de révision</option>
                    <option value="dining_crowd">Affluence salle pour manger</option>
                    <option value="gear_loan">Prêt matériel rapide</option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="al-campus">Bâtiment / Campus</label>
                  <select
                    id="al-campus"
                    className="select"
                    value={alertCampus}
                    onChange={(e) => setAlertCampus(e.target.value as CampusBuilding)}
                  >
                    {CAMPUS_BUILDINGS.map((c) => (
                      <option key={c} value={c}>{formatCampusLabel(c)}</option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="al-loc">Salle / Zone (optionnel)</label>
                  <input
                    id="al-loc"
                    className="input"
                    value={alertLoc}
                    onChange={(e) => setAlertLoc(e.target.value)}
                    placeholder="Ex. E401, Foyer, Biblio…"
                  />
                </div>

                {ALERT_META[alertCat].levels && (
                  <div className="field">
                    <label htmlFor="al-crowd">Affluence</label>
                    <select id="al-crowd" className="select" value={alertCrowd} onChange={(e) => setAlertCrowd(e.target.value)}>
                      {ALERT_META[alertCat].levels!.map((lv) => (
                        <option key={lv} value={lv}>{lv}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="field">
                <label htmlFor="al-details">Détails (expire automatiquement après 3 h)</label>
                <input
                  id="al-details"
                  className="input"
                  value={alertDetails}
                  onChange={(e) => setAlertDetails(e.target.value)}
                  placeholder={ALERT_META[alertCat].placeholder}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleCreateAlert();
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn btn-sm" onClick={() => setAddingAlert(false)}>Annuler</button>
                <button type="button" className="btn btn-brand btn-sm" onClick={() => void handleCreateAlert()}>
                  Publier (3 h)
                </button>
              </div>
            </div>
          )}

          {filteredAlerts.length === 0 ? (
            <div className="panel panel-pad muted" style={{ fontSize: 13.5, lineHeight: 1.6 }}>
              Aucune alerte active sur les 3 dernières heures. Signale une salle libre, l’affluence d’une salle de révision ou de la salle pour manger, ou un besoin de matériel !
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {filteredAlerts.map((a) => {
                const Icon =
                  a.category === 'free_room'
                    ? DoorOpen
                    : a.category === 'study_crowd'
                      ? Users
                      : a.category === 'dining_crowd'
                        ? Utensils
                        : Wrench;
                return (
                  <div key={a.id} className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 8, opacity: a.status !== 'active' ? 0.58 : 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Icon className="ic-sm" style={{ color: 'var(--brand)' }} />
                        <strong style={{ fontSize: 14 }}>{ALERT_META[a.category].label}</strong>
                        <span className="role-pill">{formatCampusLabel(a.campus)}</span>
                        {a.locationLabel && <span className="mono dim" style={{ fontSize: 12 }}>{a.locationLabel}</span>}
                        {a.crowdLevel && (
                          <span className={`status-txt ${a.crowdLevel === 'Complet' || a.crowdLevel === 'Bondé' ? 'is-err' : a.crowdLevel === 'Moyen' ? 'is-warn' : 'is-brand'}`}>
                            <i />{a.crowdLevel}
                          </span>
                        )}
                      </div>
                      <span className="mono dim" style={{ fontSize: 11.5 }}>{a.authorName} · {fmtAgo(a.createdAt)}</span>
                    </div>

                    <div style={{ fontSize: 13.5, lineHeight: 1.5 }}>{a.details}</div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                      <span className="dim" style={{ fontSize: 12 }}>
                        {a.status === 'occupied'
                          ? 'Signalée occupée'
                          : a.status === 'resolved'
                            ? 'Résolu ✓'
                            : `${a.confirmations} confirmation(s)`}
                      </span>
                      {a.status === 'active' && (
                        <div className="toolbar-grp">
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={async () => {
                              const nextCount = a.confirmations + 1;
                              setAlerts((prev) => prev.map((x) => (x.id === a.id ? { ...x, confirmations: nextCount } : x)));
                              await updateCampusAlertStatusCloud(a.id, { confirmations: nextCount });
                            }}
                          >
                            Toujours valable ✓
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={async () => {
                              const nextStatus = a.category === 'gear_loan' ? 'resolved' : 'occupied';
                              setAlerts((prev) => prev.map((x) => (x.id === a.id ? { ...x, status: nextStatus } : x)));
                              await updateCampusAlertStatusCloud(a.id, { status: nextStatus });
                            }}
                          >
                            {a.category === 'gear_loan' ? 'Résolu ✓' : 'Occupée'}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ======================== TAB 2: QCM DE PROMO ======================== */}
      {tab === 'qcm' && (
        <div className="editorial-stack">
          {packs.length > 0 && (
            <div className="panel panel-pad" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <Sparkles className="ic-sm" style={{ color: 'var(--brand)' }} />
              <select
                className="select"
                style={{ flex: 1, minWidth: 200 }}
                value={sharingPackId}
                onChange={(e) => setSharingPackId(e.target.value)}
              >
                <option value="">Partager un de mes packs QCM avec les {promo}…</option>
                {packs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({p.questions.length} Q.)
                  </option>
                ))}
              </select>
              <button type="button" className="btn btn-brand btn-sm" disabled={!sharingPackId} onClick={() => void handleShareMyPack()}>
                Publier en {promo}
              </button>
            </div>
          )}

          {promoPacks.length === 0 ? (
            <div className="panel panel-pad muted" style={{ fontSize: 13.5, lineHeight: 1.6 }}>
              Aucun pack QCM partagé pour les <strong>{promo}</strong> pour le moment. Génère ou importe un pack dans l’onglet QCM puis partage-le ici pour en faire profiter toute la promo.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {promoPacks.map((item) => (
                <div key={item.id} className="panel panel-pad" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14.5 }}>{item.title}</div>
                    <div className="dim" style={{ fontSize: 12.5, marginTop: 3 }}>
                      {item.subjectName} · {item.questionCount} questions · Par {item.authorName} · {fmtAgo(item.createdAt)}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-brand btn-sm"
                    onClick={() => {
                      addQcmPack({
                        ...item.pack,
                        id: `promo-${item.id}-${Date.now()}`,
                        source: 'td',
                      });
                      showToast(`Pack « ${item.title} » importé dans tes QCM`);
                    }}
                  >
                    <Download className="ic-sm" /> Importer dans mes QCM
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ======================== TAB 3: ENTRAIDE Q&A ======================== */}
      {tab === 'qa' && (
        <div className="editorial-stack">
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-brand btn-sm" onClick={() => setAddingPost((v) => !v)}>
              <Plus className="ic-sm" /> Poser une question ({promo})
            </button>
          </div>

          {addingPost && (
            <div className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 200px', gap: 10 }}>
                <div className="field">
                  <label htmlFor="qa-title">Titre de ta question</label>
                  <input
                    id="qa-title"
                    className="input"
                    value={postTitle}
                    onChange={(e) => setPostTitle(e.target.value)}
                    placeholder="Ex. Question sur l’exercice 3 du TD Mécanique"
                  />
                </div>
                <div className="field">
                  <label htmlFor="qa-subj">Matière</label>
                  <input
                    id="qa-subj"
                    className="input"
                    list="qa-subjects-list"
                    value={postSubject}
                    onChange={(e) => setPostSubject(e.target.value)}
                    placeholder="Matière"
                  />
                  <datalist id="qa-subjects-list">
                    {subjects.map((s) => (
                      <option key={s.id} value={s.name} />
                    ))}
                  </datalist>
                </div>
              </div>
              <div className="field">
                <label htmlFor="qa-body">Détail (texte uniquement — purge auto en fin d’année)</label>
                <textarea
                  id="qa-body"
                  className="textarea"
                  rows={3}
                  value={postBody}
                  onChange={(e) => setPostBody(e.target.value)}
                  placeholder="Explique où tu bloques ou quelle notion tu veux éclaircir…"
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn btn-sm" onClick={() => setAddingPost(false)}>Annuler</button>
                <button type="button" className="btn btn-brand btn-sm" onClick={() => void handlePublishPost()}>
                  Publier
                </button>
              </div>
            </div>
          )}

          {posts.length === 0 ? (
            <div className="panel panel-pad muted" style={{ fontSize: 13.5, lineHeight: 1.6 }}>
              Aucune question en <strong>{promo}</strong> pour l’instant. Pose la première question sur une matière !
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {posts.map((post) => (
                <div key={post.id} className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <MessageSquare className="ic-sm" style={{ color: 'var(--brand)' }} />
                      <strong style={{ fontSize: 14.5 }}>{post.title}</strong>
                      <span className="role-pill">{post.subjectName}</span>
                      {post.resolved && (
                        <span className="status-txt is-brand"><i />Résolu ✓</span>
                      )}
                    </div>
                    <span className="mono dim" style={{ fontSize: 11.5 }}>{post.authorName} · {fmtAgo(post.createdAt)}</span>
                  </div>

                  <div style={{ fontSize: 13.5, lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{post.body}</div>

                  {post.replies.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingLeft: 14, borderLeft: '2px solid var(--line-soft)' }}>
                      {post.replies.map((r) => (
                        <div key={r.id} style={{ fontSize: 13 }}>
                          <span style={{ fontWeight: 600 }}>{r.authorName}</span>{' '}
                          <span className="dim mono" style={{ fontSize: 11 }}>{fmtAgo(r.createdAt)}</span>
                          <div className="muted" style={{ marginTop: 2 }}>{r.body}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 4 }}>
                    <input
                      className="input"
                      style={{ flex: 1 }}
                      value={replyDrafts[post.id] || ''}
                      onChange={(e) => setReplyDrafts((d) => ({ ...d, [post.id]: e.target.value }))}
                      placeholder="Répondre à cette question…"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleReply(post.id);
                      }}
                    />
                    <button type="button" className="btn btn-sm" onClick={() => void handleReply(post.id)}>
                      <Send className="ic-sm" />
                    </button>
                    {(post.authorId === cloudUserId || profile.role === 'admin' || profile.role === 'dev') && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={async () => {
                          const next = !post.resolved;
                          setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, resolved: next } : p)));
                          await toggleForumPostResolvedCloud(post.id, next);
                        }}
                        title="Marquer résolu"
                      >
                        <CheckCircle2 className="ic-sm" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
