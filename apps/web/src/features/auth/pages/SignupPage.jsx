import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { signup } from '../api/authApi.js';
import PasswordInput from '../components/PasswordInput.jsx';

const validate = (form) => {
  const errors = {};

  if (!form.name.trim()) errors.name = 'Name is required';
  else if (form.name.trim().length < 2) errors.name = 'Name is too short';

  if (!form.email.trim()) errors.email = 'Email is required';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errors.email = 'Invalid email';

  if (!form.phoneE164.trim()) errors.phoneE164 = 'Phone is required';
  else if (!/^\+[1-9]\d{9,14}$/.test(form.phoneE164))
    errors.phoneE164 = 'Use format +919876543210';

  if (!form.password) errors.password = 'Password is required';
  else if (form.password.length < 12) errors.password = 'Min 12 characters';
  else if (!/[A-Z]/.test(form.password)) errors.password = 'Add an uppercase letter';
  else if (!/[a-z]/.test(form.password)) errors.password = 'Add a lowercase letter';
  else if (!/[0-9]/.test(form.password)) errors.password = 'Add a number';
  else if (!/[^A-Za-z0-9]/.test(form.password)) errors.password = 'Add a special character';

  return errors;
};

export default function SignupPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: '',
    email: '',
    phoneE164: '+91',
    password: ''
  });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);

  const onChange = (e) => {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setServerError('');

    const validationErrors = validate(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setLoading(true);
    try {
      const data = await signup({
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        phoneE164: form.phoneE164.trim(),
        password: form.password
      });

      // Save verification token for OTP step
      sessionStorage.setItem('signup_verification_token', data.verificationToken);
      sessionStorage.setItem('signup_email', form.email.trim().toLowerCase());

      navigate('/verify-otp');
    } catch (err) {
      if (err.details && Array.isArray(err.details)) {
        const fieldErrors = {};
        for (const d of err.details) {
          fieldErrors[d.path] = d.message;
        }
        setErrors(fieldErrors);
      } else {
        setServerError(err.message || 'Failed to create account');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card p-8">
      <div className="mb-6 text-center">
        <h1 className="text-2xl font-bold text-gray-900">Create your account</h1>
        <p className="text-sm text-gray-600 mt-1">
          Start managing your folders from anywhere
        </p>
      </div>

      {serverError && (
        <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {serverError}
        </div>
      )}

      <form onSubmit={onSubmit} noValidate>
        <div className="space-y-4">
          <div>
            <label htmlFor="name" className="label">
              Full name
            </label>
            <input
              id="name"
              name="name"
              type="text"
              value={form.name}
              onChange={onChange}
              placeholder="John Doe"
              autoComplete="name"
              className="input"
            />
            {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name}</p>}
          </div>

          <div>
            <label htmlFor="email" className="label">
              Email address
            </label>
            <input
              id="email"
              name="email"
              type="email"
              value={form.email}
              onChange={onChange}
              placeholder="you@example.com"
              autoComplete="email"
              className="input"
            />
            {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email}</p>}
          </div>

          <div>
            <label htmlFor="phoneE164" className="label">
              Phone number (with country code)
            </label>
            <input
              id="phoneE164"
              name="phoneE164"
              type="tel"
              value={form.phoneE164}
              onChange={onChange}
              placeholder="+919876543210"
              autoComplete="tel"
              className="input"
            />
            {errors.phoneE164 && (
              <p className="mt-1 text-xs text-red-600">{errors.phoneE164}</p>
            )}
          </div>

          <div>
            <label htmlFor="password" className="label">
              Password
            </label>
            <PasswordInput
              id="password"
              name="password"
              value={form.password}
              onChange={onChange}
              placeholder="At least 12 characters"
              autoComplete="new-password"
            />
            {errors.password && (
              <p className="mt-1 text-xs text-red-600">{errors.password}</p>
            )}
            <p className="mt-1 text-xs text-gray-500">
              Must include uppercase, lowercase, number, and special character
            </p>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="btn-primary w-full mt-6"
        >
          {loading ? 'Creating account...' : 'Create Account'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-gray-600">
        Already have an account?{' '}
        <Link to="/login" className="text-brand-600 hover:text-brand-700 font-medium">
          Sign in
        </Link>
      </p>
    </div>
  );
}