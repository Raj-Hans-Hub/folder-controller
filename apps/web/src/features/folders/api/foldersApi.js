import apiClient from '../../../services/apiClient.js';

export async function addFolder({ deviceId, path, label }) {
  const res = await apiClient.post('/folders', { deviceId, path, label });
  return res.data.data.folder;
}

export async function listFolders({ deviceId } = {}) {
  const res = await apiClient.get('/folders', { params: { deviceId } });
  return res.data.data.folders;
}

export async function getFolder(folderId) {
  const res = await apiClient.get(`/folders/${folderId}`);
  return res.data.data.folder;
}

export async function removeFolder(folderId) {
  const res = await apiClient.delete(`/folders/${folderId}`);
  return res.data.data.folder;
}