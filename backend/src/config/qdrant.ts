import { QdrantClient } from '@qdrant/js-client-rest';
import { env } from './env';
import { logger } from './logger';

let client: QdrantClient | null = null;

export function getQdrant(): QdrantClient {
  if (!client) {
    client = new QdrantClient({
      url: env.QDRANT_URL,
      apiKey: env.QDRANT_API_KEY,
      checkCompatibility: false,
    });
  }
  return client;
}

export async function pingQdrant(): Promise<{ ok: boolean; collections: number }> {
  const q = getQdrant();
  const result = await q.getCollections();
  logger.info({ collections: result.collections.length }, '✅ Qdrant Cloud reachable');
  return { ok: true, collections: result.collections.length };
}
