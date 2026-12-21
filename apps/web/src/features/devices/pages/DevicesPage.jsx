import { useEffect, useState } from 'react';
import { createRegistrationToken, listDevices, deleteDevice } from '../api/devicesApi.js';

export default function DevicesPage() {
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tokenModal, setTokenModal] = useState(null);
  const [generatingToken, setGeneratingToken] = useState(false);
  const [actionId, setActionId] = useState(null);

  const loadDevices = async () => {
    setError('');
    try {
      const data = await listDevices();
      setDevices(data.devices || []);
    } catch (err) {
      setError(err.message || 'Failed to load devices');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDevices();
  }, []);

  const handleGenerateToken = async () => {
    setGeneratingToken(true);
    setError('');
    try {
      const data = await createRegistrationToken();
      setTokenModal(data);
    } catch (err) {
      setError(err.message || 'Failed to generate token');
    } finally {
      setGeneratingToken(false);
    }
  };

  const handleDelete = async (deviceId) => {
    if (!window.confirm('Remove this PC? All monitored folders for this device will be detached.')) {
      return;
    }
    setActionId(deviceId);
    try {
      await deleteDevice(deviceId);
      setDevices((prev) => prev.filter((d) => d.id !== deviceId));
    } catch (err) {
      setError(err.message || 'Failed to delete device');
    } finally {
      setActionId(null);
    }
  };

  return (
    <div>
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">My PCs</h1>
          <p className="text-sm text-gray-600 mt-1">
            Connect Windows PCs to monitor and manage their folders remotely.
          </p>
        </div>
        <button
          onClick={handleGenerateToken}
          disabled={generatingToken}
          className="btn-primary whitespace-nowrap"
        >
          {generatingToken ? 'Generating...' : '+ Connect New PC'}
        </button>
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
      ) : devices.length === 0 ? (
        <EmptyState onConnect={handleGenerateToken} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {devices.map((device) => (
            <DeviceCard
              key={device.id}
              device={device}
              onDelete={handleDelete}
              isDeleting={actionId === device.id}
            />
          ))}
        </div>
      )}

      {tokenModal && (
        <TokenModal
          data={tokenModal}
          onClose={() => {
            setTokenModal(null);
            loadDevices();
          }}
        />
      )}
    </div>
  );
}

function EmptyState({ onConnect }) {
  return (
    <div className="card p-12 text-center">
      <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-brand-100 mb-4">
        <svg
          className="w-8 h-8 text-brand-600"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
          />
        </svg>
      </div>
      <h2 className="text-lg font-semibold text-gray-900 mb-2">No PCs connected</h2>
      <p className="text-sm text-gray-600 max-w-md mx-auto mb-6">
        Connect your first Windows PC to get started. You&apos;ll receive a
        registration token to install the Folder Controller Agent.
      </p>
      <button onClick={onConnect} className="btn-primary">
        Connect My First PC
      </button>
    </div>
  );
}

function DeviceCard({ device, onDelete, isDeleting }) {
  const isOnline = device.status === 'online';

  return (
    <div className="card p-5">
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2">
          <div
            className={`w-2.5 h-2.5 rounded-full ${
              isOnline ? 'bg-green-500 animate-pulse' : 'bg-gray-400'
            }`}
          ></div>
          <p className="text-xs font-medium text-gray-600 uppercase tracking-wide">
            {isOnline ? 'Online' : 'Offline'}
          </p>
        </div>
        <button
          onClick={() => onDelete(device.id)}
          disabled={isDeleting}
          className="text-gray-400 hover:text-red-600 disabled:opacity-50 transition-colors"
          title="Remove device"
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

      <h3 className="text-base font-semibold text-gray-900 mb-1 truncate">
        {device.deviceName}
      </h3>
      <p className="text-xs text-gray-500 mb-4">
        {device.osInfo?.name || 'Windows'} {device.osInfo?.version || ''}
      </p>

      <div className="space-y-1.5 text-xs text-gray-600">
        <div className="flex justify-between">
          <span>Agent version</span>
          <span className="font-medium text-gray-900">v{device.agentVersion}</span>
        </div>
        <div className="flex justify-between">
          <span>Last seen</span>
          <span className="font-medium text-gray-900">
            {device.lastSeenAt
              ? new Date(device.lastSeenAt).toLocaleString()
              : 'Never'}
          </span>
        </div>
        <div className="flex justify-between">
          <span>Connected</span>
          <span className="font-medium text-gray-900">
            {new Date(device.createdAt).toLocaleDateString()}
          </span>
        </div>
      </div>
    </div>
  );
}

function TokenModal({ data, onClose }) {
  const [copied, setCopied] = useState(false);
  const [countdown, setCountdown] = useState(
    Math.max(0, Math.floor((new Date(data.expiresAt).getTime() - Date.now()) / 1000))
  );

  useEffect(() => {
    if (countdown <= 0) return undefined;
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(data.registrationToken);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for older browsers
      const el = document.createElement('textarea');
      el.value = data.registrationToken;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const minutes = Math.floor(countdown / 60);
  const seconds = countdown % 60;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-xl">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">
              Your registration token
            </h3>
            <p className="text-sm text-gray-600 mt-1">
              Use this token in the Folder Controller Agent on your PC.
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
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

        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 mb-4">
          <p className="text-xs text-amber-800">
            <strong>⚠️ Important:</strong> This token can only be used{' '}
            <strong>once</strong> and expires in {minutes}m {seconds}s.
          </p>
        </div>

        <div className="mb-4">
          <label className="label">Registration token</label>
          <div className="flex gap-2">
            <input
              readOnly
              value={data.registrationToken}
              className="input font-mono text-xs"
              onFocus={(e) => e.target.select()}
            />
            <button
              onClick={handleCopy}
              className={`btn whitespace-nowrap ${
                copied
                  ? 'bg-green-600 text-white'
                  : 'bg-brand-600 text-white hover:bg-brand-700'
              }`}
            >
              {copied ? '✓ Copied' : 'Copy'}
            </button>
          </div>
        </div>

        {/* <div className="bg-gray-50 rounded-lg p-4 mb-4">
          <p className="text-xs font-medium text-gray-900 mb-2">Next steps:</p>
          <ol className="text-xs text-gray-600 space-y-1 list-decimal list-inside">
            <li>Open Folder Controller Agent on your Windows PC</li>
            <li>Paste the token when prompted</li>
            <li>Agent will connect automatically</li>
            <li>This PC will appear here</li>
          </ol>
        </div> */}

        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
  <p className="text-sm font-semibold text-gray-900 mb-2">
    📥 Step 1: Download the Agent
  </p>
  <a
    href="https://github.com/Raj-Hans-Hub/folder-controller/releases/download/v1.0.0-agent/FolderController-Agent.zip"
    target="_blank"
    rel="noopener noreferrer"
    className="btn-primary w-full text-sm mb-3 flex items-center justify-center gap-2"
  >
    ⬇ Download FolderController-Agent.zip
  </a>

  <p className="text-sm font-semibold text-gray-900 mb-2 mt-4">
    📦 Step 2: Install & Connect
  </p>
  <ol className="text-xs text-gray-700 space-y-1.5 list-decimal list-inside">
    <li>
      Install <strong>Node.js 22+</strong> from{' '}
      <a
        href="https://nodejs.org/"
        target="_blank"
        rel="noopener noreferrer"
        className="text-brand-600 underline"
      >
        nodejs.org
      </a>
    </li>
    <li>
      Extract the ZIP to <code className="bg-white px-1 rounded">C:\FolderControllerAgent</code>
    </li>
    <li>Open CMD in that folder</li>
    <li>
      Run <code className="bg-white px-1 rounded">npm install</code>
    </li>
    <li>
      Run <code className="bg-white px-1 rounded">npm start</code>
    </li>
    <li>Paste the token above when prompted</li>
  </ol>

  <div className="mt-3 p-2 bg-amber-50 border border-amber-200 rounded text-xs text-amber-800">
    <strong>Optional:</strong> For auto-start on PC boot, install{' '}
    <a
      href="https://github.com/aelassas/servy/releases"
      target="_blank"
      rel="noopener noreferrer"
      className="underline"
    >
      Servy
    </a>{' '}
    (free Windows service manager).
  </div>
</div>

        <div className="flex justify-end">
          <button onClick={onClose} className="btn-secondary">
            Done
          </button>
        </div>
      </div>
    </div>
  );
}