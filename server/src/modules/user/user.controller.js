import { sendSuccess } from '../../utils/response.js';
import { REFRESH_COOKIE_NAME } from '../../utils/token.js';
import {
  changeCurrentUserPassword,
  deleteCurrentUserAccount,
  getCurrentUserProfile,
  getUserDataSummary,
  purgeCurrentUserPrivacyData,
} from './user.service.js';

export async function getMeController(req, res, next) {
  try {
    const profile = await getCurrentUserProfile(req.user.id);
    return sendSuccess(res, 200, profile);
  } catch (err) {
    return next(err);
  }
}

export async function changePasswordController(req, res, next) {
  try {
    const result = await changeCurrentUserPassword({
      userId: req.user.id,
      ...req.body,
    });
    return sendSuccess(res, 200, result);
  } catch (err) {
    return next(err);
  }
}

export async function getDataSummaryController(req, res, next) {
  try {
    const summary = await getUserDataSummary(req.user.id);
    return sendSuccess(res, 200, summary);
  } catch (err) {
    return next(err);
  }
}

export async function purgePrivacyDataController(req, res, next) {
  try {
    const force = req.query.force === 'true';
    const result = await purgeCurrentUserPrivacyData({
      userId: req.user.id,
      password: req.body.password,
      force,
    });
    return sendSuccess(res, 200, result);
  } catch (err) {
    return next(err);
  }
}

export async function deleteAccountController(req, res, next) {
  try {
    const force = req.query.force === 'true';
    await deleteCurrentUserAccount({
      userId: req.user.id,
      password: req.body.password,
      force,
    });
    res.clearCookie(REFRESH_COOKIE_NAME, {
      path: '/api/v1/auth',
      httpOnly: true,
    });
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}
