# Epoch0

## Main Objective

Epoch0 aims to build a practical, scalable, and user-friendly digital solution to address a real-world problem.

## Team

| Name | Email |
| --- | --- |
| Nasib | 123103058@nitkkr.ac.in |
| Gagandeep Singh | 123103055@nitkkr.ac.in |
| Mukesh Kumar | 123103017@nitkkr.ac.in |
| Kamal Garg | 123102151@nitkkr.ac.in |


# Stage 1: Problem Framing — SecondLook

## 1. Domain Context & Sector Assumptions
* **Sector:** Retail Banking (fictional organisation offering personal accounts to individual prospective customers).
* **Onboarding Stage Targeted:** Document verification during customer onboarding—specifically comparing the applicant's name on the application form against the extracted name on a supporting document (government ID or utility bill).
* **Explicit Scope Boundary:** This prototype addresses **name comparison only**. Date of birth, address verification, real OCR extraction, and core banking integrations are out of scope and are simulated/mocked.
* **Assumed Sector Rules:**
  1. Any string difference between the application name and the supporting document name currently routes the application to manual compliance review.
  2. Human reviewers must confirm every flagged case; there is no automated rejection of customers.
  3. Customer clarification messages must remain neutral and polite and must never use accusatory language (e.g., "fraud", "suspicious", "risk", "rejected").
  4. Every automated step and human decision must be recorded in an append-only audit trail.

---

## 2. Candidate Problems Identified

### Candidate 1 (SELECTED): Name Discrepancy Triage in Document Verification
* **Who experiences it:** Onboarding compliance reviewers (who face high manual review queues) and prospective retail banking customers (who experience delays or confusing rejection notices).
* **Why it matters:** Strict string matching flags benign cultural and formatting variations—such as transliterations (*Mohd* vs. *Mohammed*), initials (*K.* vs. *Kumar*), swapped word order, diacritics, and honorifics—at the same priority as genuine identity mismatches. Reviewers waste time manually inspecting obvious benign variants, while vague rejection notices cause legitimate customers to abandon onboarding.
* **Selected Approach:** A hybrid pipeline where deterministic code handles exact/near-exact matches and hard mismatches/script differences, while a constrained LLM evaluates only the "grey zone" (similarity 0.50–0.95) to classify the discrepancy type, provide a brief rationale, and draft a non-accusatory customer clarification message. The AI only recommends; a human reviewer makes the final decision.
* **Target Outcome:** Reduce manual review volume on benign name variations without increasing false-pass rates on genuine mismatches, while giving reviewers clear explanations and ready-to-edit customer messages.
* **What remains uncertain:**
  * Whether the 0.50 and 0.95 similarity thresholds generalise well across diverse global naming conventions without letting near-miss lookalikes (e.g., *Sharma* vs. *Sharna*) slip through.
  * Whether human reviewers trust AI discrepancy labels enough to save time rather than re-verifying from scratch.

### Candidate 2 (PARKED): Proof-of-Address & Utility Bill Extraction Mismatches
* **Who experiences it:** Prospective customers submitting utility bills or bank statements and onboarding operations teams.
* **Why it was parked:** Validating addresses requires multi-page layout parsing, postal code standardization, and handling joint-household names, which introduces heavy OCR/document-parsing complexity that cannot be credibly tested within a 4-hour build window.
* **Next steps:** Once the name-triage workflow and audit pipeline are validated, add structured address normalization and postal-code verification as a second verification module.

### Candidate 3 (PARKED): Abandoned Application Drop-Off During Complex KYC Forms
* **Who experiences it:** Prospective applicants struggling with multi-step onboarding forms on mobile and desktop.
* **Why it was parked:** Solving form drop-off focuses on top-of-funnel UX guidance rather than high-stakes compliance decisioning, making it harder to demonstrate strict deterministic vs. AI boundaries, prompt injection guardrails, and human-in-the-loop auditability.
* **Next steps:** Instrument onboarding funnel drop-off analytics to identify the highest-friction fields and run an A/B experiment with guided contextual help.

---

## 3. Evidence, Assumptions & Hypotheses

| Claim | Classification | Source / How to Validate |
| :--- | :--- | :--- |
| Customer onboarding includes reviewing customer-supplied documents and determining whether the customer can proceed. | **Given** | Hackathon Challenge Brief, Section 2 (*Common Context*). |
| Personal names vary widely across cultures, scripts, honorifics, and word orders, causing naive string matching to fail. | **Researched** | W3C Internationalization: *"Personal names around the world"* (`https://www.w3.org/International/questions/qa-personal-names`) and Patrick McKenzie (2010): *"Falsehoods Programmers Believe About Names"*. |
| Jaro-Winkler distance is an established string-similarity metric suited for short strings such as personal names. | **Researched** | Record-linkage literature (Winkler, 1990, *"String Comparator Metrics and Enhanced Decision Rules in the Fellegi-Sunter Model of Record Linkage"*). |
| Today, any string difference between the application name and document name goes to manual review. | **Assumption** | Assumed baseline retail bank operational rule for this exercise. |
| Reviewers confirm every flagged case; there is no automated rejection. | **Assumption** | Assumed retail bank compliance policy. |
| Customer messages must not use accusatory language. | **Assumption** | Assumed retail bank customer-communication standard. |
| Every decision requires an immutable audit trail. | **Assumption** | Assumed retail bank regulatory/operational requirement. |
| Benign name mismatches represent a large share of the manual review queue. | **Hypothesis** | Would validate in production by sampling historical review queues and measuring reviewer handling time per category. |
| Vague "documents rejected" messages cause prospective customer drop-off. | **Hypothesis** | Would validate with onboarding funnel conversion telemetry and customer exit interviews. |
| Similarity thresholds of `0.50` (hard flag) and `0.95` (auto-match) generalise safely across name groups. | **Hypothesis** | Will tune on our 40-pair synthetic `dev` split and evaluate once on the held-out 20-pair `test` split; in production, would validate on stratified historical cohorts. |
