import { Router } from 'express';
import { validate } from '../../middleware/validate';
import { CreatePartnerSchema, UpdatePartnerSchema } from './partners.types';
import * as controller from './partners.controller';

const router = Router();

router.get('/', controller.listPartners);
router.post('/', validate(CreatePartnerSchema), controller.createPartner);
router.get('/:id', controller.getPartner);
router.patch('/:id', validate(UpdatePartnerSchema), controller.updatePartner);

export { router as partnersRouter };
