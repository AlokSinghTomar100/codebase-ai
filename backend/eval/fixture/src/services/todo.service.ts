import { todoRepository } from '../repositories/todo.repository';
import { notificationService } from './notification.service';
import { AppError } from '../utils/appError';

// Todo business logic. Enforces ownership, triggers notifications on
// completion, and caps the active-todo count per user.
const MAX_ACTIVE_TODOS = 200;

export const todoService = {
  async listForUser(userId: string) {
    return todoRepository.listByUser(userId);
  },

  async create(userId: string, input: { title: string; description?: string; dueDate?: string }) {
    const existing = await todoRepository.listByUser(userId);
    const active = existing.filter((t) => !t.completed).length;
    if (active >= MAX_ACTIVE_TODOS) {
      throw new AppError(`cannot exceed ${MAX_ACTIVE_TODOS} active todos`, 409);
    }
    return todoRepository.create({
      userId,
      title: input.title,
      description: input.description,
      dueDate: input.dueDate ? new Date(input.dueDate) : undefined,
    });
  },

  async update(userId: string, id: string, patch: Partial<{ title: string; description: string; completed: boolean; dueDate: string }>) {
    const existing = await todoRepository.findById(id);
    if (!existing) throw new AppError('todo not found', 404);
    if (existing.userId !== userId) throw new AppError('not your todo', 403);

    const updated = await todoRepository.update(id, {
      ...patch,
      dueDate: patch.dueDate ? new Date(patch.dueDate) : undefined,
    });
    // Notify when transitioning to completed
    if (patch.completed && !existing.completed) {
      await notificationService.notifyTodoCompleted(userId, updated.id);
    }
    return updated;
  },

  async delete(userId: string, id: string) {
    const existing = await todoRepository.findById(id);
    if (!existing) throw new AppError('todo not found', 404);
    if (existing.userId !== userId) throw new AppError('not your todo', 403);
    await todoRepository.delete(id);
  },
};
