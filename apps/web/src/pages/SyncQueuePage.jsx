import { useEffect, useState } from 'react';
import apiClient from '../services/apiClient.js';

function timeAgo(date) {
  if (!date) return '—';
  const diff = Date.now() - new Date(date).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

const STATUS_COLORS = {
  pending: 'bg-amber-100 text-amber-700',
  processing: 'bg-blue-100 text-blue-700',
  completed: 'bg-green-100 text-green-700',
  failed: 'bg-red-100 text-red-700',
  cancelled: 'bg-gray-100 text-gray-700'
};

const TYPE_ICONS = {
  'file.create': '📄',
  'file.upload': '⬆️',
  'file.rename': '✏️',
  'file.delete': '🗑️',
  'file.copy': '📋',
  'file.move': '📦',
  'file.lock': '🔒',
  'file.unlock': '🔓',
  'file.hide': '👻',
  'file.unhide': '👁️',
  'file.read': '📖',
  'file.download': '⬇️'
};

export default function SyncQueuePage() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [actionId, setActionId] = useState(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get('/sync?limit=100');
      setJobs(res.data.data.jobs || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleDelete = async (job) => {
    const action = job.status === 'pending' ? 'Cancel' : 'Delete';
    const message =
      job.status === 'pending'
        ? `Cancel "${job.fileName}" action?`
        : `Delete "${job.fileName}" from history?`;

    if (!window.confirm(message)) return;

    setActionId(job.id);
    setError('');
    try {
      await apiClient.delete(`/sync/${job.id}`);
      setJobs((prev) => prev.filter((j) => j.id !== job.id));
    } catch (err) {
      setError(err.message || `Failed to ${action.toLowerCase()} job`);
    } finally {
      setActionId(null);
    }
  };

  const filteredJobs = filter === 'all'
    ? jobs
    : jobs.filter((j) => j.status === filter);

  const counts = {
    all: jobs.length,
    pending: jobs.filter((j) => j.status === 'pending').length,
    processing: jobs.filter((j) => j.status === 'processing').length,
    completed: jobs.filter((j) => j.status === 'completed').length,
    failed: jobs.filter((j) => j.status === 'failed').length
  };

  return (
    <div>
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Sync Queue</h1>
          <p className="text-sm text-gray-600 mt-1">
            Pending actions for offline PCs. They'll complete automatically when the PC reconnects.
          </p>
        </div>
        <button onClick={load} className="btn-secondary whitespace-nowrap">
          Refresh
        </button>
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700 flex justify-between">
          <span>{error}</span>
          <button onClick={() => setError('')} className="text-red-500">×</button>
        </div>
      )}

      {/* Filter tabs */}
      <div className="mb-4 flex flex-wrap gap-2">
        {[
          { key: 'all', label: 'All', count: counts.all },
          { key: 'pending', label: 'Pending', count: counts.pending },
          { key: 'processing', label: 'Processing', count: counts.processing },
          { key: 'completed', label: 'Completed', count: counts.completed },
          { key: 'failed', label: 'Failed', count: counts.failed }
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setFilter(tab.key)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${
              filter === tab.key
                ? 'bg-brand-600 text-white'
                : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            {tab.label}
            <span
              className={`ml-2 px-1.5 py-0.5 rounded text-xs ${
                filter === tab.key
                  ? 'bg-white/20'
                  : 'bg-gray-100 text-gray-600'
              }`}
            >
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="card p-8 text-center">
          <div className="inline-block w-8 h-8 border-4 border-brand-200 border-t-brand-600 rounded-full animate-spin"></div>
        </div>
      ) : filteredJobs.length === 0 ? (
        <div className="card p-12 text-center">
          <p className="text-sm text-gray-600">
            {filter === 'all'
              ? 'No actions in queue. All caught up!'
              : `No ${filter} jobs.`}
          </p>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                <th className="px-4 py-3 font-medium">File</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-center">Attempts</th>
                <th className="px-4 py-3 font-medium">Created</th>
                <th className="px-4 py-3 font-medium">Error</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {filteredJobs.map((job) => {
                const isBusy = actionId === job.id;
                const canDelete = ['pending', 'completed', 'failed', 'cancelled'].includes(
                  job.status
                );
                const actionLabel = job.status === 'pending' ? 'Cancel' : 'Delete';

                return (
                  <tr key={job.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <div className="min-w-0 max-w-xs">
                        <p className="font-medium text-gray-900 truncate" title={job.fileName}>
                          {job.fileName}
                        </p>
                        {job.filePath && (
                          <p className="text-xs text-gray-500 font-mono truncate" title={job.filePath}>
                            {job.filePath}
                          </p>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <span className="text-base">
                          {TYPE_ICONS[job.type] || '⚙️'}
                        </span>
                        <span className="text-xs text-gray-700 font-mono">
                          {job.type}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs px-2 py-0.5 rounded font-medium ${
                          STATUS_COLORS[job.status] || 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        {job.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center text-gray-600 text-xs">
                      {job.attempts} / {job.maxAttempts || 3}
                    </td>
                    <td className="px-4 py-3 text-gray-600 text-xs whitespace-nowrap">
                      {timeAgo(job.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {job.lastError ? (
                        <span
                          className="text-red-600 truncate block max-w-xs"
                          title={job.lastError}
                        >
                          {job.lastError}
                        </span>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {canDelete ? (
                        <button
                          onClick={() => handleDelete(job)}
                          disabled={isBusy}
                          className={`text-sm font-medium ${
                            job.status === 'pending'
                              ? 'text-amber-600 hover:text-amber-700'
                              : 'text-red-600 hover:text-red-700'
                          } disabled:text-gray-400 disabled:cursor-not-allowed inline-flex items-center gap-1`}
                          title={`${actionLabel} this job`}
                        >
                          {isBusy ? (
                            <span className="inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin"></span>
                          ) : (
                            <>
                              {job.status === 'pending' ? (
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                </svg>
                              ) : (
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                              )}
                              <span className="hidden sm:inline">{actionLabel}</span>
                            </>
                          )}
                        </button>
                      ) : (
                        <span className="text-xs text-gray-400">Processing...</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-4 text-xs text-gray-500 text-center">
        Showing {filteredJobs.length} of {jobs.length} total jobs
      </p>
    </div>
  );
}