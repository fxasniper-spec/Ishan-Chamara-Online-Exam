# Academy Examination Portal — 200+ Concurrent Student Optimization (Supabase Free Plan Edition)

A complete performance, reliability, database, and security architecture upgrade for the Ishan Chamara Academic & Exam Portal so 200+ students can sit timed MCQ and PDF examinations simultaneously on **GitHub Pages + Supabase Free Plan** without crashes, failed submissions, answer loss, or egress exhaustion, while preserving the existing UI and functionality.

### User Review & Critical Decisions

> [!IMPORTANT]
> **Confirmed Target Environment:** You confirmed that the production system runs strictly on the **Supabase Free Plan** (Nano compute: shared CPU / 512 MB RAM, 200 Supavisor pooler connections, 500 MB DB, 1 GB Storage, 5 GB uncached egress, 5 GB cached egress, 30-request burst IP Auth rate limit) paired with **GitHub Pages** static hosting. Every optimization below is specifically engineered around these exact quotas.

- **Database Strategy (Additive SQL Migrations):** Because the backend SQL setup files were not included in the project bundle, all database improvements (composite/partial indexes, batch/idempotent RPCs, server-side MCQ attempt tracking, and strict RLS verification) will be delivered as non-destructive, idempotent SQL migration scripts you can review and apply directly in the Supabase SQL Editor.
- **PDF Egress Protection (Critical for 5 GB/month Limit):** A single 5–10 MB PDF downloaded by 200 students via per-user signed URLs consumes 1–2 GB of uncached egress per exam. We will combine persistent browser-side PDF storage (Cache API / IndexedDB across reloads) with an optional external CDN/public PDF URL field per PDF exam while keeping private Supabase Storage signed URLs fully functional.
- **Load Testing Safety Protocol (Phase 7):** Controlled concurrency benchmarks (50, 100, 200, 300, 500 virtual students across all 7 scenarios) will run against a local simulation harness plus a staging-ready automated suite using test accounts and synthetic data—never hitting live student accounts or disrupting production exams, and reporting only verified measurements.
- **UI & Deployment Compatibility:** The existing crimson/navy/gold Ishan Chamara portal aesthetic, bilingual EN/සිං support, and all admin/student features remain intact, packaged as ready-to-deploy GitHub Pages static assets alongside a working preview build.

---

### 1. Overview & Core Concept

- **What It Does:** Transforms an interactive single-page HTML/JS portal that currently loads all database tables eagerly, keeps MCQ answers volatile in memory, writes every PDF bubble click immediately to Postgres, and re-renders the entire DOM on every interaction into a resilient, low-egress, batch-synchronized examination engine.
- **Target Audience / Persona:**
  - **200+ Concurrent A/L Accounting Students** taking timed standard MCQ exams or split-screen PDF OMR exams simultaneously on phones and desktops over variable mobile networks.
  - **Teachers / Administrators** creating papers, managing Exam Years, monitoring live submissions, reviewing analytics, and running backups.
- **Key Value:** Eliminates thundering-herd DB spikes during exam start and submit windows, guarantees zero lost student answers on page refresh or temporary disconnects, slashes Supabase uncached egress and RPC volume by ~85–95%, and stays safely inside Supabase Free Plan resource ceilings.

---

### 2. User Experience & Visual Design

- **Visual Identity & Theme (Preserved):**
  - Retains the existing **Ishan Chamara** design system (`#241018` deep crimson-navy sidebar/hero, `#c6283d` primary crimson accent, `#e7b94b` gold highlights, `#f4f7fc` canvas, `#ffffff` elevated cards, and `Inter` + `Noto Sans Sinhala` typography).
  - No visual redesign; visual upgrades are strictly limited to subtle loading skeletons, offline/sync status pills inside the exam hall header, and error recovery banners so students clearly see when answers are safely backed up or queued.
- **Key User Flows:**
  1. **Staggered / Resilient Sign-In & Session Load:**
     - Students signing in simultaneously receive automatic exponential-backoff retry handling if Supabase Auth briefly throttles IP bursts (`429`), plus lightweight dashboard loading that fetches only the student's profile, `settings`, `exam_years`, and published paper metadata—never downloading all question banks or other students' data upfront.
  2. **Standard MCQ Examination Flow:**
     - Clicking **Start Exam** fetches only the selected paper's questions via a server-tracked attempt (`mcq_start_exam` or resilient fallback), persists an encrypted/scoped local checkpoint on every click (`localStorage` + `IndexedDB`), updates only the changed option/palette buttons in the DOM instead of wiping `#app`, drifts zero seconds using server-synced wall-clock timestamps, and submits through an idempotent server RPC with jittered automatic retries.
  3. **PDF Examination Flow:**
     - Opening a PDF exam checks the browser's persistent Cache API / IndexedDB first before requesting a signed URL or downloading bytes again on refresh.
     - PDF.js renders visible pages on demand and **evicts off-screen page canvases** beyond a sliding window (`current ± 3`) so mobile browsers do not crash on 20–40 page papers.
     - OMR bubble clicks update local state and local checkpoint immediately, then flush in **batched, debounced RPCs** (e.g., every 2.5s or 5 changes, plus `visibilitychange` / pre-submit flush) with a dirty-queue retry loop—replacing 10,000+ unbuffered single-row RPCs with ~600–1,000 batched writes.
  4. **Submission & Recovery State Machine:**
     - Answers are never silently discarded. An exam is never marked submitted until the server returns confirmation. If the network drops at timeout, the client preserves the locked answers locally, enters a visible retry/recovery state, and completes submission as soon as connectivity returns.

---

### 3. Key Product Decisions & Trade-Offs

- **Decision 1: Targeted DOM Updates & Pre-Built Static CSS vs. Full `#app` Re-renders & CDN Tailwind**
  - *Chosen Approach:* Replace global `root.innerHTML = ...` and full `lucide.createIcons()` scans during active exams and filter typing with targeted DOM node updates, extract the ~70 KB inline Base64 teacher portrait to a cacheable static image file, compile a static CSS bundle (keeping CDN fallback safety if needed), and remove the global `document.body` `MutationObserver` from the backup add-on.
  - *Why:* Eliminates UI lag on low-end mobile devices during rapid MCQ/OMR clicking and removes 70+ KB of uncacheable HTML payload per page load.
  - *Alternatives Considered:* Rewriting the app in React/Next.js—rejected to honor the strict requirement to preserve the existing GitHub Pages architecture and avoid unnecessary redesign.

- **Decision 2: Lazy Exam Question Loading + Batched Answer Sync vs. Eager `fetchAll` & Per-Click RPCs**
  - *Chosen Approach:* Fetch student dashboards with minimal columns (`limit`/batch-filtered metadata only), load exam questions solely when entering a specific exam, and buffer OMR/MCQ answers locally with coalesced batch RPC flushes (`pdfx_save_answers_batch` / `mcq_save_answers`).
  - *Why:* Under Supabase Free Plan (512 MB RAM, 200 pooler limit), 200 students calling `fetchAll` across every table on load plus firing an unbuffered RPC on every bubble click causes severe PostgREST/Postgres CPU saturation and connection queueing.
  - *Alternatives Considered:* Supabase Realtime WebSockets per student—rejected because 200+ concurrent WebSocket channels quickly exhaust Free Plan Realtime connection/message quotas.

- **Decision 3: Hybrid PDF Caching & Optional External CDN URL vs. Always-Uncached Signed URLs**
  - *Chosen Approach:* Cache downloaded PDF ArrayBuffers in browser `Cache API` / `IndexedDB` keyed by `(exam_id, pdf_path, size)` for instant reload recovery, and add an optional external HTTPS/CDN PDF URL field on `pdf_exams` while keeping Supabase Storage `exam-pdfs` signed URLs as the default.
  - *Why:* Protects the 5 GB/month Supabase Free Plan uncached egress cap when 200+ students open a 5–10 MB exam paper multiple times or refresh their browser.
  - *Alternatives Considered:* Splitting PDFs into PNGs on the client—rejected because it increases Storage object count and upload complexity for teachers.

- **Decision 4: Jittered Auto-Submit & Idempotent Submission Keys vs. Simultaneous Zero-Second Burst**
  - *Chosen Approach:* Assign each attempt an idempotency token and deterministic submission record (`UNIQUE (exam_id, student_id)` / attempt lock), and apply 0–4 second randomized jitter on timer-expiry auto-submit with exponential-backoff retries (`2^n + jitter`).
  - *Why:* Prevents 200 students whose timers end at the exact same second from creating a 200-connection spike against Postgres Nano compute, while preventing duplicate `results` rows when a student double-clicks Submit or retries after a timeout.

---

### 4. Technical Architecture & Data Strategy *(Technical Reference)*

#### Architecture & Request Flow Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                   GITHUB PAGES STATIC CLIENT (Browser)                      │
│  ┌────────────────┐  ┌─────────────────────┐  ┌──────────────────────────┐  │
│  │ Portal Shell   │  │ MCQ Exam Engine     │  │ PDF + OMR Exam Engine    │  │
│  │ • Lazy Data    │  │ • Targeted DOM Patch│  │ • PDF.js Windowed Canvas │  │
│  │ • Role Gate    │  │ • Local Checkpoint  │  │ • Cache API / IDB PDF    │  │
│  │ • Escaped HTML │  │ • Batch Answer Sync │  │ • Coalesced Batch Queue  │  │
│  └───────┬────────┘  └──────────┬──────────┘  └────────────┬─────────────┘  │
│          │                      │                          │                │
│          └──────────────────────┴──────────────────────────┘                │
│                                 │                                           │
│                    ┌────────────▼────────────┐                              │
│                    │ Resilient Sync Client   │                              │
│                    │ • Retry + Jitter (429)  │                              │
│                    │ • Offline Dirty Queue   │                              │
│                    │ • Idempotency Tokens    │                              │
│                    └────────────┬────────────┘                              │
└─────────────────────────────────┼───────────────────────────────────────────┘
                                  │ HTTPS (REST / RPC / Storage)
┌─────────────────────────────────▼───────────────────────────────────────────┐
│                    SUPABASE FREE PLAN BACKEND                               │
│  ┌──────────────────────┐  ┌─────────────────────┐  ┌────────────────────┐  │
│  │ GoTrue Auth          │  │ PostgREST + Supavisor│ │ Storage / CDN      │  │
│  │ • Token Persist/Reuse│  │ • Connection Pooler │  │ • exam-pdfs Bucket │  │
│  │ • Rate-Limit Backoff │  │ • Security Definer  │  │ • Optional CDN URL │  │
│  └──────────────────────┘  │   Atomic RPCs       │  └────────────────────┘  │
│                            └──────────┬──────────┘                          │
│                                       │                                     │
│  ┌────────────────────────────────────▼──────────────────────────────────┐  │
│  │ PostgreSQL (Nano 512MB) + Hardened RLS + Composite/Partial Indexes    │  │
│  │ • Core: admins, students, exam_years, settings, published_exam_history│  │
│  │ • MCQ: papers, questions (safe view/RPC), question_answers,           │  │
│  │        mcq_attempts (new), results (idempotent unique constraints)    │  │
│  │ • PDF: pdf_exams, pdf_exam_keys (locked), pdf_exam_attempts (batched) │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────────┘
```

#### Data Model & State Strategy

- **Existing Entities Preserved & Indexed:**
  - Core Registry: `admins`, `students` (indexed on `auth_id`, `exam_year_id`, `status`), `exam_years`, `settings`, `published_exam_history` (composite index on `(exam_type, published_at DESC)`).
  - Standard MCQ System: `papers` (indexed on `status`), `questions` (composite index on `(paper_id, position)`), `question_answers` (admin-only RLS; never readable by students), `results` (composite indexes on `(student_id, submitted_at DESC)` and `(paper_id, student_id)`).
  - PDF MCQ System: `pdf_exams` (indexed on `(is_published, exam_year_id, created_at DESC)` plus optional nullable `external_pdf_url` column), `pdf_exam_keys` (admin-only RLS; never directly selectable by students), `pdf_exam_attempts` (composite/unique index on `(exam_id, student_id)` and `(exam_id, submitted_at)`), `pdf_exam_overview` view.
- **New Additive Reliability & Session Tables / RPCs:**
  - `mcq_attempts`: Tracks `(id, paper_id, student_id, started_at, last_saved_at, submitted_at, answers jsonb, flagged jsonb, status, submission_nonce)` with `UNIQUE (paper_id, student_id, status) WHERE status = 'in_progress'` (or per-attempt tracking) so students recover standard MCQ progress across refreshes and cannot double-submit the same attempt.
  - Atomic Batch & Idempotent RPCs (`SECURITY DEFINER` with `auth.uid()` ownership verification):
    - `mcq_start_exam(p_paper)`: Verifies student `Active` status + matching `exam_year` / `target_batches`, creates/resumes an active `mcq_attempts` row, and returns only safe question fields (stripping `correct_index` and `explanation`).
    - `mcq_save_answers(p_attempt, p_answers, p_flagged)`: Batched JSONB merge for dirty answers/flags.
    - `submit_exam(...)` upgrade: Accepts optional `p_attempt` / `p_nonce`, locks attempt row (`FOR UPDATE`) inside a single transaction, recomputes score strictly from `question_answers` on the server, guards against duplicate inserts, and returns the canonical `results` row.
    - `pdfx_save_answers_batch(p_attempt, p_answers, p_flagged, p_tab_switches)`: Replaces 40–50 separate `pdfx_save_answer` and `visibilitychange` RPC calls with one coalesced payload flush.
    - `pdfx_submit_exam(...)` upgrade: Locks attempt row (`FOR UPDATE`), safely merges any final pending answers passed at submit time so no queued click is ever lost, computes score strictly from `pdf_exam_keys`, and guarantees single-submission idempotency.
    - `get_student_bootstrap()`: Single lightweight RPC returning student profile, active `exam_years`, `settings`, published MCQ metadata (without question rows), and past result summaries in 1 network round-trip instead of 6+ `fetchAll` loops.
- **Client State & Recovery Stores:**
  - Local checkpoint store (`localStorage` + `IndexedDB` fallback) keyed by `userId + examType + examId + attemptId`, storing `{ answers, flagged, dirtyAnswers, lastSyncedAt, pendingSubmit }`.
  - Browser `Cache API` store (`classpro-pdf-cache-v1`) caching fetched PDF binaries with LRU pruning (max 5 papers) to eliminate duplicate PDF downloads across reloads.

#### Interactive Component & State Mapping

- **Auth & Session Loader:** Prevents duplicate concurrent `enterSession()` calls, checks role cleanly via `get_student_bootstrap()`, retries transient `429`/`5xx` auth/network errors with jittered backoff, and preserves active exam recovery state on refresh.
- **MCQ Exam Runner:** Clicking an option or navigator button mutates `state.activeExam` + local checkpoint synchronously, patches only the active question card + navigator tile classes in the DOM (zero full-page `innerHTML` rebuild), schedules a debounced `mcq_save_answers` sync (2.5s), and flushes pending answers atomically before `submit_exam`. Timer computes remaining time from server `started_at` + duration rather than decrementing a drifting counter.
- **PDF + OMR Exam Runner:** Loads PDF via `Cache API` → `IndexedDB` → signed/CDN URL with `AbortController` and retry button; `IntersectionObserver` renders visible pages (`±1` prefetch) and clears canvas bitmaps outside a `±4` page window to cap mobile RAM; OMR bubble clicks update `S.answers` + local checkpoint + targeted DOM row/progress bar immediately and push dirty deltas into a coalesced `pdfx_save_answers_batch` queue; `visibilitychange` tab switches are throttled (max 1 sync per 10s or batched with answers); auto-submit applies 0–4s jitter, flushes dirty answers first, and keeps a persistent recovery banner if offline until confirmed by server.
- **Admin Dashboard & Settings:** Replaces blind full-array `loadAdminData` refetches on minor actions with selective updates, scopes `backup-restore.js` initialization directly to route rendering (`renderAdminSettingsPage`) instead of a global `MutationObserver` on `document.body`, and surfaces a Supabase Free Plan Usage & Health Estimator in Settings (estimated egress per 200 students, payload sizes, connection guidance).
- **Controlled Load Testing Harness:** Dedicated standalone script suite (`k6` + zero-dependency Node.js concurrency runner + local Supabase-compatible mock/replay server for safe offline stress runs) testing 50, 100, 200, 300, and 500 concurrent virtual students across all 7 required scenarios, logging avg/P95 latency, error rate, submission success rate, and estimated Free Plan egress/RPCs.

#### Security Safeguards

- **Strict Row-Level Security & Server-Side Marking:** Student accounts only read published papers matching their assigned active Exam Year; answer keys (`question_answers`, `pdf_exam_keys`) and other students' scripts remain completely inaccessible via direct table queries, and all exam scoring executes exclusively inside Postgres transactions using server timestamps and stored keys.
- **HTML Output Escaping & CSV Safety:** All dynamic student names, paper titles, questions, options, explanations, and toast/modal strings rendered into HTML templates will pass through a unified HTML-escaping helper to prevent script injection, while keeping existing CSV formula neutralization intact.
- **Credential & Key Hygiene:** Only the public Supabase project URL and publishable anon key remain in the static GitHub Pages client; no `service_role` keys, admin passcodes, or private secrets are ever embedded or logged in client JavaScript.

#### Supabase Free Plan Capacity & Ceiling Matrix (Phase 8 Baseline)

| Concurrency Tier | Expected Behavior With Current Code | Target Behavior After Optimization | Primary Free Plan Bottleneck to Manage |
| :--- | :--- | :--- | :--- |
| **50 Concurrent Students** | Works with lag (~2–5s spikes on login & submit) | Smooth (<500ms P95 RPCs, ~0% errors) | None if PDF cached |
| **100 Concurrent Students** | High RPC bursts (~5,000+ calls), slow `fetchAll`, ~0.5–1 GB PDF egress | Smooth (<800ms P95 RPCs) | GoTrue 30/IP auth burst if all sit in 1 lab on 1 Wi-Fi |
| **200 Concurrent Students** | Likely failures/timeouts (`429`, Nano CPU 100%, 10,000+ unbuffered PDF writes, thundering herd submit) | Target supported tier (<1.5–2s P95 with staggered login + batch sync + jittered submit + cached/CDN PDF) | 5 GB/mo uncached egress (use external CDN URL for >2–3 large PDF exams/mo) & shared-IP lab auth bursts |
| **300–500 Concurrent Students** | System overload / DB CPU exhaustion / pooler saturation on Nano 512MB RAM | Graceful queuing/backoff without data loss, though server P95 latency & Nano CPU/200-pooler ceiling expected to degrade | **Nano 0.5 GB RAM + 200 Supavisor pooler limit**; upgrade to Supabase Pro + Small/Medium compute recommended above 250–300 active simultaneous writers |
