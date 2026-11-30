import { apiRequest, isMockMode } from './client';
import { mockStore } from './mocks/mockStore';

export async function fetchCurrentUser() {
  if (isMockMode()) {
    return mockStore.getCurrentUser();
  }
  return apiRequest('/api/v1/auth/me');
}

export async function loginWithGoogle(idToken) {
  if (isMockMode()) {
    return { user: mockStore.getCurrentUser(), message: 'Logged in (Demo Sandbox).' };
  }
  return apiRequest('/api/v1/auth/google', {
    method: 'POST',
    body: JSON.stringify({ id_token: idToken }),
  });
}

export async function logoutUser() {
  if (isMockMode()) {
    return { message: 'Logged out (Demo Sandbox).' };
  }
  return apiRequest('/api/v1/auth/logout', { method: 'POST' });
}

export async function switchDemoRole(role) {
  return mockStore.setRole(role);
}
