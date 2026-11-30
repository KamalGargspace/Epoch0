import { apiRequest, USE_MOCKS } from './client';
import { mockStore } from './mocks/mockStore';

export async function listApplications() {
  if (USE_MOCKS) {
    return mockStore.listApplications();
  }
  return apiRequest('/api/applications');
}

export async function getApplication(id) {
  if (USE_MOCKS) {
    const app = mockStore.getApplication(id);
    if (!app) throw new Error(`Application ${id} not found`);
    return app;
  }
  return apiRequest(`/api/applications/${id}`);
}

export async function createAndSubmitApplication({ form, documents }) {
  if (USE_MOCKS) {
    return mockStore.createAndSubmitApplication(form, documents);
  }
  const created = await apiRequest('/api/applications', {
    method: 'POST',
    body: JSON.stringify(form),
  });

  for (const doc of documents) {
    if (doc.file) {
      const fd = new FormData();
      fd.append('docType', doc.docType);
      fd.append('file', doc.file);
      await apiRequest(`/api/applications/${created.id}/documents`, {
        method: 'POST',
        body: fd,
      });
    }
  }

  return apiRequest(`/api/applications/${created.id}/submit`, {
    method: 'POST',
  });
}

export async function reuploadApplicationDocument({ applicationId, docPayload }) {
  if (USE_MOCKS) {
    return mockStore.reuploadDocument(applicationId, docPayload);
  }
  const fd = new FormData();
  fd.append('docType', docPayload.docType);
  if (docPayload.file) fd.append('file', docPayload.file);
  await apiRequest(`/api/applications/${applicationId}/documents`, {
    method: 'POST',
    body: fd,
  });
  return apiRequest(`/api/applications/${applicationId}/submit`, {
    method: 'POST',
  });
}
