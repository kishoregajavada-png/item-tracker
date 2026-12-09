# The Lost & Found Detective

An AI-powered campus lost-and-found web application built around a client-side multi-agent architecture using **Vite + React + TypeScript (strict mode)** and plain CSS custom properties.

## Setup Instructions

```bash
npm install
npm run dev
```

Additional commands:

- `npm run build` — Type-checks with `tsc -b` and produces the production bundle in `dist/`
- `npm run lint` — Runs `oxlint` across the codebase
- `npm test` — Runs unit tests for all four pure agent modules via Vitest

### Dependency Justification

Runtime dependencies are restricted to `react` and `react-dom`. `vitest` is included solely as a dev dependency to unit-test the pure TypeScript agent modules (`src/agents/*`). All icons are inline SVGs (`src/components/Icons.tsx`) and all styling uses plain CSS (`src/index.css`).

## Multi-Agent Handoff Flow

All "agents" live in `src/agents/` as pure TypeScript modules with **zero React imports**, handing structured state through the store (`src/store/DetectiveContext.tsx`):

```
[User Report Form]
       │
       ▼
┌─────────────────────────────────────────┐
│ 1. Intake & Vision Triage Agent         │  src/agents/intake.ts
│ - 32×32 canvas color sampling / presets │
│ - Keyword rules for marks, text, brand  │
│ - Sensitivity detection & audit log     │
└──────────────────┬──────────────────────┘
                   │ Item + Tags + AuditEntry
                   ▼
┌─────────────────────────────────────────┐
│ 2. Cross-Modal Matching Agent           │  src/agents/matching.ts
│ - Visual/Attributes (0.35)              │
│ - Description Jaccard (0.25)            │
│ - Zone-graph proximity (0.20)           │
│ - Time-window exponential decay (0.20)  │
└──────────────────┬──────────────────────┘
                   │ Match[] (total ≥ 40, sorted desc)
                   ▼
┌─────────────────────────────────────────┐
│ 3. Ownership Verification Agent         │  src/agents/verification.ts
│ - Generates 2–3 private Q&As            │
│ - Synonym + Levenshtein ≤ 1 scoring     │
│ - Max 3 attempts; auto-flag on abuse    │
└──────────────────┬──────────────────────┘
                   │ VerificationVerdict (verified / borderline / flagged)
                   ▼
┌─────────────────────────────────────────┐
│ 4. Recovery Coordinator Agent           │  src/agents/recovery.ts
│ - Strict pipeline state machine         │
│ - 3-day campus desk slot scheduler      │
│ - Notifications + reverse audit trail   │
└─────────────────────────────────────────┘
```

## Using the Sample Campus Data Button

Click **Load Sample Campus Data** in the top navigation bar to insert four realistic campus reports (`Campus ID Card` near the Library, `Black Backpack` in Lecture Hall 2, `Steel Water Bottle` near the Cafeteria, and `Wireless Earbuds` near Lab Block 1).

- Matching runs automatically upon load, and a confirmation toast appears.
- Once loaded, the button disables so sample records are not duplicated.
- Click **Reset** beside it at any time to clear `localStorage` and return to a clean empty state.
- To test a high-confidence (85%+) end-to-end match, load sample data and submit a matching **Found** report (e.g., `"Black Backpack"` in `Lecture Hall`, mentioning `"silver zipper"` and `"laptop case"`), then walk through **Detective Matches → Verification Q&A → Recovery Tracker**.

## Privacy & Masking Rules

Privacy guards are centralized in `src/domain/privacy.ts` and enforced before any data reaches UI views:

1. **Hidden Details Never Rendered**: `item.hiddenDetails` (pocket contents, etched marks, serial digits, lock-screen hints, and private notes) are never displayed on public feeds, match cards, or the verification screen.
2. **Sensitive Item Masking**: Items categorized as `ID/Cards` or matching ID, bank card, or key patterns automatically receive `tags.isSensitive = true`. Public feeds render `"Campus ID card – details hidden until verified."` and suppress extracted `visibleText` and `stickersMarks`.
3. **Pre-Verification Match Masking**: Match cards show only category, colors, location, and timestamp until ownership verification passes (`match.status === "verified"`). Only after verification is the finder's public description revealed.
4. **Zero Answer Leakage**: `toPublicChallenges()` and `toPublicChallengesFromSession()` strip `expectedAnswer` before challenges reach `VerificationView`, and evaluation feedback only reports `"Correct"`, `"Close, but not quite"`, or `"Doesn't match the finder's record"`.

## Backend Migration Notes

Because every agent is a pure, framework-free module, each maps cleanly to a backend service or REST/RPC endpoint without changing the React views:

| Client Agent Module | Function | Future Backend Endpoint |
| --- | --- | --- |
| `src/agents/intake.ts` | `runIntakeAgent(input)` | `POST /api/items/intake` (server-side vision embedding + PII classifier + DB insert) |
| `src/agents/matching.ts` | `runMatchingAgent(items)` | `POST /api/matches/recompute` or async worker triggered on item creation |
| `src/agents/verification.ts` | `generateVerificationChallenges(matchId, foundItem)` | `POST /api/verifications/:matchId/start` (returns `PublicChallenge[]` only; keeps `expectedAnswer` server-side) |
| `src/agents/verification.ts` | `evaluateVerificationSubmission(...)` | `POST /api/verifications/:matchId/submit` (evaluates answers server-side and returns verdict + feedback) |
| `src/agents/recovery.ts` | `scheduleHandover(...)` / `transitionItemStatus(...)` | `POST /api/handovers` & `PATCH /api/items/:id/status` (enforces transactional desk slot locking and audit logging) |
