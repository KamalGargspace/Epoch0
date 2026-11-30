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

## 2. Stage 1 — Problem Framing & Scope

### 2.1 Claim Labels & Brief Foundations
- **Given:** Written in the hackathon brief (build UI, API, data store, and AI feature using 100% synthetic data for individual customer onboarding).
- **Assumption:** Chosen to define our simulated Northwind Bank rules.
- **Researched:** Backed by domain benchmarks (e.g., KYC document friction driving customer abandonment in retail banking, and standard string-distance limitations on initials/name-order swaps).
- **Hypothesis:** Expected outcomes tested on our synthetic dataset.

### 2.2 Selected Problem (`P1`) vs. Parked Problems
**Selected Problem (`P1`):** *Loan applicants' claims are slow to verify against supporting documents, causing harmless formatting differences to wrongly block good customers while real discrepancies slip through.*

- **Who Is Affected:** Applicants (repeated re-uploads, drop-off), Reviewers (hours spent comparing documents by eye), and the Bank (slow turnaround, compliance risk).

| Problem | Status | Why Parked / Next Steps |
| :--- | :--- | :--- |
| **P1: Claim-vs-Evidence Discrepancies** | **Selected** | Core review bottleneck; measurable on synthetic data; clear boundary between deterministic rules and AI reasoning. |
| **P2: Blurry / Wrong Document Uploads** | **Parked** | Image quality checks require real scans; our prototype covers basic completeness. *Next:* Add blur/crop detection and upload tips. |
| **P3: Queue Priority & Live Notifications** | **Parked** | Ranking by SLA/volume requires real production traffic data. *Next:* Rank by `risk × wait time` and add real-time alerts. |

### 2.3 Assumed Rules & Scope Boundaries
- **A1:** Retail banking unsecured personal loans for **individual** applicants; onboarding ends at **"Ready for Credit Review"**.
- **A2:** Mandatory documents: Photo ID, Tax ID document, Bank Statement, and Salary Slip.
- **A3:** Applicant must be 18+ and loan amount must stay within configurable bank limits.
- **A4:** Identity/sanctions checks and employer lookups are **simulated** via mock services.
- **A5:** Mismatches or missing files trigger clarification requests (`NEEDS_ACTION` / `INCONCLUSIVE`), never silent auto-rejection.
- **In Scope (MVP):** Application form + upload, 13-stage pipeline, AI field extraction, hybrid name matcher, income cross-check, traceable claims table, risk indicators, reviewer queue, verification report, and hash-chained audit log.
- **Stretch:** Mock employer directory, synthetic `.eml` email evidence, PDF report export.
- **Out of Scope:** Credit bureau scoring, final loan approval, real banking/KYC APIs, and business/company loans.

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
| **5** | Any pair `AMBIGUOUS`, duplicate flag, salary math error, employer not found, prompt-injection flag,
