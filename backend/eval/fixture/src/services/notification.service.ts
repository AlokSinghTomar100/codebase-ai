import { redis } from '../config/redis';
import { logger } from '../config/logger';

// Publishes notifications to a Redis pub/sub channel. A separate worker
// subscribes and delivers them via web-push / websocket.
export const notificationService = {
  async notifyTodoCompleted(userId: string, todoId: string) {
    const payload = JSON.stringify({ type: 'todo.completed', userId, todoId, at: Date.now() });
    await redis.publish(`notifications:${userId}`, payload);
    logger.debug({ userId, todoId }, 'published todo.completed notification');
  },

  async notifyMention(userId: string, fromUserId: string, resourceId: string) {
    const payload = JSON.stringify({ type: 'user.mention', userId, fromUserId, resourceId, at: Date.now() });
    await redis.publish(`notifications:${userId}`, payload);
  },
};
