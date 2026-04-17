import { Router } from 'express';
import { listTodos, createTodo, updateTodo, deleteTodo } from '../controllers/todo.controller';
import { requireAuth } from '../middleware/auth.middleware';
import { rateLimit } from '../middleware/rateLimit.middleware';

const router = Router();

// Every todo route is authenticated AND rate-limited per user.
router.use(requireAuth);
router.use(rateLimit({ windowSec: 60, max: 60 }));

router.get('/', listTodos);
router.post('/', createTodo);
router.patch('/:id', updateTodo);
router.delete('/:id', deleteTodo);

export default router;
