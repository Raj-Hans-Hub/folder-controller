import { useEffect, useState } from 'react';
import { listFolders } from '../../folders/api/foldersApi.js';
import * as filesApi from '../api/filesApi.js';

export default function FolderPickerModal({ mode, file, onClose, onComplete }) {
  const [folders, setFolders] = useState([]);
  const [selectedFolderId, setSelectedFolderId] = useState('');
  const [selectedPath, setSelectedPath] = useState('');
  const [subfolders, setSubfolders] = useState([]);
  const [loadingFolders, setLoadingFolders] = useState(true);
  const [loadingSubfolders, setLoadingSubfolders] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Load monitored folders on mount
  useEffect(() => {
    (async () => {
      try {
        const data = await listFolders();
        const all = data || [];
        const sameDevice = all.filter(
          (f) => f.deviceId === file.deviceId && f.status === 'active'
        );

        // Fallback: if deviceId mismatch, use ALL active folders (avoid blocking user)
        const usable = sameDevice.length > 0 ? sameDevice : all.filter((f) => f.status === 'active');

        setFolders(usable);

        // Prefer the current folder as default
        const current = usable.find((f) => f.id === file.folderId);
        if (current) {
          setSelectedFolderId(current.id);
        } else if (usable.length > 0) {
          setSelectedFolderId(usable[0].id);
        }
      } catch (err) {
        setError(err.message || 'Failed to load folders');
      } finally {
        setLoadingFolders(false);
      }
    })();
  }, [file.deviceId, file.folderId]);

  // Load subfolders for current folder + path
  useEffect(() => {
    if (!selectedFolderId) return;
    (async () => {
      setLoadingSubfolders(true);
      try {
        const data = await filesApi.listFiles({
          folderId: selectedFolderId,
          parentPath: selectedPath,
          type: 'folder',
          limit: 200
        });
        setSubfolders(data.items || []);
      } catch {
        setSubfolders([]);
      } finally {
        setLoadingSubfolders(false);
      }
    })();
  }, [selectedFolderId, selectedPath]);

  const isSourceFolder = selectedFolderId === file.folderId;
  const currentFolder = folders.find((f) => f.id === selectedFolderId);
  const pathSegments = selectedPath ? selectedPath.split('/') : [];

  const sameAsSource =
    selectedFolderId === file.folderId && selectedPath === '';

  const handleSubmit = async () => {
    if (!selectedFolderId) return;
    setSubmitting(true);
    setError('');
    try {
      const apiFn = mode === 'copy' ? filesApi.copyFile : filesApi.moveFile;
      const result = await apiFn(file.id, {
  destFolderId: selectedFolderId,
  destRelativePath: selectedPath || '',
  newName: undefined
});
      onComplete(result);
    } catch (err) {
      setError(err.message || `Failed to ${mode}`);
    } finally {
      setSubmitting(false);
    }
  };

  const enterSubfolder = (sub) => {
    const newPath = selectedPath ? `${selectedPath}/${sub.name}` : sub.name;
    setSelectedPath(newPath);
  };

  const goUp = () => {
    if (!selectedPath) return;
    const parts = selectedPath.split('/');
    parts.pop();
    setSelectedPath(parts.join('/'));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200">
          <h3 className="text-lg font-semibold text-gray-900">
            {mode === 'copy' ? 'Copy' : 'Move'} "{file.name}"
          </h3>
          <p className="text-xs text-gray-500 mt-1">
            Choose destination folder and path
          </p>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto p-6">
          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}

          {loadingFolders ? (
            <div className="text-center py-8">
              <div className="inline-block w-8 h-8 border-4 border-brand-200 border-t-brand-600 rounded-full animate-spin"></div>
            </div>
          ) : folders.length === 0 ? (
            <div className="text-center py-8 text-sm text-gray-600">
              No active monitored folders on this PC. Add a folder first.
            </div>
          ) : (
            <>
              {/* Destination folder selector — always show */}
              <div className="mb-4">
                <label className="label">Destination folder</label>
                <select
                  value={selectedFolderId}
                  onChange={(e) => {
                    setSelectedFolderId(e.target.value);
                    setSelectedPath('');
                  }}
                  className="input"
                >
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label} — {f.path}
                      {f.id === file.folderId ? ' (current)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Breadcrumb navigation within destination */}
              {currentFolder && (
                <div className="mb-3 p-3 bg-gray-50 rounded-lg">
                  <div className="flex items-center flex-wrap gap-1 text-sm">
                    <button
                      onClick={() => setSelectedPath('')}
                      className={`px-2 py-0.5 rounded hover:bg-white ${
                        !selectedPath ? 'font-semibold text-gray-900' : 'text-gray-600'
                      }`}
                    >
                      📁 {currentFolder.label} (root)
                    </button>
                    {pathSegments.map((seg, idx) => {
                      const pathAtLevel = pathSegments.slice(0, idx + 1).join('/');
                      const isLast = idx === pathSegments.length - 1;
                      return (
                        <span key={idx} className="flex items-center gap-1">
                          <span className="text-gray-400">/</span>
                          <button
                            onClick={() => setSelectedPath(pathAtLevel)}
                            className={`px-2 py-0.5 rounded hover:bg-white ${
                              isLast ? 'font-semibold text-gray-900' : 'text-gray-600'
                            }`}
                          >
                            {seg}
                          </button>
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Subfolder list */}
              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <div className="px-3 py-2 bg-gray-50 text-xs font-medium text-gray-600 uppercase tracking-wide flex justify-between items-center">
                  <span>Subfolders in {currentFolder?.label || 'folder'}</span>
                  {selectedPath && (
                    <button
                      onClick={goUp}
                      className="text-brand-600 hover:text-brand-700 normal-case font-medium"
                    >
                      ↑ Up
                    </button>
                  )}
                </div>
                {loadingSubfolders ? (
                  <div className="p-4 text-center text-sm text-gray-500">Loading...</div>
                ) : subfolders.length === 0 ? (
                  <div className="p-4 text-center text-sm text-gray-500">
                    {selectedPath
                      ? 'No subfolders here. You can copy/move to this folder.'
                      : 'No subfolders in root. You can copy/move to root.'}
                  </div>
                ) : (
                  <ul className="divide-y divide-gray-100 max-h-60 overflow-auto">
                    {subfolders.map((sub) => (
                      <li key={sub.id}>
                        <button
                          onClick={() => enterSubfolder(sub)}
                          className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50 flex items-center gap-2"
                        >
                          <svg
                            className="w-4 h-4 text-amber-500"
                            fill="currentColor"
                            viewBox="0 0 20 20"
                          >
                            <path d="M2 6a2 2 0 012-2h4l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" />
                          </svg>
                          <span className="font-medium text-gray-900">{sub.name}</span>
                          <span className="ml-auto text-gray-400">›</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Same folder warning */}
              {sameAsSource && mode === 'move' && (
                <div className="mt-3 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  ⚠️ <strong>Cannot move to the same location.</strong> Choose a subfolder or different folder.
                </div>
              )}
              {sameAsSource && mode === 'copy' && (
                <div className="mt-3 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  ℹ️ Copying to the <strong>same folder</strong>. A copy with a new name (e.g., "file (copy).txt") will be created.
                </div>
              )}

              {/* Destination preview */}
              <div className="mt-4 text-xs text-gray-500">
                Destination:{' '}
                <span className="font-mono text-gray-900 break-all">
                  {currentFolder?.path || ''}
                  {selectedPath ? `\\${selectedPath.replace(/\//g, '\\')}` : ''}
                  \\{file.name}
                </span>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-2">
          <button onClick={onClose} disabled={submitting} className="btn-secondary">
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={
              submitting ||
              !selectedFolderId ||
              folders.length === 0 ||
              (sameAsSource && mode === 'move')
            }
            className="btn-primary"
          >
            {submitting
              ? mode === 'copy'
                ? 'Copying...'
                : 'Moving...'
              : mode === 'copy'
              ? 'Copy Here'
              : 'Move Here'}
          </button>
        </div>
      </div>
    </div>
  );
}