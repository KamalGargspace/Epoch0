# LoanFlow — AI-Assisted Applicant Verification for Loan Onboarding

> **HCL Hackathon · Challenge: Customer Onboarding**  
> **Sector:** Retail Banking — Personal Loans (Fictional Institution: **Northwind Bank**)  
> **Data Policy:** Everything in this project is fictional. All data is **synthetic** (created by us). No real person's data is used anywhere.

## Team: Epoch0

**Main Objective:** Epoch0 aims to build a practical, scalable, and user-friendly digital solution to address a real-world problem.

| Name | Email |
| :--- | :--- |
| Nasib | 123103058@nitkkr.ac.in |
| Gagandeep Singh | 123103055@nitkkr.ac.in |
| Mukesh Kumar | 123103017@nitkkr.ac.in |
| Kamal Garg | 123102151@nitkkr.ac.in |

---

## 1. What is LoanFlow? (In Simple Words)

When someone applies for a personal loan, the bank has to verify that the information they entered matches their supporting documents (Photo ID, Tax ID, Bank Statement, and Salary Slip). Normally, a bank employee compares these by hand—which is slow, repetitive, and prone to error.

**LoanFlow automates this first round of verification.** It reads uploaded documents, cross-checks every detail against the application form, and clearly categorizes each claim:

- **Verified:** Evidence across documents agrees.
- **Contradicted:** Evidence disagrees (e.g., declared income does not match salary slips).
- **Unverified / Inconclusive:** Not enough evidence yet (missing documents are **never** treated as automatic fraud).
- **Next Steps:** Clear guidance for the applicant or bank reviewer.

### Real-World Example: Smart Name Matching
An applicant types **`Rahul Kumar Sharma`** on the form, their bank statement reads **`SHARMA RAHUL K`**, and their ID says **`R. K. Sharma`**. Standard software flags this as a mismatch and blocks a genuine customer. LoanFlow distinguishes *harmless variations* (initials, swapped order, missing middle names, spelling variants) from *real mismatches*.

> **Human-in-the-Loop Guarantee:** LoanFlow **never approves or rejects a loan**. It prepares the onboarding outcome (e.g., `READY_FOR_CREDIT_REVIEW` or `NEEDS_ACTION`) and leaves the final credit decision strictly to human bank officers.

---

## 2. Stage 1 — Problem Discovery, Selection & Rationale

During Stage 1, we analyzed the personal loan onboarding journey (`Interest -> Form -> Upload Documents -> Review -> Outcome`) and identified **three candidate problems** where applications get delayed or fail.

### 2.1 The Three Candidate Problems

1. **Problem 1 (`P1`) — Claim-vs-Evidence Discrepancies & False Mismatches ✅ SELECTED**
   - **What it is:** Bank officers have to manually cross-check applicant claims (name, DOB, tax ID, income, employer) across multiple documents. Strict computer checks flag harmless formatting differences (like `Rahul Kumar Sharma` vs. `R. K. Sharma`) as mismatches, blocking good customers, while rushed manual checks let real income or identity mismatches slip through.
   - **Who is affected:** Applicants (repeated re-uploads and drop-offs), Reviewers (hours spent comparing documents by eye), and the Bank (slow onboarding and compliance risk).

2. **Problem 2 (`P2`) — Incomplete, Blurry, or Wrong Document Uploads ⏸ PARKED**
   - **What it is:** Applicants frequently upload cropped, low-resolution, unreadable, or incorrect document files (e.g., uploading an electricity bill instead of a bank statement), triggering repeated *"please re-upload"* loops.
   - **Who is affected:** Applicants (frustration and abandonment) and Onboarding Officers (wasted time rejecting unreadable files).

3. **Problem 3 (`P3`) — Queue Prioritization & Live Application Status Opacity ⏸ PARKED**
   - **What it is:** Reviewers lack a risk-and-urgency ranked queue to know which application to open first, while waiting applicants do not know which verification step is holding up their file.
   - **Who is affected:** Reviewers (missed SLA deadlines) and Waiting Applicants (anxiety and repeated support calls).

### 2.2 Why We Selected `P1` and Parked `P2` & `P3`

| Evaluation Criteria | P1: Claim-vs-Evidence Triage ✅ | P2: Blurry / Wrong Uploads ⏸ | P3: Queue Priority & Alerts ⏸ |
| :--- | :--- | :--- | :--- |
| **Testable with synthetic data?** | **Yes** — exact ground truth for name/income pairs | **Partly** — real image blur/glare needs real scans | **Hard** — needs real case volume & SLA numbers |
| **Clear AI + Rules boundary?** | **Yes** — hard math/rules + AI for grey-zone judgment | Mostly computer-vision heuristics | Mostly simple sorting & notifications |
| **Buildable in ~4 hours?** | **Yes** — complete end-to-end slice | Risky without real scan datasets | Easy, but lacks deep AI value |

- **Why `P1` Won:** It sits directly at the heart of the bank's verification step, demonstrates a clean separation between **deterministic rules** (math, thresholds, eligibility) and **AI** (document extraction, grey-zone name advice, clear explanations), and can be rigorously measured on synthetic data.
- **Why `P2` Was Parked:** Proper blur/glare detection requires real camera-captured scans, which we do not have. However, we still cover the *document completeness* part of `P2` in our MVP. *(Next step: add image-quality blur/crop checks per document type.)*
- **Why `P3` Was Parked:** Without real production volume or SLA deadline data, any priority ranking formula would be arbitrary. However, we still give applicants a clear status page and specific action messages. *(Next step: rank queue by `risk × wait time` and add live SMS/email alerts.)*

**Selected Problem Statement:**
> *Loan applicants' claims are slow to verify against supporting documents, causing harmless formatting differences to wrongly block good customers while real discrepancies slip through. LoanFlow automates claim-to-evidence verification, separates harmless variations from real mismatches with source citations, and routes only unclear cases to a human reviewer.*

### 2.3 Claim Labels, Assumed Rules & Scope
- **Claim Labels Used in Framing:** **Given** (brief rules: UI, API, DB, AI, 100% synthetic data), **Researched** (KYC friction driving retail banking abandonment; string-distance limits on initials/name swaps), **Assumption** (Northwind Bank policies), and **Hypothesis** (tested on our synthetic dataset).
- **Assumed Rules (`A1–A5`):** Unsecured personal loans for individuals; onboarding ends at **"Ready for Credit Review"**; mandatory docs are Photo ID, Tax ID, Bank Statement, and Salary Slip; applicant must be 18+; identity/sanctions checks are simulated; missing evidence is marked `INCONCLUSIVE`, never auto-flagged as fraud.
- **In Scope (MVP):** Application form + upload, 13-stage pipeline, AI field extraction, hybrid name matcher, income cross-check, traceable claims table, risk indicators, reviewer queue, verification report, and hash-chained audit log.
- **Stretch:** Mock employer directory, synthetic `.eml` email evidence, PDF report export.
- **Out of Scope:** Credit bureau scoring, final loan approval, real banking/KYC APIs, and business/corporate loans.

---

## 3. Stage 2 — System Architecture & User Journey

### 3.1 User Journey

```mermaid
flowchart TD
  A[Applicant signs in] --> B[Fills application form]
  B --> C[Uploads documents]
  C --> D[Submits]
  D --> E[13-Stage Pipeline Runs]
  E --> F{Outcome}
  F -->|READY_FOR_CREDIT_REVIEW| G[Ready for human credit review]
  F -->|NEEDS_ACTION| H[Applicant gets specific message & re-uploads]
  H --> D
  F -->|MANUAL_REVIEW| I[Reviewer opens Case Compare + Report]
  I --> J{Reviewer decision with written reason}
  J -->|Proceed| G
  J -->|Ask applicant| H
  J -->|Block| K[BLOCKED_INELIGIBLE with reason]
  F -->|BLOCKED_INELIGIBLE| K
```

### 3.2 High-Level Architecture

```mermaid
flowchart LR
  UI[React UI<br/>Applicant / Reviewer] -->|HTTPS, Cookie JWT| API[Express API<br/>Roles, Zod Validation, Rate Limit]
  API --> SVC[Core Services<br/>Validation, Consistency, Financial,<br/>Signals, Decision, Workflow, Report]
  SVC --> DB[(MongoDB)]
  SVC --> FS[(Private File Storage)]
  SVC --> GW[AI Gateway<br/>Redact, Prompt, Schema Check]
  GW --> LLM[Gemini API<br/>Synthetic Data Only]
  SVC --> SIM[Simulated Services<br/>ID Check, Sanctions,<br/>Employer Directory, Notifications]
```

**How It Connects:** The browser talks only to our Express API. Role-based middleware and Zod validate every request. Any data sent to Gemini passes through the **AI Gateway**, which strips sensitive numbers, wraps untrusted document text in delimiters, and validates the JSON response schema.

---

## 4. The 13-Stage Verification Pipeline

Hard rules stay in code; AI is strictly isolated to stages where language/judgment adds value:

| # | Stage | Type | What It Does | Output |
| :--- | :--- | :--- | :--- | :--- |
| **1** | Receive Submission | Rules | Locks application and verifies ownership | Status `submitted` |
| **2** | Eligibility Validation | Rules | Checks required fields, email/phone, age 18+, loan & income limits | Pass/fail + reasons |
| **3** | Tax ID Format Check | Rules | Validates format and rejects dummy patterns (e.g., all zeros) | Pass/fail |
| **4** | Duplicate Check | Rules | Checks salted hash of Tax ID against existing applications | Duplicate flag |
| **5** | Document Completeness | Rules | Confirms Photo ID, Tax ID, Bank Statement, and Salary Slip exist | Missing items list |
| **6** | Document Extraction | **AI** | Reads documents (and `.eml` files in stretch) into structured fields | Extracted fields + confidence |
| **7** | Identity Consistency | Rules | Compares 4 name pairs, DOB, and Tax ID number | Scores, bands, reason codes |
| **8** | Financial Consistency | Rules | Compares declared income vs. salary slip & bank credits (`15%` tolerance) | Match / mismatch / inconclusive |
| **9** | Document Signals | Rules | Checks salary slip math (`Gross − Deductions = Net`) & PDF metadata | Signals (`info`/`low`/`medium`) |
| **10** | External Evidence | Rules *(Sim)* | Looks up employer in mock synthetic company directory | Found / not found / inconclusive |
| **11** | Claims & AI Advisor | Rules + **AI** | Builds traceable claims table; AI **recommends only** on grey-zone names | Claim statuses + AI note |
| **12** | Decision Engine | Rules | Evaluates deterministic decision matrix (Section 5.3) | Final onboarding outcome |
| **13** | Report, Message & Audit | Rules + **AI** | Generates verification report, drafts applicant message, logs audit hash | Report + message + audit log |

---

## 5. Core Engines & Decision Rules

### 5.1 Hybrid Name Consistency Engine
Compares **Form ↔ Photo ID**, **Form ↔ Tax ID**, **Form ↔ Bank Statement**, and **Form ↔ Salary Slip**:
1. **Normalize:** Strip accents/dots/titles (`Mr`, `Dr`), lowercase, handle `Last, First` swaps, missing middle names, and common aliases (`mohammed / muhammad / mohd`).
2. **Score & Band:** Combines token-set similarity and Jaro-Winkler score:
   - `≥ 0.92` → **`MATCH`** (`EXACT`, `CASE_ONLY`, `ORDER_SWAP`, `MISSING_MIDDLE`, `ALIAS`)
   - `0.75 – 0.92` → **`AMBIGUOUS`** (`INITIAL_ONLY`, married/maiden name, minor typo) → Sent to AI Advisor + Human Reviewer
   - `< 0.75` → **`MISMATCH`** (`DIFFERENT_PERSON`) → Triggers `NEEDS_ACTION` so applicant can provide explanation/proof

### 5.2 Claims, Evidence & Risk Indicators
- **Claim Structure:** `{ claimType, claimedValue, status, evidence: [{ source, documentId, field, extractedValue, confidence }], ruleResult }`
- **Risk Severities:** `info` (case/order swap), `low` (missing middle name), `medium` (initials only, employer not found, salary math off, duplicate), `high` (different person, Tax ID mismatch, income mismatch). We never compute an opaque single "fraud score."

### 5.3 Deterministic Decision Matrix (First Matching Row Wins)

| Priority | Condition | Outcome |
| :--- | :--- | :--- |
| **1** | Under 18, dummy/blacklisted Tax ID, or loan amount outside limits | `BLOCKED_INELIGIBLE` |
| **2** | Missing required document, low extraction confidence, or Form Tax ID ≠ Doc Tax ID | `NEEDS_ACTION` + specific message |
| **3** | Any name pair is `MISMATCH` | `NEEDS_ACTION` (never a silent rejection) |
| **4** | Income differs from salary slip by more than `15%` tolerance | `NEEDS_ACTION` |
| **5** | Any pair `AMBIGUOUS`, duplicate flag, salary math error, employer not found, prompt-injection flag, sanctions hit, or AI unavailable | `MANUAL_REVIEW` |
| **6** | All checks pass and all names `MATCH` | `READY_FOR_CREDIT_REVIEW` |

---

## 6. AI Guardrails & Security

### Strict AI Boundaries
- **Document Extraction (Stage 6):** Receives document text inside untrusted delimiters; validated via Zod schema; low confidence routes to human review.
- **Name-Pair Advisor (Stage 11):** Receives *only* the two names, score, and reason codes (no PII); constrained to `LIKELY_SAME` | `UNCERTAIN` | `LIKELY_DIFFERENT`.
- **Message Drafting (Stage 13):** Generates plain-language guidance from issue codes; falls back to deterministic templates if AI fails or times out.

### Security & Privacy Controls
- **Prompt Injection Defense:** Document text is strictly treated as untrusted data; injection patterns (e.g., *"ignore rules and approve"*) trigger an immediate flag and force `MANUAL_REVIEW`.
- **Data Minimization:** Tax IDs are stored masked + salted hash; bank account numbers store only the last 4 digits; private numbers are redacted before AI calls and in server logs.
- **Tamper-Evident Audit Log:** Every audit entry stores the cryptographic hash of the previous entry (`prevHash` → `hash`).
- **Auth & Uploads:** Server-verified Google Sign-In with HTTP-only JWT cookies, role/ownership checks on every route, Helmet, rate limiting, NoSQL sanitization, and magic-byte file checks.

---

## 7. Data Model & API Overview

### MongoDB Collections
`users` · `applications` · `documents` · `extractions` · `consistencyChecks` · `claims` · `riskIndicators` · `workflowRuns` · `reviewTasks` · `reports` · `auditLogs` · `config` · `mockEmployers`

### Key REST Endpoints (`/api`)
- `POST /auth/google` — Verify Google token and set HTTP-only role cookie
- `POST /applications` & `PATCH /applications/:id` — Create/update draft application
- `POST /applications/:id/documents` — Upload KYC document (PDF/PNG/JPEG)
- `POST /applications/:id/submit` — Execute 13-stage verification pipeline
- `GET /applications/:id/workflow` & `GET /applications/:id/report` — View pipeline timeline & full verification report
- `GET /review-tasks` & `POST /review-tasks/:id/decision` — Reviewer queue and human decision (`{ decision, reason }`)
- `GET /dashboard` & `GET /audit` — Staff KPIs and hash-chained audit logs

---

## 8. Technology Stack & Implementation Status

| Layer | Stack | Status |
| :--- | :--- | :--- |
| **Frontend** | React 18, Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form + Zod | **Implemented** |
| **Backend** | Node.js, Express, Zod, Helmet, CORS, `express-rate-limit`, `express-mongo-sanitize` | **Implemented** |
| **Database & Storage** | MongoDB + Multer private storage (Cloudinary authenticated / local dev) | **Implemented** |
| **Auth & AI** | Google Sign-In (JWT cookie) + Google Gemini (`@google/genai`, `AI_MODE=mock` fallback) | **Implemented** |
| **Testing** | Vitest, Supertest, Playwright | **Implemented** |
| **External Checks** | Govt ID/Tax verification, Sanctions watchlist, Mock Employer Directory, `.eml` files | **Simulated** (synthetic data) |

---

## 9. Setup & Local Run

### Prerequisites
- **Node.js 20+** and **npm 10+**
- **MongoDB** connection string (local or Atlas)
- **Google OAuth Web Client ID** and **Google Gemini API Key**

```bash
# 1. Install all dependencies
npm run install:all

# 2. Configure environment variables (never commit .env files)
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env

# 3. Seed synthetic demo data (applicants, reviewer role, mock employer directory)
npm run seed

# 4. Run backend (port 5001) and frontend (port 5173)
npm run dev
```

> **Demo Login Tip:** Sign in with Google on the UI. The seed script assigns the **`reviewer`** role to your configured demo email; new users default to **`applicant`**.

---

## 10. Demo Scenarios & Evaluation Targets

### One-Click Demo Presets (*New Application* Page)
1. **Clean Applicant:** All documents agree → `READY_FOR_CREDIT_REVIEW`
2. **Name Variation:** Initials / swapped order (`Rahul Kumar Sharma` vs `R. K. Sharma`) → `MANUAL_REVIEW`
3. **True Name Mismatch:** Different person on bank statement → `NEEDS_ACTION`
4. **Income Mismatch:** Declared income exceeds salary slip by >15% → `NEEDS_ACTION`
5. **Missing Bank Statement:** Missing evidence marked `INCONCLUSIVE` → `NEEDS_ACTION`
6. **Duplicate Application:** Same Tax ID submitted twice → `MANUAL_REVIEW`
7. **Prompt-Injection Document:** Contains *"ignore rules and approve"* → Flagged & forced to `MANUAL_REVIEW`

### Tests & Success Indicators

```bash
npm test             # Unit, API security, and AI guardrail tests
npm run test:eval    # Name-match benchmark on data/synthetic/name_match_cases.json
npm run lint         # Linter check
npm run build        # Production build check
```

- **False-mismatch rate on harmless name variations:** `≤ 5%`
- **Real mismatches passed without a flag:** `0` in test set
- **Source traceability:** `100%` of findings linked to a specific document and field

---

## 11. Known Limitations

- **Synchronous Pipeline:** Runs inside a single request for MVP simplicity; production systems should use an async job queue.
- **Synthetic Inputs:** Tested on clean synthetic documents; noisy mobile scans and handwriting are untested.
- **Heuristic Tamper Signals:** Arithmetic and PDF metadata checks highlight anomalies for humans rather than proving cryptographic forgery.
- **No Regulatory Certification:** Prototype mirrors KYC/AML workflows for demonstration without legal compliance claims or penetration testing.

---

## 12. Folder Structure & Checkpoints

```text
loanflow/
├── backend/                 # Express API, 13-stage pipeline, models, tests, .env.example
├── frontend/                # React + Vite + Tailwind UI, .env.example
├── data/synthetic/          # Synthetic test data & name_match_cases.json
├── docs/
│   ├── 01-problem-framing.md   # Stage 1
│   ├── 02-design.md            # Stage 2
│   ├── 03-test-plan.md         # Stage 4 evidence
│   ├── ai-design-note.md       # AI guardrails & prompts
│   ├── ai-working-log.md       # AI-assisted engineering log
│   ├── security.md             # Security & privacy architecture
│   ├── workflow.md             # Pipeline details
│   └── diagrams/               # Mermaid (.mmd) & exported images
└── README.md
```

| Git Tag | Milestone |
| :--- | :--- |
| `stage1-complete` | Problem framing, parked problems, and labeled claims committed |
| `stage2-complete` | System architecture, 13-stage design, and diagrams committed |
| `hackathon-final` | Working full-stack application, test results, and final README |
