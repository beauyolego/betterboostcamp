import { useState } from 'react';
import { Check, ExternalLink, Lock, Send } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';

interface TdViewProps {
  isMobileMode?: boolean;
}

export function TdView({ isMobileMode = false }: TdViewProps) {
  const demoMode = useAppStore((s) => s.demoMode);
  const profile = useAppStore((s) => s.profile);
  const channels = useAppStore((s) => s.tdChannels);
  const packs = useAppStore((s) => s.packs);
  const sendTdMessage = useAppStore((s) => s.sendTdMessage);
  const startQcmSession = useAppStore((s) => s.startQcmSession);

  const [activeChId, setActiveChId] = useState(channels[0]?.id ?? 'td-gen');
  const [subTab, setSubTab] = useState<'chat' | 'packs'>('chat');
  const [draft, setDraft] = useState('');

  if (!demoMode || channels.length === 0) {
    return (
      <div className="page-wrap" style={{ maxWidth: 780 }}>
        <header className="page-head">
          <div className="page-head-left">
            <h1 className="page-h1">Canal TD</h1>
            <span className="status-txt"><i />Bientôt disponible · v6.1 Supabase</span>
          </div>
        </header>

        <div className="panel">
          <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
              <Lock className="ic-sm" style={{ color: 'var(--brand)' }} />
              Salon privé de classe de TD en attente du serveur Supabase (Lot 2)
            </div>
            <p className="muted" style={{ margin: 0, lineHeight: 1.65 }}>
              Cet espace privé sera isolé par groupe de TD vérifié via Boostcamp (invisible aux autres classes),
              avec partage de packs QCM aux paliers <span className="mono">50 / 100 / 250 / 1 000</span> questions
              et modération anti-récidive.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const channel = channels.find((c) => c.id === activeChId) ?? channels[0];
  const sharedPacks = packs.filter((p) => p.sharedToTd);

  const send = () => {
    if (!draft.trim()) return;
    sendTdMessage(channel.id, draft);
    setDraft('');
  };

  if (isMobileMode) {
    return (
      <div className="mob-td-immersive">
        <div className="mob-td-head">
          <select
            className="select"
            style={{ height: 34, width: 'auto', minWidth: 132 }}
            value={channel.id}
            onChange={(e) => setActiveChId(e.target.value)}
            aria-label="Choisir un salon TD"
          >
            {channels.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <div className="seg quiet">
            <button type="button" className={subTab === 'chat' ? 'active' : ''} onClick={() => setSubTab('chat')}>
              Chat
            </button>
            <button type="button" className={subTab === 'packs' ? 'active' : ''} onClick={() => setSubTab('packs')}>
              Packs ({sharedPacks.length})
            </button>
          </div>
        </div>

        {subTab === 'chat' ? (
          <>
            <div className="chat-feed" style={{ padding: '14px 16px' }}>
              {channel.messages.map((m) => {
                const pack = m.sharedPackId ? packs.find((p) => p.id === m.sharedPackId) : null;
                return (
                  <div key={m.id} className="msg">
                    <div className="avatar">{m.author.slice(0, 2).toUpperCase()}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="msg-head">
                        <span className="msg-author">{m.author}</span>
                        <span className="mono dim" style={{ fontSize: 11 }}>{m.at}</span>
                      </div>
                      <p className="msg-text">{m.text}</p>
                      {pack && (
                        <div className="shared-pack">
                          <div>
                            <div style={{ fontWeight: 600, fontSize: 13 }}>{pack.title}</div>
                            <div className="mono dim" style={{ fontSize: 11.5 }}>{pack.questions.length} questions</div>
                          </div>
                          <button type="button" className="btn btn-brand btn-sm" onClick={() => startQcmSession(pack.id, 'train')}>
                            Lancer
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="chat-compose" style={{ paddingBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}>
              <input
                className="input pill"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={`Message dans ${channel.name}…`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') send();
                }}
              />
              <button type="button" className="btn btn-brand btn-sm" onClick={send}>
                <Send className="ic-sm" />
              </button>
            </div>
          </>
        ) : (
          <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {sharedPacks.map((p) => (
              <div key={p.id} className="shared-pack" style={{ marginTop: 0 }}>
                <div>
                  <div style={{ fontWeight: 600 }}>{p.title}</div>
                  <div className="mono dim" style={{ fontSize: 12 }}>{p.questions.length} questions</div>
                </div>
                <button type="button" className="btn btn-brand btn-sm" onClick={() => startQcmSession(p.id, 'train')}>
                  Lancer
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="page-wrap">
      <header className="page-head">
        <div className="page-head-left">
          <h1 className="page-h1">Canal {profile.tdGroup}</h1>
          <span className="status-txt is-brand">
            <i />Mode Démo · Privé {profile.tdGroup} · Identité : {profile.firstName} {profile.lastName}
          </span>
        </div>
        <div className="seg quiet">
          <button type="button" className={subTab === 'chat' ? 'active' : ''} onClick={() => setSubTab('chat')}>
            Discussion
          </button>
          <button type="button" className={subTab === 'packs' ? 'active' : ''} onClick={() => setSubTab('packs')}>
            Packs QCM ({sharedPacks.length})
          </button>
        </div>
      </header>

      <div className="td-shell">
        <nav className="flat-rail">
          {channels.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`rail-btn ${c.id === channel.id ? 'active' : ''}`}
              onClick={() => setActiveChId(c.id)}
            >
              <span className="name">{c.name}</span>
              {c.unread > 0 && <span className="cnt">{c.unread}</span>}
            </button>
          ))}
        </nav>

        {subTab === 'chat' ? (
          <div className="chat-panel">
            <div className="chat-feed">
              {channel.messages.map((m) => {
                const pack = m.sharedPackId ? packs.find((p) => p.id === m.sharedPackId) : null;
                return (
                  <div key={m.id} className="msg">
                    <div className="avatar">{m.author.slice(0, 2).toUpperCase()}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="msg-head">
                        <span className="msg-author">{m.author}</span>
                        <span className="mono dim" style={{ fontSize: 11 }}>{m.at}</span>
                      </div>
                      <p className="msg-text">{m.text}</p>
                      {pack && (
                        <div className="shared-pack">
                          <div>
                            <div style={{ fontWeight: 600, fontSize: 13 }}>{pack.title}</div>
                            <div className="mono dim" style={{ fontSize: 11.5 }}>{pack.questions.length} questions · Palier TD vérifié</div>
                          </div>
                          <button
                            type="button"
                            className="btn btn-brand btn-sm"
                            onClick={() => startQcmSession(pack.id, 'train')}
                          >
                            Lancer le QCM
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="chat-compose">
              <input
                className="input pill"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={`Écrire dans ${channel.name} en tant que ${profile.firstName} ${profile.lastName}…`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') send();
                }}
              />
              <button type="button" className="btn btn-brand" onClick={send}>
                <Send className="ic-sm" /> Envoyer
              </button>
            </div>
          </div>
        ) : (
          <div className="panel">
            <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="dim" style={{ fontSize: 12.5 }}>
                Seuls les packs complets aux paliers 50 / 100 / 250 / 1 000 questions sont autorisés dans le Canal TD.
              </div>
              {sharedPacks.map((p) => (
                <div key={p.id} className="shared-pack" style={{ marginTop: 0 }}>
                  <div>
                    <div style={{ fontWeight: 600 }}>{p.title}</div>
                    <div className="mono dim" style={{ fontSize: 12 }}>{p.questions.length} questions</div>
                  </div>
                  <button type="button" className="btn btn-brand btn-sm" onClick={() => startQcmSession(p.id, 'train')}>
                    S’entraîner
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function ProjectsView() {
  const demoMode = useAppStore((s) => s.demoMode);
  const profile = useAppStore((s) => s.profile);
  const projects = useAppStore((s) => s.projects);
  const toggleProjectTask = useAppStore((s) => s.toggleProjectTask);
  const addProjectTask = useAppStore((s) => s.addProjectTask);
  const sendProjectMessage = useAppStore((s) => s.sendProjectMessage);
  const showToast = useAppStore((s) => s.showToast);

  const [newTask, setNewTask] = useState('');
  const [newMsg, setNewMsg] = useState('');

  if (!demoMode || projects.length === 0) {
    return (
      <div className="page-wrap" style={{ maxWidth: 780 }}>
        <header className="page-head">
          <div className="page-head-left">
            <h1 className="page-h1">Projets</h1>
            <span className="status-txt"><i />Bientôt disponible · v6.1 Supabase</span>
          </div>
          <a href="https://projets-ece.fr/" target="_blank" rel="noreferrer" className="btn btn-brand btn-sm">
            Projets ECE <ExternalLink className="ic-sm" />
          </a>
        </header>

        <div className="panel">
          <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
              <Lock className="ic-sm" style={{ color: 'var(--brand)' }} />
              Groupes de projet en attente du serveur collaboratif (Lot 2)
            </div>
            <p className="muted" style={{ margin: 0, lineHeight: 1.65 }}>
              Cet espace regroupera tes équipes de projet (tâches à cases rondes, code d’invitation, mini-chat sous ton
              <strong> Pseudo Projets</strong> distinct du Canal TD) relié à <span className="mono">projets-ece.fr</span>.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const proj = projects[0];

  return (
    <div className="page-wrap">
      <header className="page-head">
        <div className="page-head-left">
          <h1 className="page-h1">Projets</h1>
          <span className="muted" style={{ fontSize: 13 }}>
            Identité affichée dans Projets : <span className="mono" style={{ color: 'var(--brand)' }}>@{profile.pseudo}</span> · Code d’invitation : <span className="mono">{proj.inviteCode}</span>
          </span>
        </div>
        <div className="page-head-right">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              void navigator.clipboard?.writeText(proj.inviteCode);
              showToast(`Code ${proj.inviteCode} copié`);
            }}
          >
            Copier le code
          </button>
          <a href="https://projets-ece.fr/" target="_blank" rel="noreferrer" className="btn btn-brand btn-sm">
            Projets ECE <ExternalLink className="ic-sm" />
          </a>
        </div>
      </header>

      <div className="equal-col">
        <div className="panel">
          <div className="panel-head">
            <span style={{ fontWeight: 600 }}>{proj.name} — Tâches</span>
            <span className="mono dim" style={{ fontSize: 11.5 }}>{proj.members.join(' · ')}</span>
          </div>
          <div className="panel-pad">
            {proj.tasks.map((t) => (
              <div key={t.id} className={`row hoverable ${t.done ? 'done' : ''}`}>
                <button
                  type="button"
                  className={`chk ${t.done ? 'checked' : ''}`}
                  onClick={() => toggleProjectTask(proj.id, t.id)}
                  aria-label={t.title}
                >
                  {t.done && <Check size={10} strokeWidth={3} />}
                </button>
                <div className="row-body">
                  <div className="row-title">{t.title}</div>
                </div>
                <span className="mono dim" style={{ fontSize: 11.5 }}>{t.assignee}</span>
              </div>
            ))}
            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <input
                className="input pill"
                value={newTask}
                onChange={(e) => setNewTask(e.target.value)}
                placeholder="Ajouter une tâche…"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newTask.trim()) {
                    addProjectTask(proj.id, newTask);
                    setNewTask('');
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-brand"
                onClick={() => {
                  if (!newTask.trim()) return;
                  addProjectTask(proj.id, newTask);
                  setNewTask('');
                }}
              >
                Ajouter
              </button>
            </div>
          </div>
        </div>

        <div className="chat-panel" style={{ height: 460 }}>
          <div className="panel-head">
            <span style={{ fontWeight: 600 }}>Discussion d’équipe (sous @{profile.pseudo})</span>
          </div>
          <div className="chat-feed">
            {proj.messages.map((m) => (
              <div key={m.id} className="msg">
                <div className="avatar">{m.author.replace('@', '').slice(0, 2).toUpperCase()}</div>
                <div>
                  <div className="msg-head">
                    <span className="msg-author mono">{m.author}</span>
                    <span className="mono dim" style={{ fontSize: 11 }}>{m.at}</span>
                  </div>
                  <p className="msg-text">{m.text}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="chat-compose">
            <input
              className="input pill"
              value={newMsg}
              onChange={(e) => setNewMsg(e.target.value)}
              placeholder={`Message en tant que @${profile.pseudo}…`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newMsg.trim()) {
                  sendProjectMessage(proj.id, newMsg);
                  setNewMsg('');
                }
              }}
            />
            <button
              type="button"
              className="btn btn-brand"
              onClick={() => {
                if (!newMsg.trim()) return;
                sendProjectMessage(proj.id, newMsg);
                setNewMsg('');
              }}
            >
              Envoyer
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AssosView() {
  return (
    <div className="page-wrap" style={{ maxWidth: 780 }}>
      <header className="page-head">
        <div className="page-head-left">
          <h1 className="page-h1">Associations ECE</h1>
          <span className="status-txt"><i />En attente de connexion à Glyps</span>
        </div>
        <a
          href="https://ece.glyps.fr/portal/home"
          target="_blank"
          rel="noreferrer"
          className="btn btn-brand btn-sm"
        >
          Ouvrir Glyps <ExternalLink className="ic-sm" />
        </a>
      </header>

      <div className="panel">
        <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
            <Lock className="ic-sm" style={{ color: 'var(--brand)' }} />
            Intégration Glyps prévue (bientôt disponible)
          </div>
          <p className="muted" style={{ margin: 0, lineHeight: 1.65 }}>
            Cet espace regroupera les actualités, événements et adhésions des associations ECE depuis{' '}
            <span className="mono">ece.glyps.fr</span>. Les badges d’associations sur <strong>Mon profil</strong> seront
            automatiquement débloqués uniquement pour les associations où ta <strong>cotisation est payée et vérifiée sur Glyps</strong>.
          </p>
        </div>
      </div>
    </div>
  );
}
