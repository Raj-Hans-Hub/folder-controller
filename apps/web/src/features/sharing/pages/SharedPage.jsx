import { useEffect, useState } from 'react';
import * as shareApi from '../api/shareApi.js';

export default function SharedPage() {
  const [shares, setShares] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [revoking, setRevoking] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await shareApi.listShares();
      setShares(data || []);
    } catch (err) {
      setError(err.message || 'Failed to load shares');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleRevoke = async (share) => {
    if (!window.confirm(`Revoke share of "${share.fileName}"? The link will stop working immediately.`)) {
      return;
    }
    setRevoking(share.id);
    try {
      await shareApi.revokeShare(share.id);
      setInfo('Share revoked');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setRevoking(null);
    }
  };

  const handleCopy = async (share) => {
    const url = `${window.location.origin}${share.shareUrl}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(share.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      const el = document.createElement('textarea');
      el.value = url;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopiedId(share.id);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Shared Files</h1>
        <p className="text-sm text-gray-600 mt-1">
          Manage files you&apos;ve shared via links.
        </p>
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700 flex justify-between">
          <span>{error}</span>
          <button onClick={() => setError('')} className="text-red-500">×</button>
        </div>
      )}
      {info && (
        <div className="mb-4 p-3 rounded-lg bg-green-50 border border-green-200 text-sm text-green-700 flex justify-between">
          <span>{info}</span>
          <button onClick={() => setInfo('')} className="text-green-500">×</button>
        </div>
      )}

      {loading ? (
        <div className="card p-8 text-center">
          <div className="inline-block w-8 h-8 border-4 border-brand-200 border-t-brand-600 rounded-full animate-spin"></div>
        </div>
      ) : shares.length === 0 ? (
        <div className="card p-12 text-center">
          <p className="text-sm text-gray-600">
            No shared files yet. Right-click a file in Files page → Share.
          </p>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                <th className="px-4 py-3 font-medium">File</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Accesses</th>
                <th className="px-4 py-3 font-medium">Expires</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {shares.map((share) => (
                <tr key={share.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <svg className="w-4 h-4 text-gray-400 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                        <path d="M4 2a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-4l-2-2H4z" />
                      </svg>
                      <div className="min-w-0">
                        <p className="font-medium text-gray-900 truncate">{share.fileName}</p>
                        {share.hasPassword && (
                          <p className="text-xs text-gray-500">🔒 Password protected</p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {share.expired ? (
                      <span className="text-xs px-2 py-0.5 rounded bg-red-100 text-red-700">Expired</span>
                    ) : (
                      <span className="text-xs px-2 py-0.5 rounded bg-green-100 text-green-700">Active</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right text-gray-600">{share.accessCount}</td>
                  <td className="px-4 py-3 text-gray-600 text-xs">
                    {share.expiresAt
                      ? new Date(share.expiresAt).toLocaleString()
                      : 'Never'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-2">
                      <button
                        onClick={() => handleCopy(share)}
                        className="text-sm text-brand-600 hover:text-brand-700"
                      >
                        {copiedId === share.id ? '✓ Copied' : 'Copy link'}
                      </button>
                      <button
                        onClick={() => handleRevoke(share)}
                        disabled={revoking === share.id}
                        className="text-sm text-red-600 hover:text-red-700 disabled:text-gray-400"
                      >
                        {revoking === share.id ? 'Revoking...' : 'Revoke'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}