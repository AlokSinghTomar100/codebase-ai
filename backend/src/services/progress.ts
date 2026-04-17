import { EventEmitter } from 'events';
import { getRedis } from '../config/redis';
import { logger } from '../config/logger';

export type ProgressPhase =
  | 'pending'
  | 'extracting'
  | 'scanning'
  | 'chunking'
  | 'embedding'
  | 'storing'
  | 'ready'
  | 'error';

export interface ProgressEvent {
  projectId: string;
  phase: ProgressPhase;
  message: string;
  percent?: number;
  done?: number;
  total?: number;
  meta?: Record<string, unknown>;
  timestamp: number;
}

// In-process EventEmitter (works great for single-server MVP)
// For multi-server, swap to a pub/sub-capable Redis or Postgres LISTEN/NOTIFY.
const emitter = new EventEmitter();
emitter.setMaxListeners(0);

function eventName(projectId: string): string {
  return `progress:${projectId}`;
}

/**
 * Publish a progress event to in-process subscribers AND cache the latest
 * snapshot in Redis so clients connecting mid-pipeline can catch up.
 */
export async function publishProgress(event: Omit<ProgressEvent, 'timestamp'>): Promise<void> {
  const full: ProgressEvent = { ...event, timestamp: Date.now() };
  emitter.emit(eventName(event.projectId), full);

  // Cache latest snapshot (best-effort; tolerate Upstash permission quirks)
  try {
    const redis = getRedis();
    await redis.set(
      `progress:latest:${event.projectId}`,
      JSON.stringify(full),
      'EX',
      3600
    );
  } catch (err) {
    logger.debug({ err }, 'Failed to cache progress snapshot in Redis');
  }

  logger.debug(
    { projectId: event.projectId, phase: event.phase, message: event.message },
    'progress'
  );
}

/**
 * Get the most recent cached progress snapshot (for clients connecting late).
 */
export async function getLatestProgress(projectId: string): Promise<ProgressEvent | null> {
  try {
    const redis = getRedis();
    const raw = await redis.get(`progress:latest:${projectId}`);
    if (!raw) return null;
    return JSON.parse(raw) as ProgressEvent;
  } catch {
    return null;
  }
}

/**
 * Subscribe to progress events for a single project.
 * Returns an unsubscribe function.
 */
export async function subscribeProgress(
  projectId: string,
  handler: (event: ProgressEvent) => void
): Promise<() => Promise<void>> {
  const name = eventName(projectId);
  emitter.on(name, handler);
  return async () => {
    emitter.off(name, handler);
  };
}
