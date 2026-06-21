import { useQuery } from '@tanstack/react-query';
import { fetchJob } from '../api/jobs';
import { JobDetail } from '../types';

export function useJob(id: string) {
  return useQuery<JobDetail>({
    queryKey: ['jobs', id],
    queryFn: () => fetchJob(id),
    // Auto-poll every 3 s while the job is still being processed.
    // Returns false once the job reaches a terminal state.
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === 'PENDING' || status === 'PROCESSING' ? 3_000 : false;
    },
    staleTime: 0,
  });
}
