import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Download, RefreshCw, RotateCcw } from 'lucide-react';
import { usePartnerAuth } from '../../contexts/PartnerAuthContext';
import { fetchPartnerJob, retriggerPartnerWebhook } from '../../api/partnerJobs';
import { StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { PageSpinner } from '../../components/ui/Spinner';
import { Table, Thead, Tbody, Tr, Th, Td } from '../../components/ui/Table';
import { formatDate, formatBytes } from '../../utils/format';

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-3 gap-4 py-3">
      <dt className="text-sm font-medium text-gray-500">{label}</dt>
      <dd className="col-span-2 text-sm text-gray-900">{children}</dd>
    </div>
  );
}

export default function ConsoleJobDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { apiKey } = usePartnerAuth();

  const [retriggerState, setRetriggerState] = useState<'idle' | 'loading' | 'done' | 'error'>(
    'idle',
  );
  const [retriggerError, setRetriggerError] = useState('');

  const { data: job, isLoading, isError } = useQuery({
    queryKey: ['partner-job', apiKey, id],
    queryFn: () => fetchPartnerJob(apiKey!, id!),
    enabled: !!apiKey && !!id,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === 'PENDING' || status === 'PROCESSING' ? 3_000 : false;
    },
  });

  const apiBase = (import.meta.env.VITE_API_URL as string | undefined) ?? '';
  const isLive = job?.status === 'PENDING' || job?.status === 'PROCESSING';

  async function handleRetrigger() {
    setRetriggerState('loading');
    setRetriggerError('');
    try {
      await retriggerPartnerWebhook(apiKey!, id!);
      setRetriggerState('done');
    } catch (err) {
      setRetriggerError((err as Error).message);
      setRetriggerState('error');
    }
  }

  if (isLoading) return <PageSpinner />;
  if (isError || !job) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" onClick={() => navigate(-1)}>
          <ArrowLeft size={14} /> Back
        </Button>
        <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700">
          Job not found or failed to load.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <Button variant="ghost" size="sm" onClick={() => navigate(-1)}>
            <ArrowLeft size={14} /> My Jobs
          </Button>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-semibold text-gray-900">Job Detail</h1>
            <StatusBadge status={job.status} />
            {isLive && (
              <span className="flex items-center gap-1 text-xs text-emerald-500">
                <RefreshCw size={12} className="animate-spin" />
                Auto-refreshing
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Summary */}
      <Card>
        <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-gray-400">
          Summary
        </h2>
        <dl className="divide-y divide-gray-100">
          <DetailRow label="Job ID">
            <span className="font-mono text-xs">{job.jobId}</span>
          </DetailRow>
          <DetailRow label="Status"><StatusBadge status={job.status} /></DetailRow>
          <DetailRow label="Created">{formatDate(job.createdAt)}</DetailRow>
          <DetailRow label="Completed">
            {job.completedAt ? formatDate(job.completedAt) : <span className="text-gray-400">—</span>}
          </DetailRow>
          {job.errorMessage && (
            <DetailRow label="Error">
              <span className="rounded bg-red-50 px-2 py-0.5 font-mono text-xs text-red-700">
                {job.errorMessage}
              </span>
            </DetailRow>
          )}
        </dl>
      </Card>

      {/* Metadata */}
      <Card>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400">
          Metadata
        </h2>
        <pre className="max-h-64 overflow-auto rounded-lg bg-gray-50 p-4 font-mono text-xs text-gray-800 leading-relaxed">
          {JSON.stringify(job.metadata, null, 2)}
        </pre>
      </Card>

      {/* Attachments */}
      <Card>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400">
          Attachments ({job.attachments.length})
        </h2>
        {job.attachments.length === 0 ? (
          <p className="text-sm text-gray-400">No attachments.</p>
        ) : (
          <Table>
            <Thead>
              <Tr><Th>File name</Th><Th>MIME type</Th><Th>Size</Th></Tr>
            </Thead>
            <Tbody>
              {job.attachments.map((a) => (
                <Tr key={a.id}>
                  <Td className="font-medium text-gray-900">{a.originalName}</Td>
                  <Td className="font-mono text-xs text-gray-500">{a.mimeType}</Td>
                  <Td className="text-gray-500">{formatBytes(a.sizeBytes)}</Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        )}
      </Card>

      {/* Report */}
      {job.report && (
        <Card>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400">
            Report
          </h2>
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm text-gray-500">
              Expires <span className="font-medium text-gray-700">{formatDate(job.report.expiresAt)}</span>
            </p>
            <a
              href={`${apiBase}${job.report.downloadUrl}`}
              download
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
            >
              <Download size={15} />
              Download PDF
            </a>
          </div>
        </Card>
      )}

      {/* Re-trigger webhook */}
      {job.status === 'COMPLETED' && (
        <Card>
          <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-gray-400">
            Webhook
          </h2>
          <p className="mb-4 text-sm text-gray-500">
            Re-send the <code className="rounded bg-gray-100 px-1 text-xs">job.completed</code>{' '}
            webhook to your callback URL.
          </p>
          {retriggerState === 'done' && (
            <p className="mb-3 rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-700">
              Webhook queued successfully.
            </p>
          )}
          {retriggerState === 'error' && (
            <p className="mb-3 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">
              {retriggerError}
            </p>
          )}
          <Button
            variant="secondary"
            loading={retriggerState === 'loading'}
            onClick={handleRetrigger}
          >
            <RotateCcw size={14} />
            Re-trigger Webhook
          </Button>
        </Card>
      )}
    </div>
  );
}
