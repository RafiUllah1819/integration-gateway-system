import { useQuery } from '@tanstack/react-query';
import { fetchJobs, ListJobsParams } from '../api/jobs';

export function useJobs(params: ListJobsParams) {
  return useQuery({
    queryKey: ['jobs', params],
    queryFn: () => fetchJobs(params),
    // Keep showing previous page data while the next page loads
    placeholderData: (prev) => prev,
    staleTime: 10_000,
  });
}
