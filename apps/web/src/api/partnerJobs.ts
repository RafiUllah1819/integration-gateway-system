import { createPartnerClient } from './partnerClient';
import { PaginatedJobs, JobDetail, JobStatus } from '../types';

export interface ListPartnerJobsParams {
  status?: JobStatus;
  page?: number;
  limit?: number;
}

export async function fetchPartnerJobs(
  apiKey: string,
  params: ListPartnerJobsParams,
): Promise<PaginatedJobs> {
  const { data } = await createPartnerClient(apiKey).get<PaginatedJobs>('/v1/jobs', { params });
  return data;
}

export async function fetchPartnerJob(apiKey: string, id: string): Promise<JobDetail> {
  const { data } = await createPartnerClient(apiKey).get<JobDetail>(`/v1/jobs/${id}`);
  return data;
}

export async function retriggerPartnerWebhook(apiKey: string, jobId: string): Promise<void> {
  await createPartnerClient(apiKey).post(`/v1/jobs/${jobId}/retry-webhook`);
}
