import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../services/apiClient.js';
import { useAuth } from '../hooks/useAuth.js';

function formatBytes(n) {
  if (!n) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

function timeAgo(date) {
  if (!date) return 'never';
  const diff = Date.now() - new Date(date).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const res = await apiClient.get('/dashboard/overview');
        setData(res.data.data);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="inline-block w-10 h-10 border-4 border-brand-200 border-t-brand-600 rounded-full animate-spin"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="card p-8 text-center text-red-600">
        {error}
      </div>
    );
  }

  const hasPCs = data?.pcs?.total > 0;

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">
          Welcome back, {user?.name}
        </h1>
        <p className="text-sm text-gray-600 mt-1">
          Here's an overview of your account.
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <Link to="/devices" className="card p-6 hover:shadow-md transition-shadow">
          <p className="text-sm text-gray-600 mb-2">Connected PCs</p>
          <p className="text-3xl font-bold text-gray-900">
            {data?.pcs?.online || 0}
            <span className="text-base font-normal text-gray-400">
              {' '}/ {data?.pcs?.total || 0}
            </span>
          </p>
          <p className="text-xs text-green-600 mt-1">
            {data?.pcs?.online || 0} online
          </p>
        </Link>

        <Link to="/folders" className="card p-6 hover:shadow-md transition-shadow">
          <p className="text-sm text-gray-600 mb-2">Monitored Folders</p>
          <p className="text-3xl font-bold text-gray-900">
            {data?.folders?.active || 0}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {data?.folders?.total || 0} total
          </p>
        </Link>

        <div className="card p-6">
          <p className="text-sm text-gray-600 mb-2">Files Tracked</p>
          <p className="text-3xl font-bold text-gray-900">
            {data?.files?.total || 0}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {formatBytes(data?.files?.totalSizeBytes)}
          </p>
        </div>

        <Link to="/sync-queue" className="card p-6 hover:shadow-md transition-shadow">
          <p className="text-sm text-gray-600 mb-2">Pending Actions</p>
          <p className="text-3xl font-bold text-gray-900">
            {data?.syncQueue?.pendingCount || 0}
          </p>
          <p className="text-xs text-gray-500 mt-1">In sync queue</p>
        </Link>
      </div>

      {/* No PC Yet */}
      {!hasPCs && (
        <div className="card p-8 text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-brand-100 mb-4">
            <svg className="w-8 h-8 text-brand-600" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
          <h2 className="text-lg font-semibold text-gray-900 mb-2">No PC connected yet</h2>
          <p className="text-sm text-gray-600 max-w-md mx-auto mb-6">
            Install the Folder Controller Agent on your Windows PC to start monitoring folders and managing files remotely.
          </p>
          <Link to="/devices" className="btn-primary">
            Connect a PC
          </Link>
        </div>
      )}

      {/* Two column layout */}
      {hasPCs && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Recent Files */}
          <div className="card">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-gray-900">Recent Files</h2>
              <Link to="/folders" className="text-sm text-brand-600 hover:text-brand-700">
                View all →
              </Link>
            </div>
            <div className="p-6">
              {data?.recentFiles?.length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-4">No recent files</p>
              ) : (
                <ul className="space-y-2">
                  {data?.recentFiles?.slice(0, 8).map((f) => (
                    <li key={f.id} className="flex items-center gap-3 text-sm">
                      <span className="text-gray-400">{f.type === 'folder' ? '📁' : '📄'}</span>
                      <span className="font-medium text-gray-900 truncate flex-1">{f.name}</span>
                      <span className="text-xs text-gray-500 shrink-0">{timeAgo(f.modifiedAtFs)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Recently Deleted */}
          <div className="card">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-gray-900">Recently Deleted</h2>
              <Link to="/recovery" className="text-sm text-brand-600 hover:text-brand-700">
                Recovery Center →
              </Link>
            </div>
            <div className="p-6">
              {data?.recentDeleted?.length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-4">No recently deleted files</p>
              ) : (
                <ul className="space-y-2">
                  {data?.recentDeleted?.slice(0, 8).map((f) => (
                    <li key={f.id} className="flex items-center gap-3 text-sm">
                      <span className="text-gray-400">📄</span>
                      <span className="font-medium text-gray-900 truncate flex-1">{f.name}</span>
                      <span className="text-xs text-gray-500 shrink-0">{timeAgo(f.deletedAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* PC Status */}
          {data?.pcs?.list?.length > 0 && (
            <div className="card">
              <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
                <h2 className="text-base font-semibold text-gray-900">My PCs</h2>
                <Link to="/devices" className="text-sm text-brand-600 hover:text-brand-700">
                  View all →
                </Link>
              </div>
              <div className="p-6">
                <ul className="space-y-3">
                  {data.pcs.list.map((pc) => (
                    <li key={pc.id} className="flex items-center gap-3">
                      <span className={`w-2.5 h-2.5 rounded-full ${pc.status === 'online' ? 'bg-green-500' : 'bg-gray-400'}`}></span>
                      <span className="font-medium text-gray-900 flex-1 truncate">{pc.name}</span>
                      <span className="text-xs text-gray-500">{timeAgo(pc.lastSeenAt)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Security */}
          <div className="card">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-gray-900">Security</h2>
              <Link to="/security" className="text-sm text-brand-600 hover:text-brand-700">
                Details →
              </Link>
            </div>
            <div className="p-6 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-600">🔒 Locked files</span>
                <span className="font-medium text-gray-900">{data?.security?.lockedFiles || 0}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">👻 Hidden files</span>
                <span className="font-medium text-gray-900">{data?.security?.hiddenFiles || 0}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">🔗 Active shares</span>
                <span className="font-medium text-gray-900">{data?.shares?.activeCount || 0}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}