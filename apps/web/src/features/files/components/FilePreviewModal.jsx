import { useEffect, useState } from 'react';
import * as filesApi from '../api/filesApi.js';

function formatBytes(n) {
  if (!n) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export default function FilePreviewModal({ file, onClose, onSaved }) {
  const [content, setContent] = useState('');
  const [originalContent, setOriginalContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [sizeBytes, setSizeBytes] = useState(0);
  const [modifiedAt, setModifiedAt] = useState(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError('');
      try {
        const data = await filesApi.readFileContent(file.id);
        setContent(data.content);
        setOriginalContent(data.content);
        setSizeBytes(data.sizeBytes);
        setModifiedAt(data.modifiedAt);
      } catch (err) {
        setError(err.message || 'Failed to load file');
      } finally {
        setLoading(false);
      }
    })();
  }, [file.id]);

  const isDirty = content !== originalContent;

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      const result = await filesApi.writeFileContent(file.id, content);
      setOriginalContent(content);
      setSizeBytes(result.sizeBytes);
      setModifiedAt(result.modifiedAt);
      setEditing(false);
      if (onSaved) onSaved();
    } catch (err) {
      setError(err.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const handleClose = () => {
    if (isDirty) {
      if (!window.confirm('You have unsaved changes. Close anyway?')) return;
    }
    onClose();
  };

  const handleCancel = () => {
    setContent(originalContent);
    setEditing(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200 flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-semibold text-gray-900 truncate">
                {file.name}
              </h3>
              {isDirty && (
                <span className="text-xs px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-medium">
                  Unsaved
                </span>
              )}
            </div>
            <p className="text-xs text-gray-500 font-mono truncate mt-0.5">
              {file.relativePath}
            </p>
            <p className="text-xs text-gray-500 mt-1">
              {formatBytes(sizeBytes)} •{' '}
              {modifiedAt ? new Date(modifiedAt).toLocaleString() : '—'}
            </p>
          </div>
          <button
            onClick={handleClose}
            className="text-gray-400 hover:text-gray-600 flex-shrink-0"
            aria-label="Close"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto p-6">
          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}

          {loading ? (
            <div className="text-center py-12">
              <div className="inline-block w-8 h-8 border-4 border-brand-200 border-t-brand-600 rounded-full animate-spin"></div>
              <p className="mt-3 text-sm text-gray-600">Loading...</p>
            </div>
          ) : editing ? (
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full h-[60vh] font-mono text-sm p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
              spellCheck={false}
            />
          ) : (
            <pre className="font-mono text-sm bg-gray-50 p-4 rounded-lg whitespace-pre-wrap break-words border border-gray-200 min-h-[300px] max-h-[60vh] overflow-auto">
              {content || <span className="text-gray-400 italic">Empty file</span>}
            </pre>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-200 flex justify-between items-center gap-2">
          <div className="text-xs text-gray-500">
            {editing ? 'Editing mode' : 'Preview mode'}
          </div>
          <div className="flex gap-2">
            {!loading && !editing && (
              <button
                onClick={() => setEditing(true)}
                className="btn-primary"
                disabled={!!error}
              >
                Edit
              </button>
            )}
            {editing && (
              <>
                <button
                  onClick={handleCancel}
                  disabled={saving}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving || !isDirty}
                  className="btn-primary"
                >
                  {saving ? 'Saving...' : 'Save'}
                </button>
              </>
            )}
            {!editing && (
              <button onClick={handleClose} className="btn-secondary">
                Close
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}