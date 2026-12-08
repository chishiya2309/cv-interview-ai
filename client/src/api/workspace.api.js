import { axiosClient } from './axiosClient.js';

export async function listWorkspacesApi() {
  const res = await axiosClient.get('/workspaces');
  return res.data.data;
}

export async function getWorkspaceDetailApi(workspaceId) {
  const res = await axiosClient.get(`/workspaces/${workspaceId}`);
  return res.data.data;
}

export async function createWorkspaceApi(payload) {
  const res = await axiosClient.post('/workspaces', payload);
  return res.data.data;
}

export async function updateWorkspaceApi(workspaceId, payload) {
  const res = await axiosClient.patch(`/workspaces/${workspaceId}`, payload);
  return res.data.data;
}

export async function cloneWorkspaceApi(workspaceId, payload = {}) {
  const res = await axiosClient.post(`/workspaces/${workspaceId}/clone`, payload);
  return res.data.data;
}

export async function deleteWorkspaceApi(workspaceId, force = false) {
  await axiosClient.delete(`/workspaces/${workspaceId}`, {
    params: force ? { force: 'true' } : undefined,
  });
}

export async function listSampleJdsApi(params = {}) {
  const res = await axiosClient.get('/sample-jds', { params });
  return res.data.data.items;
}
