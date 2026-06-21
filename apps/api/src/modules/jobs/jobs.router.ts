import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { requireIdempotencyKey } from '../../middleware/idempotency';
import { uploadHandler } from '../../middleware/uploadHandler';
import { rateLimiter } from '../../middleware/rateLimiter';
import * as controller from './jobs.controller';

const router = Router();

router.use(rateLimiter);
router.use(authenticate);

router.post('/', requireIdempotencyKey, uploadHandler, controller.submitJob);
router.get('/', controller.listJobs);
router.get('/:id', controller.getJob);
router.post('/:id/retry-webhook', controller.retriggerWebhook);

export { router as jobsRouter };
