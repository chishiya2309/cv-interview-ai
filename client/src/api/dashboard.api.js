import { axiosClient } from './axiosClient.js';

export async function getCandidateDashboardApi({
  workspaceId = '',
  includePartial = false,
} = {}) {
  const params = {};
  if (workspaceId) params.workspaceId = workspaceId;
  if (includePartial) params.includePartial = 'true';

  const res = await axiosClient.get('/dashboard/overview', { params });
  return res.data.data;
}
