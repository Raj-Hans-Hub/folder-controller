import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listFolders, addFolder, removeFolder } from '../api/foldersApi.js';
import { listDevices } from '../../devices/api/devicesApi.js';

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

export default function FoldersPage() {
  const [devices, setDevices] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [folders, setFolders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const data = await listDevices();
        setDevices(data.devices || []);
        if (data.devices?.length > 0) {
          const online = data.devices.find((d) => d.status === 'online');
          setSelectedDeviceId((online || data.devices[0]).id);
        }
      } catch (err) {
        setError(err.message || 'Failed to load devices');
      }
    })();
  }, []);

  const loadFolders = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await listFolders({ deviceId: selectedDeviceId || undefined });
      setFolders(data || []);
    } catch (err) {
      setError(err.message || 'Failed to load folders');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedDeviceId !== undefined) loadFolders();
  }, [selectedDeviceId]);

  const handleRemove = async (folderId) => {
    if (!window.confirm('Stop monitoring this folder?')) return;
    setBusy(true);
    try {
      await removeFolder(folderId);
      setFolders((prev) => prev.filter((f) => f.id !== folderId));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Monitored Folders</h1>
          <p className="text-sm text-gray-600 mt-1">
            Folders on your PCs that are being tracked.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {devices.length > 1 && (
            <select
              value={selectedDeviceId}
              onChange={(e) => setSelectedDeviceId(e.target.value)}
              className="input"
            >
              {devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.deviceName} ({d.status})
                </option>
              ))}
            </select>
          )}
          <button
            onClick={() => setShowAdd(true)}
            disabled={!selectedDeviceId}
            className="btn-primary whitespace-nowrap"
          >
            + Add Folder
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="card p-8 text-center">
          <div className="inline-block w-8 h-8 border-4 border-brand-200 border-t-brand-600 rounded-full animate-spin"></div>
        </div>
      ) : folders.length === 0 ? (
        <div className="card p-12 text-center">
          <h2 className="text-lg font-semibold text-gray-900 mb-2">No folders monitored</h2>
          <p className="text-sm text-gray-600 max-w-md mx-auto mb-6">
            Add a folder on your PC to start tracking changes.
          </p>
          <button onClick={() => setShowAdd(true)} className="btn-primary">
            Add Your First Folder
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {folders.map((folder) => (
            <div key={folder.id} className="card p-5 flex flex-col">
              <div className="flex items-start justify-between mb-3">
                <span
                  className={`px-2 py-0.5 text-xs font-medium rounded ${
                    folder.status === 'active'
                      ? 'bg-green-100 text-green-700'
                      : folder.status === 'error'
                      ? 'bg-red-100 text-red-700'
                      : 'bg-gray-100 text-gray-700'
                  }`}
                >
                  {folder.status}
                </span>
                <button
                  onClick={() => handleRemove(folder.id)}
                  disabled={busy}
                  className="text-gray-400 hover:text-red-600"
                >
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                    />
                  </svg>
                </button>
              </div>
              <h3 className="text-base font-semibold text-gray-900 truncate">
                {folder.label}
              </h3>
              <p className="text-xs text-gray-500 font-mono truncate mb-4">
                {folder.path}
              </p>
              <div className="mt-auto grid grid-cols-2 gap-2 text-xs">
                <div>
                  <p className="text-gray-500">Files</p>
                  <p className="font-medium text-gray-900">{folder.stats?.fileCount || 0}</p>
                </div>
                <div>
                  <p className="text-gray-500">Size</p>
                  <p className="font-medium text-gray-900">
                    {formatBytes(folder.stats?.totalSizeBytes)}
                  </p>
                </div>
              </div>
              <Link
                to={`/folders/${folder.id}/files`}
                className="btn-secondary text-sm mt-4 w-full"
              >
                Browse Files
              </Link>
              {folder.statusMessage && (
                <p className="mt-2 text-xs text-red-600">{folder.statusMessage}</p>
              )}
            </div>
          ))}
        </div>
      )}

      {showAdd && (
        <AddFolderModal
          devices={devices}
          defaultDeviceId={selectedDeviceId}
          onClose={() => setShowAdd(false)}
          onAdded={() => {
            setShowAdd(false);
            loadFolders();
          }}
        />
      )}
    </div>
  );
}

function AddFolderModal({ devices, defaultDeviceId, onClose, onAdded }) {
  const [deviceId, setDeviceId] = useState(defaultDeviceId);
  const [folderPath, setFolderPath] = useState('');
  const [label, setLabel] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
const handleSubmit = async (e) => {
  e.preventDefault();
  setError('');

  // Basic client-side validation
  const trimmed = folderPath.trim();
  if (!trimmed) {
    setError('Please enter a folder path');
    return;
  }
  // Windows path: X:\... or X:/...
  if (!/^[A-Za-z]:[\\/]/.test(trimmed)) {
    setError('Invalid path. Use format: D:\\FolderName or D:/FolderName');
    return;
  }

  setLoading(true);
  try {
    await addFolder({
      deviceId,
      path: trimmed,
      label: label || trimmed.split(/[\\/]/).filter(Boolean).pop()
    });
    onAdded();
  } catch (err) {
    setError(err.message || 'Failed to add folder');
  } finally {
    setLoading(false);
  }
};

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Add a folder</h3>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="space-y-4">
            <div>
              <label className="label">PC</label>
              <select
                value={deviceId}
                onChange={(e) => setDeviceId(e.target.value)}
                className="input"
              >
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.deviceName} ({d.status})
                  </option>
                ))}
              </select>
            </div>

            <div>
          <input
  type="text"
  value={folderPath}
  onChange={(e) => setFolderPath(e.target.value)}
  placeholder="D:\Projects  or  D:/Projects"
  className="input font-mono"
  autoComplete="off"
/>
<p className="mt-1 text-xs text-gray-500">
  Full path on the PC. Must exist. Format: <code>D:\FolderName</code> or <code>D:/FolderName</code>
</p>
              <p className="mt-1 text-xs text-gray-500">
                Full path on the PC. System folders not allowed.
              </p>
            </div>

            <div>
              <label className="label">Label (optional)</label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="My Projects"
                className="input"
              />
            </div>
          </div>

          <div className="mt-6 flex justify-end gap-2">
            <button type="button" onClick={onClose} className="btn-secondary" disabled={loading}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={loading || !folderPath}>
              {loading ? 'Adding...' : 'Add Folder'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}