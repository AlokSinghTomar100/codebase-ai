import { PrismaClient } from '@prisma/client';
import { isDev } from './env';
import { logger } from './logger';

declare global {
  // eslint-disable-next-line no-var
  var __prisma: PrismaClient | undefined;
}

export const prisma =
  globalThis.__prisma ??
  new PrismaClient({
    log: isDev ? ['warn', 'error'] : ['error'],
  });

if (isDev) {
  globalThis.__prisma = prisma;
}

export async function connectPrisma(): Promise<void> {
  await prisma.$connect();
  logger.info('✅ Prisma connected to Neon');
}

export async function disconnectPrisma(): Promise<void> {
  await prisma.$disconnect();
}
