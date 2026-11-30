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

> **Human-in-the-Loop Guarantee:** LoanFlow **never approves or rejects a loan autonomously**. It prepares a full analysis report and leaves the final credit decision strictly to human bank officers/reviewers.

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
- **In Scope (MVP):** Application form + upload, agentic verification pipeline, AI field extraction, hybrid name matcher, income cross-check, traceable claims table, risk indicators, reviewer queue, verification report, editable email draft, approve/reject workflow, and audit log.
- **Stretch:** Mock employer directory, synthetic `.eml` email evidence, PDF report export.
- **Out of Scope:** Credit bureau scoring, final loan approval, real banking/KYC APIs, and business/corporate loans.

---

## 3. System Flow & Architecture

### 3.1 End-to-End System Flow

```
Customer                      LoanFlow Backend                    Reviewer (Bank Staff)
   |                                |                                      |
   |-- Sign in (Google OAuth) ----->|                                      |
   |-- Fill Loan Application Form ->|                                      |
   |-- Attach Documents ----------->|-- Store docs in AWS S3               |
   |-- Submit Application --------->|-- Save to MongoDB (pending)          |
   |                                |                                      |
   |                                |<--- Trigger Verification ------------|
   |                                |     (Reviewer clicks "Verify")       |
   |                                |                                      |
   |                                |-- Run Agentic Pipeline (SSE stream)  |
   |                                |   ├── Extract fields from docs (AI)  |
   |                                |   ├── Web research (Tavily)          |
   |                                |   ├── Cross-check claims vs docs     |
   |                                |   ├── Identify: Verified /           |
   |                                |   │   Contradicted / Inconclusive    |
   |                                |   └── Generate analysis report       |
   |                                |       + editable email draft         |
   |                                |                                      |
   |                                |--- Stream results via SSE ---------->|
   |                                |                                      |
   |                                |<--- Reviewer Decision: Approve/Reject|
   |                                |                                      |
   |                                |-- If Approved:                       |
   |                                |   └── Move to Approved Applications  |
   |                                |       collection in MongoDB          |
   |<-- Email sent to customer -----|-- If Rejected/More Info Needed:      |
                                    |   └── Send editable draft email      |
```

### 3.2 User Journey

```mermaid
flowchart TD
  A[Customer signs in via Google OAuth] --> B[Fills loan application form]
  B --> C[Uploads documents: Photo ID, Tax ID, Bank Statement, Salary Slip]
  C --> D[Submits application — saved to MongoDB as 'pending']
  D --> E[Reviewer sees new application in dashboard]
  E --> F[Reviewer triggers verification]
  F --> G[Agentic Verification Pipeline runs — streams via SSE]
  G --> H{Analysis Complete}
  H --> I[Analysis Report shown to Reviewer]
  I --> J[Editable email draft generated for customer]
  J --> K{Reviewer Decision}
  K -->|Approve| L[Application moved to Approved Database]
  K -->|Reject / Needs Info| M[Reviewer edits and sends email to customer]
  M --> N[Customer re-submits or is notified]
```

### 3.3 High-Level Architecture

```mermaid
flowchart LR
  UI[React Frontend\nCustomer / Reviewer] -->|HTTPS + Google Auth JWT| API[FastAPI Backend\nRoles, Validation, Rate Limiting]
  API --> AGT[Agentic Pipeline\nLangChain Agents\nAWS Bedrock LLM]
  AGT -->|Document Analysis| S3[(AWS S3\nDocument Storage)]
  AGT -->|Web Research| TAV[Tavily Search API\nPublic Data Lookup]
  AGT --> DB[(MongoDB\npending_applications\napproved_applications\nusers)]
  API -->|SSE Stream| UI
  API --> AUTH[Google OAuth 2.0\nAuthentication]
```

**How It Connects:**
- The browser authenticates via **Google OAuth 2.0**; JWTs are verified on every request.
- Document files are stored securely in **AWS S3**; the agent fetches and reads them during analysis.
- The **LangChain agentic pipeline** orchestrates document extraction, claim verification, and web research using **AWS Bedrock** as the LLM provider.
- Results are streamed back to the reviewer in real time via **Server-Sent Events (SSE)**.
- Approved applications are moved into a separate MongoDB collection, keeping the pending queue clean.

---

## 4. The Agentic Verification Pipeline

The pipeline is fully agentic — a LangChain agent with specialized tools drives the analysis:

| # | Stage | Type | What It Does | Output |
| :--- | :--- | :--- | :--- | :--- |
| **1** | Receive & Load | Rules | Fetches application data + downloads docs from S3 | Loaded application state |
| **2** | Eligibility Pre-check | Rules | Checks required fields, age 18+, loan & income limits | Pass / fail + reasons |
| **3** | Tax ID Validation | Rules | Validates format, rejects dummy patterns (e.g. all zeros) | Pass / fail |
| **4** | Duplicate Check | Rules | Hashed Tax ID check against existing applications | Duplicate flag |
| **5** | Document Completeness | Rules | Confirms all 4 docs exist in S3 | Missing items list |
| **6** | Document Extraction | **AI (Bedrock)** | Reads each document, extracts structured fields with confidence scores | Extracted fields |
| **7** | Web Research | **AI + Tavily** | Looks up employer, verifies public info, checks for sanctions | External evidence |
| **8** | Identity Consistency | Rules + AI | Compares names, DOB, Tax ID across all documents | Scores, bands, reason codes |
| **9** | Financial Consistency | Rules | Declared income vs. salary slip & bank credits (15% tolerance) | Match / mismatch / inconclusive |
| **10** | Document Signals | Rules | Salary slip math check, PDF metadata anomalies | Signal severity levels |
| **11** | Claims Synthesis | Rules + **AI** | Builds traceable claims table: Verified / Contradicted / Inconclusive | Full claims table |
| **12** | Report Generation | **AI (Bedrock)** | Generates human-readable analysis report in simple language | Verification report |
| **13** | Email Draft | **AI (Bedrock)** | Drafts an editable email to send to the customer | Editable email draft |

> **SSE Streaming:** Each stage emits a progress event via Server-Sent Events so the reviewer sees the pipeline running live in the UI.

---

## 5. Core Engines & Decision Rules

### 5.1 Hybrid Name Consistency Engine
Compares **Form ↔ Photo ID**, **Form ↔ Tax ID**, **Form ↔ Bank Statement**, and **Form ↔ Salary Slip**:
1. **Normalize:** Strip accents/dots/titles (`Mr`, `Dr`), lowercase, handle `Last, First` swaps, missing middle names, and common aliases (`mohammed / muhammad / mohd`).
2. **Score & Band:** Combines token-set similarity and Jaro-Winkler score:
   - `≥ 0.92` → **`MATCH`** (`EXACT`, `CASE_ONLY`, `ORDER_SWAP`, `MISSING_MIDDLE`, `ALIAS`)
   - `0.75 – 0.92` → **`AMBIGUOUS`** (`INITIAL_ONLY`, married/maiden name, minor typo) → Sent to AI Advisor + Human Reviewer
   - `< 0.75` → **`MISMATCH`** (`DIFFERENT_PERSON`) → Marked as Contradicted

### 5.2 Claims, Evidence & Risk Indicators
- **Claim Structure:** `{ claimType, claimedValue, status, evidence: [{ source, documentId, field, extractedValue, confidence }], ruleResult }`
- **Claim Statuses:** `VERIFIED` | `CONTRADICTED` | `INCONCLUSIVE`
- **Risk Severities:** `info` (case/order swap), `low` (missing middle name), `medium` (initials only, employer not found, salary math off, duplicate), `high` (different person, Tax ID mismatch, income mismatch). No opaque single "fraud score."

### 5.3 Deterministic Decision Outcomes (First Matching Row Wins)

| Priority | Condition | Outcome |
| :--- | :--- | :--- |
| **1** | Under 18, dummy/blacklisted Tax ID, or loan amount outside limits | `BLOCKED_INELIGIBLE` |
| **2** | Missing required document, low extraction confidence, or Form Tax ID ≠ Doc Tax ID | `NEEDS_ACTION` + specific message |
| **3** | Any name pair is `MISMATCH` | `NEEDS_ACTION` |
| **4** | Income differs from salary slip by more than 15% tolerance | `NEEDS_ACTION` |
| **5** | Any pair `AMBIGUOUS`, duplicate flag, salary math error, employer not found | `MANUAL_REVIEW` |
| **6** | All checks pass and all names `MATCH` | `READY_FOR_CREDIT_REVIEW` |

---

## 6. Backend API Design

### MongoDB Collections

| Collection | Purpose |
| :--- | :--- |
| `users` | Customer and reviewer accounts (Google OAuth) |
| `pending_applications` | Submitted applications awaiting review/decision |
| `approved_applications` | Applications approved by reviewers |
| `documents_metadata` | S3 keys, upload timestamps, doc types per application |
| `verification_reports` | Full analysis reports with claims tables |
| `audit_logs` | Hash-chained tamper-evident log of all actions |

### Key REST + SSE Endpoints (`/api/v1`)

```
AUTH
  POST   /auth/google                        Verify Google ID token → issue JWT cookie

APPLICATIONS (Customer)
  POST   /applications                       Submit new loan application (form data)
  GET    /applications/:id                   Get application status (customer view)
  POST   /applications/:id/documents         Upload a document → stored in AWS S3

REVIEWER DASHBOARD
  GET    /admin/applications                  List all pending applications
  GET    /admin/applications/:id              Full application detail for reviewer
  GET    /admin/applications/:id/verify       ← SSE endpoint: stream agentic pipeline progress + final report
  POST   /admin/applications/:id/approve      Move application to approved_applications collection
  POST   /admin/applications/:id/reject       Mark application rejected with reason

REPORTS & EMAIL
  GET    /admin/applications/:id/report       Get full verification report (JSON)
  POST   /admin/applications/:id/email        Send (or preview) the editable email draft

APPROVED APPLICATIONS
  GET    /admin/approved                      List all approved applications

AUDIT
  GET    /admin/audit                         Hash-chained audit log
```

### SSE Stream Events (on `/admin/applications/:id/verify`)

```json
{ "event": "stage_start",    "data": { "stage": 6, "name": "Document Extraction" } }
{ "event": "stage_complete", "data": { "stage": 6, "result": { ... } } }
{ "event": "stage_error",    "data": { "stage": 6, "error": "Low confidence on Photo ID" } }
{ "event": "pipeline_done",  "data": { "report": { ... }, "emailDraft": "Dear ..." } }
```

---

## 7. AI Guardrails & Security

### Strict AI Boundaries
- **Document Extraction (Stage 6):** Document text is passed inside untrusted delimiters to AWS Bedrock; response validated via Pydantic schema; low confidence routes to human review.
- **Web Research (Stage 7):** Tavily API is used only for public employer/sanctions lookups; no PII is sent in search queries.
- **Name-Pair Advisor (Stage 11):** Receives *only* the two names, score, and reason codes (no PII); constrained to `LIKELY_SAME` | `UNCERTAIN` | `LIKELY_DIFFERENT`.
- **Report & Email Drafting (Stages 12–13):** Generated from structured issue codes; falls back to deterministic templates if AI fails or times out.

### Security & Privacy Controls
- **Prompt Injection Defense:** Document text is strictly treated as untrusted data; injection patterns trigger an immediate flag and force `MANUAL_REVIEW`.
- **Data Minimization:** Tax IDs stored as masked + salted hash; bank account numbers store only last 4 digits; private numbers redacted before AI calls.
- **Tamper-Evident Audit Log:** Every audit entry stores the cryptographic hash of the previous entry (`prevHash → hash`).
- **Auth & Uploads:** Google Sign-In verified server-side, role/ownership checks on every route, rate limiting, and AWS S3 pre-signed URLs for secure document access.

---

## 8. Technology Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | React 18, Vite, Tailwind CSS, TanStack Query | Customer form + Reviewer dashboard |
| **Backend** | **FastAPI** (Python) | REST API + SSE streaming |
| **AI / LLM** | **AWS Bedrock** (Claude / Titan models) | Document extraction, report & email generation |
| **Agent Framework** | **LangChain** | Agentic pipeline orchestration + tool calling |
| **Web Research** | **Tavily API** | Public data lookup for employer & sanctions |
| **File Storage** | **AWS S3** | Secure document upload and retrieval |
| **Database** | **MongoDB** | Applications, users, reports, audit logs |
| **Authentication** | **Google OAuth 2.0** | Customer and reviewer login/signup |
| **Streaming** | **Server-Sent Events (SSE)** | Live pipeline progress to reviewer UI |
| **Validation** | Pydantic v2 | Request/response schema validation |

---

## 9. Setup & Local Run

### Prerequisites
- **Python 3.11+** and **pip**
- **MongoDB** connection string (local or Atlas)
- **AWS credentials** with Bedrock and S3 access
- **Google OAuth Web Client ID** and **Client Secret**
- **Tavily API Key**

```bash
# 1. Clone the repository
git clone <repo-url> && cd Epoch0

# 2. Create and activate a virtual environment
python -m venv venv
venv\Scripts\activate   # Windows
# source venv/bin/activate  # Linux/Mac

# 3. Install backend dependencies
pip install -r backend/requirements.txt

# 4. Configure environment variables (never commit .env files)
cp backend/.env.example backend/.env
# Fill in: MONGODB_URI, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY,
#          AWS_REGION, S3_BUCKET_NAME, BEDROCK_MODEL_ID,
#          GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, TAVILY_API_KEY, JWT_SECRET

# 5. Run the backend (port 8000)
uvicorn backend.main:app --reload --port 8000
```

> **API Docs:** FastAPI auto-generates interactive docs at `http://localhost:8000/docs` (Swagger UI) and `http://localhost:8000/redoc`.

---

## 10. Folder Structure

```text
Epoch0/
├── backend/
│   ├── main.py                  # FastAPI app entrypoint
│   ├── requirements.txt
│   ├── .env.example
│   ├── routers/
│   │   ├── auth.py              # Google OAuth routes
│   │   ├── applications.py      # Customer application routes
│   │   └── admin.py             # Reviewer dashboard + SSE verify endpoint
│   ├── agents/
│   │   ├── pipeline.py          # LangChain agentic pipeline orchestrator
│   │   ├── tools/
│   │   │   ├── document_extractor.py   # AWS Bedrock document reading tool
│   │   │   ├── web_researcher.py       # Tavily search tool
│   │   │   ├── claim_checker.py        # Rules-based claim verification tool
│   │   │   └── report_generator.py     # Report + email draft generation tool
│   ├── models/
│   │   ├── application.py       # Pydantic models for application data
│   │   ├── user.py
│   │   └── report.py
│   ├── db/
│   │   ├── mongo.py             # MongoDB connection & collection helpers
│   │   └── s3.py                # AWS S3 upload/download helpers
│   └── core/
│       ├── auth.py              # JWT + Google token verification
│       ├── config.py            # Settings (loaded from .env)
│       └── security.py          # Rate limiting, role guards
├── frontend/                    # React + Vite + Tailwind UI
├── data/synthetic/              # Synthetic test data
├── docs/
│   ├── 01-problem-framing.md
│   ├── 02-design.md
│   ├── ai-design-note.md
│   └── security.md
└── README.md
```

---

## 11. Demo Scenarios

| # | Scenario | Expected Outcome |
| :--- | :--- | :--- |
| 1 | **Clean Applicant** — all documents agree | All claims `VERIFIED` → `READY_FOR_CREDIT_REVIEW` |
| 2 | **Name Variation** — initials/swapped order | `AMBIGUOUS` → `MANUAL_REVIEW` |
| 3 | **True Name Mismatch** — different person on bank statement | `CONTRADICTED` → `NEEDS_ACTION` |
| 4 | **Income Mismatch** — declared income > salary slip by >15% | `CONTRADICTED` → `NEEDS_ACTION` |
| 5 | **Missing Document** — no bank statement uploaded | `INCONCLUSIVE` → `NEEDS_ACTION` |
| 6 | **Duplicate Application** — same Tax ID submitted twice | Duplicate flag → `MANUAL_REVIEW` |
| 7 | **Employer Not Found** — Tavily finds no public record | `INCONCLUSIVE` → `MANUAL_REVIEW` |

---

## 12. Known Limitations

- **Agentic Pipeline Latency:** Multi-step LangChain pipelines with Bedrock calls add latency; SSE streaming mitigates perceived wait time.
- **Synthetic Inputs:** Tested on clean synthetic documents; noisy mobile scans and handwriting are untested.
- **Heuristic Tamper Signals:** Arithmetic and PDF metadata checks highlight anomalies for humans rather than proving cryptographic forgery.
- **No Regulatory Certification:** Prototype mirrors KYC/AML workflows for demonstration without legal compliance claims or penetration testing.
- **Bedrock Region Availability:** AWS Bedrock model availability depends on the configured AWS region.

---

## 13. Git Milestones

| Git Tag | Milestone |
| :--- | :--- |
| `stage1-complete` | Problem framing, parked problems, and labeled claims committed |
| `stage2-complete` | System architecture, agentic pipeline design, and diagrams committed |
| `backend-complete` | FastAPI backend with agentic pipeline, SSE, S3, MongoDB, and Google Auth |
| `hackathon-final` | Full-stack application, test results, and final README |
