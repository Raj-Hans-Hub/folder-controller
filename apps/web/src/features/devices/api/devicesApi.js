import apiClient from '../../../services/apiClient.js';

export async function createRegistrationToken() {
  const response = await apiClient.post('/devices/register-token');
  return response.data.data;
}

export async function listDevices() {
  const response = await apiClient.get('/devices');
  return response.data.data;
}

export async function getDevice(deviceId) {
  const response = await apiClient.get(`/devices/${deviceId}`);
  return response.data.data;
}

export async function renameDevice(deviceId, deviceName) {
  const response = await apiClient.patch(`/devices/${deviceId}`, { deviceName });
  return response.data.data;
}

export async function deleteDevice(deviceId) {
  const response = await apiClient.delete(`/devices/${deviceId}`);
  return response.data.data;
}