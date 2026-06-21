import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Terminal } from 'lucide-react';
import { usePartnerAuth } from '../../contexts/PartnerAuthContext';
import { Button } from '../../components/ui/Button';

export default function ConsoleLandingPage() {
  const { setApiKey } = usePartnerAuth();
  const navigate = useNavigate();
  const [key, setKey] = useState('');
  const [error, setError] = useState('');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = key.trim();
    if (!trimmed.startsWith('igs_') || trimmed.length < 10) {
      setError('Enter a valid API key (starts with igs_)');
      return;
    }
    setApiKey(trimmed);
    navigate('/console/jobs');
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50">
      <div className="w-full max-w-md space-y-6 rounded-xl border border-gray-200 bg-white p-8 shadow-sm">
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-600">
            <Terminal size={22} className="text-white" />
          </div>
          <div className="text-center">
            <h1 className="text-xl font-semibold text-gray-900">Developer Console</h1>
            <p className="mt-1 text-sm text-gray-500">
              Enter your API key to access your jobs and integration settings.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">
              Partner API Key
            </label>
            <input
              type="text"
              value={key}
              onChange={(e) => { setKey(e.target.value); setError(''); }}
              placeholder="igs_..."
              className="w-full rounded-lg border border-gray-300 px-3 py-2 font-mono text-sm placeholder-gray-400 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              autoFocus
            />
            {error && <p className="mt-1.5 text-xs text-red-600">{error}</p>}
          </div>

          <Button type="submit" className="w-full !bg-emerald-600 hover:!bg-emerald-700">
            Access Console
          </Button>
        </form>

        <p className="text-center text-xs text-gray-400">
          Your API key was provided when your partner account was created.
        </p>
      </div>
    </div>
  );
}
