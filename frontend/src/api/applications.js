import { apiRequest, isMockMode } from './client';
import { mockStore } from './mocks/mockStore';

export async function listApplications() {
  if (isMockMode()) {
    return mockStore.listApplications();
  }
  return apiRequest('/api/v1/applications');
}

export async function getApplication(applicationId) {
  if (isMockMode()) {
    const app = mockStore.getApplication(applicationId);
    if (!app) throw new Error(`Application ${applicationId} not found`);
    return app;
  }
  return apiRequest(`/api/v1/applications/${applicationId}`);
}

export async function createAndSubmitApplication({ form, documents }) {
  if (isMockMode()) {
    return mockStore.createAndSubmitApplication(form, documents);
  }

  // 1. POST /api/v1/applications with ApplicationFormData
  const created = await apiRequest('/api/v1/applications', {
    method: 'POST',
    body: JSON.stringify({
      full_name: form.full_name,
      date_of_birth: form.date_of_birth,
      email: form.email,
      phone: form.phone,
      address: form.address,
      tax_id: form.tax_id,
      employer_name: form.employer_name,
      declared_annual_income: Number(form.declared_annual_income),
      loan_amount_requested: Number(form.loan_amount_requested),
      loan_purpose: form.loan_purpose,
    }),
  });

  const applicationId = created.application_id;

  // 2. Upload each attached document to POST /api/v1/applications/{id}/documents
  for (const doc of documents) {
    if (doc.file) {
      const fd = new FormData();
      fd.append('doc_type', doc.doc_type);
      fd.append('file', doc.file);
      await apiRequest(`/api/v1/applications/${applicationId}/documents`, {
        method: 'POST',
        body: fd,
      });
    }
  }

  // Return created status object
  return getApplication(applicationId);
}

export async function reuploadApplicationDocument({ applicationId, docPayload }) {
  if (isMockMode()) {
    return mockStore.reuploadDocument(applicationId, docPayload);
  }
  const fd = new FormData();
  fd.append('doc_type', docPayload.doc_type);
  if (docPayload.file) fd.append('file', docPayload.file);
  await apiRequest(`/api/v1/applications/${applicationId}/documents`, {
    method: 'POST',
    body: fd,
  });
  return getApplication(applicationId);
}
