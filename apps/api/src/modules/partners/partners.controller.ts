import { Request, Response, NextFunction } from 'express';
import * as service from './partners.service';

export async function listPartners(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const partners = await service.listPartners();
    res.json({ data: partners });
  } catch (err) {
    next(err);
  }
}

export async function createPartner(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await service.createPartner(req.body);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function getPartner(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const partner = await service.getPartner(req.params.id);
    res.json(partner);
  } catch (err) {
    next(err);
  }
}

export async function updatePartner(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const partner = await service.updatePartner(req.params.id, req.body);
    res.json(partner);
  } catch (err) {
    next(err);
  }
}
