import apiClient from '../../../services/apiClient.js';

export async function listFiles({ folderId, parentPath = '', search, type, limit = 100, skip = 0 }) {
  const res = await apiClient.get('/files', {
    params: { folderId, parentPath, search, type, limit, skip }
  });
  return res.data.data;
}

export async function renameFile(fileId, newName) {
  const res = await apiClient.post(`/files/${fileId}/rename`, { newName });
  return res.data.data;
}

export async function deleteFile(fileId) {
  const res = await apiClient.delete(`/files/${fileId}`);
  return res.data.data;
}

export async function createFileItem({ folderId, parentRelativePath, name, type, content }) {
  const res = await apiClient.post('/files/create', {
    folderId,
    parentRelativePath,
    name,
    type,
    content
  });
  return res.data.data;
}

export async function copyFile(fileId, { destFolderId, destRelativePath, newName }) {
  const payload = { destFolderId, destRelativePath: destRelativePath || '' };
  if (newName) payload.newName = newName;
  const res = await apiClient.post(`/files/${fileId}/copy`, payload);
  return res.data.data;
}

export async function moveFile(fileId, { destFolderId, destRelativePath, newName }) {
  const payload = { destFolderId, destRelativePath: destRelativePath || '' };
  if (newName) payload.newName = newName;
  const res = await apiClient.post(`/files/${fileId}/move`, payload);
  return res.data.data;
}

export async function readFileContent(fileId) {
  const res = await apiClient.get(`/files/${fileId}/content`);
  return res.data.data;
}

export async function writeFileContent(fileId, content) {
  const res = await apiClient.post(`/files/${fileId}/content`, { content });
  return res.data.data;
}

export async function uploadFile({
  folderId,
  parentRelativePath,
  fileName,
  base64Content,
  overwrite = false
}) {
  const res = await apiClient.post('/files/upload', {
    folderId,
    parentRelativePath: parentRelativePath || '',
    fileName,
    base64Content,
    overwrite
  });
  return res.data.data;
}

export async function downloadFile(fileId) {
  const res = await apiClient.get(`/files/${fileId}/download`, {
    responseType: 'blob'
  });
  return res;
}

export async function streamFile(fileId, { offset = 0, length = null } = {}) {
  const params = { offset };
  if (length !== null) params.length = length;
  const res = await apiClient.get(`/files/${fileId}/stream`, {
    params,
    responseType: 'blob'
  });
  return res;
}

export async function lockFile(fileId) {
  const res = await apiClient.post(`/files/${fileId}/lock`);
  return res.data.data;
}

export async function unlockFile(fileId) {
  const res = await apiClient.post(`/files/${fileId}/unlock`);
  return res.data.data;
}

export async function hideFile(fileId) {
  const res = await apiClient.post(`/files/${fileId}/hide`);
  return res.data.data;
}

export async function unhideFile(fileId) {
  const res = await apiClient.post(`/files/${fileId}/unhide`);
  return res.data.data;
}

