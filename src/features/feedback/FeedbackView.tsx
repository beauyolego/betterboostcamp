import { useState } from 'react';
import { CheckCircle2, Send } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { detectPromoLevel, submitUserFeedbackCloud } from '@/lib/communityClient';

interface ChoiceQuestion {
  key: 'q1' | 'q2' | 'q3' | 'q4';
  title: string;
  options: [string, string, string];
}

const QUESTIONS: ChoiceQuestion[] = [
  {
    key: 'q1',
    title: '1. Ton ressenti global sur BetterBoostcamp ?',
    options: ['Top, je l’utilise déjà', 'Bien mais quelques bugs', 'Pas encore convaincu'],
  },
  {
    key: 'q2',
    title: '2. La synchro (Boostcamp, EDT, Notes) fonctionne-t-elle bien chez toi ?',
    options: ['Oui, tout remonte', 'Partiellement', 'Non, bloqué'],
  },
  {
    key: 'q3',
    title: '3. Qu’est-ce qui t’aide le plus au quotidien ?',
    options: ['Cours PDF hors ligne', 'QCM & révisions', 'EDT, Devoirs & Notes'],
  },
  {
    key: 'q4',
    title: '4. De quoi as-tu le plus besoin pour la suite ?',
    options: ['Forum & QCM de promo', 'Version mobile plus poussée', 'Explications IA sur les cours'],
  },
];

const LAST_SENT_STORAGE_KEY = 'bb_feedback_last_sent_at';

export function FeedbackView() {
  const profile = useAppStore((s) => s.profile);
  const cloudUserId = useAppStore((s) => s.cloudUserId);
  const cloudConnected = useAppStore((s) => s.cloudConnected);
  const setOnboardingOpen = useAppStore((s) => s.setOnboardingOpen);
  const showToast = useAppStore((s) => s.showToast);

  const [answers, setAnswers] = useState<Record<'q1' | 'q2' | 'q3' | 'q4', string>>({
    q1: '',
    q2: '',
    q3: '',
    q4: '',
  });
  const [otherDrafts, setOtherDrafts] = useState<Record<'q1' | 'q2' | 'q3' | 'q4', string>>({
    q1: '',
    q2: '',
    q3: '',
    q4: '',
  });
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const resolveAnswer = (k: 'q1' | 'q2' | 'q3' | 'q4') =>
    answers[k] === '__other__' ? `Autre : ${otherDrafts[k].trim() || '(non précisé)'}` : answers[k];

  const allAnswered = QUESTIONS.every((q) => {
    const a = answers[q.key];
    if (!a) return false;
    if (a === '__other__') return otherDrafts[q.key].trim().length > 0;
    return true;
  });

  const handleSubmit = async () => {
    if (!allAnswered) {
      showToast('Réponds aux 4 questions rapides avant d’envoyer.');
      return;
    }

    // 24h anti-spam guard
    const lastSent = Number(localStorage.getItem(LAST_SENT_STORAGE_KEY) || 0);
    if (lastSent > 0 && Date.now() - lastSent < 24 * 3_600_000 && profile.role !== 'dev') {
      showToast('Tu as déjà envoyé un retour au cours des dernières 24 h — merci !');
      setSubmitted(true);
      return;
    }

    setBusy(true);
    try {
      if (cloudConnected && cloudUserId) {
        const res = await submitUserFeedbackCloud({
          userId: cloudUserId,
          promo: detectPromoLevel(profile.promo),
          q1Feeling: resolveAnswer('q1'),
          q2Sync: resolveAnswer('q2'),
          q3Useful: resolveAnswer('q3'),
          q4Missing: resolveAnswer('q4'),
          q5Comment: comment,
        });
        if (!res.ok) {
          showToast(res.error || 'Erreur lors de l’envoi du retour');
          return;
        }
      }
      localStorage.setItem(LAST_SENT_STORAGE_KEY, String(Date.now()));
      setSubmitted(true);
      showToast('Merci pour ton retour !');
    } finally {
      setBusy(false);
    }
  };

  if (submitted) {
    return (
      <div className="page-wrap centered">
        <div className="panel panel-pad" style={{ textAlign: 'center', padding: '44px 28px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
          <CheckCircle2 size={42} style={{ color: 'var(--brand)' }} />
          <h1 className="page-h1" style={{ fontSize: 22 }}>Merci pour ton retour !</h1>
          <p className="muted" style={{ margin: 0, maxWidth: 460, fontSize: 14, lineHeight: 1.6 }}>
            Tes réponses ont bien été transmises en privé à l’équipe dev BetterBoostcamp (visibles uniquement par les développeurs). Elles nous aident directement à corriger les bugs et prioriser les prochaines améliorations.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="page-wrap centered">
      <header className="page-head">
        <div className="page-head-left">
          <h1 className="page-h1">Feedback</h1>
          <span className="muted" style={{ fontSize: 13 }}>
            5 questions rapides (30 s) · Retours privés visibles uniquement par les devs
          </span>
        </div>
      </header>

      {!cloudConnected && (
        <div className="home-sync-card" style={{ marginBottom: 22, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ fontSize: 13 }}>
            Connecte ton compte <span className="mono">@edu.ece.fr</span> pour que ton retour soit bien reçu par l’équipe dev.
          </div>
          <button type="button" className="btn btn-brand btn-sm" onClick={() => setOnboardingOpen(true)}>
            Se connecter
          </button>
        </div>
      )}

      <div className="editorial-stack">
        {QUESTIONS.map((q) => (
          <section key={q.key} className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontWeight: 600, fontSize: 14.5 }}>{q.title}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[...q.options, '__other__'].map((opt) => {
                const isSelected = answers[q.key] === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    className={`choice-card ${isSelected ? 'selected' : ''}`}
                    style={{ padding: '11px 14px', justifyContent: 'flex-start', gap: 12 }}
                    onClick={() => setAnswers((prev) => ({ ...prev, [q.key]: opt }))}
                  >
                    <span className={`round-check ${isSelected ? 'checked' : ''}`} aria-hidden="true" />
                    <span style={{ fontSize: 13.5 }}>{opt === '__other__' ? 'Autre (préciser)' : opt}</span>
                  </button>
                );
              })}
            </div>
            {answers[q.key] === '__other__' && (
              <input
                className="input"
                value={otherDrafts[q.key]}
                onChange={(e) => setOtherDrafts((prev) => ({ ...prev, [q.key]: e.target.value }))}
                placeholder="Précise ta réponse…"
              />
            )}
          </section>
        ))}

        <section className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label htmlFor="fb-comment" style={{ fontWeight: 600, fontSize: 14.5 }}>
            5. Un bug précis ou une idée à nous signaler ? <span className="dim" style={{ fontWeight: 400 }}>(optionnel)</span>
          </label>
          <textarea
            id="fb-comment"
            className="textarea"
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Ex. Bug sur tel onglet, idée d’outil qui te ferait gagner du temps…"
          />
        </section>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn btn-brand"
            disabled={busy || !allAnswered}
            onClick={() => void handleSubmit()}
          >
            <Send className="ic-sm" /> {busy ? 'Envoi…' : 'Envoyer mon retour'}
          </button>
        </div>
      </div>
    </div>
  );
}
