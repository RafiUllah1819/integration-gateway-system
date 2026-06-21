import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { usePartnerAuth } from '../../contexts/PartnerAuthContext';
import { fetchPartnerJobs } from '../../api/partnerJobs';
import { JobStatus } from '../../types';
import { StatusBadge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageSpinner } from '../../components/ui/Spinner';
import { Table, Thead, Tbody, Tr, Th, Td } from '../../components/ui/Table';
import { Pagination } from '../../components/Pagination';
import { formatRelativeTime, truncate } from '../../utils/format';

const STATUS_OPTIONS: { label: string; value: JobStatus | '' }[] = [
  { label: 'All statuses', value: '' },
  { label: 'Pending',      value: 'PENDING' },
  { label: 'Processing',   value: 'PROCESSING' },
  { label: 'Completed',    value: 'COMPLETED' },
  { label: 'Failed',       value: 'FAILED' },
];

const PAGE_SIZE = 20;

export default function ConsoleJobsPage() {
  const { apiKey } = usePartnerAuth();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<JobStatus | ''>('');

  const { data, isLoading, isError, isFetching } = useQuery({
    queryKey: ['partner-jobs', apiKey, page, status],
    queryFn: () => fetchPartnerJobs(apiKey!, { page, limit: PAGE_SIZE, status: status || undefined }),
    enabled: !!apiKey,
    refetchInterval: 5_000,
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">My Jobs</h1>
          {data && (
            <p className="mt-0.5 text-sm text-gray-500">
              {data.pagination.total.toLocaleString()} total
              {isFetching && !isLoading && (
                <span className="ml-2 text-emerald-500">Refreshing…</span>
              )}
            </p>
          )}
        </div>
        <select
          value={status}
          onChange={(e) => { setStatus(e.target.value as JobStatus | ''); setPage(1); }}
          className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </div>

      <Card className="!p-0 overflow-hidden">
        {isLoading ? (
          <PageSpinner />
        ) : isError ? (
          <div className="p-6 text-sm text-red-700">
            Failed to load jobs — check your API key and ensure the server is running.
          </div>
        ) : data?.data.length === 0 ? (
          <EmptyState title="No jobs yet" description="Jobs you submit will appear here." />
        ) : (
          <>
            <Table>
              <Thead>
                <Tr>
                  <Th>Job ID</Th>
                  <Th>Status</Th>
                  <Th>Created</Th>
                  <Th>Completed</Th>
                </Tr>
              </Thead>
              <Tbody>
                {data?.data.map((job) => (
                  <Tr key={job.jobId} onClick={() => navigate(`/console/jobs/${job.jobId}`)}>
                    <Td>
                      <span className="font-mono text-xs text-gray-700">
                        {truncate(job.jobId, 24)}
                      </span>
                    </Td>
                    <Td><StatusBadge status={job.status} /></Td>
                    <Td className="text-gray-500">{formatRelativeTime(job.createdAt)}</Td>
                    <Td className="text-gray-500">
                      {job.completedAt
                        ? formatRelativeTime(job.completedAt)
                        : <span className="text-gray-300">—</span>}
                    </Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
            {data && (
              <Pagination
                page={page}
                totalPages={data.pagination.totalPages}
                onPageChange={setPage}
              />
            )}
          </>
        )}
      </Card>
    </div>
  );
}
