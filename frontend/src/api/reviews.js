import { API_BASE_URL, apiRequest, isMockMode } from './client';
import { mockStore } from './mocks/mockStore';

export async function listReviewApplications(statusFilter = '') {
  if (isMockMode()) {
    const apps = mockStore.listApplications();
    if (!statusFilter || statusFilter === 'ALL') return apps;
    return apps.filter((a) => a.status === statusFilter || a.outcome === statusFilter);
  }
  const query = statusFilter && statusFilter !== 'ALL' ? `?status=${encodeURIComponent(statusFilter)}&limit=50` : '?limit=50';
  return apiRequest(`/api/v1/admin/applications${query}`);
}

export async function getReviewApplicationDetail(applicationId) {
  if (isMockMode()) {
    const app = mockStore.getApplication(applicationId);
    if (!app) throw new Error('Application not found');
    return app;
  }
  return apiRequest(`/api/v1/admin/applications/${applicationId}`);
}

/**
 * Connects to GET /api/v1/admin/applications/{id}/verify via Server-Sent Events (SSE)
 * to stream the 13-stage agentic pipeline in real time.
 */
export function startSseVerification(applicationId, { onEvent, onDone, onError }) {
  if (isMockMode()) {
    const app = mockStore.getApplication(applicationId);
    const stages = app?.report?.pipeline_stages || [];
    let i = 0;
    const timer = window.setInterval(() => {
      if (i < stages.length) {
        onEvent({ event: 'stage_complete', stage: stages[i].stage, stage_name: stages[i].name, data: stages[i] });
        i += 1;
      } else {
        window.clearInterval(timer);
        onDone?.();
      }
    }, 120);
    return () => window.clearInterval(timer);
  }

  const es = new EventSource(`${API_BASE_URL}/api/v1/admin/applications/${applicationId}/verify`, {
    withCredentials: true,
  });

  es.onmessage = (event) => {
    try {
      const parsed = JSON.parse(event.data);
      onEvent?.(parsed);
      if (parsed.event === 'stream_end') {
        es.close();
        onDone?.();
      }
    } catch (err) {
      onError?.(err);
    }
  };

  es.onerror = (err) => {
    es.close();
    onError?.(err);
  };

  return () => es.close();
}

export async function submitReviewDecision({ applicationId, applicantEmail, decision, reason, email_to_send }) {
  if (isMockMode()) {
    return mockStore.submitReviewDecision(applicationId, { decision, reason, email_to_send });
  }

  if (decision === 'approve') {
    return apiRequest(`/api/v1/admin/applications/${applicationId}/approve`, {
      method: 'POST',
      body: JSON.stringify({ decision: 'approve', reason, email_to_send }),
    });
  }

  if (decision === 'reject') {
    return apiRequest(`/api/v1/admin/applications/${applicationId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ decision: 'reject', reason, email_to_send }),
    });
  }

  // "needs_action": record clarification email via /email endpoint
  return apiRequest(`/api/v1/admin/applications/${applicationId}/email`, {
    method: 'POST',
    body: JSON.stringify({
      to_email: applicantEmail,
      subject: `Northwind Bank · Action Needed on Application ${applicationId}`,
      body: email_to_send || reason,
    }),
  });
}
