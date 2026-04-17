import { prisma } from '../config/prisma';

// Sessions hold refresh tokens. Access tokens are stateless JWTs.
// One user can have multiple sessions (one per device).
export const sessionRepository = {
  async create(data: { userId: string; token: string; expiresAt: Date }) {
    return prisma.session.create({ data });
  },
  async findByToken(token: string) {
    return prisma.session.findUnique({ where: { token } });
  },
  async deleteByUserId(userId: string) {
    await prisma.session.deleteMany({ where: { userId } });
  },
};
