import { JobStatus } from '../../types';

type BadgeVariant = 'success' | 'warning' | 'error' | 'info' | 'neutral';

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  success: 'bg-emerald-100 text-emerald-800',
  warning: 'bg-amber-100  text-amber-800',
  error:   'bg-red-100    text-red-800',
  info:    'bg-blue-100   text-blue-800',
  neutral: 'bg-gray-100   text-gray-700',
};

interface BadgeProps {
  variant: BadgeVariant;
  children: React.ReactNode;
}

export function Badge({ variant, children }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${VARIANT_CLASSES[variant]}`}
    >
      {children}
    </span>
  );
}

// ── StatusBadge — maps JobStatus to the right colour + label ─────────────────

const STATUS_VARIANT: Record<JobStatus, BadgeVariant> = {
  PENDING:    'warning',
  PROCESSING: 'info',
  COMPLETED:  'success',
  FAILED:     'error',
};

const STATUS_LABEL: Record<JobStatus, string> = {
  PENDING:    'Pending',
  PROCESSING: 'Processing',
  COMPLETED:  'Completed',
  FAILED:     'Failed',
};

export function StatusBadge({ status }: { status: JobStatus }) {
  return (
    <Badge variant={STATUS_VARIANT[status]}>
      {STATUS_LABEL[status]}
    </Badge>
  );
}
