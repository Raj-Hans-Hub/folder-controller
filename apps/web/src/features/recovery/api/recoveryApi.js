import apiClient from '../../../services/apiClient.js';

export async function listQuarantined(folderId) {
  const res = await apiClient.get(`/recovery/${folderId}`);
  return res.data.data;
}

export async function restoreQuarantined(folderId, quarantinedFileName) {
  const res = await apiClient.post(`/recovery/${folderId}/restore`, {
    quarantinedFileName
  });
  return res.data.data;
}