import { useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { v4 as uuidv4 } from 'uuid';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { CheckCircle, Upload, X, FileText } from 'lucide-react';

interface SubmitResult {
  jobId: string;
  status: string;
  createdAt: string;
  idempotent: boolean;
}

export default function SubmitJobPage() {
  const [apiKey, setApiKey] = useState('');
  const [metadataJson, setMetadataJson] = useState('{\n  \n}');
  const [files, setFiles] = useState<File[]>([]);
  const [idempotencyKey] = useState(() => uuidv4());
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleFilePick(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []);
    setFiles((prev) => {
      const existing = new Set(prev.map((f) => f.name));
      return [...prev, ...picked.filter((f) => !existing.has(f.name))];
    });
    e.target.value = '';
  }

  function removeFile(name: string) {
    setFiles((prev) => prev.filter((f) => f.name !== name));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);

    if (!apiKey.trim()) { setError('Partner API key is required'); return; }
    if (files.length === 0) { setError('At least one file is required'); return; }

    let metadata: Record<string, unknown>;
    try {
      metadata = JSON.parse(metadataJson);
    } catch {
      setError('Metadata is not valid JSON');
      return;
    }

    setLoading(true);
    try {
      const form = new FormData();
      form.append('metadata', JSON.stringify(metadata));
      files.forEach((f) => form.append('files', f));

      const baseUrl = import.meta.env.VITE_API_URL ?? '';
      const { data } = await axios.post<SubmitResult>(`${baseUrl}/v1/jobs`, form, {
        headers: {
          'X-API-Key': apiKey.trim(),
          'Idempotency-Key': idempotencyKey,
        },
      });

      setResult(data);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string; error?: { message?: string } } } })
          ?.response?.data?.error?.message ??
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        (err as Error).message ??
        'Unknown error';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  if (result) {
    return (
      <div>
        <h1 className="mb-6 text-xl font-semibold text-gray-900">Submit Job</h1>
        <Card>
          <div className="flex flex-col items-center gap-4 py-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-green-100">
              <CheckCircle className="h-6 w-6 text-green-600" />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-900">
                {result.idempotent ? 'Duplicate — existing job returned' : 'Job submitted successfully'}
              </p>
              <p className="mt-1 font-mono text-xs text-gray-500">{result.jobId}</p>
            </div>
            <div className="flex gap-3">
              <Link to={`/jobs/${result.jobId}`}>
                <Button variant="primary">View Job</Button>
              </Link>
              <Button variant="secondary" onClick={() => setResult(null)}>
                Submit Another
              </Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div>
      <h1 className="mb-6 text-xl font-semibold text-gray-900">Submit Job</h1>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* API Key */}
        <Card>
          <h2 className="mb-3 text-sm font-medium text-gray-700">Partner API Key</h2>
          <input
            type="text"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="igs_..."
            className="w-full rounded-lg border border-gray-300 px-3 py-2 font-mono text-sm placeholder-gray-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
          <p className="mt-1.5 text-xs text-gray-400">
            Copy this from when the partner was created (shown once at creation).
          </p>
        </Card>

        {/* Files */}
        <Card>
          <h2 className="mb-3 text-sm font-medium text-gray-700">Files</h2>

          {files.length > 0 && (
            <ul className="mb-3 space-y-1.5">
              {files.map((f) => (
                <li
                  key={f.name}
                  className="flex items-center gap-2 rounded-lg border border-gray-100 bg-gray-50 px-3 py-2"
                >
                  <FileText size={14} className="shrink-0 text-gray-400" />
                  <span className="flex-1 truncate text-xs text-gray-700">{f.name}</span>
                  <span className="shrink-0 text-xs text-gray-400">
                    {(f.size / 1024).toFixed(1)} KB
                  </span>
                  <button
                    type="button"
                    onClick={() => removeFile(f.name)}
                    className="shrink-0 text-gray-400 hover:text-red-500"
                  >
                    <X size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-gray-300 px-4 py-3 text-sm text-gray-500 hover:border-indigo-400 hover:text-indigo-600"
          >
            <Upload size={16} />
            Choose files
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            onChange={handleFilePick}
            className="hidden"
          />
        </Card>

        {/* Metadata */}
        <Card>
          <h2 className="mb-3 text-sm font-medium text-gray-700">Metadata (JSON)</h2>
          <textarea
            value={metadataJson}
            onChange={(e) => setMetadataJson(e.target.value)}
            rows={6}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 font-mono text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            spellCheck={false}
          />
        </Card>

        {/* Idempotency key (read-only info) */}
        <div className="flex items-center gap-2 rounded-lg bg-gray-50 px-3 py-2">
          <span className="text-xs text-gray-400">Idempotency key:</span>
          <span className="font-mono text-xs text-gray-600">{idempotencyKey}</span>
        </div>

        {error && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        <Button type="submit" loading={loading} className="w-full">
          Submit Job
        </Button>
      </form>
    </div>
  );
}
