import { z } from 'zod';

export const CreatePartnerSchema = z.object({
  name: z.string().min(1).max(255),
  webhookUrl: z.string().url().optional(),
});

export const UpdatePartnerSchema = z.object({
  webhookUrl: z.string().url().nullable().optional(),
  isActive: z.boolean().optional(),
});

export type CreatePartnerDto = z.infer<typeof CreatePartnerSchema>;
export type UpdatePartnerDto = z.infer<typeof UpdatePartnerSchema>;

export interface PartnerResponse {
  id: string;
  name: string;
  apiKeyPrefix: string;
  webhookUrl: string | null;
  isActive: boolean;
  createdAt: string;
}

// Raw API key is included only on creation — never returned again
export interface CreatePartnerResponse extends PartnerResponse {
  apiKey: string;
}
