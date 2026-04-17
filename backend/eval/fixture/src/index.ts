import express from 'express';
import cors from 'cors';
import authRoutes from './routes/auth.routes';
import todoRoutes from './routes/todo.routes';
import userRoutes from './routes/user.routes';
import { errorHandler } from './middleware/errorHandler.middleware';
import { env } from './config/env';
import { logger } from './config/logger';

// App entry. Wires global middleware, mounts route groups, installs the
// terminal error handler last so thrown errors from any layer are caught.
const app = express();

app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.get('/health', (_req, res) => res.json({ ok: true }));

app.use('/api/auth', authRoutes);
app.use('/api/todos', todoRoutes);
app.use('/api/users', userRoutes);

app.use(errorHandler);

app.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, 'server started');
});
