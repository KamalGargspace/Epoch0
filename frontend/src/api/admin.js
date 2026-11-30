import { apiRequest, isMockMode } from './client';
import { mockStore } from './mocks/mockStore';

export async function fetchAdminDashboard() {
  if (isMockMode()) {
    return mockStore.getAdminData();
  }

  const [dashboard, auditLogs] = await Promise.all([
    apiRequest('/api/v1/admin/dashboard'),
    apiRequest('/api/v1/admin/audit?limit=100'),
  ]);

  return {
    ...dashboard,
    auditLogs: Array.isArray(auditLogs) ? auditLogs : [],
  };
}

export async function resetDemoSandbox() {
  if (isMockMode()) {
    return mockStore.resetDemoData();
  }
  return null;
}
