// Typed error class carrying an HTTP status + optional machine-readable code.
// Throw from any controller/service; errorHandler middleware will format it.
export class AppError extends Error {
  constructor(
    message: string,
    public readonly status: number = 500,
    public readonly code?: string
  ) {
    super(message);
    this.name = 'AppError';
  }
}
