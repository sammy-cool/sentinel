# Contributing to Sentinel

Thank you for your interest in contributing to Sentinel! We welcome community contributions that uphold enterprise-grade reliability, visual elegance, and strict code quality.

---

## 1. Development Guidelines & Philosophy

1. **Serene Green Visual Identity**:
   - Palette: Forest Dark (`#103623`), Warm Paper Background (`#FAF9F5`), Muted Slate (`#526056`), and Border accents (`#E5E2D9`).
   - Strictly **NO dark mode**: Do not introduce neon toggles or dark variants.
2. **TypeSafe-AI First Intent Transformation**:
   - System One primitives (`choice`, `score`, `noul`) are used for structured triage and intent classification.
3. **Zero Assumption Data Integrity**:
   - Bind all state to dynamic SQLite records via `serverStore.ts`. No static placeholder mocks.

---

## 2. Setting Up Your Local Environment

```bash
# Clone repository
git clone https://github.com/sentinel/sentinel.git
cd sentinel

# Install dependencies
npm install

# Start development daemon
npm run dev
# Dashboard available on http://localhost:3000
```

---

## 3. The 4-Pillars Quality Gate

Before submitting any Pull Request, ensure all four verification layers pass:

```bash
# Run complete verification gate
npm run check:all

# Or execute individual checks:
npm run format:check  # Prettier code formatting
npm run typecheck     # TypeScript compiler diagnostics (0 errors)
npm run lint          # ESLint with SonarQube rules (0 warnings)
npm test              # Full unit & E2E suite (100% pass rate)
npm run build         # Production build gate (Exit code 0)
```

---

## 4. Git Commit Conventions

We follow Conventional Commits:

- `feat:` New features or capabilities.
- `fix:` Bug fixes or security patches.
- `refactor:` Code reorganization without behavioral shifts.
- `test:` Test suite additions and coverage enhancements.
- `docs:` Documentation and wireframe updates.
