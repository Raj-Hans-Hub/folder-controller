import { useEffect, useState } from 'react';
import * as filesApi from '../api/filesApi.js';

function getMediaType(fileName) {
  if (!fileName) return null;
  const ext = '.' + fileName.split('.').pop().toLowerCase();
  const IMAGE = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.bmp', '.ico'];
  const VIDEO = ['.mp4', '.webm', '.mov', '.mkv', '.avi'];
  const AUDIO = ['.mp3', '.wav', '.m4a', '.ogg', '.flac'];
  if (IMAGE.includes(ext)) return 'image';
  if (VIDEO.includes(ext)) return 'video';
  if (AUDIO.includes(ext)) return 'audio';
  return null;
}

export default function MediaPreviewModal({ file, onClose }) {
  const [blobUrl, setBlobUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mediaType, setMediaType] = useState(null);

  useEffect(() => {
    let cancelled = false;
    let urlToRevoke = null;

    (async () => {
      setLoading(true);
      setError('');
      const type = getMediaType(file.name);
      setMediaType(type);

      if (!type) {
        setError('This file type is not previewable as media.');
        setLoading(false);
        return;
      }

      try {
        const res = await filesApi.streamFile(file.id);
        if (cancelled) return;
        const blob = new Blob([res.data], { type: file.mimeType || 'application/octet-stream' });
        const url = URL.createObjectURL(blob);
        urlToRevoke = url;
        setBlobUrl(url);
      } catch (err) {
        if (cancelled) return;
        setError(err.message || 'Failed to load media');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (urlToRevoke) URL.revokeObjectURL(urlToRevoke);
    };
  }, [file.id, file.name, file.mimeType]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="bg-white rounded-xl w-full max-w-4xl max-h-[95vh] flex flex-col shadow-xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200 flex items-start justify-between">
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-semibold text-gray-900 truncate">{file.name}</h3>
            <p className="text-xs text-gray-500 font-mono truncate mt-0.5">
              {file.relativePath}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 ml-4"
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
        <div className="flex-1 overflow-auto p-6 bg-gray-50 flex items-center justify-center min-h-[300px]">
          {error && (
            <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}

          {loading && (
            <div className="text-center">
              <div className="inline-block w-10 h-10 border-4 border-brand-200 border-t-brand-600 rounded-full animate-spin"></div>
              <p className="mt-3 text-sm text-gray-600">Loading media...</p>
            </div>
          )}

          {!loading && !error && blobUrl && mediaType === 'image' && (
            <img
              src={blobUrl}
              alt={file.name}
              className="max-w-full max-h-[70vh] object-contain rounded"
            />
          )}

          {!loading && !error && blobUrl && mediaType === 'video' && (
            <video
              src={blobUrl}
              controls
              autoPlay
              className="max-w-full max-h-[70vh] rounded"
            >
              Your browser does not support video playback.
            </video>
          )}

          {!loading && !error && blobUrl && mediaType === 'audio' && (
            <div className="w-full max-w-lg text-center">
              <div className="inline-flex items-center justify-center w-24 h-24 rounded-full bg-brand-100 mb-6">
                <svg
                  className="w-12 h-12 text-brand-600"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"
                  />
                </svg>
              </div>
              <audio src={blobUrl} controls autoPlay className="w-full">
                Your browser does not support audio playback.
              </audio>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-200 flex justify-end">
          <button onClick={onClose} className="btn-secondary">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}