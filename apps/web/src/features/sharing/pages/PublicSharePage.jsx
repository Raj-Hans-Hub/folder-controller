import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import * as shareApi from '../api/shareApi.js';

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

function extOf(name) {
  if (!name) return '';
  return '.' + name.split('.').pop().toLowerCase();
}

function isTextItem(name) {
  const ext = extOf(name);
  if (TEXT_EXTENSIONS.has(ext)) return true;
  const base = name.toLowerCase();
  if (['.gitignore', '.env', 'dockerfile', 'makefile'].includes(base)) return true;
  return false;
}

function isImageItem(name) {
  return IMAGE_EXTENSIONS.has(extOf(name));
}

function isVideoItem(name) {
  return VIDEO_EXTENSIONS.has(extOf(name));
}

function isAudioItem(name) {
  return AUDIO_EXTENSIONS.has(extOf(name));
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

export default function PublicSharePage() {
  const { token } = useParams();
  const [share, setShare] = useState(null);
  const [content, setContent] = useState(null);
  const [blobUrl, setBlobUrl] = useState(null);
  const [contentType, setContentType] = useState(null);
  const [password, setPassword] = useState('');
  const [needsPassword, setNeedsPassword] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingContent, setLoadingContent] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const [submittedPassword, setSubmittedPassword] = useState(null);

  // Load share info
  const load = async (pwd) => {
    setLoading(true);
    setError('');
    try {
      const data = await shareApi.getPublicShare(token, pwd);
      setShare(data);
      setNeedsPassword(false);
      setSubmittedPassword(pwd);

      // Load content for preview
      if (isTextItem(data.fileName)) {
        await loadTextContent(pwd);
      } else if (isImageItem(data.fileName)) {
        await loadBlobContent(pwd, 'image');
      } else if (isVideoItem(data.fileName)) {
        await loadBlobContent(pwd, 'video');
      } else if (isAudioItem(data.fileName)) {
        await loadBlobContent(pwd, 'audio');
      }
    } catch (err) {
      if (err.code === 'PASSWORD_REQUIRED') {
        setNeedsPassword(true);
      } else {
        setError(err.message || 'Failed to load share');
      }
    } finally {
      setLoading(false);
    }
  };

  const loadTextContent = async (pwd) => {
    setLoadingContent(true);
    try {
      const data = await shareApi.getPublicShareContent(token, pwd);
      setContent(data.content);
      setContentType('text');
    } catch (err) {
      setError(err.message || 'Failed to load content');
    } finally {
      setLoadingContent(false);
    }
  };

  const loadBlobContent = async (pwd, type) => {
    setLoadingContent(true);
    try {
      // Use streamFile for binary content
      const res = await shareApi.streamPublicShare(token, pwd);
      const blob = new Blob([res.data]);
      const url = URL.createObjectURL(blob);
      setBlobUrl(url);
      setContentType(type);
    } catch (err) {
      setError(err.message || 'Failed to load media');
    } finally {
      setLoadingContent(false);
    }
  };

  useEffect(() => {
    load(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [blobUrl]);

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    await load(password);
  };

  const handleDownload = async () => {
    if (!share?.permissions?.download) return;
    setDownloading(true);
    setError('');
    try {
      const res = await shareApi.downloadPublicShare(token, submittedPassword);
      const blob = res.data;
      let filename = share.fileName;
      const cd = res.headers?.['content-disposition'];
      if (cd) {
        const m = cd.match(/filename="([^"]+)"/);
        if (m) filename = m[1];
      }
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message || 'Failed to download');
    } finally {
      setDownloading(false);
    }
  };

  const canDownload = share?.permissions?.download === true;
  const isViewOnly = share?.permissions?.download === false;

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex w-12 h-12 rounded-lg bg-brand-600 items-center justify-center mb-3">
            <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 7a2 2 0 012-2h4l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" />
            </svg>
          </div>
          <h1 className="text-lg font-semibold text-gray-900">Folder Controller</h1>
          <p className="text-xs text-gray-500">Shared file</p>
        </div>

        <div className="bg-white rounded-xl shadow-lg p-6">
          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}

          {loading ? (
            <div className="text-center py-12">
              <div className="inline-block w-8 h-8 border-4 border-brand-200 border-t-brand-600 rounded-full animate-spin"></div>
            </div>
          ) : needsPassword && !share ? (
            <form onSubmit={handlePasswordSubmit}>
              <p className="text-sm text-gray-600 mb-3 text-center">
                This file is password-protected.
              </p>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="input mb-3"
                autoFocus
              />
              <button type="submit" className="btn-primary w-full">
                Access File
              </button>
            </form>
          ) : share ? (
            <div>
              {/* File info */}
              <div className="mb-4 flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-semibold text-gray-900 truncate">
                    {share.fileName}
                  </h2>
                  <p className="text-sm text-gray-500 mt-1">
                    {formatBytes(share.fileSize)}
                    {share.expiresAt && (
                      <> · Expires {new Date(share.expiresAt).toLocaleString()}</>
                    )}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  {canDownload && (
                    <span className="text-xs px-2 py-0.5 rounded bg-green-100 text-green-700 font-medium">
                      ⬇ Download enabled
                    </span>
                  )}
                  {isViewOnly && (
                    <span className="text-xs px-2 py-0.5 rounded bg-blue-100 text-blue-700 font-medium">
                      👁 View-only
                    </span>
                  )}
                  {share.hasPassword && (
                    <span className="text-xs px-2 py-0.5 rounded bg-amber-100 text-amber-700 font-medium">
                      🔒 Password protected
                    </span>
                  )}
                </div>
              </div>

              {/* Preview area */}
              <div className="border border-gray-200 rounded-lg overflow-hidden mb-4 bg-gray-50">
                {loadingContent ? (
                  <div className="p-12 text-center">
                    <div className="inline-block w-8 h-8 border-4 border-brand-200 border-t-brand-600 rounded-full animate-spin"></div>
                    <p className="mt-3 text-sm text-gray-600">Loading preview...</p>
                  </div>
                ) : contentType === 'text' ? (
                  <pre className="p-4 font-mono text-sm whitespace-pre-wrap break-words max-h-[60vh] overflow-auto">
                    {content || <span className="text-gray-400 italic">Empty file</span>}
                  </pre>
                ) : contentType === 'image' && blobUrl ? (
                  <div className="p-4 flex items-center justify-center min-h-[300px]">
                    <img
                      src={blobUrl}
                      alt={share.fileName}
                      className="max-w-full max-h-[60vh] object-contain rounded"
                    />
                  </div>
                ) : contentType === 'video' && blobUrl ? (
                  <div className="p-4 flex items-center justify-center">
                    <video
                      src={blobUrl}
                      controls
                      controlsList={!canDownload ? 'nodownload' : ''}
                      className="max-w-full max-h-[60vh] rounded"
                    >
                      Your browser does not support video playback.
                    </video>
                  </div>
                ) : contentType === 'audio' && blobUrl ? (
                  <div className="p-8 text-center">
                    <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-brand-100 mb-4">
                      <svg className="w-10 h-10 text-brand-600" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
                      </svg>
                    </div>
                    <audio src={blobUrl} controls className="w-full max-w-md mx-auto">
                      Your browser does not support audio playback.
                    </audio>
                  </div>
                ) : (
                  <div className="p-12 text-center text-sm text-gray-500">
                    Preview not available for this file type.
                    {canDownload ? ' Download the file to view.' : ''}
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="flex gap-2">
                {canDownload ? (
                  <button
                    onClick={handleDownload}
                    disabled={downloading}
                    className="btn-primary flex-1"
                  >
                    {downloading ? 'Downloading...' : '⬇ Download File'}
                  </button>
                ) : (
                  <div className="flex-1 p-3 bg-blue-50 border border-blue-200 rounded-lg text-center text-sm text-blue-800">
                    👁 View-only share — download is disabled
                  </div>
                )}
              </div>

              <p className="mt-4 text-xs text-gray-500 text-center">
                Shared via Folder Controller
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}