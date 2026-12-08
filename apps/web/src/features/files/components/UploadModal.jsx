import { useState, useRef } from 'react';
import * as filesApi from '../api/filesApi.js';

const MAX_FILE_SIZE = 100 * 1024 * 1024; // 10 MB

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

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      // Strip "data:<mime>;base64," prefix
      const result = reader.result;
      const base64 = result.substring(result.indexOf(',') + 1);
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function UploadModal({ folderId, parentRelativePath, onClose, onComplete }) {
  const [files, setFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState({});
  const [error, setError] = useState('');
  const [results, setResults] = useState([]);
  const inputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  const addFiles = (newFiles) => {
    const arr = Array.from(newFiles);
    const valid = [];
    for (const f of arr) {
      if (f.size > MAX_FILE_SIZE) {
        setError(`"${f.name}" is too large (${formatBytes(f.size)}). Max ${formatBytes(MAX_FILE_SIZE)} per file.`);
        continue;
      }
      valid.push(f);
    }
    setFiles((prev) => [...prev, ...valid]);
    setError('');
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
  };

  const handleRemove = (idx) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleUpload = async () => {
    if (files.length === 0) return;
    setUploading(true);
    setError('');
    setResults([]);

    const newResults = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setProgress((p) => ({ ...p, [i]: 'reading' }));

      try {
        const base64Content = await fileToBase64(file);
        setProgress((p) => ({ ...p, [i]: 'uploading' }));

        const result = await filesApi.uploadFile({
          folderId,
          parentRelativePath: parentRelativePath || '',
          fileName: file.name,
          base64Content,
          overwrite: false
        });

        newResults.push({
          fileName: file.name,
          success: true,
          savedName: result.name,
          sizeBytes: result.sizeBytes
        });
        setProgress((p) => ({ ...p, [i]: 'done' }));
      } catch (err) {
        newResults.push({
          fileName: file.name,
          success: false,
          error: err.message || 'Upload failed'
        });
        setProgress((p) => ({ ...p, [i]: 'error' }));
      }
    }

    setResults(newResults);
    setUploading(false);

    const successCount = newResults.filter((r) => r.success).length;
    if (successCount > 0) {
      // Notify parent but keep modal open to show results
      if (onComplete) onComplete(newResults);
    }
  };

  const handleClose = () => {
    if (uploading) {
      if (!window.confirm('Upload in progress. Close anyway?')) return;
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200 flex items-start justify-between">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Upload files</h3>
            <p className="text-xs text-gray-500 mt-1">
              To: <span className="font-mono">{parentRelativePath || 'Root'}</span>
            </p>
          </div>
          <button
            onClick={handleClose}
            className="text-gray-400 hover:text-gray-600"
            aria-label="Close"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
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

          {results.length > 0 && (
            <div className="mb-4 space-y-1">
              {results.map((r, idx) => (
                <div
                  key={idx}
                  className={`p-2 rounded text-sm flex justify-between ${
                    r.success
                      ? 'bg-green-50 text-green-700 border border-green-200'
                      : 'bg-red-50 text-red-700 border border-red-200'
                  }`}
                >
                  <span className="truncate">{r.fileName}</span>
                  <span className="ml-2 shrink-0">
                    {r.success ? `✓ ${formatBytes(r.sizeBytes)}` : `✗ ${r.error}`}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Drop zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => inputRef.current?.click()}
            className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition ${
              isDragging
                ? 'border-brand-500 bg-brand-50'
                : 'border-gray-300 hover:border-gray-400'
            }`}
          >
            <svg
              className="w-12 h-12 text-gray-400 mx-auto mb-3"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
              />
            </svg>
            <p className="text-sm font-medium text-gray-900">
              Drop files here or click to browse
            </p>
            <p className="text-xs text-gray-500 mt-1">
              Max {formatBytes(MAX_FILE_SIZE)} per file • Multiple files supported
            </p>
            <input
              ref={inputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files.length) addFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </div>

          {/* File list */}
          {files.length > 0 && (
            <div className="mt-4">
              <div className="text-xs font-medium text-gray-600 uppercase mb-2">
                {files.length} file{files.length > 1 ? 's' : ''} ready to upload
              </div>
              <ul className="divide-y divide-gray-100 border border-gray-200 rounded-lg max-h-60 overflow-auto">
                {files.map((f, idx) => {
                  const state = progress[idx];
                  return (
                    <li key={idx} className="px-3 py-2 flex items-center justify-between gap-2 text-sm">
                      <div className="flex items-center gap-2 min-w-0">
                        <svg className="w-4 h-4 text-gray-400 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                          <path d="M4 2a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-4l-2-2H4z" />
                        </svg>
                        <span className="truncate font-medium text-gray-900">{f.name}</span>
                        <span className="text-xs text-gray-500 shrink-0">{formatBytes(f.size)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {state === 'reading' && (
                          <span className="text-xs text-amber-600">Reading...</span>
                        )}
                        {state === 'uploading' && (
                          <span className="text-xs text-brand-600">Uploading...</span>
                        )}
                        {state === 'done' && <span className="text-xs text-green-600">✓ Done</span>}
                        {state === 'error' && <span className="text-xs text-red-600">✗ Failed</span>}
                        {!uploading && (
                          <button
                            onClick={() => handleRemove(idx)}
                            className="text-gray-400 hover:text-red-600"
                            aria-label="Remove"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-200 flex justify-between items-center">
          <div className="text-xs text-gray-500">
            {files.length > 0 && `Total: ${formatBytes(files.reduce((sum, f) => sum + f.size, 0))}`}
          </div>
          <div className="flex gap-2">
            <button onClick={handleClose} disabled={uploading} className="btn-secondary">
              {results.length > 0 ? 'Close' : 'Cancel'}
            </button>
            <button
              onClick={handleUpload}
              disabled={uploading || files.length === 0}
              className="btn-primary"
            >
              {uploading ? `Uploading ${Object.values(progress).filter((v) => v === 'done' || v === 'error').length}/${files.length}...` : `Upload ${files.length || ''}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}