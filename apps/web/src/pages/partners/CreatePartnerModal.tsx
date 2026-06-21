import { useState } from 'react';
import { ClipboardCopy, Check } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { CreatePartnerResponse } from '../../types';
import { useCreatePartner } from '../../hooks/usePartners';

interface Props {
  open: boolean;
  onClose: () => void;
}

export function CreatePartnerModal({ open, onClose }: Props) {
  const [name, setName] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [created, setCreated] = useState<CreatePartnerResponse | null>(null);
  const [copied, setCopied] = useState(false);

  const { mutate, isPending, error } = useCreatePartner();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    mutate(
      { name: name.trim(), webhookUrl: webhookUrl.trim() || undefined },
      {
        onSuccess: (partner) => {
          setCreated(partner);
        },
      },
    );
  }

  function handleCopy() {
    if (!created) return;
    navigator.clipboard.writeText(created.apiKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2_000);
  }

  function handleClose() {
    // Reset local state when the modal is dismissed
    setName('');
    setWebhookUrl('');
    setCreated(null);
    setCopied(false);
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Create Partner"
      // Prevent accidental dismiss after the API key is revealed
      disableBackdropClose={!!created}
    >
      {created ? (
        // ── Success state: one-time API key reveal ──────────────────────────
        <div className="space-y-4">
          <div className="rounded-lg bg-emerald-50 p-4">
            <p className="text-sm font-semibold text-emerald-800">
              Partner created — copy your API key now
            </p>
            <p className="mt-0.5 text-xs text-emerald-700">
              This key will never be shown again.
            </p>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-500">API Key</label>
            <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 p-3">
              <code className="flex-1 break-all font-mono text-xs text-gray-800">
                {created.apiKey}
              </code>
              <button
                onClick={handleCopy}
                className="shrink-0 rounded p-1.5 text-gray-500 hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                aria-label="Copy API key"
              >
                {copied ? (
                  <Check size={16} className="text-emerald-600" />
                ) : (
                  <ClipboardCopy size={16} />
                )}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-sm text-gray-600">
            <div>
              <span className="font-medium">Name:</span> {created.name}
            </div>
            <div>
              <span className="font-medium">Key prefix:</span>{' '}
              <span className="font-mono">{created.apiKeyPrefix}…</span>
            </div>
          </div>

          <Button className="w-full" onClick={handleClose}>
            Done
          </Button>
        </div>
      ) : (
        // ── Form state ───────────────────────────────────────────────────────
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="partner-name" className="mb-1.5 block text-sm font-medium text-gray-700">
              Name <span className="text-red-500">*</span>
            </label>
            <input
              id="partner-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Acme Corp"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label htmlFor="webhook-url" className="mb-1.5 block text-sm font-medium text-gray-700">
              Webhook URL <span className="text-gray-400 text-xs font-normal">(optional)</span>
            </label>
            <input
              id="webhook-url"
              type="url"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://example.com/webhooks/igs"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error.message}
            </p>
          )}

          <div className="flex justify-end gap-3 pt-1">
            <Button variant="secondary" type="button" onClick={handleClose}>
              Cancel
            </Button>
            <Button type="submit" loading={isPending}>
              Create Partner
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
