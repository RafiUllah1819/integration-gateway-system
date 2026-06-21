import { apiClient } from './client';
import { PaginatedJobs, JobDetail, JobStatus } from '../types';

export interface ListJobsParams {
  status?: JobStatus;
  page?: number;
  limit?: number;
}

export async function fetchJobs(params: ListJobsParams): Promise<PaginatedJobs> {
  const { data } = await apiClient.get<PaginatedJobs>('/internal/jobs', { params });
  return data;
}

export async function fetchJob(id: string): Promise<JobDetail> {
  const { data } = await apiClient.get<JobDetail>(`/internal/jobs/${id}`);
  return data;
}
