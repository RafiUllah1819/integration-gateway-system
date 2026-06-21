import { apiClient } from './client';

export async function retriggerAdminWebhook(jobId: string): Promise<void> {
  await apiClient.post(`/internal/jobs/${jobId}/retry-webhook`);
}
