import { Router } from 'express';
import type { Request, Response } from 'express';
import { ReportError } from './report-input.js';
import { PhotoError } from './photo-errors.js';
import type { OwnerReportsService } from './owner-reports.js';

export function ownerReportsRouter(service: OwnerReportsService): Router {
  const router = Router();
  router.use((_req, res, next) => {
    res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
    next();
  });
  const respond = async (req: Request, res: Response, photo: boolean) => {
    const match = /^Bearer ([0-9a-f]{64})$/i.exec(req.get('authorization') ?? '');
    if (!match) {
      res.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Report ownership proof is required.',
          fields: {},
        },
      });
      return;
    }
    try {
      const id = String(req.params.id);
      if (photo && !/^[0-2]$/.test(String(req.params.position)))
        throw new ReportError('NOT_FOUND', 404);
      const value = photo
        ? await service.photo(id, Number(req.params.position), match[1]!)
        : await service.detail(id, match[1]!);
      res.json(value);
    } catch (error) {
      const known = error instanceof ReportError || error instanceof PhotoError;
      const status = known ? error.status : 503;
      res.status(status).json({
        error: {
          code:
            status === 404 ? 'NOT_FOUND' : status === 401 ? 'UNAUTHORIZED' : 'REPORT_UNAVAILABLE',
          message: status === 404 ? 'Resource not found' : 'The report could not be loaded.',
          fields: {},
        },
      });
    }
  };
  router.get('/observations/:id', (req, res) => respond(req, res, false));
  router.get('/observations/:id/photos/:position', (req, res) => respond(req, res, true));
  return router;
}
