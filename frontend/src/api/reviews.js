import { apiRequest, USE_MOCKS } from './client';
import { mockStore } from './mocks/mockStore';

export async function listReviewTasks() {
  if (USE_MOCKS) {
    return mockStore.listReviewTasks();
  }
  return apiRequest('/api/review-tasks');
}

export async function getReviewCase(taskId) {
  if (USE_MOCKS) {
    const tasks = mockStore.listReviewTasks();
    const match = tasks.find((t) => t.taskId === taskId || t.applicationId === taskId);
    const appId = match ? match.applicationId : taskId;
    const app = mockStore.getApplication(appId);
    if (!app) throw new Error('Review case not found');
    return app;
  }
  return apiRequest(`/api/applications/${taskId}/report`);
}

export async function submitReviewDecision({ taskId, decision, reason }) {
  if (USE_MOCKS) {
    return mockStore.submitReviewDecision(taskId, { decision, reason });
  }
  return apiRequest(`/api/review-tasks/${taskId}/decision`, {
    method: 'POST',
    body: JSON.stringify({ decision, reason }),
  });
}
