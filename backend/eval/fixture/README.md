# Todo API (eval fixture)

A small Express + TypeScript + Prisma todo API used as the ground-truth
codebase for Codebase Lens's retrieval-quality eval harness.

## Architecture

- **routes/** → **controllers/** → **services/** → **repositories/** → Prisma
- **middleware/** — `requireAuth` (JWT verification), `rateLimit` (Redis-backed),
  `errorHandler` (converts `AppError` → JSON)
- **config/** — `env` (Zod-validated), `logger` (pino), `prisma`, `redis`

## Authentication

JWT access tokens (15 min) + refresh tokens stored server-side in `Session`.
Refresh-token rotation on every `/api/auth/refresh`. Passwords are bcrypt-hashed
(cost 12) in `AuthService.register`. Email verification required before first
login.

## Rate limiting

Fixed-window, Redis-backed. `POST /api/auth/login` is limited to 5/min/IP to
block credential stuffing. Authenticated todo routes are limited to 60/min/user.

## Error handling

Every controller wraps in try/catch and forwards to `next(err)`. The
`errorHandler` middleware checks `err instanceof AppError` and responds with
`{ error, code, status }`. Unknown errors are logged and return a 500.
