import { env } from '../config/env';
import { logger } from '../config/logger';

// Thin wrapper around the transactional email provider (Postmark).
// In dev we log emails instead of sending; in prod we POST to the API.
export const emailService = {
  async sendVerificationEmail(email: string, userId: string) {
    const link = `${env.APP_URL}/verify?uid=${userId}`;
    return this.send(email, 'Verify your email', `Click to verify: ${link}`);
  },

  async sendPasswordReset(email: string, token: string) {
    const link = `${env.APP_URL}/reset?t=${token}`;
    return this.send(email, 'Reset your password', `Reset link: ${link}`);
  },

  async send(to: string, subject: string, body: string) {
    if (env.NODE_ENV !== 'production') {
      logger.info({ to, subject, body }, '[dev] email suppressed');
      return;
    }
    await fetch('https://api.postmarkapp.com/email', {
      method: 'POST',
      headers: {
        'X-Postmark-Server-Token': env.POSTMARK_TOKEN,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ From: env.EMAIL_FROM, To: to, Subject: subject, TextBody: body }),
    });
  },
};
