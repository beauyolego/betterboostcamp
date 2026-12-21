# BetterBoostcamp v6

Espace de travail étudiant indépendant pour les étudiants ECE (toutes promos, tous semestres) : cours PDF hors ligne, QCM ancrés page par page avec rendu KaTeX, emploi du temps corrigé depuis les mails profs, calculateur de notes Mode B, compagnon mobile PWA et socle partagé pour l'extension Chrome MV3.

> Projet étudiant indépendant, non affilié à l'ECE Paris ni à Omnes Education. 100 % gratuit, local-first, zéro mot de passe stocké.

## Développement local

```bash
npm install
npm run dev        # Serveur local avec HMR
npm test           # Tests unitaires Vitest
npm run build:web  # Build statique prêt pour GitHub Pages (dist-web/)
npm run build:ext  # Build Extension Chrome MV3 non empaquetée (dist-ext/)
```

## Architecture (`src/`)

- `src/design-system/` — Tokens visuels *ChatGPT × Émeraude Signal* (sombre & clair, polices locales `@fontsource/inter` et `@fontsource/jetbrains-mono`)
- `src/features/` — Vues partagées Web Desktop, Compagnon Mobile PWA (`mobile/`) et future Extension Chrome MV3 (`home`, `courses`, `qcm`, `calendar`, `homework`, `grades`, `mail`, `collab`, `profile`, `settings`, `admin`)
- `src/pages/` — Vitrine publique (`#/`), politique de confidentialité HTTPS (`#/confidentialite`), vérification publique de la pétition de soutien chaînée `SHA-256` (`#/soutien`)
- `src/lib/` — Schémas Zod `.bbqcm`, calcul Mode B + simulateur d'objectif de note, export `.ics` corrigé, recherche plein texte PDF locale, FSRS, hash chain `SHA-256`, transfert QR WebRTC
- `.github/workflows/deploy-pages.yml` — Déploiement automatique GitHub Pages à chaque push sur `main`
