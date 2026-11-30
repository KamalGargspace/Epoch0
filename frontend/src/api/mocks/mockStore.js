import { DEMO_PRESETS, DEMO_USERS } from './presets';
import { REQUIRED_DOC_TYPES } from '../../schemas/applicationSchema';

const STORAGE_KEY = 'loanflow_mock_db_v2';
const ROLE_KEY = 'loanflow_demo_role_v1';

const MOCK_EMPLOYERS = ['microsoft', 'infosys', 'northwind logistics ltd', 'bluepeak analytics'];

function simpleHash(input) {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0').repeat(4).slice(0, 64);
}

function maskTaxId(taxId = '') {
  const clean = taxId.trim();
  if (clean.length <= 4) return '****';
  return `${'*'.repeat(clean.length - 4)}${clean.slice(-4)}`;
}

function normalizeTokens(name = '') {
  return name
    .toLowerCase()
    .replace(/\b(mr|mrs|ms|dr|prof)\.?\b/g, '')
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => (t === 'mohd' || t === 'muhammad' ? 'mohammed' : t));
}

function scoreNamePair(formName, docName) {
  if (!docName) {
    return { score: 0, band: 'INCONCLUSIVE', reason_codes: ['DOCUMENT_FIELD_MISSING'], ai_recommendation: null };
  }
  const f = normalizeTokens(formName);
  const d = normalizeTokens(docName);
  if (formName.trim() === docName.trim()) {
    return { score: 1.0, band: 'MATCH', reason_codes: ['EXACT'], ai_recommendation: null };
  }
  if (f.join(' ') === d.join(' ')) {
    return { score: 0.98, band: 'MATCH', reason_codes: ['CASE_ONLY'], ai_recommendation: null };
  }
  if (f.slice().sort().join(' ') === d.slice().sort().join(' ')) {
    return { score: 0.95, band: 'MATCH', reason_codes: ['ORDER_SWAP'], ai_recommendation: null };
  }
  const fLast = f[f.length - 1];
  const dLast = d[d.length - 1];
  const sameInitials =
    fLast &&
    dLast &&
    fLast === dLast &&
    d.some((tok) => tok.length === 1 && f.some((ft) => ft.startsWith(tok)));

  if (sameInitials) {
    return {
      score: 0.84,
      band: 'AMBIGUOUS',
      reason_codes: ['AMBIGUOUS_VARIATION'],
      ai_recommendation: 'LIKELY_SAME',
      ai_reasoning: 'Initials and surname align with form name; confirm via human review.',
    };
  }

  const shared = f.filter((t) => d.includes(t)).length;
  const ratio = shared / Math.max(f.length, d.length, 1);
  if (ratio >= 0.75) {
    return {
      score: Number(ratio.toFixed(2)),
      band: 'AMBIGUOUS',
      reason_codes: ['AMBIGUOUS_VARIATION'],
      ai_recommendation: 'UNCERTAIN',
      ai_reasoning: 'Partial token match detected; reviewer confirmation recommended.',
    };
  }

  return {
    score: Number(Math.max(0.22, ratio).toFixed(2)),
    band: 'MISMATCH',
    reason_codes: ['DIFFERENT_PERSON'],
    ai_recommendation: null,
  };
}

function evaluatePipeline(app, existingApps) {
  const docs = app.documents || [];
  const docMap = Object.fromEntries(docs.map((d) => [d.doc_type, d]));
  const missingDocs = REQUIRED_DOC_TYPES.filter((dt) => !docMap[dt]);

  const taxIdHash = simpleHash(`salt:${app.form_data.tax_id}`);
  const isDuplicate =
    Boolean(app.form_data.simulateDuplicate) ||
    existingApps.some((other) => other.application_id !== app.application_id && other.tax_id_hash === taxIdHash);

  const pairDefs = [
    { pair: 'Form vs photo_id', doc_type: 'photo_id' },
    { pair: 'Form vs tax_id', doc_type: 'tax_id' },
    { pair: 'Form vs bank_statement', doc_type: 'bank_statement' },
    { pair: 'Form vs salary_slip', doc_type: 'salary_slip' },
  ];

  const name_checks = pairDefs.map(({ pair, doc_type }) => {
    const doc = docMap[doc_type];
    const res = scoreNamePair(app.form_data.full_name, doc?.extractedName);
    return {
      pair,
      doc_type,
      form_name: app.form_data.full_name,
      document_name: doc?.extractedName || 'N/A',
      ...res,
    };
  });

  const slip = docMap.salary_slip;
  const slipAnnual = slip ? slip.netPay * 12 : null;
  const declaredAnnual = Number(app.form_data.declared_annual_income);
  const discrepancyPct = slipAnnual
    ? Number(((Math.abs(declaredAnnual - slipAnnual) / Math.max(slipAnnual, 1)) * 100).toFixed(2))
    : null;
  const incomeMismatch = slipAnnual !== null && discrepancyPct > 15.0;

  const income_check = {
    declared_annual_income: declaredAnnual,
    salary_slip_annual: slipAnnual,
    bank_credits_annual: docMap.bank_statement?.extractedIncome ?? null,
    tolerance_pct: 15.0,
    status: !slip ? 'INCONCLUSIVE' : incomeMismatch ? 'CONTRADICTED' : 'VERIFIED',
    discrepancy_pct: discrepancyPct,
    note: !slip
      ? 'Salary slip missing.'
      : incomeMismatch
        ? `Declared income differs by ${discrepancyPct}% from salary slip (>15% threshold).`
        : `Declared income within ${discrepancyPct}% of salary slip.`,
  };

  const salaryMathError = Boolean(slip) && slip.grossPay - slip.deductions !== slip.netPay;
  const employerFound = MOCK_EMPLOYERS.includes(app.form_data.employer_name.trim().toLowerCase());
  const injectionFlagged = docs.some((d) => Boolean(d.injectionDetected));

  const risk_indicators = [];
  if (injectionFlagged) {
    risk_indicators.push({
      indicator_type: 'PROMPT_INJECTION_DETECTED',
      severity: 'high',
      description: 'Untrusted document text contained override instructions; escalated to manual review.',
      source: docs.find((d) => d.injectionDetected)?.doc_type || 'bank_statement',
    });
  }
  if (isDuplicate) {
    risk_indicators.push({
      indicator_type: 'DUPLICATE_TAX_ID',
      severity: 'medium',
      description: 'Tax ID hash matches an existing application.',
      source: 'tax_id',
    });
  }
  if (incomeMismatch) {
    risk_indicators.push({
      indicator_type: 'INCOME_MISMATCH',
      severity: 'high',
      description: `Declared annual income (${declaredAnnual.toLocaleString()}) differs by ${discrepancyPct}% from salary slip (${slipAnnual.toLocaleString()}).`,
      source: 'salary_slip',
    });
  }
  if (salaryMathError) {
    risk_indicators.push({
      indicator_type: 'SALARY_MATH_ERROR',
      severity: 'medium',
      description: 'Salary slip Gross − Deductions does not equal Net Pay.',
      source: 'salary_slip',
    });
  }
  if (!employerFound) {
    risk_indicators.push({
      indicator_type: 'EMPLOYER_NOT_FOUND',
      severity: 'medium',
      description: `Employer "${app.form_data.employer_name}" was not verified in public records.`,
      source: 'tavily_search',
    });
  }
  name_checks.forEach((nc) => {
    if (nc.band === 'MISMATCH') {
      risk_indicators.push({
        indicator_type: 'NAME_DISCREPANCY',
        severity: 'high',
        description: `Name on ${nc.doc_type} differs from form (${nc.score.toFixed(2)} similarity).`,
        source: nc.doc_type,
      });
    } else if (nc.band === 'AMBIGUOUS') {
      risk_indicators.push({
        indicator_type: 'NAME_DISCREPANCY',
        severity: 'medium',
        description: `Name on ${nc.doc_type} shows formatting/initial variations (${nc.score.toFixed(2)} similarity).`,
        source: nc.doc_type,
      });
    }
  });

  const claims = [
    {
      claim_type: 'FULL_NAME',
      claimed_value: app.form_data.full_name,
      status: name_checks.some((c) => c.band === 'MISMATCH')
        ? 'CONTRADICTED'
        : missingDocs.length > 0 || name_checks.some((c) => c.band === 'AMBIGUOUS')
          ? 'INCONCLUSIVE'
          : 'VERIFIED',
      evidence: name_checks
        .filter((c) => c.document_name !== 'N/A')
        .map((c) => ({
          source: c.doc_type,
          document_id: docMap[c.doc_type]?.document_id || c.doc_type,
          field: 'full_name',
          extracted_value: c.document_name,
          confidence: docMap[c.doc_type]?.confidence ?? 0.95,
        })),
      rule_result: name_checks.map((c) => `${c.doc_type}:${c.band}`).join(', '),
    },
    {
      claim_type: 'TAX_ID',
      claimed_value: maskTaxId(app.form_data.tax_id),
      status: docMap.tax_id ? 'VERIFIED' : 'INCONCLUSIVE',
      evidence: docMap.tax_id
        ? [
            {
              source: 'tax_id',
              document_id: docMap.tax_id.document_id || 'tax_id',
              field: 'tax_id_number',
              extracted_value: maskTaxId(docMap.tax_id.extractedTaxId || app.form_data.tax_id),
              confidence: docMap.tax_id.confidence ?? 0.98,
            },
          ]
        : [],
      rule_result: docMap.tax_id ? 'Checked against uploaded Tax ID document.' : 'Missing tax_id document.',
    },
    {
      claim_type: 'INCOME',
      claimed_value: `$${declaredAnnual.toLocaleString()}/yr`,
      status: income_check.status,
      evidence: slip
        ? [
            {
              source: 'salary_slip',
              document_id: slip.document_id || 'salary_slip',
              field: 'net_salary_annual',
              extracted_value: `$${slipAnnual.toLocaleString()}/yr`,
              confidence: slip.confidence ?? 0.96,
            },
          ]
        : [],
      rule_result: income_check.note,
    },
  ];

  let outcome = 'READY_FOR_CREDIT_REVIEW';
  let status = 'ready_for_credit_review';
  let action_items = ['All verification checks passed.'];
  let message_for_applicant =
    'All onboarding verification checks passed. Your application is now ready for Northwind Bank credit review.';

  const hasNameMismatch = name_checks.some((c) => c.band === 'MISMATCH');
  const hasAmbiguous = name_checks.some((c) => c.band === 'AMBIGUOUS');

  if (app.form_data.loan_amount_requested < 1000 || app.form_data.loan_amount_requested > 500000) {
    outcome = 'BLOCKED_INELIGIBLE';
    status = 'blocked_ineligible';
    action_items = ['Loan amount outside $1,000–$500,000 limits.'];
    message_for_applicant = action_items[0];
  } else if (missingDocs.length > 0) {
    outcome = 'NEEDS_ACTION';
    status = 'needs_action';
    action_items = [`Please upload missing documents: ${missingDocs.join(', ')}`];
    message_for_applicant = `Please upload the remaining required document(s): ${missingDocs.join(', ').replace(/_/g, ' ')}. Missing documents are marked inconclusive, never fraud.`;
  } else if (injectionFlagged) {
    outcome = 'MANUAL_REVIEW';
    status = 'manual_review';
    action_items = ['Prompt injection detected in uploaded documents.'];
    message_for_applicant = 'Your application requires a manual review by our team.';
  } else if (hasNameMismatch) {
    const mp = name_checks.find((c) => c.band === 'MISMATCH');
    outcome = 'NEEDS_ACTION';
    status = 'needs_action';
    action_items = [
      `Name on ${mp.pair} does not match your application (${mp.document_name} vs ${mp.form_name}). Please provide supporting proof.`,
    ];
    message_for_applicant = action_items[0];
  } else if (incomeMismatch) {
    outcome = 'NEEDS_ACTION';
    status = 'needs_action';
    action_items = [
      `Declared annual income differs from salary slip by ${discrepancyPct}%. Please upload additional income proof or clarify.`,
    ];
    message_for_applicant = action_items[0];
  } else if (hasAmbiguous || isDuplicate || salaryMathError || !employerFound) {
    outcome = 'MANUAL_REVIEW';
    status = 'manual_review';
    action_items = ['Human reviewer confirmation required for minor variations or employer records.'];
    message_for_applicant =
      'Thank you for submitting. One of our onboarding reviewers is confirming a minor detail before moving forward.';
  }

  const email_draft = `Dear ${app.form_data.full_name},\n\nThank you for your personal loan application with Northwind Bank.\n\n${message_for_applicant}\n\nYours sincerely,\nNorthwind Bank Loan Team`;

  const pipeline_stages = [
    { stage: 1, name: 'Receive & Initialise', type: 'Rules', status: 'passed', detail: 'Application locked and ownership verified.' },
    { stage: 2, name: 'Eligibility Pre-check', type: 'Rules', status: 'passed', detail: 'Age 18+ and loan bounds checked.' },
    { stage: 3, name: 'Tax ID Validation', type: 'Rules', status: 'passed', detail: `Validated (${maskTaxId(app.form_data.tax_id)}).` },
    { stage: 4, name: 'Duplicate Check', type: 'Rules', status: 'passed', detail: isDuplicate ? 'Duplicate Tax ID hash flagged.' : 'No duplicate Tax ID found.' },
    { stage: 5, name: 'Document Completeness', type: 'Rules', status: missingDocs.length ? 'inconclusive' : 'passed', detail: missingDocs.length ? `Missing: ${missingDocs.join(', ')}` : 'All 4 required documents present.' },
    { stage: 6, name: 'Document Extraction', type: 'AI', status: injectionFlagged ? 'failed' : 'passed', detail: `Extracted ${docs.length} document(s) via Bedrock.` },
    { stage: 7, name: 'Web Research', type: 'Simulated', status: 'passed', detail: employerFound ? 'Employer found in public records.' : 'Employer not found — flagged for manual review.' },
    { stage: 8, name: 'Identity & Financial Consistency', type: 'Rules', status: 'passed', detail: `Evaluated ${name_checks.length} name pairs and income tolerance (15%).` },
    { stage: 11, name: 'AI Name Advisor', type: 'AI', status: hasAmbiguous ? 'passed' : 'skipped', detail: hasAmbiguous ? 'Advised on grey-zone name variations (zero PII).' : 'No ambiguous pairs.' },
    { stage: 12, name: 'Decision Engine', type: 'Rules', status: 'passed', detail: `Outcome: ${outcome}.` },
    { stage: 13, name: 'Report & Email Generation', type: 'Rules + AI', status: 'passed', detail: 'Summary, editable email draft, and audit log written.' },
  ];

  return {
    outcome,
    status,
    action_items,
    message_for_applicant,
    tax_id_hash: taxIdHash,
    report: {
      application_id: app.application_id,
      generated_at: new Date().toISOString(),
      outcome,
      summary: `Verification complete with outcome: ${outcome}. ${claims.filter((c) => c.status === 'VERIFIED').length}/${claims.length} claims verified; ${risk_indicators.length} risk indicator(s) recorded.`,
      name_checks,
      income_check,
      claims,
      risk_indicators,
      pipeline_stages,
      email_draft,
      is_duplicate: isDuplicate,
      injection_flagged: injectionFlagged,
      missing_docs: missingDocs,
      action_items,
    },
  };
}

function buildInitialDb() {
  const applications = [];
  const auditLogs = [];
  let prev_hash = 'GENESIS';

  const seedIds = ['clean', 'name_variation', 'true_name_mismatch', 'prompt_injection'];
  seedIds.forEach((presetId, idx) => {
    const preset = DEMO_PRESETS.find((p) => p.id === presetId);
    const application_id = `APP-2026-00${idx + 1}`;
    const app = {
      application_id,
      applicant_id: DEMO_USERS.applicant.id,
      applicant_name: preset.form.full_name,
      applicant_email: preset.form.email,
      loan_amount: preset.form.loan_amount_requested,
      created_at: new Date(Date.now() - (seedIds.length - idx) * 600000).toISOString(),
      submitted_at: new Date(Date.now() - (seedIds.length - idx) * 600000).toISOString(),
      form_data: { ...preset.form },
      documents_uploaded: preset.documents.map((d) => d.doc_type),
      documents: preset.documents.map((d, di) => ({
        ...d,
        document_id: `${application_id}-DOC-${di + 1}`,
        s3_key: `applications/${application_id}/${d.doc_type}/${d.fileName}`,
        original_filename: d.fileName,
        content_type: 'application/pdf',
        presigned_url: null,
      })),
    };

    const evaluated = evaluatePipeline(app, applications);
    app.tax_id_hash = evaluated.tax_id_hash;
    app.status = evaluated.status;
    app.outcome = evaluated.outcome;
    app.action_items = evaluated.action_items;
    app.message_for_applicant = evaluated.message_for_applicant;
    app.report = evaluated.report;
    app.has_report = true;
    applications.push(app);

    const detail = { outcome: app.outcome };
    const timestamp = app.created_at;
    const hash = simpleHash(`${prev_hash}${JSON.stringify(detail)}${timestamp}`);
    auditLogs.push({
      _id: `AUD-${idx + 1}`,
      action: 'VERIFICATION_COMPLETED',
      application_id,
      actor_id: DEMO_USERS.reviewer.id,
      actor_name: DEMO_USERS.reviewer.name,
      timestamp,
      detail,
      prev_hash,
      hash,
    });
    prev_hash = hash;
  });

  return { applications, auditLogs };
}

function loadDb() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  const initial = buildInitialDb();
  saveDb(initial);
  return initial;
}

function saveDb(db) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // ignore
  }
}

export const mockStore = {
  getRole() {
    try {
      return window.localStorage.getItem(ROLE_KEY) || 'applicant';
    } catch {
      return 'applicant';
    }
  },
  setRole(role) {
    try {
      window.localStorage.setItem(ROLE_KEY, role);
    } catch {
      // ignore
    }
    return DEMO_USERS[role] || DEMO_USERS.applicant;
  },
  getCurrentUser() {
    return DEMO_USERS[this.getRole()] || DEMO_USERS.applicant;
  },
  listApplications() {
    return loadDb().applications.slice().reverse();
  },
  getApplication(id) {
    return loadDb().applications.find((a) => a.application_id === id) || null;
  },
  createAndSubmitApplication(formData, documents) {
    const db = loadDb();
    const nextNum = db.applications.length + 1;
    const application_id = `APP-2026-${String(nextNum).padStart(3, '0')}`;
    const user = this.getCurrentUser();

    const newApp = {
      application_id,
      applicant_id: user.id,
      applicant_name: formData.full_name,
      applicant_email: formData.email,
      loan_amount: Number(formData.loan_amount_requested),
      created_at: new Date().toISOString(),
      submitted_at: new Date().toISOString(),
      form_data: { ...formData },
      documents_uploaded: documents.map((d) => d.doc_type),
      documents: documents.map((d, idx) => ({
        ...d,
        document_id: `${application_id}-DOC-${idx + 1}`,
        s3_key: `applications/${application_id}/${d.doc_type}/${d.fileName}`,
        original_filename: d.fileName,
        content_type: 'application/pdf',
        presigned_url: null,
      })),
    };

    const evaluated = evaluatePipeline(newApp, db.applications);
    newApp.tax_id_hash = evaluated.tax_id_hash;
    newApp.status = evaluated.status;
    newApp.outcome = evaluated.outcome;
    newApp.action_items = evaluated.action_items;
    newApp.message_for_applicant = evaluated.message_for_applicant;
    newApp.report = evaluated.report;
    newApp.has_report = true;
    db.applications.push(newApp);

    const prev_hash = db.auditLogs[db.auditLogs.length - 1]?.hash || 'GENESIS';
    const timestamp = new Date().toISOString();
    const detail = { outcome: newApp.outcome };
    db.auditLogs.push({
      _id: `AUD-${db.auditLogs.length + 1}`,
      action: 'VERIFICATION_COMPLETED',
      application_id,
      actor_id: user.id,
      actor_name: user.name,
      timestamp,
      detail,
      prev_hash,
      hash: simpleHash(`${prev_hash}${JSON.stringify(detail)}${timestamp}`),
    });

    saveDb(db);
    return newApp;
  },
  reuploadDocument(applicationId, docPayload) {
    const db = loadDb();
    const app = db.applications.find((a) => a.application_id === applicationId);
    if (!app) throw new Error('Application not found');

    app.documents = app.documents.filter((d) => d.doc_type !== docPayload.doc_type);
    app.documents.push({
      ...docPayload,
      document_id: `${applicationId}-DOC-${Date.now()}`,
      s3_key: `applications/${applicationId}/${docPayload.doc_type}/${docPayload.fileName}`,
      original_filename: docPayload.fileName,
    });
    app.documents_uploaded = app.documents.map((d) => d.doc_type);

    const evaluated = evaluatePipeline(app, db.applications);
    app.status = evaluated.status;
    app.outcome = evaluated.outcome;
    app.action_items = evaluated.action_items;
    app.message_for_applicant = evaluated.message_for_applicant;
    app.report = evaluated.report;

    saveDb(db);
    return app;
  },
  submitReviewDecision(applicationId, { decision, reason, email_to_send }) {
    const db = loadDb();
    const app = db.applications.find((a) => a.application_id === applicationId);
    if (!app) throw new Error('Application not found');

    if (decision === 'approve') {
      app.status = 'approved';
      app.message_for_applicant = `Approved for credit review: ${reason}`;
    } else if (decision === 'reject') {
      app.status = 'rejected';
      app.message_for_applicant = email_to_send || reason;
    } else {
      app.status = 'needs_action';
      app.message_for_applicant = email_to_send || reason;
    }
    app.reviewer_reason = reason;
    app.reviewer_decision = decision;

    const user = this.getCurrentUser();
    const prev_hash = db.auditLogs[db.auditLogs.length - 1]?.hash || 'GENESIS';
    const timestamp = new Date().toISOString();
    const detail = { decision, reason };
    db.auditLogs.push({
      _id: `AUD-${db.auditLogs.length + 1}`,
      action: `APPLICATION_${decision.toUpperCase()}`,
      application_id: applicationId,
      actor_id: user.id,
      actor_name: user.name,
      timestamp,
      detail,
      prev_hash,
      hash: simpleHash(`${prev_hash}${JSON.stringify(detail)}${timestamp}`),
    });

    saveDb(db);
    return app;
  },
  getAdminData() {
    const db = loadDb();
    const by_status = {};
    let total_approved = 0;
    db.applications.forEach((a) => {
      if (a.status === 'approved') total_approved += 1;
      by_status[a.status] = (by_status[a.status] || 0) + 1;
    });

    return {
      total_pending: db.applications.length - total_approved,
      total_approved,
      by_status,
      auditLogs: db.auditLogs.slice().reverse(),
    };
  },
  resetDemoData() {
    const fresh = buildInitialDb();
    saveDb(fresh);
    return fresh;
  },
};
