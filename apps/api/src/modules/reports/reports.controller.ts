import { Request, Response, NextFunction } from 'express';
import * as service from './reports.service';

export async function downloadReport(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    await service.streamReport(req.params.token, res);
  } catch (err) {
    next(err);
  }
}
