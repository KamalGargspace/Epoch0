# Stage 1: Discover & Frame — SecondLook

**Team:** Epoch0  
**Project:** SecondLook — AI-Powered Customer Onboarding Review & Resolution Platform

---

## 1. Sector and Scope

- **Sector:** Retail banking onboarding
- **Project Concept:** **SecondLook** helps organisation staff review customer onboarding applications, identify missing, invalid, or inconsistent information, and resolve issues through clear communication with customers.
- **Core Capabilities:**
  - Import customer applications via CSV or API.
  - Review applications in a unified staff dashboard with status tracking (`In Progress`, `Accepted`, `Rejected`) and lookup by the organisation's unique customer ID.
  - Use deterministic validation rules and AI-assisted analysis to detect discrepancies, generate clear explanations, and draft editable clarification emails.
  - Keep human staff in full control of final onboarding decisions.
- **Hackathon Boundary & Data Policy:** For the hackathon prototype, SecondLook will use **100% synthetic customer data** (no real personal data) and explicitly document the fictional retail bank's onboarding requirements.

---

## 2. Who Is Affected

- **Onboarding Staff (Reviewers / Analysts):** Spend manual effort cross-checking application fields against supporting documents, identifying what is missing or inconsistent, and drafting follow-up emails.
- **Prospective Retail Banking Customers:** Face onboarding delays, repeated back-and-forth, or avoidable rejections when application issues are not communicated clearly.

---

## 3. Three Candidate Problems

1. **Incomplete or inconsistent application information:** Staff must find missing details or differences between application fields and supporting documents, then determine what needs clarification.
2. **Unclear customer communication:** Customers may not understand what information needs correcting or providing, causing additional follow-up.
3. **Limited application tracking and lookup:** Staff need to see applications by status—`In Progress`, `Accepted`, or `Rejected`—and find a customer's record using the organisation's unique customer ID.

---

## 4. Selected Problem and Rationale

### Selected Problem
**Candidate 1:** Helping staff identify and resolve incomplete or inconsistent customer application information.

### Problem Statement
During customer onboarding, applications may contain missing, invalid, or inconsistent information. Staff need to identify the issue, understand what requires clarification, and communicate the next steps to the customer. SecondLook brings application details into one place, uses validation rules and AI to assist with review, and lets staff review findings, edit clarification emails, and decide how to proceed.

### Why This Problem
It is the central workflow of SecondLook: receive an application, detect an issue, explain it, request clarification when needed, and track the case outcome. This aligns with the project concept's focus on **review and resolution** rather than automatically rejecting applications.

---

## 5. Why the Other Problems Are Parked

- **Candidate 2 — Customer communication:** Not treated as a separate core problem because AI-generated, staff-editable clarification emails will directly support the selected review-and-resolution workflow.
- **Candidate 3 — Application tracking and lookup:** The dashboard will still show `In Progress`, `Accepted`, and `Rejected` applications and support search by the organisation's unique customer ID. These are supporting features; the main problem remains identifying and resolving application issues.

---

## 6. Claims and Labels

| Claim | Label |
| --- | --- |
| Stage 1 requires choosing a sector, considering up to three problems, selecting one, and labelling claims. | Given — hackathon instructions |
| SecondLook will check applications for missing or inconsistent information. | Given — project idea |
| Staff will be able to review application status and search by unique customer ID. | Given — project idea updated in this conversation |
| The prototype will use a fictional retail bank and synthetic customer records. | Assumption |
| Staff may spend time manually checking application information and following up with customers. | Hypothesis — to validate with onboarding staff |
| AI-assisted explanations and clearer clarification emails may help staff resolve cases more efficiently. | Hypothesis — to test in the prototype |
