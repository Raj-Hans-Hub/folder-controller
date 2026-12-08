import apiClient from '../../../services/apiClient.js';

export async function createShare({ fileId, expiresInHours, password, permissions }) {
  const res = await apiClient.post(`/files/${fileId}/share`, {
    expiresInHours: expiresInHours ?? null,
    password: password || null,
    permissions
  });
  return res.data.data;
}

export async function listShares() {
  const res = await apiClient.get('/shares');
  return res.data.data.shares;
}

export async function revokeShare(shareId) {
  const res = await apiClient.delete(`/shares/${shareId}`);
  return res.data.data;
}

export async function getPublicShare(token, password) {
  const res = await apiClient.get(`/s/${token}`, {
    params: password ? { password } : {}
  });
  return res.data.data;
}

export async function downloadPublicShare(token, password) {
  const res = await apiClient.post(
    `/s/${token}/download`,
    password ? { password } : {},
    { responseType: 'blob', timeout: 120000 }
  );
  return res;
}

export async function getPublicShareContent(token, password) {
  const res = await apiClient.get(`/s/${token}/content`, {
    params: password ? { password } : {}
  });
  return res.data.data;
}
export async function streamPublicShare(token, password) {
  const res = await apiClient.get(`/s/${token}/stream`, {
    params: password ? { password } : {},
    responseType: 'blob',
    timeout: 120000
  });
  return res;
}