import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useJobs } from '../../hooks/useJobs';
import { JobStatus } from '../../types';
import { StatusBadge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageSpinner } from '../../components/ui/Spinner';
import { Table, Thead, Tbody, Tr, Th, Td } from '../../components/ui/Table';
import { Pagination } from '../../components/Pagination';
import { formatRelativeTime, truncate } from '../../utils/format';

const STATUS_OPTIONS: { label: string; value: JobStatus | '' }[] = [
  { label: 'All statuses',  value: '' },
  { label: 'Pending',       value: 'PENDING' },
  { label: 'Processing',    value: 'PROCESSING' },
  { label: 'Completed',     value: 'COMPLETED' },
  { label: 'Failed',        value: 'FAILED' },
];

const PAGE_SIZE = 20;

export default function JobsPage() {
  const navigate = useNavigate();
  const [page, setPage]     = useState(1);
  const [status, setStatus] = useState<JobStatus | ''>('');

  const { data, isLoading, isError, isFetching } = useJobs({
    page,
    limit: PAGE_SIZE,
    status: status || undefined,
  });

  function handleStatusChange(e: React.ChangeEvent<HTMLSelectElement>) {
    setStatus(e.target.value as JobStatus | '');
    setPage(1); // reset to first page on filter change
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Jobs</h1>
          {data && (
            <p className="mt-0.5 text-sm text-gray-500">
              {data.pagination.total.toLocaleString()} total
              {isFetching && !isLoading && (
                <span className="ml-2 text-indigo-500">Refreshing…</span>
              )}
            </p>
          )}
        </div>

        {/* Status filter */}
        <select
          value={status}
          onChange={handleStatusChange}
          className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <Card className="!p-0 overflow-hidden">
        {isLoading ? (
          <PageSpinner />
        ) : isError ? (
          <div className="p-6 text-sm text-red-700">
            Failed to load jobs. Ensure the API server is running and{' '}
            <code className="rounded bg-red-50 px-1">/internal/jobs</code> is implemented.
          </div>
        ) : data?.data.length === 0 ? (
          <EmptyState
            title="No jobs found"
            description="Jobs submitted by partners will appear here."
          />
        ) : (
          <>
            <Table>
              <Thead>
                <Tr>
                  <Th>Job ID</Th>
                  {/* partnerName is present when the API includes it */}
                  <Th>Partner</Th>
                  <Th>Status</Th>
                  <Th>Created</Th>
                  <Th>Completed</Th>
                </Tr>
              </Thead>
              <Tbody>
                {data?.data.map((job) => (
                  <Tr
                    key={job.jobId}
                    onClick={() => navigate(`/jobs/${job.jobId}`)}
                  >
                    <Td>
                      <span className="font-mono text-xs text-gray-700">
                        {truncate(job.jobId, 24)}
                      </span>
                    </Td>
                    <Td className="text-gray-500">
                      {job.partnerName ?? <span className="text-gray-300">—</span>}
                    </Td>
                    <Td>
                      <StatusBadge status={job.status} />
                    </Td>
                    <Td className="text-gray-500">{formatRelativeTime(job.createdAt)}</Td>
                    <Td className="text-gray-500">
                      {job.completedAt ? formatRelativeTime(job.completedAt) : (
                        <span className="text-gray-300">—</span>
                      )}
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
