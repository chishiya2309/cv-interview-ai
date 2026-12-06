import { sendSuccess } from '../../utils/response.js';
import {
  getRefreshCookieOptions,
  REFRESH_COOKIE_NAME,
} from '../../utils/token.js';
import {
  loginUser,
  logoutUser,
  registerUser,
  rotateRefreshToken,
} from './auth.service.js';

export async function registerController(req, res, next) {
  try {
    const result = await registerUser({
      ...req.body,
      userAgent: req.get('user-agent'),
    });

    res.cookie(
      REFRESH_COOKIE_NAME,
      result.rawRefreshToken,
      getRefreshCookieOptions()
    );

    return sendSuccess(res, 201, {
      accessToken: result.accessToken,
      expiresIn: result.expiresIn,
      user: result.user,
    });
  } catch (err) {
    return next(err);
  }
}

export async function loginController(req, res, next) {
  try {
    const result = await loginUser({
      ...req.body,
      userAgent: req.get('user-agent'),
    });

    res.cookie(
      REFRESH_COOKIE_NAME,
      result.rawRefreshToken,
      getRefreshCookieOptions()
    );

    return sendSuccess(res, 200, {
      accessToken: result.accessToken,
      expiresIn: result.expiresIn,
      user: result.user,
    });
  } catch (err) {
    return next(err);
  }
}

export async function refreshController(req, res, next) {
  try {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
    const result = await rotateRefreshToken({
      rawRefreshToken,
      userAgent: req.get('user-agent'),
    });

    res.cookie(
      REFRESH_COOKIE_NAME,
      result.rawRefreshToken,
      getRefreshCookieOptions()
    );

    return sendSuccess(res, 200, {
      accessToken: result.accessToken,
      expiresIn: result.expiresIn,
      user: result.user,
    });
  } catch (err) {
    return next(err);
  }
}

export async function logoutController(req, res, next) {
  try {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
    await logoutUser({ rawRefreshToken });

    res.clearCookie(REFRESH_COOKIE_NAME, {
      path: '/api/v1/auth',
      httpOnly: true,
    });

    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}
