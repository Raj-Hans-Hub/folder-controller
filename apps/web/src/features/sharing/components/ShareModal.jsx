import { useState } from 'react';
import * as shareApi from '../api/shareApi.js';

const EXPIRY_OPTIONS = [
  { label: '1 hour', value: 1 },
  { label: '24 hours', value: 24 },
  { label: '7 days', value: 168 },
  { label: '30 days', value: 720 },
  { label: 'Never', value: null }
];

export default function ShareModal({ file, onClose }) {
  const [expiry, setExpiry] = useState(24);
  const [password, setPassword] = useState('');
  const [usePassword, setUsePassword] = useState(false);
  const [allowDownload, setAllowDownload] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState(null);
  const [copied, setCopied] = useState(false);

  const shareUrl = created
    ? `${window.location.origin}${created.shareUrl}`
    : null;

  const handleCreate = async () => {
    setLoading(true);
    setError('');
    try {
      const result = await shareApi.createShare({
        fileId: file.id,
        expiresInHours: expiry,
        password: usePassword ? password : null,
        permissions: { read: true, download: allowDownload }
      });
      setCreated(result);
    } catch (err) {
      setError(err.message || 'Failed to create share');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const el = document.createElement('textarea');
      el.value = shareUrl;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-xl max-w-lg w-full p-6">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Share "{file.name}"</h3>
            <p className="text-xs text-gray-500 mt-1">Create a shareable link</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            ×
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}

        {!created ? (
          <>
            <div className="space-y-4">
              <div>
                <label className="label">Link expires after</label>
                <select
                  value={expiry === null ? 'never' : String(expiry)}
                  onChange={(e) =>
                    setExpiry(e.target.value === 'never' ? null : Number(e.target.value))
                  }
                  className="input"
                >
                  {EXPIRY_OPTIONS.map((opt) => (
                    <option key={String(opt.value)} value={opt.value === null ? 'never' : String(opt.value)}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={usePassword}
                    onChange={(e) => setUsePassword(e.target.checked)}
                    className="rounded"
                  />
                  <span className="text-sm font-medium text-gray-700">Password protect</span>
                </label>
                {usePassword && (
                  <input
                    type="text"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="input mt-2"
                    autoFocus
                  />
                )}
              </div>

              <div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowDownload}
                    onChange={(e) => setAllowDownload(e.target.checked)}
                    className="rounded"
                  />
                  <span className="text-sm font-medium text-gray-700">
                    Allow download (uncheck for view-only)
                  </span>
                </label>
              </div>

              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
                <strong>Note:</strong> Anyone with the link can access this file
                {usePassword ? ' (password required)' : ''}. Revoke the share anytime.
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button onClick={onClose} className="btn-secondary" disabled={loading}>
                Cancel
              </button>
              <button
                onClick={handleCreate}
                className="btn-primary"
                disabled={loading || (usePassword && !password)}
              >
                {loading ? 'Creating...' : 'Create Share Link'}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="mb-4 p-3 rounded-lg bg-green-50 border border-green-200 text-sm text-green-700">
              Share link created!
            </div>

            <label className="label">Share URL</label>
            <div className="flex gap-2 mb-4">
              <input
                readOnly
                value={shareUrl}
                className="input font-mono text-xs"
                onFocus={(e) => e.target.select()}
              />
              <button
                onClick={handleCopy}
                className={`btn whitespace-nowrap ${
                  copied ? 'bg-green-600 text-white' : 'bg-brand-600 text-white hover:bg-brand-700'
                }`}
              >
                {copied ? '✓ Copied' : 'Copy'}
              </button>
            </div>

            <div className="text-xs text-gray-500 mb-4">
              {created.share.hasPassword && <p>🔒 Password protected</p>}
              {created.share.expiresAt && (
                <p>⏰ Expires: {new Date(created.share.expiresAt).toLocaleString()}</p>
              )}
              {!created.share.expiresAt && <p>♾️ Never expires</p>}
            </div>

            <div className="flex justify-end">
              <button onClick={onClose} className="btn-secondary">
                Done
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}