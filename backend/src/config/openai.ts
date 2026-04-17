import OpenAI from 'openai';
import { env } from './env';
import { logger } from './logger';

let client: OpenAI | null = null;

export function getOpenAI(): OpenAI {
  if (!client) {
    client = new OpenAI({ apiKey: env.OPENAI_API_KEY });
  }
  return client;
}

export async function pingOpenAI(): Promise<{ ok: boolean; model: string; dims: number }> {
  const o = getOpenAI();
  const res = await o.embeddings.create({
    model: env.OPENAI_EMBEDDING_MODEL,
    input: 'ping',
  });
  const dims = res.data[0].embedding.length;
  logger.info({ model: env.OPENAI_EMBEDDING_MODEL, dims }, '✅ OpenAI reachable');
  return { ok: true, model: env.OPENAI_EMBEDDING_MODEL, dims };
}
