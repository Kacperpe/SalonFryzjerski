import { Request, Response, NextFunction } from 'express';
import { OcrParseError, DatabaseError, ValidationError, OpenAiError } from '../utils/errors';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const ts = new Date().toISOString();

  if (err instanceof ValidationError) {
    res.status(400).json({
      error: {
        type: 'ValidationError',
        message: err.message,
        details: null,
      },
    });
    return;
  }

  if (err instanceof OcrParseError) {
    console.error(`[${ts}] OcrParseError:`, err.message);
    res.status(422).json({
      error: {
        type: 'OcrParseError',
        message: 'Nie udało się sparsować odpowiedzi AI',
        details: err.message,
      },
    });
    return;
  }

  if (err instanceof OpenAiError) {
    console.error(`[${ts}] OpenAiError:`, err.message);
    res.status(502).json({
      error: {
        type: 'OpenAiError',
        message: err.message,
        details: null,
      },
    });
    return;
  }

  if (err instanceof DatabaseError) {
    console.error(`[${ts}] DatabaseError:`, err.message);
    res.status(500).json({
      error: {
        type: 'DatabaseError',
        message: err.message,
        details: null,
      },
    });
    return;
  }

  // All other errors
  console.error(`[${ts}] Unhandled error:`, err);
  res.status(500).json({
    error: {
      type: 'InternalServerError',
      message: 'Wewnętrzny błąd serwera',
      details: err instanceof Error ? err.message : String(err),
    },
  });
}
