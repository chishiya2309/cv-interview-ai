import { pastedCvRequestSchema } from '@cv-ai/shared/schemas/cv.schema.js';
import { AppError } from '../../utils/AppError.js';
import { sendSuccess } from '../../utils/response.js';
import {
  analyzeCvDraft,
  compareWorkspaceCvs,
  deleteCvVersion,
  getCvDetail,
  parseAndCreateCvDraft,
  updateCvDraft,
} from './cv.service.js';

export async function parseCvController(req, res, next) {
  try {
    const { workspaceId } = req.params;
    const file = req.file || null;

    let pastedText = null;
    if (!file) {
      const parsed = pastedCvRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        const fields = parsed.error.issues.map((i) => ({
          field: i.path.join('.') || 'pastedText',
          message: i.message,
        }));
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          fields[0]?.message || 'Vui lòng tải lên tệp PDF hoặc dán nội dung CV (300–20.000 ký tự).',
          { fields }
        );
      }
      pastedText = parsed.data.pastedText;
    }

    const result = await parseAndCreateCvDraft({
      userId: req.user.id,
      workspaceId,
      file,
      pastedText,
    });

    return sendSuccess(res, 201, result);
  } catch (err) {
    return next(err);
  }
}

export async function getCvDetailController(req, res, next) {
  try {
    const data = await getCvDetail({
      userId: req.user.id,
      cvId: req.params.cvId,
    });
    return sendSuccess(res, 200, data);
  } catch (err) {
    return next(err);
  }
}

export async function updateCvDraftController(req, res, next) {
  try {
    const data = await updateCvDraft({
      userId: req.user.id,
      cvId: req.params.cvId,
      parsedData: req.body.parsedData,
    });
    return sendSuccess(res, 200, data);
  } catch (err) {
    return next(err);
  }
}

export async function analyzeCvController(req, res, next) {
  try {
    const data = await analyzeCvDraft({
      userId: req.user.id,
      cvId: req.params.cvId,
      parsedDataOverride: req.body?.parsedData || null,
    });
    return sendSuccess(res, 200, data);
  } catch (err) {
    return next(err);
  }
}

export async function compareCvsController(req, res, next) {
  try {
    const data = await compareWorkspaceCvs({
      userId: req.user.id,
      workspaceId: req.params.workspaceId,
      baseId: req.query.baseId,
      targetId: req.query.targetId,
    });
    return sendSuccess(res, 200, data);
  } catch (err) {
    return next(err);
  }
}

export async function deleteCvController(req, res, next) {
  try {
    const force = req.query.force === 'true';
    await deleteCvVersion({
      userId: req.user.id,
      cvId: req.params.cvId,
      force,
    });
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}
