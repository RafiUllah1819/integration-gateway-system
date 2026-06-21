import { Router } from 'express';
import * as controller from './reports.controller';

const router = Router();

// No auth — the token itself is the credential
router.get('/dl/:token', controller.downloadReport);

export { router as reportsRouter };
