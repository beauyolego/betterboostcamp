import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  ChevronDown,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  HardDrive,
  HeartHandshake,
  Lock,
  QrCode,
  RefreshCw,
  Smartphone,
  Trash2,
  Wifi,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import {
  buildQrTransferPayload,
  decodeTransferToken,
  encodeTransferLink,
  parseSizeLabelToMb,
} from '@/lib/mobileTransfer';

const FREE_PROVIDERS = [
  {
    id: 'gemini' as const,
    name: 'Google Gemini',
    badge: 'Recommandé · Multimodal',
    url: 'https://aistudio.google.com/apikey',
    prefix: 'AIza…',
    steps: [
      'Ouvre Google AI Studio avec ton compte Google (zéro carte bancaire).',
      'Clique sur « Create API key » puis copie la clé commençant par AIza.',
      'Colle la clé ci-dessous : le modèle optimal et la lecture de schémas s’activent automatiquement.',
    ],
  },
  {
    id: 'groq' as const,
    name: 'Groq',
    badge: 'Ultra rapide · Gratuit',
    url: 'https://console.groq.com/keys',
    prefix: 'gsk_…',
    steps: [
      'Crée un compte gratuit sur Groq Console (zéro CB).',
      'Génère une clé API dans API Keys (préfixe gsk_).',
      'Colle la clé ci-dessous pour générer un lot de 15 QCM en quelques secondes.',
    ],
  },
  {
    id: 'github' as const,
    name: 'GitHub Models',
    badge: 'Étudiant ECE · Pack',
    url: 'https://github.com/settings/personal-access-tokens',
    prefix: 'github_pat_…',
    steps: [
      'Ouvre GitHub Fine-grained Personal Access Tokens avec ton compte GitHub.',
      'Active uniquement la permission « models:read » (aucun accès à tes dépôts).',
      'Copie le token github_pat_ et colle-le ci-dessous.',
    ],
  },
];

export function SettingsView() {
  const profile = useAppStore((s) => s.profile);
  const subjects = useAppStore((s) => s.subjects);
  const files = useAppStore((s) => s.files);
  const packs = useAppStore((s) => s.packs);
  const apiSettings = useAppStore((s) => s.apiSettings);
  const storageSettings = useAppStore((s) => s.storageSettings);
  const supportSignatures = useAppStore((s) => s.supportSignatures);
  const updateApiSettings = useAppStore((s) => s.updateApiSettings);
  const updateStorageSettings = useAppStore((s) => s.updateStorageSettings);
  const toggleOneDriveSubject = useAppStore((s) => s.toggleOneDriveSubject);
  const triggerOneDriveSync = useAppStore((s) => s.triggerOneDriveSync);
  const clearPwaCache = useAppStore((s) => s.clearPwaCache);
  const receiveQrTransfer = useAppStore((s) => s.receiveQrTransfer);
  const setSupportModalOpen = useAppStore((s) => s.setSupportModalOpen);
  const resetAllLocalData = useAppStore((s) => s.resetAllLocalData);
  const showToast = useAppStore((s) => s.showToast);

  const [subTab, setSubTab] = useState<'general' | 'storage'>('general');
  const [tdRequested, setTdRequested] = useState(false);

  // Direct PC -> Phone QR transfer state
  const [qrMode, setQrMode] = useState<'send' | 'receive'>('send');
  const [selectedTransferFileIds, setSelectedTransferFileIds] = useState<string[]>(['f1', 'f4']);
  const [qrPayload, setQrPayload] = useState(() =>
    buildQrTransferPayload({
      senderEmail: profile.email,
      fileIds: ['f1', 'f4'],
      packIds: ['p-ml'],
    })
  );
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [receiveTokenInput, setReceiveTokenInput] = useState('');

  const currentProvider =
    FREE_PROVIDERS.find((p) => p.id === apiSettings.primaryProvider) ?? FREE_PROVIDERS[0];

  const totalLocalMb = useMemo(
    () =>
      files
        .filter((f) => f.offline)
        .reduce((acc, f) => acc + parseSizeLabelToMb(f.sizeLabel), 0)
        .toFixed(1)
        .replace('.', ','),
    [files]
  );

  const transferLink = useMemo(() => {
    const base = typeof window !== 'undefined' ? window.location.href : 'https://beauyolego.github.io/betterboostcamp/';
    return encodeTransferLink(qrPayload, base);
  }, [qrPayload]);

  useEffect(() => {
    if (subTab !== 'storage' || qrMode !== 'send') return;
    void QRCode.toDataURL(transferLink, {
      width: 176,
      margin: 1,
      color: { dark: '#111614', light: '#ffffff' },
    }).then(setQrDataUrl);
  }, [subTab, qrMode, transferLink]);

  const regenerateQr = (nextIds: string[]) => {
    setSelectedTransferFileIds(nextIds);
    setQrPayload(
      buildQrTransferPayload({
        senderEmail: profile.email,
        fileIds: nextIds,
        packIds: packs.slice(0, 1).map((p) => p.id),
      })
    );
  };

  const handleReceiveSubmit = () => {
    const raw = receiveTokenInput.trim();
    if (!raw) return;
    const token = raw.includes('receive=') ? raw.split('receive=')[1].split('&')[0] : raw;
    const res = decodeTransferToken(token);
    if (!res.ok) {
      showToast(res.error);
      return;
    }
    receiveQrTransfer(res.payload.fileIds, res.payload.sender);
    setReceiveTokenInput('');
  };

  const exportProfileJson = () => {
    const safeExport = {
      exportedAt: new Date().toISOString(),
      profile,
      storageSettings,
      note: 'Les clés API personnelles sont toujours exclues des exports.',
    };
    const blob = new Blob([JSON.stringify(safeExport, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'betterboostcamp-profil.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Profil exporté (.json) — clés API exclues');
  };

  return (
    <div className="page-wrap">
      <header className="page-head">
        <div className="page-head-left">
          <h1 className="page-h1">Paramètres</h1>
          <div className="seg">
            <button type="button" className={subTab === 'general' ? 'active' : ''} onClick={() => setSubTab('general')}>
              Général & API
            </button>
            <button type="button" className={subTab === 'storage' ? 'active' : ''} onClick={() => setSubTab('storage')}>
              Stockage & Mobile
            </button>
          </div>
        </div>
        <span className="muted" style={{ fontSize: 12.5 }}>
          {subTab === 'general'
            ? 'Clés API 100 % locales, profil vérifié Boostcamp et RGPD'
            : 'PC 100 % local par défaut · Partage mobile opt-in (OneDrive, PWA & QR)'}
        </span>
      </header>

      {subTab === 'general' ? (
        <div className="equal-col">
          {/* Colonne gauche : Compte vérifié, Portails, Sauvegarde & RGPD */}
          <div className="col-stack" style={{ gap: 24 }}>
            <section className="panel">
              <div className="panel-head">
                <span style={{ fontWeight: 600 }}>Identité & groupe de TD</span>
                <span className="status-txt is-brand"><i />Vérifié Boostcamp</span>
              </div>
              <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="grid-2">
                  <div className="field">
                    <label>Prénom & Nom (déduits)</label>
                    <input className="input" readOnly value={`${profile.firstName} ${profile.lastName}`} />
                  </div>
                  <div className="field">
                    <label>E-mail ECE</label>
                    <input className="input mono" readOnly value={profile.email} />
                  </div>
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '11px 14px',
                    borderRadius: 12,
                    background: 'var(--recessed)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Lock className="ic-sm" style={{ color: 'var(--brand)' }} />
                    <span style={{ fontSize: 13 }}>
                      <strong>{profile.tdGroup}</strong> · Verrouillé par vérification Boostcamp
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={tdRequested}
                    onClick={() => {
                      setTdRequested(true);
                      showToast('Demande de changement de TD envoyée à la modération');
                    }}
                  >
                    {tdRequested ? 'Demande envoyée' : 'Changer'}
                  </button>
                </div>
              </div>
            </section>

            <section className="panel">
              <div className="panel-head">
                <span style={{ fontWeight: 600 }}>Portails ECE directs</span>
              </div>
              <div className="panel-pad" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {[
                  { label: 'Boostcamp', url: 'https://boostcamp.omneseducation.com/' },
                  { label: 'Pronote Campus', url: 'https://campus.ece.fr/' },
                  { label: 'Outlook', url: 'https://outlook.office.com/' },
                  { label: 'Projets ECE', url: 'https://projets-ece.fr/' },
                  { label: 'Glyps (Assos)', url: 'https://ece.glyps.fr/portal/home' },
                ].map((link) => (
                  <a key={link.label} href={link.url} target="_blank" rel="noreferrer" className="btn btn-sm">
                    {link.label} <ExternalLink className="ic-sm" />
                  </a>
                ))}
              </div>
            </section>

            <section className="panel">
              <div className="panel-head">
                <span style={{ fontWeight: 600 }}>Sauvegarde & confidentialité (RGPD)</span>
              </div>
              <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 500 }}>Exporter le profil (.json)</div>
                    <div className="dim" style={{ fontSize: 12 }}>Les clés API ne sont jamais incluses dans l’export.</div>
                  </div>
                  <button type="button" className="btn btn-sm" onClick={exportProfileJson}>
                    <Download className="ic-sm" /> Exporter
                  </button>
                </div>

                <div
                  style={{
                    borderTop: '1px solid var(--line-soft)',
                    paddingTop: 14,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 500 }}>Supprimer mes données locales</div>
                    <div className="dim" style={{ fontSize: 12 }}>Efface instantanément IndexedDB et réinitialise la session.</div>
                  </div>
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => void resetAllLocalData()}>
                    <Trash2 className="ic-sm" /> Réinitialiser
                  </button>
                </div>
              </div>
            </section>
          </div>

          {/* Colonne droite : Guide complet clés API gratuites + Bouton rouge symétrique Soutien */}
          <div className="col-stack" style={{ gap: 24 }}>
            <section className="panel">
              <div className="panel-head">
                <span style={{ fontWeight: 600 }}>Guide complet — Clés API gratuites (sans CB)</span>
                <span className="dim mono" style={{ fontSize: 11.5 }}>Stockage local</span>
              </div>
              <div className="panel-pad">
                <div className="api-card-grid">
                  {FREE_PROVIDERS.map((prov) => (
                    <button
                      key={prov.id}
                      type="button"
                      className={`api-prov-card ${apiSettings.primaryProvider === prov.id ? 'active' : ''}`}
                      onClick={() => updateApiSettings({ primaryProvider: prov.id })}
                    >
                      <span style={{ fontWeight: 600, fontSize: 13 }}>{prov.name}</span>
                      <span className="dim" style={{ fontSize: 11 }}>{prov.badge}</span>
                    </button>
                  ))}
                </div>

                <div className="api-steps">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 13 }}>Configurer {currentProvider.name} en 30 secondes</strong>
                    <a href={currentProvider.url} target="_blank" rel="noreferrer" className="btn btn-brand btn-sm">
                      Obtenir ma clé gratuite <ExternalLink className="ic-sm" />
                    </a>
                  </div>
                  <ol>
                    {currentProvider.steps.map((st, idx) => (
                      <li key={idx}>{st}</li>
                    ))}
                  </ol>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div className="field">
                    <label htmlFor="api-key-main">Clé API principale ({currentProvider.prefix})</label>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        id="api-key-main"
                        type="password"
                        className="input mono"
                        value={apiSettings.primaryKey}
                        onChange={(e) => updateApiSettings({ primaryKey: e.target.value })}
                        placeholder={`Coller votre clé ${currentProvider.prefix}`}
                      />
                      <button
                        type="button"
                        className="btn"
                        onClick={() =>
                          showToast(
                            apiSettings.primaryKey.trim()
                              ? `Clé ${currentProvider.name} prête (stockée localement)`
                              : 'Colle une clé gratuite ou utilise le pont 1-clic ChatGPT/Gemini'
                          )
                        }
                      >
                        Tester
                      </button>
                    </div>
                  </div>

                  <div className="field">
                    <label htmlFor="api-key-backup">Clé de secours (bascule auto si quota HTTP 429)</label>
                    <input
                      id="api-key-backup"
                      type="password"
                      className="input mono"
                      value={apiSettings.backupKey}
                      onChange={(e) => updateApiSettings({ backupKey: e.target.value })}
                      placeholder="Optionnel — ex. clé Groq gsk_…"
                    />
                  </div>
                </div>

                <details className="adv-details">
                  <summary>
                    <span>Mode avancé (Mistral, OpenRouter, Ollama local, OpenAI, Anthropic)</span>
                    <ChevronDown className="ic-sm" />
                  </summary>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 6 }}>
                    <div className="grid-2">
                      <div className="field">
                        <label htmlFor="adv-prov">Fournisseur avancé</label>
                        <select
                          id="adv-prov"
                          className="select"
                          value={apiSettings.primaryProvider}
                          onChange={(e) =>
                            updateApiSettings({
                              primaryProvider: e.target.value as typeof apiSettings.primaryProvider,
                            })
                          }
                        >
                          <option value="gemini">Google Gemini (AI Studio)</option>
                          <option value="groq">Groq</option>
                          <option value="github">GitHub Models (models:read)</option>
                          <option value="mistral">Mistral Experiment</option>
                          <option value="openrouter">OpenRouter (openrouter/free)</option>
                          <option value="ollama">Ollama local (100 % hors ligne)</option>
                          <option value="openai">OpenAI</option>
                          <option value="anthropic">Anthropic</option>
                        </select>
                      </div>
                      <div className="field">
                        <label htmlFor="adv-model">Modèle personnalisé</label>
                        <input
                          id="adv-model"
                          className="input mono"
                          value={apiSettings.customModel}
                          onChange={(e) => updateApiSettings({ customModel: e.target.value })}
                        />
                      </div>
                    </div>
                    <div className="dim" style={{ fontSize: 11.5 }}>
                      Transparence : les paliers gratuits cloud peuvent utiliser les requêtes pour améliorer leurs modèles.
                      Pour une confidentialité totale, utilisez Ollama local ou l’import <span className="mono">.bbqcm</span>.
                    </div>
                  </div>
                </details>

                <div className="support-callout">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 7 }}>
                      <HeartHandshake className="ic-sm" style={{ color: 'var(--err)' }} />
                      Tu trouves la clé API pénible ?
                    </div>
                    <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>
                      Projet fait sans budget (0 €) · {supportSignatures.length} étudiants ont déjà signé pour une IA intégrée sans clé.
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-support-red btn-sm"
                    onClick={() => setSupportModalOpen(true)}
                  >
                    Soutenir le projet
                  </button>
                </div>
              </div>
            </section>
          </div>
        </div>
      ) : (
        /* ================= SOUS-ONGLET STOCKAGE & PARTAGE MOBILE ================= */
        <div className="equal-col">
          {/* Colonne gauche : Stockage local PC + Opt-in OneDrive ECE 1 To */}
          <div className="col-stack" style={{ gap: 24 }}>
            <section className="panel">
              <div className="panel-head">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                  <HardDrive className="ic-sm" style={{ color: 'var(--brand)' }} />
                  Stockage local PC (par défaut)
                </span>
                <span className="mono dim" style={{ fontSize: 12 }}>{totalLocalMb} Mo en cache</span>
              </div>
              <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <p className="muted" style={{ margin: '0 0 6px', fontSize: 12.5 }}>
                  Sur ordinateur, tes cours restent stockés localement dans IndexedDB. Aucun fichier PDF n’est envoyé en ligne sans ton accord.
                </p>
                {subjects.slice(0, 4).map((s) => {
                  const sFiles = files.filter((f) => f.subjectId === s.id);
                  const mb = sFiles
                    .reduce((acc, f) => acc + parseSizeLabelToMb(f.sizeLabel), 0)
                    .toFixed(1)
                    .replace('.', ',');
                  return (
                    <div key={s.id} className="row lined">
                      <span className="sdot" style={{ ['--dot' as string]: s.dot }} />
                      <span className="row-body" style={{ fontSize: 13 }}>{s.name}</span>
                      <span className="mono dim" style={{ fontSize: 12 }}>{sFiles.length} fich. · {mb} Mo</span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Mode 1 : Partage mobile opt-in via OneDrive ECE 1 To */}
            <section className="panel">
              <div className="panel-head">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                  <Cloud className="ic-sm" style={{ color: 'var(--brand)' }} />
                  Partage avec la version mobile (OneDrive ECE 1 To)
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={storageSettings.mobileShareEnabled}
                  aria-label="Activer le partage avec la version mobile"
                  className="switch"
                  onClick={() =>
                    updateStorageSettings({ mobileShareEnabled: !storageSettings.mobileShareEnabled })
                  }
                />
              </div>

              <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <p className="muted" style={{ margin: 0, fontSize: 13, lineHeight: 1.6 }}>
                  Active ce bouton glissant pour synchroniser tes PDF depuis ton PC vers <strong style={{ color: 'var(--text)' }}>ton propre OneDrive ECE (1 To gratuit)</strong> dans{' '}
                  <span className="mono">/BetterBoostcamp-Cours/</span>. Zéro octet sur nos serveurs, accessible instantanément sur ton téléphone.
                </p>

                {storageSettings.mobileShareEnabled ? (
                  <>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                      <div className="seg quiet">
                        <button
                          type="button"
                          className={storageSettings.oneDriveScope === 'all' ? 'active' : ''}
                          onClick={() => updateStorageSettings({ oneDriveScope: 'all' })}
                        >
                          Toutes les matières
                        </button>
                        <button
                          type="button"
                          className={storageSettings.oneDriveScope === 'selected' ? 'active' : ''}
                          onClick={() => updateStorageSettings({ oneDriveScope: 'selected' })}
                        >
                          Sélection par matière
                        </button>
                      </div>
                      <button type="button" className="btn btn-brand btn-sm" onClick={triggerOneDriveSync}>
                        <RefreshCw className="ic-sm" /> Synchroniser
                      </button>
                    </div>

                    {storageSettings.oneDriveScope === 'selected' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        {subjects.map((s) => {
                          const checked = storageSettings.oneDriveSubjectIds.includes(s.id);
                          return (
                            <div key={s.id} className="row clickable" onClick={() => toggleOneDriveSubject(s.id)}>
                              <span className={`chk ${checked ? 'checked' : ''}`}>
                                {checked && <Check size={10} strokeWidth={3} />}
                              </span>
                              <span className="sdot" style={{ ['--dot' as string]: s.dot }} />
                              <span className="row-body" style={{ fontSize: 13 }}>{s.name}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="status-txt is-brand">
                      <i />
                      {storageSettings.lastOneDriveSync
                        ? `Dernière synchro OneDrive ECE : ${storageSettings.lastOneDriveSync}`
                        : 'Prêt · Compte @edu.ece.fr (1 To OneDrive inclus)'}
                    </div>
                  </>
                ) : (
                  <div className="dim" style={{ fontSize: 12.5 }}>
                    Désactivé par défaut — ton PC fonctionne 100 % en local. Sur mobile, les liens Boostcamp + cache PWA et le QR code restent disponibles.
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Colonne droite : Mode 2 (Boostcamp + PWA offline) & Mode 3 (QR Direct PC -> Téléphone) */}
          <div className="col-stack" style={{ gap: 24 }}>
            <section className="panel">
              <div className="panel-head">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                  <Smartphone className="ic-sm" style={{ color: 'var(--brand)' }} />
                  Lien Boostcamp + Cache hors ligne PWA
                </span>
                <span className="mono dim" style={{ fontSize: 11.5 }}>
                  {storageSettings.pwaCachedFileIds.length} PDF en cache
                </span>
              </div>
              <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="row lined" style={{ padding: '4px 0 12px' }}>
                  <div className="row-body">
                    <div className="row-title" style={{ fontSize: 13.5 }}>Mise en cache PWA automatique sur mobile</div>
                    <div className="row-sub">
                      Chaque PDF ouvert via le lien direct Boostcamp est sauvegardé sur ton téléphone pour le lire sans réseau dans le métro.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={storageSettings.pwaAutoCache}
                    className="switch"
                    onClick={() => updateStorageSettings({ pwaAutoCache: !storageSettings.pwaAutoCache })}
                  />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <span className="status-txt is-brand"><i />PWA installable (« Ajouter à l’écran d’accueil »)</span>
                  <button type="button" className="btn btn-sm" onClick={clearPwaCache}>
                    Vider le cache PWA
                  </button>
                </div>
              </div>
            </section>

            {/* Mode 3 : Transfert direct PC -> Téléphone (QR code / WebRTC) */}
            <section className="panel">
              <div className="panel-head">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                  <QrCode className="ic-sm" style={{ color: 'var(--brand)' }} />
                  Transfert direct PC → téléphone (QR / WebRTC)
                </span>
                <div className="seg quiet">
                  <button type="button" className={qrMode === 'send' ? 'active' : ''} onClick={() => setQrMode('send')}>
                    Envoyer
                  </button>
                  <button type="button" className={qrMode === 'receive' ? 'active' : ''} onClick={() => setQrMode('receive')}>
                    Recevoir
                  </button>
                </div>
              </div>

              <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {qrMode === 'send' ? (
                  <>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      {files.slice(0, 4).map((f) => {
                        const checked = selectedTransferFileIds.includes(f.id);
                        return (
                          <div
                            key={f.id}
                            className="row clickable"
                            onClick={() => {
                              const next = checked
                                ? selectedTransferFileIds.filter((x) => x !== f.id)
                                : [...selectedTransferFileIds, f.id];
                              regenerateQr(next);
                            }}
                          >
                            <span className={`chk ${checked ? 'checked' : ''}`}>
                              {checked && <Check size={10} strokeWidth={3} />}
                            </span>
                            <div className="row-body">
                              <div className="row-title" style={{ fontSize: 13 }}>{f.title}</div>
                            </div>
                            <span className="mono dim" style={{ fontSize: 11.5 }}>{f.sizeLabel}</span>
                          </div>
                        );
                      })}
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 16,
                        padding: 14,
                        borderRadius: 14,
                        background: 'var(--recessed)',
                      }}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1, minWidth: 0 }}>
                        <span className="sec-over is-brand">Code d’appairage chiffré (5 min)</span>
                        <span className="mono" style={{ fontSize: 22, fontWeight: 600 }}>{qrPayload.code}</span>
                        <span className="dim" style={{ fontSize: 12 }}>
                          {selectedTransferFileIds.length} support(s) sélectionnés · Transfert direct WebRTC DTLS (0 octet stocké serveur).
                        </span>
                        <div className="toolbar-grp" style={{ marginTop: 4 }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => {
                              void navigator.clipboard?.writeText(transferLink);
                              showToast('Lien d’appairage QR copié');
                            }}
                          >
                            <Copy className="ic-sm" /> Copier le lien
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => regenerateQr(selectedTransferFileIds)}
                          >
                            Nouveau code
                          </button>
                        </div>
                      </div>
                      {qrDataUrl && (
                        <div style={{ background: '#ffffff', padding: 8, borderRadius: 12, flexShrink: 0 }}>
                          <img src={qrDataUrl} alt="QR transfert direct téléphone" style={{ width: 108, height: 108, display: 'block' }} />
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12, color: 'var(--text-dim)' }}>
                      <Wifi className="ic-sm" style={{ marginTop: 2 }} />
                      <span>
                        Astuce campus : si le Wi-Fi de l’école bloque le P2P local (AP Isolation), utilise le partage de connexion 4G/5G ou active OneDrive ECE ci-contre.
                      </span>
                    </div>
                  </>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                      Colle un lien d’appairage généré sur ton PC (ou scanne son QR code depuis ton téléphone) pour importer immédiatement les cours en cache hors ligne PWA.
                    </p>
                    <input
                      className="input mono"
                      value={receiveTokenInput}
                      onChange={(e) => setReceiveTokenInput(e.target.value)}
                      placeholder="Coller le lien #/app?receive=… ou le jeton"
                    />
                    <div className="toolbar-grp">
                      <button type="button" className="btn btn-brand btn-sm" onClick={handleReceiveSubmit}>
                        Importer sur cet appareil
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => receiveQrTransfer(['f1', 'f3', 'f4'], profile.email)}
                      >
                        Simuler réception (3 PDF)
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
