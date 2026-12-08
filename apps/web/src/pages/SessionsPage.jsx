import { useEffect, useState } from 'react';
import { listSessions, revokeSession } from '../features/auth/api/authApi.js';

export default function SessionsPage() {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionId, setActionId] = useState(null);

  const loadSessions = async () => {
    setError('');
    try {
      const data = await listSessions();
      setSessions(data.sessions || []);
    } catch (err) {
      setError(err.message || 'Failed to load sessions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSessions();
  }, []);

  const handleRevoke = async (sessionId) => {
    setActionId(sessionId);
    setError('');
    try {
      await revokeSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    } catch (err) {
      setError(err.message || 'Failed to revoke session');
    } finally {
      setActionId(null);
    }
  };

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Active Sessions</h1>
        <p className="text-sm text-gray-600 mt-1">
          Devices currently signed in to your account.
        </p>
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
      ) : sessions.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="text-sm text-gray-600">No active sessions.</p>
        </div>
      ) : (
        <div className="card divide-y divide-gray-200">
          {sessions.map((session) => (
            <div
              key={session.id}
              className="p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
            >
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <p className="text-sm font-medium text-gray-900">
                    {session.deviceInfo?.userAgent?.includes('Chrome')
                      ? 'Chrome'
                      : session.deviceInfo?.userAgent?.includes('Firefox')
                      ? 'Firefox'
                      : session.deviceInfo?.userAgent?.includes('Safari')
                      ? 'Safari'
                      : 'Unknown Browser'}
                  </p>
                  {session.isCurrent && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">
                      This device
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-600">
                  IP: {session.deviceInfo?.ip || 'Unknown'}
                </p>
                <p className="text-xs text-gray-500 mt-1">
                  Created: {new Date(session.createdAt).toLocaleString()}
                </p>
              </div>

              {!session.isCurrent && (
                <button
                  onClick={() => handleRevoke(session.id)}
                  disabled={actionId === session.id}
                  className="text-sm font-medium text-red-600 hover:text-red-700 disabled:text-gray-400"
                >
                  {actionId === session.id ? 'Revoking...' : 'Revoke'}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}