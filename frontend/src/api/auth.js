import { apiRequest, USE_MOCKS } from './client';
import { mockStore } from './mocks/mockStore';

export async function fetchCurrentUser() {
  if (USE_MOCKS) {
    return mockStore.getCurrentUser();
  }
  return apiRequest('/api/auth/me');
}

export async function switchDemoRole(role) {
  if (USE_MOCKS) {
    return mockStore.setRole(role);
  }
  return apiRequest('/api/auth/demo-role', {
    method: 'POST',
    body: JSON.stringify({ role }),
  });
}

export async function loginWithGoogle(credential) {
  if (USE_MOCKS) {
    return mockStore.getCurrentUser();
  }
  return apiRequest('/api/auth/google', {
    method: 'POST',
    body: JSON.stringify({ credential }),
  });
}
