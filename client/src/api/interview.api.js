import { axiosClient } from './axiosClient.js';

export function generateUuidV4() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export async function getActiveInterviewApi() {
  const res = await axiosClient.get('/interviews/active');
  return res.data.data;
}

export async function startInterviewApi(cvVersionId) {
  const res = await axiosClient.post(
    '/interviews',
    { cvVersionId },
    { timeout: 105_000 }
  );
  return res.data.data;
}

export async function getInterviewSessionApi(sessionId) {
  const res = await axiosClient.get(`/interviews/${sessionId}`);
  return res.data.data.session;
}

export async function submitInterviewTurnApi(
  sessionId,
  payload,
  idempotencyKey
) {
  const res = await axiosClient.post(`/interviews/${sessionId}/turns`, payload, {
    headers: { 'Idempotency-Key': idempotencyKey },
    timeout: 90_000,
  });
  return res.data.data;
}

export async function endInterviewApi(sessionId, reason = 'USER_EARLY_EXIT') {
  const res = await axiosClient.post(
    `/interviews/${sessionId}/end`,
    { reason },
    { timeout: 90_000 }
  );
  return res.data.data;
}

export async function getInterviewScorecardApi(sessionId) {
  const res = await axiosClient.get(`/interviews/${sessionId}/scorecard`);
  return res.data.data;
}

export async function listWorkspaceInterviewsApi(workspaceId) {
  const res = await axiosClient.get(`/workspaces/${workspaceId}/interviews`);
  return res.data.data.items;
}
