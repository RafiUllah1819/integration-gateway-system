import { ApiError } from '../../middleware/errorHandler';
import { generateApiKey, generateWebhookSecret, encryptSecret } from '../../lib/crypto';
import { env } from '../../config/env';
import * as repo from './partners.repository';
import { CreatePartnerDto, UpdatePartnerDto, CreatePartnerResponse, PartnerResponse } from './partners.types';

function formatPartner(p: Awaited<ReturnType<typeof repo.findPartnerById>>): PartnerResponse {
  if (!p) throw new ApiError(404, 'Partner not found', 'PARTNER_NOT_FOUND');
  return {
    id: p.id,
    name: p.name,
    apiKeyPrefix: p.apiKeyPrefix,
    webhookUrl: p.webhookUrl,
    isActive: p.isActive,
    createdAt: p.createdAt.toISOString(),
  };
}

export async function createPartner(dto: CreatePartnerDto): Promise<CreatePartnerResponse> {
  const { raw, hash, prefix } = await generateApiKey();
  const rawSecret = generateWebhookSecret();
  const encryptedSecret = encryptSecret(rawSecret, env.WEBHOOK_SECRET_ENCRYPTION_KEY);

  const partner = await repo.createPartner({
    name: dto.name,
    apiKeyHash: hash,
    apiKeyPrefix: prefix,
    webhookUrl: dto.webhookUrl,
    webhookSecret: encryptedSecret,
  });

  return { ...formatPartner(partner), apiKey: raw };
}

export async function listPartners(): Promise<PartnerResponse[]> {
  const partners = await repo.listPartners();
  return partners.map(formatPartner);
}

export async function getPartner(id: string): Promise<PartnerResponse> {
  const partner = await repo.findPartnerById(id);
  return formatPartner(partner);
}

export async function updatePartner(id: string, dto: UpdatePartnerDto): Promise<PartnerResponse> {
  await getPartner(id); // 404 guard
  const updated = await repo.updatePartner(id, dto);
  return formatPartner(updated);
}
