import type { Request, Response, NextFunction } from 'express';
import { todoService } from '../services/todo.service';
import { AppError } from '../utils/appError';

export async function listTodos(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = (req as any).userId as string;
    const todos = await todoService.listForUser(userId);
    res.json({ todos });
  } catch (err) {
    next(err);
  }
}

export async function createTodo(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = (req as any).userId as string;
    const { title, description, dueDate } = req.body;
    if (!title) throw new AppError('title is required', 400);
    const todo = await todoService.create(userId, { title, description, dueDate });
    res.status(201).json({ todo });
  } catch (err) {
    next(err);
  }
}

export async function updateTodo(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = (req as any).userId as string;
    const todo = await todoService.update(userId, req.params.id, req.body);
    res.json({ todo });
  } catch (err) {
    next(err);
  }
}

export async function deleteTodo(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = (req as any).userId as string;
    await todoService.delete(userId, req.params.id);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}
