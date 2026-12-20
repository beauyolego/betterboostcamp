import { useEffect, useMemo, useState } from 'react';
import { Command } from 'cmdk';
import {
  BookOpen,
  Calendar,
  CheckSquare,
  FileText,
  GraduationCap,
  HeartHandshake,
  Mail,
  Search,
  Settings,
  Sparkles,
  User,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { searchWorkspace } from '@/lib/search';

export function CommandPalette() {
  const open = useAppStore((s) => s.cmdOpen);
  const setOpen = useAppStore((s) => s.setCmdOpen);
  const files = useAppStore((s) => s.files);
  const packs = useAppStore((s) => s.packs);
  const homeworks = useAppStore((s) => s.homeworks);
  const mails = useAppStore((s) => s.mails);
  const subjects = useAppStore((s) => s.subjects);
  const setView = useAppStore((s) => s.setView);
  const openPdfReader = useAppStore((s) => s.openPdfReader);
  const startQcmSession = useAppStore((s) => s.startQcmSession);
  const openMail = useAppStore((s) => s.openMail);
  const setSupportModalOpen = useAppStore((s) => s.setSupportModalOpen);

  const [query, setQuery] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!useAppStore.getState().cmdOpen);
      } else if (e.key === 'Escape' && useAppStore.getState().cmdOpen) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setOpen]);

  const results = useMemo(
    () => searchWorkspace(query, { files, packs, homeworks, mails, subjects }),
    [query, files, packs, homeworks, mails, subjects]
  );

  if (!open) return null;

  const runAndClose = (fn: () => void) => {
    fn();
    setQuery('');
    setOpen(false);
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Palette de commandes et recherche PDF"
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <Command className="cmd-box" shouldFilter={false}>
        <div className="cmd-input-wrap">
          <Search className="ic dim" />
          <Command.Input
            autoFocus
            value={query}
            onValueChange={setQuery}
            placeholder="Rechercher dans tous les PDF hors ligne, QCM, mails, vues…"
          />
          <kbd>Échap</kbd>
        </div>

        <Command.List className="cmd-results">
          {results.pdfHits.length > 0 && (
            <Command.Group heading="Recherche plein texte dans vos PDF (hors ligne)" className="cmd-group-wrap">
              <div className="cmd-group">Dans vos cours PDF (hors ligne)</div>
              {results.pdfHits.map((hit) => (
                <Command.Item
                  key={`${hit.fileId}-${hit.page}`}
                  value={`${hit.fileTitle} ${hit.heading}`}
                  className="cmd-item"
                  onSelect={() => runAndClose(() => openPdfReader(hit.fileId, hit.page))}
                >
                  <FileText className="ic-sm" style={{ color: 'var(--brand)' }} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {hit.fileTitle}
                    </div>
                    <div className="dim" style={{ fontSize: 11.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {hit.snippet}
                    </div>
                  </div>
                  <span className="meta mono">p. {hit.page}</span>
                </Command.Item>
              ))}
            </Command.Group>
          )}

          {results.packs.length > 0 && (
            <Command.Group>
              <div className="cmd-group">Packs QCM</div>
              {results.packs.map((pack) => (
                <Command.Item
                  key={pack.id}
                  value={pack.title}
                  className="cmd-item"
                  onSelect={() => runAndClose(() => startQcmSession(pack.id, 'train'))}
                >
                  <Sparkles className="ic-sm" style={{ color: 'var(--brand)' }} />
                  <span>{pack.title}</span>
                  <span className="meta mono">{pack.questions.length} q.</span>
                </Command.Item>
              ))}
            </Command.Group>
          )}

          {results.mails.length > 0 && (
            <Command.Group>
              <div className="cmd-group">Mails importants</div>
              {results.mails.map((m) => (
                <Command.Item
                  key={m.id}
                  value={m.subject}
                  className="cmd-item"
                  onSelect={() => runAndClose(() => openMail(m.id))}
                >
                  <Mail className="ic-sm" />
                  <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.subject}</span>
                  <span className="meta mono">{m.priority}</span>
                </Command.Item>
              ))}
            </Command.Group>
          )}

          <Command.Group>
            <div className="cmd-group">Actions & Navigation rapide</div>
            <Command.Item className="cmd-item" onSelect={() => runAndClose(() => setView('courses'))}>
              <BookOpen className="ic-sm" /> Ouvrir les Cours & PDF <span className="meta">Cours</span>
            </Command.Item>
            <Command.Item className="cmd-item" onSelect={() => runAndClose(() => setView('calendar'))}>
              <Calendar className="ic-sm" /> Emploi du temps & export .ics <span className="meta">EDT</span>
            </Command.Item>
            <Command.Item className="cmd-item" onSelect={() => runAndClose(() => setView('grades'))}>
              <GraduationCap className="ic-sm" /> Simulateur de note cible (Mode B) <span className="meta">Notes</span>
            </Command.Item>
            <Command.Item className="cmd-item" onSelect={() => runAndClose(() => setView('homework'))}>
              <CheckSquare className="ic-sm" /> Voir tous les devoirs <span className="meta">Devoirs</span>
            </Command.Item>
            <Command.Item className="cmd-item" onSelect={() => runAndClose(() => setView('profile'))}>
              <User className="ic-sm" /> Mon profil & badges <span className="meta">Profil</span>
            </Command.Item>
            <Command.Item className="cmd-item" onSelect={() => runAndClose(() => setView('settings'))}>
              <Settings className="ic-sm" /> Paramètres & Guide clés API gratuites <span className="meta">API</span>
            </Command.Item>
            <Command.Item className="cmd-item" onSelect={() => runAndClose(() => setSupportModalOpen(true))}>
              <HeartHandshake className="ic-sm" style={{ color: 'var(--err)' }} /> Signer la feuille de soutien étudiant <span className="meta">Pétition</span>
            </Command.Item>
          </Command.Group>
        </Command.List>
      </Command>
    </div>
  );
}
