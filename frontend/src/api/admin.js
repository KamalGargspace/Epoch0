import { apiRequest, USE_MOCKS } from './client';
import { mockStore } from './mocks/mockStore';

export async function fetchAdminDashboard() {
  if (USE_MOCKS) {
    return mockStore.getAdminData();
  }
  const [dashboard, audit] = await Promise.all([
    apiRequest('/api/dashboard'),
    apiRequest('/api/audit'),
  ]);
  return { ...dashboard, ...audit };
}

export async function resetDemoSandbox() {
  if (USE_MOCKS) {
    return mockStore.resetDemoData();
  }
  return null;
}
