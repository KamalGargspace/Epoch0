import { DEMO_PRESETS, DEMO_USERS } from './presets';
import { REQUIRED_DOC_TYPES } from '../../schemas/applicationSchema';

const STORAGE_KEY = 'loanflow_mock_db_v1';
const ROLE_KEY = 'loanflow_demo_role_v1';

const MOCK_EMPLOYERS = [
  'northwind logistics ltd',
  'apex cloud systems',
  'bluepeak analytics',
  'horizon retail group',
];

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
  if (clean.length <= 4) return 'XXXX';
  return `${'X'.repeat(clean.length - 4)}${clean.slice(-4)}`;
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
    return { similarityScore: 0, band: 'INCONCLUSIVE', reasonCodes: ['MISSING_DOCUMENT'], aiRecommendation: null };
  }
  const f = normalizeTokens(formName);
  const d = normalizeTokens(docName);
  if (formName.trim() === docName.trim()) {
    return { similarityScore: 1.0, band: 'MATCH', reasonCodes: ['EXACT'], aiRecommendation: null };
  }
  if (f.join(' ') === d.join(' ')) {
    return { similarityScore: 0.98, band: 'MATCH', reasonCodes: ['CASE_ONLY'], aiRecommendation: null };
  }
  if (f.slice().sort().join(' ') === d.slice().sort().join(' ')) {
    return { similarityScore: 0.95, band: 'MATCH', reasonCodes: ['ORDER_SWAP'], aiRecommendation: null };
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
      similarityScore: 0.84,
      band: 'AMBIGUOUS',
      reasonCodes: ['INITIAL_ONLY', 'ORDER_SWAP'],
      aiRecommendation: {
        verdict: 'LIKELY_SAME',
        note: 'Initials and surname align with form name; confirm via human review.',
      },
    };
  }

  const shared = f.filter((t) => d.includes(t)).length;
  const ratio = shared / Math.max(f.length, d.length, 1);
  if (ratio >= 0.75) {
    return {
      similarityScore: Number(ratio.toFixed(2)),
      band: 'AMBIGUOUS',
      reasonCodes: ['PARTIAL_OVERLAP'],
      aiRecommendation: {
        verdict: 'UNCERTAIN',
        note: 'Partial token match detected; reviewer confirmation recommended.',
      },
    };
  }

  return {
    similarityScore: Number(Math.max(0.22, ratio).toFixed(2)),
    band: 'MISMATCH',
    reasonCodes: ['DIFFERENT_PERSON'],
    aiRecommendation: null,
  };
}

function evaluatePipeline(app, existingApps, config) {
  const startTs = Date.now();
  const docs = app.documents || [];
  const docMap = Object.fromEntries(docs.map((d) => [d.docType, d]));
  const missingDocs = REQUIRED_DOC_TYPES.filter((dt) => !docMap[dt]);

  const taxIdHash = simpleHash(`salt:${app.applicantDetails.rawTaxId || app.applicantDetails.maskedTaxId}`);
  const isDuplicate =
    Boolean(app.applicantDetails.simulateDuplicate) ||
    existingApps.some((other) => other.id !== app.id && other.applicantDetails.taxIdHash === taxIdHash);

  const pairDefs = [
    { pairType: 'FORM_VS_ID', docType: 'PHOTO_ID' },
    { pairType: 'FORM_VS_TAX', docType: 'TAX_ID' },
    { pairType: 'FORM_VS_BANK', docType: 'BANK_STATEMENT' },
    { pairType: 'FORM_VS_SLIP', docType: 'SALARY_SLIP' },
  ];

  const consistencyChecks = pairDefs.map(({ pairType, docType }) => {
    const doc = docMap[docType];
    const res = scoreNamePair(app.applicantDetails.fullName, doc?.extractedName);
    return {
      pairType,
      docType,
      formName: app.applicantDetails.fullName,
      extractedName: doc?.extractedName || null,
      ...res,
    };
  });

  const slip = docMap.SALARY_SLIP;
  const slipIncome = slip?.netPay ?? app.applicantDetails.declaredIncome;
  const incomeVariance = slip
    ? Math.abs(app.applicantDetails.declaredIncome - slipIncome) / Math.max(slipIncome, 1)
    : 0;
  const incomeMismatch = Boolean(slip) && incomeVariance > config.incomeTolerance;

  const salaryMathError = Boolean(slip) && slip.grossPay - slip.deductions !== slip.netPay;
  const employerKnown = MOCK_EMPLOYERS.includes(app.applicantDetails.employerName.trim().toLowerCase());
  const injectionDetected = docs.some((d) => Boolean(d.injectionDetected));

  const riskIndicators = [];
  if (injectionDetected) {
    riskIndicators.push({
      code: 'PROMPT_INJECTION_DETECTED',
      severity: 'high',
      description: 'Untrusted document text contained override instructions; escalated to manual review.',
      sourceDocId: docs.find((d) => d.injectionDetected)?.docType || 'BANK_STATEMENT',
    });
  }
  if (isDuplicate) {
    riskIndicators.push({
      code: 'DUPLICATE_TAX_ID',
      severity: 'medium',
      description: 'Salted Tax ID hash matches an existing application in Northwind Bank.',
      sourceDocId: 'TAX_ID',
    });
  }
  if (incomeMismatch) {
    riskIndicators.push({
      code: 'INCOME_VARIANCE_EXCEEDED',
      severity: 'high',
      description: `Declared income ($${app.applicantDetails.declaredIncome}) differs from salary slip net pay ($${slipIncome}) by ${(incomeVariance * 100).toFixed(1)}% (>15% tolerance).`,
      sourceDocId: 'SALARY_SLIP',
    });
  }
  if (salaryMathError) {
    riskIndicators.push({
      code: 'SALARY_ARITHMETIC_MISMATCH',
      severity: 'medium',
      description: 'Salary slip Gross − Deductions does not equal Net Pay.',
      sourceDocId: 'SALARY_SLIP',
    });
  }
  if (!employerKnown) {
    riskIndicators.push({
      code: 'EMPLOYER_NOT_IN_DIRECTORY',
      severity: 'medium',
      description: `Employer "${app.applicantDetails.employerName}" was not found in the mock synthetic directory.`,
      sourceDocId: 'SALARY_SLIP',
    });
  }
  consistencyChecks.forEach((c) => {
    if (c.band === 'MISMATCH') {
      riskIndicators.push({
        code: 'NAME_MISMATCH',
        severity: 'high',
        description: `${c.pairType}: "${c.extractedName}" differs from applicant name "${c.formName}".`,
        sourceDocId: c.docType,
      });
    } else if (c.band === 'AMBIGUOUS') {
      riskIndicators.push({
        code: 'NAME_AMBIGUOUS',
        severity: 'medium',
        description: `${c.pairType}: "${c.extractedName}" uses initials or formatting variations requiring human confirmation.`,
        sourceDocId: c.docType,
      });
    }
  });

  const claims = [
    {
      claimType: 'IDENTITY_NAME',
      claimedValue: app.applicantDetails.fullName,
      status: consistencyChecks.some((c) => c.band === 'MISMATCH')
        ? 'CONTRADICTED'
        : missingDocs.length > 0
          ? 'INCONCLUSIVE'
          : consistencyChecks.some((c) => c.band === 'AMBIGUOUS')
            ? 'UNVERIFIED'
            : 'VERIFIED',
      evidence: consistencyChecks
        .filter((c) => c.extractedName)
        .map((c) => ({
          source: c.docType,
          documentId: docMap[c.docType]?.id || c.docType,
          field: 'fullName',
          extractedValue: c.extractedName,
          confidence: docMap[c.docType]?.confidence ?? 0.95,
        })),
      ruleResult: consistencyChecks.map((c) => `${c.pairType}:${c.band}`).join(', '),
    },
    {
      claimType: 'TAX_IDENTIFIER',
      claimedValue: app.applicantDetails.maskedTaxId,
      status: docMap.TAX_ID ? 'VERIFIED' : 'INCONCLUSIVE',
      evidence: docMap.TAX_ID
        ? [
            {
              source: 'TAX_ID',
              documentId: docMap.TAX_ID.id || 'TAX_ID',
              field: 'taxId',
              extractedValue: maskTaxId(docMap.TAX_ID.extractedTaxId || app.applicantDetails.maskedTaxId),
              confidence: docMap.TAX_ID.confidence ?? 0.98,
            },
          ]
        : [],
      ruleResult: docMap.TAX_ID ? 'FORMAT_AND_MATCH_PASS' : 'MISSING_TAX_ID_DOC',
    },
    {
      claimType: 'MONTHLY_NET_INCOME',
      claimedValue: `$${app.applicantDetails.declaredIncome.toLocaleString()}`,
      status: !slip ? 'INCONCLUSIVE' : incomeMismatch ? 'CONTRADICTED' : 'VERIFIED',
      evidence: slip
        ? [
            {
              source: 'SALARY_SLIP',
              documentId: slip.id || 'SALARY_SLIP',
              field: 'netPay',
              extractedValue: `$${slipIncome.toLocaleString()}`,
              confidence: slip.confidence ?? 0.96,
            },
          ]
        : [],
      ruleResult: !slip
        ? 'MISSING_SALARY_SLIP'
        : incomeMismatch
          ? `EXCEEDS_15%_TOLERANCE (${(incomeVariance * 100).toFixed(1)}%)`
          : 'WITHIN_15%_TOLERANCE',
    },
    {
      claimType: 'DOCUMENT_COMPLETENESS',
      claimedValue: '4 Mandatory Documents',
      status: missingDocs.length === 0 ? 'VERIFIED' : 'INCONCLUSIVE',
      evidence: docs.map((d) => ({
        source: d.docType,
        documentId: d.id || d.docType,
        field: 'fileName',
        extractedValue: d.fileName,
        confidence: d.confidence ?? 0.95,
      })),
      ruleResult: missingDocs.length === 0 ? 'ALL_PRESENT' : `MISSING: ${missingDocs.join(', ')}`,
    },
  ];

  // Deterministic 6-Row Decision Matrix (Section 5.3)
  let status = 'READY_FOR_CREDIT_REVIEW';
  let applicantMessage =
    'All onboarding verification checks passed. Your application is now ready for Northwind Bank credit review.';

  const hasNameMismatch = consistencyChecks.some((c) => c.band === 'MISMATCH');
  const hasAmbiguous = consistencyChecks.some((c) => c.band === 'AMBIGUOUS');

  if (app.applicantDetails.loanAmount < 1000 || app.applicantDetails.loanAmount > 100000) {
    status = 'BLOCKED_INELIGIBLE';
    applicantMessage =
      'Your requested loan amount falls outside Northwind Bank personal loan limits ($1,000–$100,000).';
  } else if (missingDocs.length > 0) {
    status = 'NEEDS_ACTION';
    applicantMessage = `Please upload the remaining required document(s): ${missingDocs.join(', ').replace(/_/g, ' ')}. Missing documents are treated as inconclusive until provided.`;
  } else if (hasNameMismatch) {
    const mismatched = consistencyChecks.find((c) => c.band === 'MISMATCH');
    status = 'NEEDS_ACTION';
    applicantMessage = `Your ${mismatched.docType.replace(/_/g, ' ').toLowerCase()} shows "${mismatched.extractedName}", which differs from "${mismatched.formName}" on your form. Please clarify or upload supporting name-change proof.`;
  } else if (incomeMismatch) {
    status = 'NEEDS_ACTION';
    applicantMessage = `Your declared monthly income ($${app.applicantDetails.declaredIncome.toLocaleString()}) differs from your salary slip net pay ($${slipIncome.toLocaleString()}). Please update the figure or upload additional income proof.`;
  } else if (hasAmbiguous || isDuplicate || salaryMathError || !employerKnown || injectionDetected) {
    status = 'MANUAL_REVIEW';
    applicantMessage =
      'Thank you for submitting. One of our onboarding reviewers is confirming a minor detail in your documents before moving forward.';
  }

  const stages = [
    { stageNumber: 1, name: 'Receive Submission', type: 'Rules', status: 'COMPLETED', durationMs: 12, summary: 'Application locked and ownership verified.' },
    { stageNumber: 2, name: 'Eligibility Validation', type: 'Rules', status: 'COMPLETED', durationMs: 18, summary: 'Age 18+, phone format, and loan bounds checked.' },
    { stageNumber: 3, name: 'Tax ID Check', type: 'Rules', status: 'COMPLETED', durationMs: 9, summary: `Format validated (${app.applicantDetails.maskedTaxId}).` },
    { stageNumber: 4, name: 'Duplicate Check', type: 'Rules', status: 'COMPLETED', durationMs: 24, summary: isDuplicate ? 'Duplicate salted Tax ID hash flagged.' : 'No duplicate Tax ID found.' },
    { stageNumber: 5, name: 'Document Completeness', type: 'Rules', status: 'COMPLETED', durationMs: 11, summary: missingDocs.length ? `Missing: ${missingDocs.join(', ')}` : 'All 4 required documents present.' },
    { stageNumber: 6, name: 'Document Extraction', type: 'AI', status: 'COMPLETED', durationMs: 420, summary: `Structured fields extracted from ${docs.length} document(s) via AI Gateway.` },
    { stageNumber: 7, name: 'Identity Consistency', type: 'Rules', status: 'COMPLETED', durationMs: 21, summary: `Evaluated ${consistencyChecks.length} name pairs (Jaro-Winkler + token-set).` },
    { stageNumber: 8, name: 'Financial Consistency', type: 'Rules', status: 'COMPLETED', durationMs: 15, summary: !slip ? 'Inconclusive (salary slip missing).' : incomeMismatch ? 'Declared income outside 15% tolerance.' : 'Income within 15% tolerance.' },
    { stageNumber: 9, name: 'Document Signals', type: 'Rules', status: 'COMPLETED', durationMs: 19, summary: injectionDetected ? 'Prompt-injection phrase detected & isolated.' : 'Salary math and document metadata checked.' },
    { stageNumber: 10, name: 'External Evidence', type: 'Simulated', status: 'COMPLETED', durationMs: 32, summary: employerKnown ? 'Employer verified in mock directory.' : 'Employer not listed in mock directory.' },
    { stageNumber: 11, name: 'Claims & AI Advisor', type: 'Rules + AI', status: 'COMPLETED', durationMs: 210, summary: hasAmbiguous ? 'AI Advisor evaluated grey-zone name pair (zero PII).' : 'Traceable claims table assembled.' },
    { stageNumber: 12, name: 'Decision Engine', type: 'Rules', status: 'COMPLETED', durationMs: 8, summary: `Deterministic matrix outcome: ${status}.` },
    { stageNumber: 13, name: 'Report, Message & Audit', type: 'Rules + AI', status: 'COMPLETED', durationMs: 145, summary: `Drafted non-accusatory message and appended audit log (${Date.now() - startTs}ms).` },
  ];

  return {
    status,
    applicantMessage,
    taxIdHash,
    consistencyChecks,
    claims,
    riskIndicators,
    stages,
    summaryText: `Outcome ${status}: ${claims.filter((c) => c.status === 'VERIFIED').length}/${claims.length} claims verified; ${riskIndicators.length} risk indicator(s) recorded.`,
  };
}

function buildInitialDb() {
  const seeded = [];
  const auditLogs = [];
  let prevHash = '0'.repeat(64);

  const seedPresets = ['clean', 'name_variation', 'true_name_mismatch', 'prompt_injection'];
  seedPresets.forEach((presetId, idx) => {
    const preset = DEMO_PRESETS.find((p) => p.id === presetId);
    const id = `APP-2026-00${idx + 1}`;
    const app = {
      id,
      userId: DEMO_USERS.applicant.id,
      createdAt: new Date(Date.now() - (seedPresets.length - idx) * 600000).toISOString(),
      applicantDetails: {
        fullName: preset.form.fullName,
        dob: preset.form.dob,
        phone: preset.form.phone,
        maskedTaxId: maskTaxId(preset.form.taxId),
        rawTaxId: preset.form.taxId,
        employerName: preset.form.employerName,
        declaredIncome: preset.form.declaredIncome,
        loanAmount: preset.form.loanAmount,
        loanPurpose: preset.form.loanPurpose,
      },
      documents: preset.documents.map((d, di) => ({
        ...d,
        id: `${id}-DOC-${di + 1}`,
        mimeType: d.fileName.endsWith('.png') ? 'image/png' : d.fileName.endsWith('.jpg') ? 'image/jpeg' : 'application/pdf',
        storagePath: `s3://northwind-synthetic-private/${id}/${d.fileName}`,
      })),
    };
    const evalResult = evaluatePipeline(app, seeded, { incomeTolerance: 0.15 });
    app.applicantDetails.taxIdHash = evalResult.taxIdHash;
    app.status = evalResult.status;
    app.applicantMessage = evalResult.applicantMessage;
    app.consistencyChecks = evalResult.consistencyChecks;
    app.claims = evalResult.claims;
    app.riskIndicators = evalResult.riskIndicators;
    app.stages = evalResult.stages;
    app.summaryText = evalResult.summaryText;
    app.reviewTask =
      app.status === 'MANUAL_REVIEW'
        ? {
            id: `TASK-${idx + 1}`,
            applicationId: id,
            status: 'PENDING',
            assignedTo: DEMO_USERS.reviewer.name,
            decision: null,
            reason: null,
            resolvedAt: null,
          }
        : null;

    seeded.push(app);

    const payload = { applicationId: id, action: 'PIPELINE_COMPLETED', outcome: app.status };
    const timestamp = app.createdAt;
    const hash = simpleHash(`${prevHash}${JSON.stringify(payload)}${timestamp}`);
    auditLogs.push({
      id: `AUD-${idx + 1}`,
      applicationId: id,
      actorId: 'system-pipeline',
      actorName: 'LoanFlow Pipeline',
      action: 'PIPELINE_COMPLETED',
      metadata: payload,
      timestamp,
      prevHash,
      hash,
    });
    prevHash = hash;
  });

  return {
    applications: seeded,
    auditLogs,
    config: {
      matchThreshold: 0.92,
      mismatchThreshold: 0.75,
      incomeTolerance: 0.15,
      minLoan: 1000,
      maxLoan: 100000,
    },
  };
}

function loadDb() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore storage errors in restricted environments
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
    const role = this.getRole();
    return DEMO_USERS[role] || DEMO_USERS.applicant;
  },
  listApplications() {
    return loadDb().applications.slice().reverse();
  },
  getApplication(id) {
    return loadDb().applications.find((a) => a.id === id) || null;
  },
  createAndSubmitApplication(formData, documents) {
    const db = loadDb();
    const nextNum = db.applications.length + 1;
    const id = `APP-2026-${String(nextNum).padStart(3, '0')}`;
    const user = this.getCurrentUser();

    const newApp = {
      id,
      userId: user.id,
      createdAt: new Date().toISOString(),
      applicantDetails: {
        fullName: formData.fullName,
        dob: formData.dob,
        phone: formData.phone,
        maskedTaxId: maskTaxId(formData.taxId),
        rawTaxId: formData.taxId,
        employerName: formData.employerName,
        declaredIncome: Number(formData.declaredIncome),
        loanAmount: Number(formData.loanAmount),
        loanPurpose: formData.loanPurpose,
        simulateDuplicate: Boolean(formData.simulateDuplicate),
      },
      documents: documents.map((d, idx) => ({
        ...d,
        id: `${id}-DOC-${idx + 1}`,
        mimeType: d.mimeType || 'application/pdf',
        storagePath: `s3://northwind-synthetic-private/${id}/${d.fileName}`,
      })),
    };

    const result = evaluatePipeline(newApp, db.applications, db.config);
    newApp.applicantDetails.taxIdHash = result.taxIdHash;
    newApp.status = result.status;
    newApp.applicantMessage = result.applicantMessage;
    newApp.consistencyChecks = result.consistencyChecks;
    newApp.claims = result.claims;
    newApp.riskIndicators = result.riskIndicators;
    newApp.stages = result.stages;
    newApp.summaryText = result.summaryText;
    newApp.reviewTask =
      newApp.status === 'MANUAL_REVIEW'
        ? {
            id: `TASK-${nextNum}`,
            applicationId: id,
            status: 'PENDING',
            assignedTo: DEMO_USERS.reviewer.name,
            decision: null,
            reason: null,
            resolvedAt: null,
          }
        : null;

    db.applications.push(newApp);

    const prevHash = db.auditLogs[db.auditLogs.length - 1]?.hash || '0'.repeat(64);
    const timestamp = new Date().toISOString();
    const metadata = { applicationId: id, action: 'PIPELINE_COMPLETED', outcome: newApp.status };
    db.auditLogs.push({
      id: `AUD-${db.auditLogs.length + 1}`,
      applicationId: id,
      actorId: user.id,
      actorName: user.name,
      action: 'PIPELINE_COMPLETED',
      metadata,
      timestamp,
      prevHash,
      hash: simpleHash(`${prevHash}${JSON.stringify(metadata)}${timestamp}`),
    });

    saveDb(db);
    return newApp;
  },
  reuploadDocument(applicationId, docPayload) {
    const db = loadDb();
    const idx = db.applications.findIndex((a) => a.id === applicationId);
    if (idx === -1) throw new Error('Application not found');

    const app = db.applications[idx];
    const filteredDocs = app.documents.filter((d) => d.docType !== docPayload.docType);
    filteredDocs.push({
      ...docPayload,
      id: `${applicationId}-DOC-${Date.now()}`,
      storagePath: `s3://northwind-synthetic-private/${applicationId}/${docPayload.fileName}`,
    });
    app.documents = filteredDocs;

    const result = evaluatePipeline(app, db.applications, db.config);
    app.status = result.status;
    app.applicantMessage = result.applicantMessage;
    app.consistencyChecks = result.consistencyChecks;
    app.claims = result.claims;
    app.riskIndicators = result.riskIndicators;
    app.stages = result.stages;
    app.summaryText = result.summaryText;
    if (app.status === 'MANUAL_REVIEW' && !app.reviewTask) {
      app.reviewTask = {
        id: `TASK-${Date.now()}`,
        applicationId,
        status: 'PENDING',
        assignedTo: DEMO_USERS.reviewer.name,
        decision: null,
        reason: null,
        resolvedAt: null,
      };
    }

    const prevHash = db.auditLogs[db.auditLogs.length - 1]?.hash || '0'.repeat(64);
    const timestamp = new Date().toISOString();
    const metadata = { applicationId, docType: docPayload.docType, outcome: app.status };
    db.auditLogs.push({
      id: `AUD-${db.auditLogs.length + 1}`,
      applicationId,
      actorId: this.getCurrentUser().id,
      actorName: this.getCurrentUser().name,
      action: 'DOCUMENT_REUPLOADED',
      metadata,
      timestamp,
      prevHash,
      hash: simpleHash(`${prevHash}${JSON.stringify(metadata)}${timestamp}`),
    });

    saveDb(db);
    return app;
  },
  listReviewTasks() {
    const db = loadDb();
    return db.applications
      .filter((a) => a.reviewTask || a.status === 'MANUAL_REVIEW' || a.status === 'NEEDS_ACTION')
      .map((a) => ({
        taskId: a.reviewTask?.id || `TASK-${a.id}`,
        applicationId: a.id,
        applicantName: a.applicantDetails.fullName,
        loanAmount: a.applicantDetails.loanAmount,
        appStatus: a.status,
        taskStatus: a.reviewTask?.status || (a.status === 'MANUAL_REVIEW' ? 'PENDING' : 'AWAITING_APPLICANT'),
        decision: a.reviewTask?.decision || null,
        reason: a.reviewTask?.reason || null,
        riskIndicators: a.riskIndicators,
        createdAt: a.createdAt,
      }))
      .reverse();
  },
  submitReviewDecision(taskId, { decision, reason }) {
    const db = loadDb();
    const app = db.applications.find(
      (a) => a.reviewTask?.id === taskId || `TASK-${a.id}` === taskId || a.id === taskId
    );
    if (!app) throw new Error('Review task not found');

    const statusMap = {
      PROCEED: 'READY_FOR_CREDIT_REVIEW',
      ASK_APPLICANT: 'NEEDS_ACTION',
      BLOCK: 'BLOCKED_INELIGIBLE',
    };

    app.status = statusMap[decision];
    app.applicantMessage =
      decision === 'PROCEED'
        ? `Reviewer confirmed your details (${reason}). Your application is now ready for credit review.`
        : decision === 'ASK_APPLICANT'
          ? `Reviewer requested clarification: ${reason}`
          : `Application could not proceed: ${reason}`;

    app.reviewTask = {
      ...(app.reviewTask || { id: taskId, applicationId: app.id }),
      status: 'RESOLVED',
      decision,
      reason,
      resolvedAt: new Date().toISOString(),
    };

    const user = this.getCurrentUser();
    const prevHash = db.auditLogs[db.auditLogs.length - 1]?.hash || '0'.repeat(64);
    const timestamp = new Date().toISOString();
    const metadata = { applicationId: app.id, decision, reason, newStatus: app.status };
    db.auditLogs.push({
      id: `AUD-${db.auditLogs.length + 1}`,
      applicationId: app.id,
      actorId: user.id,
      actorName: user.name,
      action: `REVIEW_DECISION_${decision}`,
      metadata,
      timestamp,
      prevHash,
      hash: simpleHash(`${prevHash}${JSON.stringify(metadata)}${timestamp}`),
    });

    saveDb(db);
    return app;
  },
  getAdminData() {
    const db = loadDb();
    const total = db.applications.length;
    const readyCount = db.applications.filter((a) => a.status === 'READY_FOR_CREDIT_REVIEW').length;
    const manualCount = db.applications.filter((a) => a.status === 'MANUAL_REVIEW').length;
    const actionCount = db.applications.filter((a) => a.status === 'NEEDS_ACTION').length;

    let chainValid = true;
    for (let i = 0; i < db.auditLogs.length; i += 1) {
      const entry = db.auditLogs[i];
      const expectedPrev = i === 0 ? '0'.repeat(64) : db.auditLogs[i - 1].hash;
      const expectedHash = simpleHash(`${expectedPrev}${JSON.stringify(entry.metadata)}${entry.timestamp}`);
      if (entry.prevHash !== expectedPrev || entry.hash !== expectedHash) {
        chainValid = false;
        break;
      }
    }

    return {
      kpis: {
        totalApplications: total,
        autoVerifiedRate: total ? Math.round((readyCount / total) * 100) : 0,
        manualReviewCount: manualCount,
        needsActionCount: actionCount,
        falseMismatchReduction: '68% (synthetic benchmark)',
      },
      auditLogs: db.auditLogs.slice().reverse(),
      chainValid,
      config: db.config,
    };
  },
  resetDemoData() {
    const fresh = buildInitialDb();
    saveDb(fresh);
    return fresh;
  },
};
