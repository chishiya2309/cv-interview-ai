import { axiosClient } from './axiosClient.js';

export async function parseCvPdfApi(workspaceId, file) {
  const formData = new FormData();
  formData.append('file', file);
  const res = await axiosClient.post(`/workspaces/${workspaceId}/cvs/parse`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120_000,
  });
  return res.data.data;
}

export async function parseCvTextApi(workspaceId, pastedText) {
  const res = await axiosClient.post(
    `/workspaces/${workspaceId}/cvs/parse`,
    { pastedText },
    { timeout: 120_000 }
  );
  return res.data.data;
}

export async function getCvDetailApi(cvId) {
  const res = await axiosClient.get(`/cvs/${cvId}`);
  return res.data.data;
}

export async function updateCvDraftApi(cvId, parsedData) {
  const res = await axiosClient.patch(`/cvs/${cvId}/draft`, { parsedData });
  return res.data.data;
}

export async function analyzeCvApi(cvId, parsedData = undefined) {
  const res = await axiosClient.post(
    `/cvs/${cvId}/analyze`,
    parsedData ? { parsedData } : {},
    { timeout: 120_000 }
  );
  return res.data.data;
}

export async function compareWorkspaceCvsApi(workspaceId, baseId, targetId) {
  const res = await axiosClient.get(`/workspaces/${workspaceId}/cvs/compare`, {
    params: { baseId, targetId },
  });
  return res.data.data;
}

export async function deleteCvApi(cvId, force = false) {
  await axiosClient.delete(`/cvs/${cvId}`, {
    params: force ? { force: 'true' } : undefined,
  });
}
