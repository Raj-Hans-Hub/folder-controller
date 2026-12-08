import { useState } from 'react';
import { useAuth } from '../hooks/useAuth.js';
import PasswordInput from '../features/auth/components/PasswordInput.jsx';
import { changePassword } from '../features/auth/api/authApi.js';

export default function SecurityPage() {
  const { user } = useAuth();
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (newPassword !== confirmPassword) {
      setError('New passwords do not match');
      return;
    }

    if (newPassword === currentPassword) {
      setError('New password must be different from current');
      return;
    }

    setLoading(true);
    try {
      await changePassword(currentPassword, newPassword);
      setSuccess('Password changed successfully! All other sessions have been logged out.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowChangePassword(false);
      setTimeout(() => setSuccess(''), 5000);
    } catch (err) {
      setError(err.message || 'Failed to change password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Security</h1>
        <p className="text-sm text-gray-600 mt-1">
          Manage your account security settings.
        </p>
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700 flex justify-between">
          <span>{error}</span>
          <button onClick={() => setError('')} className="text-red-500">×</button>
        </div>
      )}

      {success && (
        <div className="mb-4 p-3 rounded-lg bg-green-50 border border-green-200 text-sm text-green-700 flex justify-between">
          <span>{success}</span>
          <button onClick={() => setSuccess('')} className="text-green-500">×</button>
        </div>
      )}

      <div className="space-y-6">
        {/* Account Information */}
        <div className="card p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            Account Information
          </h2>
          <dl className="space-y-3">
            <div className="flex justify-between">
              <dt className="text-sm text-gray-600">Email</dt>
              <dd className="text-sm font-medium text-gray-900">
                {user?.email}
                {user?.emailVerified && (
                  <span className="ml-2 text-xs text-green-600">✓ Verified</span>
                )}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-sm text-gray-600">Phone</dt>
              <dd className="text-sm font-medium text-gray-900">
                {user?.phoneE164}
                {user?.phoneVerified ? (
                  <span className="ml-2 text-xs text-green-600">✓ Verified</span>
                ) : (
                  <span className="ml-2 text-xs text-amber-600">Not verified</span>
                )}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-sm text-gray-600">Two-factor authentication</dt>
              <dd className="text-sm font-medium text-gray-900">
                {user?.mfaEnabled ? (
                  <span className="text-green-600">Enabled</span>
                ) : (
                  <span className="text-red-600">Disabled</span>
                )}
              </dd>
            </div>
          </dl>
        </div>

        {/* Change Password */}
        <div className="card p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">Password</h2>
            {!showChangePassword && (
              <button
                onClick={() => setShowChangePassword(true)}
                className="btn-primary text-sm"
              >
                Change Password
              </button>
            )}
          </div>

          {showChangePassword && (
            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label className="label">Current password</label>
                <PasswordInput
                  id="currentPassword"
                  name="currentPassword"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter current password"
                  autoComplete="current-password"
                />
              </div>
              <div>
                <label className="label">New password</label>
                <PasswordInput
                  id="newPassword"
                  name="newPassword"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 12 characters"
                  autoComplete="new-password"
                />
                <p className="mt-1 text-xs text-gray-500">
                  Must include uppercase, lowercase, number, and special character
                </p>
              </div>
              <div>
                <label className="label">Confirm new password</label>
                <PasswordInput
                  id="confirmPassword"
                  name="confirmPassword"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  autoComplete="new-password"
                />
              </div>

              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
                <strong>Note:</strong> Changing your password will log you out of all
                other devices.
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowChangePassword(false);
                    setCurrentPassword('');
                    setNewPassword('');
                    setConfirmPassword('');
                    setError('');
                  }}
                  disabled={loading}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading || !currentPassword || !newPassword || !confirmPassword}
                  className="btn-primary"
                >
                  {loading ? 'Changing...' : 'Change Password'}
                </button>
              </div>
            </form>
          )}

          {!showChangePassword && (
            <p className="text-sm text-gray-600">
              Last changed: Unknown
            </p>
          )}
        </div>

        {/* More features coming */}
        <div className="card p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-2">
            More security features coming soon
          </h2>
          <ul className="space-y-2 text-sm text-gray-600">
            <li>• Trusted devices management</li>
            <li>• Login history</li>
            <li>• Session alerts for new devices</li>
            <li>• Two-factor recovery codes</li>
          </ul>
        </div>
      </div>
    </div>
  );
}