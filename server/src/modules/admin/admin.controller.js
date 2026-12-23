import {
  adminUsersQuerySchema,
  createSampleJdSchema,
  observabilityQuerySchema,
  updateGlobalQuotasSchema,
  updateRubricsSchema,
  updateSampleJdSchema,
  updateUserQuotaSchema,
  updateUserStatusSchema,
} from '@cv-ai/shared/schemas/admin.schema.js';
import { AppError } from '../../utils/AppError.js';
import { sendSuccess } from '../../utils/response.js';
import * as adminService from './admin.service.js';

export function healthController(req, res) {
  return sendSuccess(res, 200, {
    status: 'ok',
    adminId: req.user.id,
    zeroPiiEnforced: true,
  });
}

export async function observabilityController(req, res, next) {
  try {
    const { range } = observabilityQuerySchema.parse(req.query);
    const data = await adminService.getObservabilityStats(range);
    return sendSuccess(res, 200, data);
  } catch (err) {
    return next(err);
  }
}

export async function listUsersController(req, res, next) {
  try {
    const query = adminUsersQuerySchema.parse(req.query);
    const data = await adminService.listUsersWithTodayQuota(query);
    return sendSuccess(res, 200, data);
  } catch (err) {
    return next(err);
  }
}

export async function updateUserStatusController(req, res, next) {
  try {
    const body = updateUserStatusSchema.parse(req.body);
    const data = await adminService.updateUserStatus({
      adminId: req.user.id,
      userId: req.params.userId,
      status: body.status,
      lockReason: body.lockReason,
    });
    return sendSuccess(res, 200, data);
  } catch (err) {
    return next(err);
  }
}

export async function updateUserQuotaController(req, res, next) {
  try {
    const quotaPatch = updateUserQuotaSchema.parse(req.body);
    const data = await adminService.updateUserQuota({
      userId: req.params.userId,
      quotaPatch,
    });
    return sendSuccess(res, 200, data);
  } catch (err) {
    return next(err);
  }
}

export async function getConfigController(_req, res, next) {
  try {
    const data = await adminService.getGlobalConfig();
    return sendSuccess(res, 200, data);
  } catch (err) {
    return next(err);
  }
}

export async function updateGlobalQuotasController(req, res, next) {
  try {
    const quotas = updateGlobalQuotasSchema.parse(req.body);
    const data = await adminService.updateGlobalQuotas({
      adminId: req.user.id,
      quotas,
    });
    return sendSuccess(res, 200, data);
  } catch (err) {
    return next(err);
  }
}

export async function updateGlobalRubricsController(req, res, next) {
  try {
    const parsed = updateRubricsSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(
        400,
        'INVALID_RUBRIC_WEIGHTS',
        parsed.error.issues[0]?.message ||
          'Tổng trọng số Rubric của mỗi cấp độ phải bằng đúng 100%.'
      );
    }
    const data = await adminService.updateGlobalRubrics({
      adminId: req.user.id,
      rubrics: parsed.data.rubrics,
    });
    return sendSuccess(res, 200, data);
  } catch (err) {
    return next(err);
  }
}

export async function listSampleJdsController(_req, res, next) {
  try {
    const items = await adminService.listAllSampleJds();
    return sendSuccess(res, 200, { items });
  } catch (err) {
    return next(err);
  }
}

export async function createSampleJdController(req, res, next) {
  try {
    const payload = createSampleJdSchema.parse(req.body);
    const created = await adminService.createSampleJd({
      adminId: req.user.id,
      payload,
    });
    return sendSuccess(res, 201, created);
  } catch (err) {
    return next(err);
  }
}

export async function updateSampleJdController(req, res, next) {
  try {
    const payload = updateSampleJdSchema.parse(req.body);
    const updated = await adminService.updateSampleJd({
      sampleJdId: req.params.sampleJdId,
      payload,
    });
    return sendSuccess(res, 200, updated);
  } catch (err) {
    return next(err);
  }
}

export async function deleteSampleJdController(req, res, next) {
  try {
    await adminService.deleteSampleJd(req.params.sampleJdId);
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}
