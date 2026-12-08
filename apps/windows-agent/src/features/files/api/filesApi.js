import apiClient from '../../../services/apiClient.js';

export async function listFiles({ folderId, search, type, limit = 100, skip = 0 }) {
  const res = await apiClient.get('/files', {
    params: { folderId, search, type, limit, skip }
  });
  return res.data.data;
}