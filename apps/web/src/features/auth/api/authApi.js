import apiClient, { setAccessToken } from '../../../services/apiClient.js';

export async function signup(payload) {
  const response = await apiClient.post('/auth/signup', payload);
  return response.data.data;
}

export async function verifySignup(payload) {
  const response = await apiClient.post('/auth/signup/verify', payload);
  return response.data.data;
}

export async function resendSignupOTP(verificationToken) {
  const response = await apiClient.post('/auth/signup/resend', { verificationToken });
  return response.data.data;
}

export async function login(payload) {
  const response = await apiClient.post('/auth/login', payload);
  const data = response.data.data;
  if (data?.accessToken) setAccessToken(data.accessToken);
  return data;
}

export async function refresh() {
  const response = await apiClient.post('/auth/refresh');
  const data = response.data.data;
  if (data?.accessToken) setAccessToken(data.accessToken);
  return data;
}

export async function logout() {
  const response = await apiClient.post('/auth/logout');
  setAccessToken(null);
  return response.data.data;
}

export async function getMe() {
  const response = await apiClient.get('/users/me');
  return response.data.data;
}

export async function listSessions() {
  const response = await apiClient.get('/auth/sessions');
  return response.data.data;
}

export async function revokeSession(sessionId) {
  const response = await apiClient.delete(`/auth/sessions/${sessionId}`);
  return response.data.data;
}

export async function changePassword(currentPassword, newPassword) {
  const res = await apiClient.post('/auth/password/change', {
    currentPassword,
    newPassword
  });
  return res.data.data;
}

export async function forgotPassword(email) {
  const res = await apiClient.post('/auth/password/forgot', { email });
  return res.data.data;
}

export async function resetPassword({ email, otp, newPassword }) {
  const res = await apiClient.post('/auth/password/reset', {
    email,
    otp,
    newPassword
  });
  return res.data.data;
}