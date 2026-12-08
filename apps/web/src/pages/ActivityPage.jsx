import { useEffect, useState } from 'react';
import apiClient from '../services/apiClient.js';

const SOURCE_COLORS = {
  user: 'bg-blue-100 text-blue-700',
  agent: 'bg-purple-100 text-purple-700',
  system: 'bg-gray-100 text-gray-700'
};

const SOURCE_ICONS = {
  user: '👤',
  agent: '💻',
  system: '⚙️'
};

const RESULT_COLORS = {
  success: 'bg-green-100 text-green-700',
  failure: 'bg-red-100 text-red-700'
};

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

function getActionLabel(action) {
  const labels = {
    'file.create': 'File created',
    'file.create.queued': 'File creation queued',
    'file.rename': 'File renamed',
    'file.delete': 'File deleted',
    'file.copy': 'File copied',
    'file.move': 'File moved',
    'file.upload': 'File uploaded',
    'file.download': 'File downloaded',
    'file.modify': 'File modified',
    'file.change': 'File changed',
    'file.lock': 'File locked',
    'file.unlock': 'File unlocked',
    'file.hide': 'File hidden',
    'file.unhide': 'File unhidden',
    'folder.create': 'Folder created',
    'folder.delete': 'Folder deleted',
    'folder.add': 'Folder monitoring started',
    'folder.remove': 'Folder monitoring stopped',
    'auth.login': 'Logged in',
    'auth.logout': 'Logged out',
    'auth.signup': 'Account created',
    'share.create': 'File shared',
    'share.revoke': 'Share revoked',
    'agent.connect': 'PC connected',
    'agent.disconnect': 'PC disconnected',
    'quarantine.restore': 'File recovered'
  };
  return labels[action] || action;
}

export default function ActivityPage() {
  const [data, setData] = useState({ items: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [daysFilter, setDaysFilter] = useState(7);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const params = { limit: 100 };
      if (sourceFilter !== 'all') params.source = sourceFilter;
      const from = new Date(Date.now() - daysFilter * 24 * 60 * 60 * 1000);
      params.from = from.toISOString();

      const res = await apiClient.get('/activity', { params });
      setData(res.data.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceFilter, daysFilter]);

  return (
    <div>
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Activity History</h1>
          <p className="text-sm text-gray-600 mt-1">
            Every action performed on the website and your PCs.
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

      {/* Filters */}
      <div className="mb-4 flex flex-wrap gap-3 items-center">
        <div className="flex gap-2">
          {[
            { key: 'all', label: 'All Activity' },
            { key: 'user', label: '👤 Website' },
            { key: 'agent', label: '💻 PC' },
            { key: 'system', label: '⚙️ System' }
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setSourceFilter(tab.key)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                sourceFilter === tab.key
                  ? 'bg-brand-600 text-white'
                  : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <select
          value={daysFilter}
          onChange={(e) => setDaysFilter(Number(e.target.value))}
          className="input sm:w-40 text-sm"
        >
          <option value={1}>Last 24 hours</option>
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </select>
      </div>

      {loading ? (
        <div className="card p-8 text-center">
          <div className="inline-block w-8 h-8 border-4 border-brand-200 border-t-brand-600 rounded-full animate-spin"></div>
        </div>
      ) : data.items.length === 0 ? (
        <div className="card p-12 text-center">
          <p className="text-sm text-gray-600">
            No activity found in the selected period.
          </p>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <ul className="divide-y divide-gray-200">
            {data.items.map((item) => (
              <li key={item.id} className="px-4 py-3 hover:bg-gray-50">
                <div className="flex items-start gap-3">
                  <div className="text-2xl shrink-0 mt-0.5">
                    {SOURCE_ICONS[item.source] || '📌'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-gray-900">
                        {getActionLabel(item.action)}
                      </span>
                      {item.resourceName && (
                        <span className="text-sm text-gray-600 font-mono truncate">
                          "{item.resourceName}"
                        </span>
                      )}
                      <span className={`text-xs px-2 py-0.5 rounded font-medium ${SOURCE_COLORS[item.source]}`}>
                        {item.source}
                      </span>
                      <span className={`text-xs px-2 py-0.5 rounded font-medium ${RESULT_COLORS[item.result]}`}>
                        {item.result}
                      </span>
                    </div>
                    {item.metadata?.relativePath && (
                      <p className="text-xs text-gray-500 font-mono mt-0.5 truncate">
                        {item.metadata.relativePath}
                      </p>
                    )}
                    {item.errorMessage && (
                      <p className="text-xs text-red-600 mt-1">
                        {item.errorMessage}
                      </p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs text-gray-500">{timeAgo(item.createdAt)}</p>
                    {item.ipAddress && (
                      <p className="text-xs text-gray-400 font-mono mt-0.5">
                        {item.ipAddress}
                      </p>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="mt-4 text-xs text-gray-500 text-center">
        Showing {data.items.length} of {data.total} total records
      </p>
    </div>
  );
}