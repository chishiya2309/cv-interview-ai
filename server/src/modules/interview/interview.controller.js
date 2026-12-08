import {
  endInterviewSchema,
  startInterviewSchema,
  submitTurnSchema,
  uuidV4Schema,
} from '@cv-ai/shared/schemas/interview.schema.js';
import { AppError } from '../../utils/AppError.js';
import { sendSuccess } from '../../utils/response.js';
import * as interviewService from './interview.service.js';

export async function getActiveInterviewController(req, res, next) {
  try {
    const data = await interviewService.getActiveInterview(req.user.id);
    return sendSuccess(res, 200, data);
  } catch (err) {
    return next(err);
  }
}

export async function startInterviewController(req, res, next) {
  try {
    const { cvVersionId } = startInterviewSchema.parse(req.body);
    const data = await interviewService.startInterview({
      userId: req.user.id,
      cvVersionId,
    });
    return sendSuccess(res, 201, data);
  } catch (err) {
    return next(err);
  }
}

export async function getInterviewSessionController(req, res, next) {
  try {
    const session = await interviewService.getInterviewSession({
      userId: req.user.id,
      sessionId: req.params.sessionId,
    });
    return sendSuccess(res, 200, { session });
  } catch (err) {
    return next(err);
  }
}

export async function submitInterviewTurnController(req, res, next) {
  try {
    const rawKey = req.headers['idempotency-key'];
    const keyResult = uuidV4Schema.safeParse(rawKey);
    if (!keyResult.success) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Header Idempotency-Key (UUID v4) là bắt buộc cho mỗi lượt gửi câu trả lời.'
      );
    }

    const body = submitTurnSchema.parse(req.body);
    const data = await interviewService.submitInterviewTurn({
      userId: req.user.id,
      sessionId: req.params.sessionId,
      idempotencyKey: keyResult.data,
      expectedTurnIndex: body.expectedTurnIndex,
      action: body.action,
      answerText: body.answerText,
      inputMode: body.inputMode,
    });
    return sendSuccess(res, 200, data);
  } catch (err) {
    return next(err);
  }
}

export async function endInterviewController(req, res, next) {
  try {
    endInterviewSchema.parse(req.body || {});
    const data = await interviewService.endInterview({
      userId: req.user.id,
      sessionId: req.params.sessionId,
    });
    return sendSuccess(res, 200, data);
  } catch (err) {
    return next(err);
  }
}

export async function getInterviewScorecardController(req, res, next) {
  try {
    const data = await interviewService.getInterviewScorecard({
      userId: req.user.id,
      sessionId: req.params.sessionId,
    });
    return sendSuccess(res, 200, data);
  } catch (err) {
    return next(err);
  }
}

export async function listWorkspaceInterviewsController(req, res, next) {
  try {
    const items = await interviewService.listWorkspaceInterviews({
      userId: req.user.id,
      workspaceId: req.params.workspaceId,
    });
    return sendSuccess(res, 200, { items });
  } catch (err) {
    return next(err);
  }
}
