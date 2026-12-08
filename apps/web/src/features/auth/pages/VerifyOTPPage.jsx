import { useEffect, useState, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { verifySignup, resendSignupOTP } from '../api/authApi.js';
import OTPInput from '../components/OTPInput.jsx';

const RESEND_COOLDOWN_SECONDS = 60;

export default function VerifyOTPPage() {
  const navigate = useNavigate();
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [verificationToken, setVerificationToken] = useState('');
  const [email, setEmail] = useState('');
  const timerRef = useRef(null);
  const infoTimerRef = useRef(null);

  useEffect(() => {
    const token = sessionStorage.getItem('signup_verification_token');
    const storedEmail = sessionStorage.getItem('signup_email');

    if (!token || !storedEmail) {
      navigate('/signup', { replace: true });
      return;
    }

    setVerificationToken(token);
    setEmail(storedEmail);
  }, [navigate]);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;

    timerRef.current = setTimeout(() => {
      setResendCooldown((c) => c - 1);
    }, 1000);

    return () => clearTimeout(timerRef.current);
  }, [resendCooldown]);

  useEffect(() => {
    return () => {
      if (infoTimerRef.current) clearTimeout(infoTimerRef.current);
    };
  }, []);

  const showInfo = (message, duration = 5000) => {
    setInfo(message);
    if (infoTimerRef.current) clearTimeout(infoTimerRef.current);
    infoTimerRef.current = setTimeout(() => setInfo(''), duration);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (otp.length !== 6) {
      setError('Please enter all 6 digits');
      return;
    }

    setLoading(true);
    try {
      const data = await verifySignup({
        verificationToken,
        emailOtp: otp
      });

      sessionStorage.removeItem('signup_verification_token');
      sessionStorage.removeItem('signup_email');
      sessionStorage.setItem('signup_success_email', data.user.email);

      navigate('/login', { replace: true });
    } catch (err) {
      setError(err.message || 'Verification failed');
      setOtp('');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0 || resending) return;

    setResending(true);
    setError('');
    try {
      await resendSignupOTP(verificationToken);
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      showInfo('New verification code sent to your email!');
      setOtp('');
    } catch (err) {
      setError(err.message || 'Failed to resend code');
      if (err.code === 'OTP_COOLDOWN' || err.code === 'RATE_LIMITED') {
        setResendCooldown(RESEND_COOLDOWN_SECONDS);
      }
    } finally {
      setResending(false);
    }
  };

  if (!verificationToken) {
    return (
      <div className="card p-8 text-center">
        <p className="text-sm text-gray-600">Loading...</p>
      </div>
    );
  }

  return (
    <div className="card p-8">
      <div className="mb-6 text-center">
        <h1 className="text-2xl font-bold text-gray-900">Verify your email</h1>
        <p className="text-sm text-gray-600 mt-2">We sent a 6-digit code to</p>
        <p className="text-sm font-medium text-gray-900 mt-1">{email}</p>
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

      <form onSubmit={handleSubmit} noValidate>
        <div className="mb-6">
          <OTPInput value={otp} onChange={setOtp} disabled={loading} />
        </div>

        <button
          type="submit"
          disabled={loading || otp.length !== 6}
          className="btn-primary w-full"
        >
          {loading ? 'Verifying...' : 'Verify Account'}
        </button>
      </form>

      <div className="mt-6 text-center">
        <p className="text-sm text-gray-600 mb-2">Didn't receive the code?</p>
        <button
          type="button"
          onClick={handleResend}
          disabled={resendCooldown > 0 || resending}
          className="text-sm font-medium text-brand-600 hover:text-brand-700 disabled:text-gray-400 disabled:cursor-not-allowed"
        >
          {resending
            ? 'Sending...'
            : resendCooldown > 0
            ? `Resend in ${resendCooldown}s`
            : 'Resend code'}
        </button>
      </div>

      <p className="mt-6 text-center text-sm text-gray-600">
        Wrong email?{' '}
        <Link to="/signup" className="text-brand-600 hover:text-brand-700 font-medium">
          Sign up again
        </Link>
      </p>
    </div>
  );
}