import { dashboardOverviewQuerySchema } from '@cv-ai/shared/schemas/dashboard.schema.js';
import { sendSuccess } from '../../utils/response.js';
import { getCandidateDashboardOverview } from './dashboard.service.js';

export async function getDashboardOverviewController(req, res, next) {
  try {
    const query = dashboardOverviewQuerySchema.parse(req.query);
    const data = await getCandidateDashboardOverview({
      userId: req.user.id,
      workspaceId: query.workspaceId,
      includePartial: query.includePartial,
    });
    return sendSuccess(res, 200, data);
  } catch (err) {
    return next(err);
  }
}
