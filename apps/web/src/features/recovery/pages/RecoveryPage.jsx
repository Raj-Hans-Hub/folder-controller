import { useEffect, useState } from 'react';
import { listFolders } from '../../folders/api/foldersApi.js';
import * as recoveryApi from '../api/recoveryApi.js';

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

export default function RecoveryPage() {
  const [folders, setFolders] = useState([]);
  const [selectedFolderId, setSelectedFolderId] = useState('');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [restoringId, setRestoringId] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const data = await listFolders();
        const active = (data || []).filter((f) => f.status === 'active');
        setFolders(active);
        if (active.length > 0) setSelectedFolderId(active[0].id);
      } catch (err) {
        setError(err.message || 'Failed to load folders');
      }
    })();
  }, []);

  const loadItems = async () => {
    if (!selectedFolderId) return;
    setLoading(true);
    setError('');
    try {
      const data = await recoveryApi.listQuarantined(selectedFolderId);
      setItems(data.items || []);
    } catch (err) {
      setError(err.message || 'Failed to load quarantine');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedFolderId) loadItems();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedFolderId]);

  const handleRestore = async (item) => {
    if (
      !window.confirm(
        `Restore "${item.originalName}" to its original location?\n\n${
          item.originalRelativePath || 'Unknown path'
        }`
      )
    )
      return;

    setRestoringId(item.quarantinedFileName);
    setError('');
    setInfo('');
    try {
      const result = await recoveryApi.restoreQuarantined(
        selectedFolderId,
        item.quarantinedFileName
      );
      setInfo(
        result.renamed
          ? `Restored as "${result.restoredRelativePath}" (renamed due to conflict)`
          : `Restored to "${result.restoredRelativePath}"`
      );
      await loadItems();
    } catch (err) {
      setError(err.message || 'Failed to restore');
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Recovery Center</h1>
        <p className="text-sm text-gray-600 mt-1">
          Restore files that were deleted from your monitored folders.
        </p>
      </div>

      {folders.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="text-sm text-gray-600">
            No active monitored folders. Add a folder first.
          </p>
        </div>
      ) : (
        <>
          <div className="card p-4 mb-4">
            <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
              <label className="text-sm font-medium text-gray-700 sm:w-32">
                Folder:
              </label>
              <select
                value={selectedFolderId}
                onChange={(e) => setSelectedFolderId(e.target.value)}
                className="input flex-1"
              >
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label} — {f.path}
                  </option>
                ))}
              </select>
              <button onClick={loadItems} className="btn-secondary whitespace-nowrap">
                Refresh
              </button>
            </div>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700 flex justify-between">
              <span>{error}</span>
              <button onClick={() => setError('')} className="text-red-500">
                ×
              </button>
            </div>
          )}
          {info && (
            <div className="mb-4 p-3 rounded-lg bg-green-50 border border-green-200 text-sm text-green-700 flex justify-between">
              <span>{info}</span>
              <button onClick={() => setInfo('')} className="text-green-500">
                ×
              </button>
            </div>
          )}

          {loading ? (
            <div className="card p-8 text-center">
              <div className="inline-block w-8 h-8 border-4 border-brand-200 border-t-brand-600 rounded-full animate-spin"></div>
            </div>
          ) : items.length === 0 ? (
            <div className="card p-12 text-center">
              <p className="text-sm text-gray-600">
                No deleted files in quarantine. Files moved to quarantine will appear here.
              </p>
            </div>
          ) : (
            <div className="card overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Name</th>
                    <th className="px-4 py-3 font-medium">Original Path</th>
                    <th className="px-4 py-3 font-medium text-right">Size</th>
                    <th className="px-4 py-3 font-medium">Deleted At</th>
                    <th className="px-4 py-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {items.map((item) => (
                    <tr key={item.quarantinedFileName} className="hover:bg-gray-50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {item.isDirectory ? (
                            <svg
                              className="w-5 h-5 text-amber-500 shrink-0"
                              fill="currentColor"
                              viewBox="0 0 20 20"
                            >
                              <path d="M2 6a2 2 0 012-2h4l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" />
                            </svg>
                          ) : (
                            <svg
                              className="w-5 h-5 text-gray-400 shrink-0"
                              fill="currentColor"
                              viewBox="0 0 20 20"
                            >
                              <path d="M4 2a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-4l-2-2H4z" />
                            </svg>
                          )}
                          <span className="font-medium text-gray-900 truncate">
                            {item.originalName}
                          </span>
                          {!item.hasMetadata && (
                            <span
                              className="text-xs px-1.5 py-0.5 rounded bg-amber-100 text-amber-800"
                              title="Metadata missing — cannot restore"
                            >
                              no-meta
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-gray-600 font-mono text-xs truncate">
                        {item.originalRelativePath || '—'}
                      </td>
                      <td className="px-4 py-3 text-right text-gray-600">
                        {item.isDirectory ? '—' : formatBytes(item.sizeBytes)}
                      </td>
                      <td className="px-4 py-3 text-gray-600 text-xs">
                        {new Date(item.quarantinedAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => handleRestore(item)}
                          disabled={
                            restoringId === item.quarantinedFileName || !item.hasMetadata
                          }
                          className="text-sm font-medium text-brand-600 hover:text-brand-700 disabled:text-gray-400 disabled:cursor-not-allowed"
                          title={
                            !item.hasMetadata
                              ? 'Metadata missing — restore not possible'
                              : 'Restore this item'
                          }
                        >
                          {restoringId === item.quarantinedFileName
                            ? 'Restoring...'
                            : 'Restore'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <p className="mt-4 text-xs text-gray-500 text-center">
            {items.length} item{items.length !== 1 ? 's' : ''} in quarantine
          </p>
        </>
      )}
    </div>
  );
}