import { axiosClient } from './axiosClient.js';

export async function getAdminObservabilityApi(range = '7d') {
  const res = await axiosClient.get('/admin/observability', { params: { range } });
  return res.data.data;
}

export async function getAdminUsersApi(params = {}) {
  const res = await axiosClient.get('/admin/users', { params });
  return res.data.data;
}

export async function updateAdminUserStatusApi(userId, payload) {
  const res = await axiosClient.patch(`/admin/users/${userId}/status`, payload);
  return res.data.data;
}

export async function updateAdminUserQuotaApi(userId, payload) {
  const res = await axiosClient.patch(`/admin/users/${userId}/quota`, payload);
  return res.data.data;
}

export async function getAdminConfigApi() {
  const res = await axiosClient.get('/admin/config');
  return res.data.data;
}

export async function updateAdminQuotasApi(quotas) {
  const res = await axiosClient.put('/admin/config/quotas', quotas);
  return res.data.data;
}

export async function updateAdminRubricsApi(rubrics) {
  const res = await axiosClient.put('/admin/config/rubrics', { rubrics });
  return res.data.data;
}

export async function getAdminSampleJdsApi() {
  const res = await axiosClient.get('/admin/sample-jds');
  return res.data.data.items;
}

export async function createAdminSampleJdApi(payload) {
  const res = await axiosClient.post('/admin/sample-jds', payload);
  return res.data.data;
}

export async function updateAdminSampleJdApi(id, payload) {
  const res = await axiosClient.patch(`/admin/sample-jds/${id}`, payload);
  return res.data.data;
}

export async function deleteAdminSampleJdApi(id) {
  await axiosClient.delete(`/admin/sample-jds/${id}`);
}
