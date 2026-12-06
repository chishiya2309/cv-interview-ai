import bcrypt from 'bcryptjs';
import { User } from '../../models/User.model.js';
import { RefreshToken } from '../../models/RefreshToken.model.js';
import { AppError } from '../../utils/AppError.js';
import { env } from '../../config/env.js';
import {
  ACCESS_TOKEN_EXPIRES_SECONDS,
  generateRefreshToken,
  hashToken,
  signAccessToken,
} from '../../utils/token.js';

const BCRYPT_COST = 10;

async function issueSessionTokens(user, userAgent) {
  const accessToken = signAccessToken(user);
  const rawRefreshToken = generateRefreshToken();
  const tokenHash = hashToken(rawRefreshToken);
  const expiresAt = new Date(
    Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000
  );

  await RefreshToken.create({
    userId: user._id,
    tokenHash,
    userAgent: userAgent || 'unknown',
    expiresAt,
  });

  return {
    accessToken,
    expiresIn: ACCESS_TOKEN_EXPIRES_SECONDS,
    rawRefreshToken,
    user: {
      id: user._id.toString(),
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      status: user.status,
    },
  };
}

export async function registerUser({ fullName, email, password, userAgent }) {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await User.findOne({ email: normalizedEmail }).lean();
  if (existing) {
    throw new AppError(
      409,
      'EMAIL_ALREADY_EXISTS',
      'Địa chỉ email này đã được đăng ký.'
    );
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  const user = await User.create({
    fullName,
    email: normalizedEmail,
    passwordHash,
    role: 'candidate',
    status: 'active',
  });

  return issueSessionTokens(user, userAgent);
}

export async function loginUser({ email, password, userAgent }) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select(
    '+passwordHash'
  );

  if (!user) {
    throw new AppError(
      401,
      'INVALID_CREDENTIALS',
      'Email hoặc mật khẩu không chính xác.'
    );
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError(
      401,
      'INVALID_CREDENTIALS',
      'Email hoặc mật khẩu không chính xác.'
    );
  }

  if (user.status === 'locked') {
    throw new AppError(
      403,
      'ACCOUNT_LOCKED',
      'Tài khoản của bạn đã bị tạm khóa. Vui lòng liên hệ quản trị viên.',
      { lockReason: user.lockReason || null }
    );
  }

  return issueSessionTokens(user, userAgent);
}

export async function rotateRefreshToken({ rawRefreshToken, userAgent }) {
  if (!rawRefreshToken) {
    throw new AppError(
      401,
      'INVALID_REFRESH_TOKEN',
      'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.'
    );
  }

  const tokenHash = hashToken(rawRefreshToken);
  const storedToken = await RefreshToken.findOneAndDelete({ tokenHash });

  if (!storedToken || storedToken.expiresAt < new Date()) {
    throw new AppError(
      401,
      'INVALID_REFRESH_TOKEN',
      'Phiên làm việc không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.'
    );
  }

  const user = await User.findById(storedToken.userId);
  if (!user) {
    throw new AppError(
      401,
      'INVALID_REFRESH_TOKEN',
      'Tài khoản không còn tồn tại.'
    );
  }

  if (user.status === 'locked') {
    await RefreshToken.deleteMany({ userId: user._id });
    throw new AppError(
      403,
      'ACCOUNT_LOCKED',
      'Tài khoản của bạn đã bị tạm khóa. Vui lòng liên hệ quản trị viên.',
      { lockReason: user.lockReason || null }
    );
  }

  return issueSessionTokens(user, userAgent);
}

export async function logoutUser({ rawRefreshToken }) {
  if (!rawRefreshToken) {
    return;
  }
  const tokenHash = hashToken(rawRefreshToken);
  await RefreshToken.deleteOne({ tokenHash });
}
