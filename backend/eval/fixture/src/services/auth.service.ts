import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { userRepository } from '../repositories/user.repository';
import { sessionRepository } from '../repositories/session.repository';
import { emailService } from './email.service';
import { env } from '../config/env';
import { AppError } from '../utils/appError';

// Core authentication logic. Handles password hashing, JWT issuance,
// refresh-token rotation, and email verification triggers.
export class AuthService {
  async register(email: string, password: string, name: string) {
    if (password.length < 8) throw new AppError('password must be ≥ 8 chars', 400);
    const existing = await userRepository.findByEmail(email);
    if (existing) throw new AppError('email already registered', 409);

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await userRepository.create({ email, name, passwordHash });
    await emailService.sendVerificationEmail(user.email, user.id);
    return user;
  }

  async login(email: string, password: string) {
    const user = await userRepository.findByEmail(email);
    if (!user) throw new AppError('invalid credentials', 401);

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) throw new AppError('invalid credentials', 401);

    if (!user.emailVerified) throw new AppError('email not verified', 403);

    const token = this.signAccessToken(user.id);
    const refreshToken = await this.issueRefreshToken(user.id);
    return { user, token, refreshToken };
  }

  async refreshAccessToken(refreshToken: string) {
    const session = await sessionRepository.findByToken(refreshToken);
    if (!session || session.expiresAt < new Date()) {
      throw new AppError('refresh token invalid or expired', 401);
    }
    return this.signAccessToken(session.userId);
  }

  async logout(userId: string) {
    await sessionRepository.deleteByUserId(userId);
  }

  private signAccessToken(userId: string): string {
    return jwt.sign({ sub: userId }, env.JWT_SECRET, { expiresIn: '15m' });
  }

  private async issueRefreshToken(userId: string): Promise<string> {
    const token = jwt.sign({ sub: userId, type: 'refresh' }, env.JWT_SECRET, { expiresIn: '30d' });
    await sessionRepository.create({ userId, token, expiresAt: new Date(Date.now() + 30 * 864e5) });
    return token;
  }
}

export const authService = new AuthService();
