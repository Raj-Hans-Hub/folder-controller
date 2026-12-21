import { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { getFolder } from '../../folders/api/foldersApi.js';
import * as filesApi from '../api/filesApi.js';
import FilePreviewModal from '../components/FilePreviewModal.jsx';
import FolderPickerModal from '../components/FolderPickerModal.jsx';
import UploadModal from '../components/UploadModal.jsx';
import MediaPreviewModal from '../components/MediaPreviewModal.jsx';
import Breadcrumb from '../components/Breadcrumb.jsx';
import ShareModal from '../../sharing/components/ShareModal.jsx'; // ✅ Naya import

const TEXT_EXTENSIONS = new Set([
  '.txt', '.md', '.json', '.js', '.jsx', '.ts', '.tsx',
  '.html', '.htm', '.css', '.scss', '.php', '.sql', '.xml',
  '.csv', '.log', '.env', '.yml', '.yaml', '.ini', '.conf',
  '.gitignore', '.sh', '.bat', '.py', '.rb', '.go', '.rs',
  '.java', '.c', '.cpp', '.h', '.hpp', '.swift', '.kt',
  '.vue', '.svelte'
]);

const IMAGE_EXTENSIONS = new Set([
  '.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.bmp', '.ico'
]);
const VIDEO_EXTENSIONS = new Set(['.mp4', '.webm', '.mov', '.mkv', '.avi']);
const AUDIO_EXTENSIONS = new Set(['.mp3', '.wav', '.m4a', '.ogg', '.flac']);

const POLL_INTERVAL_MS = 5000;

function extOf(name) {
  if (!name) return '';
  return '.' + name.split('.').pop().toLowerCase();
}

function isPreviewable(item) {
  if (item.type === 'folder') return false;
  if (!item.name) return false;
  const ext = extOf(item.name);
  if (TEXT_EXTENSIONS.has(ext)) return true;
  if (IMAGE_EXTENSIONS.has(ext) || VIDEO_EXTENSIONS.has(ext) || AUDIO_EXTENSIONS.has(ext)) {
    return true;
  }
  const base = item.name.toLowerCase();
  if (['.gitignore', '.env', 'dockerfile', 'makefile'].includes(base)) return true;
  return false;
}

function isTextItem(item) {
  if (!item.name) return false;
  const ext = extOf(item.name);
  if (TEXT_EXTENSIONS.has(ext)) return true;
  const base = item.name.toLowerCase();
  if (['.gitignore', '.env', 'dockerfile', 'makefile'].includes(base)) return true;
  return false;
}

function isMediaItem(item) {
  if (!item.name) return false;
  const ext = extOf(item.name);
  return IMAGE_EXTENSIONS.has(ext) || VIDEO_EXTENSIONS.has(ext) || AUDIO_EXTENSIONS.has(ext);
}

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

function fileIcon(item) {
  if (item.type === 'folder') {
    return (
      <svg className="w-5 h-5 text-amber-500" fill="currentColor" viewBox="0 0 20 20">
        <path d="M2 6a2 2 0 012-2h4l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" />
      </svg>
    );
  }
  return (
    <svg className="w-5 h-5 text-gray-400" fill="currentColor" viewBox="0 0 20 20">
      <path d="M4 2a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-4l-2-2H4z" />
    </svg>
  );
}

export default function FilesPage() {
  const { folderId } = useParams();
  const [folder, setFolder] = useState(null);
  const [files, setFiles] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [contextMenu, setContextMenu] = useState(null);
  const [busy, setBusy] = useState(false);
  const [previewFile, setPreviewFile] = useState(null);
  const [mediaFile, setMediaFile] = useState(null);
  const [currentPath, setCurrentPath] = useState('');

  const [showNewFile, setShowNewFile] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [newFileType, setNewFileType] = useState('file');

  const [renameTarget, setRenameTarget] = useState(null);
  const [renameValue, setRenameValue] = useState('');

  const [transferModal, setTransferModal] = useState(null);
  const [showUpload, setShowUpload] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);
  const [lockingId, setLockingId] = useState(null);
  const [hidingId, setHidingId] = useState(null);
  const [shareFile, setShareFile] = useState(null); // ✅ Naya state

  const fetchIdRef = useRef(0);
  const isMountedRef = useRef(true);
  const pollTimerRef = useRef(null);

  const load = useCallback(
    async ({ silent = false } = {}) => {
      const myFetchId = ++fetchIdRef.current;
      if (!silent) setLoading(true);
      try {
        const [folderData, filesData] = await Promise.all([
          getFolder(folderId),
          filesApi.listFiles({
            folderId,
            parentPath: currentPath,
            search: search || undefined,
            type: typeFilter
          })
        ]);
        if (!isMountedRef.current || myFetchId !== fetchIdRef.current) return;
        setFolder(folderData);
        setFiles(filesData.items || []);
        setTotal(filesData.total || 0);
        setError('');
      } catch (err) {
        if (!isMountedRef.current || myFetchId !== fetchIdRef.current) return;
        if (!silent) setError(err.message || 'Failed to load files');
      } finally {
        if (isMountedRef.current && myFetchId === fetchIdRef.current) {
          if (!silent) setLoading(false);
        }
      }
    },
    [folderId, currentPath, search, typeFilter]
  );

  useEffect(() => {
    isMountedRef.current = true;
    load();
    return () => {
      isMountedRef.current = false;
    };
  }, [load]);

  useEffect(() => {
    const t = setTimeout(() => {
      load({ silent: false });
    }, 300);
    return () => clearTimeout(t);
  }, [search, typeFilter, load]);

  useEffect(() => {
    const tick = () => {
      if (document.hidden) return;
      if (busy || downloadingId || lockingId || hidingId) return;
      if (previewFile || mediaFile || showNewFile || renameTarget || transferModal || showUpload || shareFile) return;
      load({ silent: true });
    };

    pollTimerRef.current = setInterval(tick, POLL_INTERVAL_MS);
    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, [
    load,
    busy,
    previewFile,
    mediaFile,
    showNewFile,
    renameTarget,
    transferModal,
    showUpload,
    downloadingId,
    lockingId,
    hidingId,
    shareFile
  ]);

  useEffect(() => {
    const handler = () => setContextMenu(null);
    window.addEventListener('click', handler);
    window.addEventListener('scroll', handler, true);
    return () => {
      window.removeEventListener('click', handler);
      window.removeEventListener('scroll', handler, true);
    };
  }, []);

  const openItemPreview = (item) => {
    if (item.isLocked) {
      setError(`"${item.name}" is locked. Unlock it first to preview.`);
      return;
    }
    if (isTextItem(item)) setPreviewFile(item);
    else if (isMediaItem(item)) setMediaFile(item);
  };

  const handleRowClick = (item) => {
    if (item.type === 'folder') {
      const newPath = item.relativePath.replace(/\\/g, '/');
      setCurrentPath(newPath);
      setSearch('');
      return;
    }
    openItemPreview(item);
  };

  const handleContextMenu = (e, file) => {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, file });
  };

  const handleNavigate = (newPath) => {
    setCurrentPath(newPath);
    setSearch('');
  };

  const handleRename = async () => {
  if (!renameValue.trim() || !renameTarget) return;
  setBusy(true);
  setError('');
  try {
    const result = await filesApi.renameFile(renameTarget.id, renameValue.trim());

    if (result.queued) {
      setInfo(`Action queued: Rename "${renameTarget.name}" to "${renameValue}". Will complete when PC reconnects.`);
    } else {
      setInfo(`Renamed to "${renameValue}"`);
    }

    setRenameTarget(null);
    setRenameValue('');
    await load({ silent: true });
  } catch (err) {
    setError(err.message);
  } finally {
    setBusy(false);
  }
};
  const handleDelete = async (file) => {
  if (
    !window.confirm(
      `Delete "${file.name}"?\n\nIt will be moved to quarantine and can be restored later.`
    )
  ) {
    return;
  }
  setBusy(true);
  setError('');
  try {
    const result = await filesApi.deleteFile(file.id);

    if (result.queued) {
      setInfo(`Action queued: Delete "${file.name}". Will complete when PC reconnects.`);
    } else {
      setInfo(`"${file.name}" moved to quarantine`);
    }

    await load({ silent: true });
  } catch (err) {
    setError(err.message);
  } finally {
    setBusy(false);
  }
};

 const handleCreate = async () => {
  if (!newFileName.trim()) return;
  setBusy(true);
  setError('');
  try {
    const result = await filesApi.createFileItem({
      folderId,
      parentRelativePath: currentPath,
      name: newFileName.trim(),
      type: newFileType,
      content: ''
    });

    if (result.queued) {
      setInfo(`Action queued: Create "${newFileName}". Will complete when PC reconnects.`);
    } else {
      setInfo(`Created "${newFileName}"`);
    }

    setShowNewFile(false);
    setNewFileName('');
    setNewFileType('file');
    await load({ silent: true });
  } catch (err) {
    setError(err.message);
  } finally {
    setBusy(false);
  }
};
  const handleTransferComplete = async () => {
    const mode = transferModal.mode;
    const file = transferModal.file;
    setTransferModal(null);
    setInfo(`${mode === 'copy' ? 'Copied' : 'Moved'} "${file.name}" successfully`);
    await load({ silent: true });
  };

  const handleUploadComplete = async (results) => {
    const successCount = results.filter((r) => r.success).length;
    setInfo(`${successCount} file${successCount !== 1 ? 's' : ''} uploaded successfully`);
    await load({ silent: true });
  };

  const handleDownload = async (file) => {
    if (file.type === 'folder') {
      setError('Cannot download a folder. Download individual files.');
      return;
    }
    if (file.isLocked) {
      setError(`"${file.name}" is locked. Unlock it first to download.`);
      return;
    }

    setDownloadingId(file.id);
    setError('');
    try {
      const res = await filesApi.downloadFile(file.id);
      const blob = res.data;

      let filename = file.name;
      const cd = res.headers?.['content-disposition'];
      if (cd) {
        const match = cd.match(/filename="([^"]+)"/);
        if (match) filename = match[1];
      }

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      setInfo(`Downloaded "${filename}"`);
    } catch (err) {
      setError(err.message || 'Failed to download');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleLock = async (file) => {
  if (
    !window.confirm(
      `Lock "${file.name}"?\n\n⚠️ This will deny read/write/delete access to normal users.\n\n⚠️ Limitations:\n• Windows Admins can bypass\n• Offline disk access is not blocked\n• This is NOT encryption\n\nYou can unlock anytime.`
    )
  ) {
    return;
  }

  setLockingId(file.id);
  setError('');
  try {
    const result = await filesApi.lockFile(file.id);

    if (result.queued) {
      setInfo(`Action queued: Lock "${file.name}". Will complete when PC reconnects.`);
    } else {
      setInfo(`"${file.name}" locked`);
    }

    await load({ silent: true });
  } catch (err) {
    setError(err.message);
  } finally {
    setLockingId(null);
  }
};

  const handleUnlock = async (file) => {
    setLockingId(file.id);
    setError('');
    try {
      await filesApi.unlockFile(file.id);
      setInfo(`"${file.name}" unlocked`);
      await load({ silent: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLockingId(null);
    }
  };

  const handleHide = async (file) => {
  if (
    !window.confirm(
      `Hide "${file.name}"?\n\n⚠️ Windows will mark it as hidden + system.\n\n⚠️ Limitations:\n• Visible with "Show hidden files" enabled\n• Not a security boundary\n• This is NOT encryption\n\nYou can unhide anytime.`
    )
  ) {
    return;
  }

  setHidingId(file.id);
  setError('');
  try {
    const result = await filesApi.hideFile(file.id);
    if (result.queued) {
      setInfo(`Action queued: Hide "${file.name}". Will complete when PC reconnects.`);
    } else {
      setInfo(`"${file.name}" hidden`);
    }
    await load({ silent: true });
  } catch (err) {
    setError(err.message);
  } finally {
    setHidingId(null);
  }
};

  const handleUnhide = async (file) => {
  setHidingId(file.id);
  setError('');
  try {
    const result = await filesApi.unhideFile(file.id);
    if (result.queued) {
      setInfo(`Action queued: Unhide "${file.name}". Will complete when PC reconnects.`);
    } else {
      setInfo(`"${file.name}" unhidden`);
    }
    await load({ silent: true });
  } catch (err) {
    setError(err.message);
  } finally {
    setHidingId(null);
  }
};

  return (
    <div>
      <div className="mb-6">
        <Link to="/folders" className="text-sm text-brand-600 hover:text-brand-700">
          ← Back to folders
        </Link>
      </div>

      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{folder?.label || 'Files'}</h1>
          <p className="text-sm text-gray-500 font-mono mt-1">{folder?.path}</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => load()} className="btn-secondary whitespace-nowrap">
            Refresh
          </button>
          <button
            onClick={() => setShowUpload(true)}
            className="btn-secondary whitespace-nowrap"
          >
            ⬆ Upload
          </button>
          <button
            onClick={() => setShowNewFile(true)}
            className="btn-primary whitespace-nowrap"
          >
            + New
          </button>
        </div>
      </div>

      <div className="mb-4">
        <Breadcrumb currentPath={currentPath} onNavigate={handleNavigate} />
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

      <div className="mb-4 flex flex-col sm:flex-row gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={
            currentPath
              ? `Search in ${currentPath} (and subfolders)`
              : 'Search all files in this folder'
          }
          className="input flex-1"
        />
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="input sm:w-48"
        >
          <option value="all">All types</option>
          <option value="file">Files only</option>
          <option value="folder">Folders only</option>
        </select>
      </div>

      {loading ? (
        <div className="card p-8 text-center">
          <div className="inline-block w-8 h-8 border-4 border-brand-200 border-t-brand-600 rounded-full animate-spin"></div>
        </div>
      ) : files.length === 0 ? (
        <div className="card p-12 text-center">
          <p className="text-sm text-gray-600">
            {search
              ? 'No files match your search.'
              : currentPath
              ? 'This folder is empty.'
              : 'No files yet. Upload or create one to see it here.'}
          </p>
        </div>
      ) : (
        <div className="card table-responsive">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium text-right">Size</th>
                <th className="px-4 py-3 font-medium">Modified</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {files.map((item) => {
                const previewable = isPreviewable(item);
                const clickable = previewable || item.type === 'folder';
                return (
                  <tr
                    key={item.id}
                    className={`hover:bg-gray-50 ${clickable ? 'cursor-pointer' : ''}`}
                    onClick={() => handleRowClick(item)}
                    onContextMenu={(e) => handleContextMenu(e, item)}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        {fileIcon(item)}
                        <span
                          className={`font-medium truncate ${
                            clickable ? 'text-brand-700' : 'text-gray-900'
                          }`}
                        >
                          {item.name}
                        </span>
                        {item.type === 'folder' && (
                          <span className="text-xs text-gray-400">›</span>
                        )}
                        {previewable && !item.isLocked && (
                          <span className="text-xs text-gray-400">👁</span>
                        )}
                        {item.isLocked && (
                          <span
                            className="text-xs px-1.5 py-0.5 rounded bg-red-100 text-red-700 font-medium"
                            title="This file is locked"
                          >
                            🔒 Locked
                          </span>
                        )}
                        {item.isHidden && (
                          <span
                            className="text-xs px-1.5 py-0.5 rounded bg-gray-200 text-gray-700 font-medium"
                            title="This file is hidden"
                          >
                            👻 Hidden
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right text-gray-600">
                      {item.type === 'folder' ? '—' : formatBytes(item.sizeBytes)}
                    </td>
                    <td className="px-4 py-3 text-gray-600 text-xs">
                      {item.modifiedAtFs
                        ? new Date(item.modifiedAtFs).toLocaleString()
                        : '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        {item.type !== 'folder' && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDownload(item);
                            }}
                            disabled={downloadingId === item.id || item.isLocked}
                            className={`p-1 disabled:opacity-50 ${
                              item.isLocked
                                ? 'text-gray-400 cursor-not-allowed'
                                : 'text-gray-500 hover:text-brand-600'
                            }`}
                            title={item.isLocked ? 'File is locked' : 'Download'}
                          >
                            {downloadingId === item.id ? (
                              <span className="inline-block w-4 h-4 border-2 border-brand-300 border-t-brand-600 rounded-full animate-spin"></span>
                            ) : (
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
                                  d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                                />
                              </svg>
                            )}
                          </button>
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            const rect = e.currentTarget.getBoundingClientRect();
                            setContextMenu({ x: rect.left, y: rect.bottom, file: item });
                          }}
                          className="text-gray-500 hover:text-gray-900 p-1"
                        >
                          ⋯
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {total > files.length && (
        <p className="mt-4 text-sm text-gray-600 text-center">
          Showing {files.length} of {total} items
        </p>
      )}

      {contextMenu && (
        <div
  className="fixed z-50 bg-white border border-gray-200 rounded-lg shadow-lg py-1 min-w-[200px] context-menu"
  style={{
    '--menu-x': `${contextMenu.x}px`,
    '--menu-y': `${contextMenu.y}px`
  }}
  onClick={(e) => e.stopPropagation()}
>
          {contextMenu.file.type === 'folder' && (
            <button
              onClick={() => {
                const newPath = contextMenu.file.relativePath.replace(/\\/g, '/');
                setCurrentPath(newPath);
                setSearch('');
                setContextMenu(null);
              }}
              className="w-full text-left px-3 py-2 text-sm hover:bg-gray-100"
            >
              Open Folder
            </button>
          )}
          {isPreviewable(contextMenu.file) && !contextMenu.file.isLocked && (
            <button
              onClick={() => {
                openItemPreview(contextMenu.file);
                setContextMenu(null);
              }}
              className="w-full text-left px-3 py-2 text-sm hover:bg-gray-100"
            >
              {isMediaItem(contextMenu.file) ? 'View Media' : 'Preview / Edit'}
            </button>
          )}
          {contextMenu.file.type !== 'folder' && !contextMenu.file.isLocked && (
            <button
              onClick={() => {
                handleDownload(contextMenu.file);
                setContextMenu(null);
              }}
              className="w-full text-left px-3 py-2 text-sm hover:bg-gray-100"
            >
              Download
            </button>
          )}

          {/* ✅ Naya Share Option */}
          {contextMenu.file.type !== 'folder' && !contextMenu.file.isLocked && (
            <button
              onClick={() => {
                setShareFile(contextMenu.file);
                setContextMenu(null);
              }}
              className="w-full text-left px-3 py-2 text-sm hover:bg-gray-100"
            >
              🔗 Share
            </button>
          )}

          <button
            onClick={() => {
              setTransferModal({ mode: 'copy', file: contextMenu.file });
              setContextMenu(null);
            }}
            className="w-full text-left px-3 py-2 text-sm hover:bg-gray-100"
          >
            Copy to...
          </button>
          <button
            onClick={() => {
              setTransferModal({ mode: 'move', file: contextMenu.file });
              setContextMenu(null);
            }}
            className="w-full text-left px-3 py-2 text-sm hover:bg-gray-100"
          >
            Move to...
          </button>

          {contextMenu.file.type !== 'folder' && (
            <>
              <div className="my-1 border-t border-gray-100"></div>
              {contextMenu.file.isLocked ? (
                <button
                  onClick={() => {
                    handleUnlock(contextMenu.file);
                    setContextMenu(null);
                  }}
                  className="w-full text-left px-3 py-2 text-sm hover:bg-gray-100"
                >
                  🔓 Unlock
                </button>
              ) : (
                <button
                  onClick={() => {
                    handleLock(contextMenu.file);
                    setContextMenu(null);
                  }}
                  className="w-full text-left px-3 py-2 text-sm hover:bg-gray-100"
                >
                  🔒 Lock
                </button>
              )}
              {contextMenu.file.isHidden ? (
                <button
                  onClick={() => {
                    handleUnhide(contextMenu.file);
                    setContextMenu(null);
                  }}
                  className="w-full text-left px-3 py-2 text-sm hover:bg-gray-100"
                >
                  👁️ Unhide
                </button>
              ) : (
                <button
                  onClick={() => {
                    handleHide(contextMenu.file);
                    setContextMenu(null);
                  }}
                  className="w-full text-left px-3 py-2 text-sm hover:bg-gray-100"
                >
                  👻 Hide
                </button>
              )}
            </>
          )}

          <div className="my-1 border-t border-gray-100"></div>
          <button
            onClick={() => {
              setRenameTarget(contextMenu.file);
              setRenameValue(contextMenu.file.name);
              setContextMenu(null);
            }}
            className="w-full text-left px-3 py-2 text-sm hover:bg-gray-100"
          >
            Rename
          </button>
          <button
            onClick={() => {
              handleDelete(contextMenu.file);
              setContextMenu(null);
            }}
            className="w-full text-left px-3 py-2 text-sm text-red-600 hover:bg-red-50"
          >
            Delete
          </button>
        </div>
      )}

      {previewFile && (
        <FilePreviewModal
          file={previewFile}
          onClose={() => setPreviewFile(null)}
          onSaved={() => {
            load({ silent: true });
          }}
        />
      )}

      {mediaFile && (
        <MediaPreviewModal file={mediaFile} onClose={() => setMediaFile(null)} />
      )}

      {transferModal && (
        <FolderPickerModal
          mode={transferModal.mode}
          file={transferModal.file}
          onClose={() => setTransferModal(null)}
          onComplete={handleTransferComplete}
        />
      )}

      {showUpload && (
        <UploadModal
          folderId={folderId}
          parentRelativePath={currentPath}
          onClose={() => setShowUpload(false)}
          onComplete={handleUploadComplete}
        />
      )}

      {/* ✅ Share Modal */}
      {shareFile && (
        <ShareModal file={shareFile} onClose={() => setShareFile(null)} />
      )}

      {showNewFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6">
            <h3 className="text-lg font-semibold mb-4">New file or folder</h3>
            <p className="text-xs text-gray-500 mb-3">
              Creating in: <span className="font-mono">{currentPath || 'Root'}</span>
            </p>
            <div className="space-y-3">
              <div>
                <label className="label">Type</label>
                <select
                  value={newFileType}
                  onChange={(e) => setNewFileType(e.target.value)}
                  className="input"
                >
                  <option value="file">File</option>
                  <option value="folder">Folder</option>
                </select>
              </div>
              <div>
                <label className="label">Name</label>
                <input
                  type="text"
                  value={newFileName}
                  onChange={(e) => setNewFileName(e.target.value)}
                  placeholder={newFileType === 'folder' ? 'New Folder' : 'notes.txt'}
                  className="input"
                  autoFocus
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                onClick={() => setShowNewFile(false)}
                disabled={busy}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                onClick={handleCreate}
                disabled={busy || !newFileName.trim()}
                className="btn-primary"
              >
                {busy ? 'Creating...' : 'Create'}
              </button>
            </div>
          </div>
        </div>
      )}

      {renameTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6">
            <h3 className="text-lg font-semibold mb-4">Rename</h3>
            <label className="label">New name</label>
            <input
              type="text"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="input"
              autoFocus
            />
            <div className="mt-6 flex justify-end gap-2">
              <button
                onClick={() => setRenameTarget(null)}
                disabled={busy}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                onClick={handleRename}
                disabled={busy || !renameValue.trim()}
                className="btn-primary"
              >
                {busy ? 'Renaming...' : 'Rename'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}