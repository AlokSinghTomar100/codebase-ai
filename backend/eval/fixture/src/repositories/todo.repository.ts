import { prisma } from '../config/prisma';

export interface Todo {
  id: string;
  userId: string;
  title: string;
  description: string | null;
  completed: boolean;
  dueDate: Date | null;
  createdAt: Date;
}

export const todoRepository = {
  async listByUser(userId: string): Promise<Todo[]> {
    return prisma.todo.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  },
  async findById(id: string): Promise<Todo | null> {
    return prisma.todo.findUnique({ where: { id } });
  },
  async create(data: { userId: string; title: string; description?: string; dueDate?: Date }): Promise<Todo> {
    return prisma.todo.create({ data: { ...data, completed: false } });
  },
  async update(id: string, data: Partial<{ title: string; description: string; completed: boolean; dueDate: Date }>): Promise<Todo> {
    return prisma.todo.update({ where: { id }, data });
  },
  async delete(id: string): Promise<void> {
    await prisma.todo.delete({ where: { id } });
  },
};
