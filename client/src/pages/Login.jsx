import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { BrandLogo } from '../components/BrandLogo.jsx';
import {
  loginWithGoogle,
  loginWithPassword,
  registerPatient,
  requestOtp,
  verifyOtp,
} from '../services/api.js';

export default function Login() {
  const { user, loginSuccess } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState('password');
  const [showPassword, setShowPassword] = useState(false);

  const [phone, setPhone] = useState('+91-9876543210');
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [devOtp, setDevOtp] = useState('');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [regName, setRegName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regPhone, setRegPhone] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const redirectedRef = useRef(false);

  useEffect(() => {
    if (!user) {
      redirectedRef.current = false;
      return;
    }
    if (location.pathname === '/login' && !redirectedRef.current) {
      redirectedRef.current = true;
      const from = location.state?.from;
      const defaultDest = user.role === 'patient' ? '/' : '/pharmacist';
      navigate(from && from !== '/login' && user.role === 'patient' ? from : defaultDest, {
        replace: true,
      });
    }
  }, [user, navigate, location.pathname, location.state]);

  function switchMode(nextMode) {
    setMode(nextMode);
    setError('');
    setInfoMessage('');
    if (nextMode === 'staff') {
      setEmail('pharmacist@medcare.demo');
      setPassword('');
    } else if (nextMode === 'password') {
      setEmail('patient@medcare.demo');
      setPassword('');
    } else if (nextMode === 'register') {
      setEmail('');
      setPassword('');
    }
  }

  async function handleRequestOtp(e) {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    setSubmitting(true);

    try {
      const data = await requestOtp(phone);
      setOtpSent(true);
      setDevOtp(data.devOtp || '');
      if (data.devOtp) {
        console.info(`[MedCare Mock OTP] Phone: ${data.phone} | Code: ${data.devOtp}`);
      }
      setInfoMessage(`6-digit OTP sent to ${data.phone}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyOtp(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const data = await verifyOtp(phone, otp);
      redirectedRef.current = true;
      loginSuccess(data.token, data.user);
      const from = location.state?.from;
      navigate(from && from !== '/login' ? from : '/', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePasswordLogin(e) {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    setSubmitting(true);

    try {
      const loginType = mode === 'staff' ? 'staff' : 'patient';
      const data = await loginWithPassword({ email, password, loginType });
      redirectedRef.current = true;
      loginSuccess(data.token, data.user, data.authMode || 'express');
      const from = location.state?.from;
      navigate(
        data.user.role === 'patient'
          ? from && from !== '/login'
            ? from
            : '/'
          : '/pharmacist',
        { replace: true }
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleLogin() {
    setError('');
    setInfoMessage('');
    setSubmitting(true);

    try {
      const data = await loginWithGoogle();
      redirectedRef.current = true;
      loginSuccess(data.token, data.user, 'firebase');
      const from = location.state?.from;
      navigate(from && from !== '/login' ? from : '/', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const data = await registerPatient({
        name: regName,
        username: regUsername,
        phone: regPhone,
        email,
        password,
      });
      redirectedRef.current = true;
      loginSuccess(data.token, data.user, 'firebase');
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[85vh] max-w-4xl items-center justify-center py-4">
      <section className="grid w-full overflow-hidden rounded-3xl border border-[#DCE4DE] bg-white shadow-xl md:grid-cols-12">
        {/* Left Panel: Deep Forest Green */}
        <div className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#1B4332] via-[#1F4C38] to-[#265A42] p-8 text-white md:col-span-5 md:p-9">
          <svg
            viewBox="0 0 260 260"
            fill="none"
            className="pointer-events-none absolute -right-10 -top-6 h-56 w-56 text-white/10"
            aria-hidden="true"
          >
            <path d="M210 30c-45 12-80 42-98 92 46-6 82-38 98-92Z" fill="currentColor" />
            <path d="M165 40v48M141 64h48" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
          </svg>

          <div className="relative z-10">
            <BrandLogo variant="light" showStoreName />
            <h1 className="mt-8 text-center text-2xl font-extrabold leading-snug tracking-tight sm:text-3xl md:text-left">
              Your Health,
              <br />
              Delivered with Care.
            </h1>
          </div>

          <div className="relative z-10 my-8 flex items-center justify-center">
            <div className="relative flex items-end gap-3 rounded-3xl bg-white/10 px-6 py-5 ring-1 ring-white/15 backdrop-blur-xs">
              <div className="flex h-14 w-12 flex-col items-center justify-center rounded-xl bg-white/20 ring-1 ring-white/25">
                <div className="grid grid-cols-2 gap-1">
                  <span className="h-2 w-2 rounded-full bg-white/75" />
                  <span className="h-2 w-2 rounded-full bg-white/75" />
                  <span className="h-2 w-2 rounded-full bg-white/75" />
                  <span className="h-2 w-2 rounded-full bg-white/75" />
                </div>
              </div>
              <div className="flex h-24 w-16 flex-col items-center justify-end rounded-2xl bg-[#D4E4D9]/90 pb-3 text-[#1B4332] shadow-md">
                <div className="mb-auto h-4 w-11 rounded-t-lg bg-[#143326]" />
                <span className="text-lg font-extrabold">+</span>
                <span className="text-[9px] font-bold uppercase tracking-wider">MedCare</span>
              </div>
              <div className="flex h-16 w-10 flex-col items-center justify-center rounded-xl bg-white/85 text-[#1B4332] shadow-sm">
                <div className="mb-auto h-2.5 w-6 rounded-t bg-[#1B4332]" />
                <span className="pb-2 text-[9px] font-extrabold">Rx</span>
              </div>
              <div className="absolute -right-3 -top-3 flex h-11 w-11 items-center justify-center rounded-full bg-white/20 text-white ring-1 ring-white/40 backdrop-blur-sm">
                <span className="text-xl font-bold">+</span>
              </div>
            </div>
          </div>

          <div className="relative z-10 flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-[11px] font-semibold text-white ring-1 ring-white/20 backdrop-blur-xs">
              ✓ 5-Min Rx Verification
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-[11px] font-semibold text-white ring-1 ring-white/20 backdrop-blur-xs">
              ✓ Fast Local Delivery
            </span>
          </div>
        </div>

        {/* Right Panel: Crisp White Auth Form */}
        <div className="flex flex-col justify-center bg-white p-7 text-[#141A17] sm:p-10 md:col-span-7">
          <div className="text-center md:text-left">
            <h2 className="text-2xl font-extrabold tracking-tight text-[#141A17]">
              {mode === 'register'
                ? 'Create Your Account'
                : mode === 'staff'
                  ? 'Pharmacist Staff Portal'
                  : 'Welcome Back'}
            </h2>
            <p className="mt-1 text-xs text-[#5D6B63]">
              {mode === 'staff'
                ? 'Authorized MedCare Pharmacy pharmacist & admin sign-in'
                : 'Sign in to access MedCare Pharmacy storefront, prescriptions & orders'}
            </p>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-1 rounded-full bg-[#F2F5F2] p-1 text-[11px] font-semibold sm:text-xs">
            <button
              type="button"
              onClick={() => switchMode('password')}
              className={`rounded-full py-2 transition-all ${
                mode === 'password'
                  ? 'bg-white text-[#1B4332] shadow-xs'
                  : 'text-[#536159] hover:text-[#141A17]'
              }`}
            >
              User / Email
            </button>
            <button
              type="button"
              onClick={() => switchMode('otp')}
              className={`rounded-full py-2 transition-all ${
                mode === 'otp'
                  ? 'bg-white text-[#1B4332] shadow-xs'
                  : 'text-[#536159] hover:text-[#141A17]'
              }`}
            >
              Mobile OTP
            </button>
            <button
              type="button"
              onClick={() => switchMode('staff')}
              className={`rounded-full py-2 transition-all ${
                mode === 'staff'
                  ? 'bg-[#1B4332] text-white shadow-xs'
                  : 'text-[#536159] hover:text-[#141A17]'
              }`}
            >
              Staff Portal
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700"
            >
              {error}
            </div>
          )}

          {infoMessage && (
            <div className="mt-4 rounded-2xl border border-[#C8DDD0] bg-[#E3EDE6] px-4 py-2.5 text-xs font-medium text-[#1B4332]">
              {infoMessage}
            </div>
          )}

          {mode === 'otp' && (
            <div className="mt-5 space-y-4">
              <form onSubmit={handleRequestOtp} className="space-y-3">
                <div>
                  <label htmlFor="otp-phone" className="block text-xs font-bold text-[#141A17]">
                    Phone Number
                  </label>
                  <div className="relative mt-1.5 flex gap-2">
                    <div className="relative flex-1">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6F7D75]"
                      >
                        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92Z" />
                      </svg>
                      <input
                        id="otp-phone"
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91-9876543210"
                        className="w-full rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] py-2.5 pl-10 pr-3 text-sm text-[#141A17] focus:border-[#1B4332] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="shrink-0 rounded-full bg-[#1B4332] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#234E3A] disabled:opacity-60"
                    >
                      {otpSent ? 'Resend' : 'Send OTP'}
                    </button>
                  </div>
                  <p className="mt-1.5 text-[11px] text-[#66756C]">
                    Demo patient phone: <code className="font-semibold">+91-9876543210</code>
                  </p>
                </div>
              </form>

              {otpSent && (
                <form onSubmit={handleVerifyOtp} className="space-y-4 border-t border-[#EDF1EE] pt-4">
                  {devOtp && (
                    <div className="flex items-center justify-between rounded-2xl border border-[#C8DDD0] bg-[#E3EDE6] px-4 py-3 text-xs text-[#1B4332]">
                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wide text-[#2D5944]">
                          Dev OTP Code
                        </span>
                        <span className="font-mono text-lg font-extrabold tracking-widest">
                          {devOtp}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setOtp(devOtp)}
                        className="rounded-full bg-white px-3 py-1.5 text-[11px] font-bold text-[#1B4332] shadow-xs hover:bg-[#F7F8F5]"
                      >
                        Auto-fill OTP
                      </button>
                    </div>
                  )}

                  <div>
                    <label htmlFor="otp-code" className="block text-xs font-bold text-[#141A17]">
                      6-Digit Verification Code
                    </label>
                    <input
                      id="otp-code"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={otp}
                      onChange={(e) => setOtp(e.target.value)}
                      placeholder="••••••"
                      className="mt-1.5 w-full rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] px-4 py-2.5 text-center font-mono text-base tracking-[0.35em] text-[#141A17] focus:border-[#1B4332] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-full bg-[#1B4332] py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#234E3A] disabled:opacity-60"
                  >
                    {submitting ? 'Verifying...' : 'Sign In with OTP'}
                  </button>
                </form>
              )}
            </div>
          )}

          {(mode === 'password' || mode === 'staff') && (
            <form onSubmit={handlePasswordLogin} className="mt-5 space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-xs font-bold text-[#141A17]">
                  {mode === 'staff' ? 'Pharmacist Email or Username' : 'Username or Email Address'}
                </label>
                <div className="relative mt-1.5">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6F7D75]"
                  >
                    <rect x="3" y="5" width="18" height="14" rx="2" />
                    <path d="m3 7 9 6 9-6" />
                  </svg>
                  <input
                    id="login-email"
                    type="text"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={
                      mode === 'staff'
                        ? 'pharmacist@medcare.demo'
                        : 'username or patient@medcare.demo'
                    }
                    className="w-full rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] py-2.5 pl-10 pr-3 text-sm text-[#141A17] focus:border-[#1B4332] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-bold text-[#141A17]">
                  Password
                </label>
                <div className="relative mt-1.5">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6F7D75]"
                  >
                    <rect x="5" y="11" width="14" height="10" rx="2" />
                    <path d="M8 11V7a4 4 0 1 1 8 0v4" />
                  </svg>
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] py-2.5 pl-10 pr-10 text-sm text-[#141A17] focus:border-[#1B4332] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#5D6B63] hover:text-[#1B4332]"
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl bg-[#F7F8F5] px-3.5 py-2 text-[11px] text-[#536159]">
                <span>
                  {mode === 'staff' ? (
                    <>
                      Demo: <code>pharmacist@medcare.demo</code> / <code>Pharmacist@123</code>
                    </>
                  ) : (
                    <>
                      Demo: <code>patient@medcare.demo</code> / <code>Patient@123</code>
                    </>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (mode === 'staff') {
                      setEmail('pharmacist@medcare.demo');
                      setPassword('Pharmacist@123');
                    } else {
                      setEmail('patient@medcare.demo');
                      setPassword('Patient@123');
                    }
                  }}
                  className="font-bold text-[#1B4332] hover:underline"
                >
                  Use Demo
                </button>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-full bg-[#1B4332] py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#234E3A] disabled:opacity-60"
              >
                {submitting
                  ? 'Signing in...'
                  : mode === 'staff'
                    ? 'Sign In to Staff Portal'
                    : 'Sign In'}
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="mt-5 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="reg-name" className="block text-xs font-bold text-[#141A17]">
                    Full Name
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Ananya Verma"
                    className="mt-1 w-full rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] px-3.5 py-2.5 text-sm focus:border-[#1B4332] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="reg-username" className="block text-xs font-bold text-[#141A17]">
                    Username
                  </label>
                  <input
                    id="reg-username"
                    type="text"
                    required
                    value={regUsername}
                    onChange={(e) => setRegUsername(e.target.value)}
                    placeholder="ananya.v"
                    className="mt-1 w-full rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] px-3.5 py-2.5 text-sm focus:border-[#1B4332] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="reg-phone" className="block text-xs font-bold text-[#141A17]">
                    Phone Number
                  </label>
                  <input
                    id="reg-phone"
                    type="tel"
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    placeholder="+91-9800011122"
                    className="mt-1 w-full rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] px-3.5 py-2.5 text-sm focus:border-[#1B4332] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="reg-email" className="block text-xs font-bold text-[#141A17]">
                    Email Address
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ananya@example.com"
                    className="mt-1 w-full rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] px-3.5 py-2.5 text-sm focus:border-[#1B4332] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="reg-pass" className="block text-xs font-bold text-[#141A17]">
                  Password (min 6 characters)
                </label>
                <input
                  id="reg-pass"
                  type="password"
                  minLength={6}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create password"
                  className="mt-1 w-full rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] px-3.5 py-2.5 text-sm focus:border-[#1B4332] focus:bg-white focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-between rounded-xl bg-[#F7F8F5] px-3.5 py-2 text-[11px] text-[#536159]">
                <span>
                  {mode === 'staff' ? (
                    <>
                      Demo: <code>pharmacist@medcare.demo</code> / <code>Pharmacist@123</code>
                    </>
                  ) : (
                    <>
                      Demo: <code>patient@medcare.demo</code> / <code>Patient@123</code>
                    </>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (mode === 'staff') {
                      setEmail('pharmacist@medcare.demo');
                      setPassword('Pharmacist@123');
                    } else {
                      setEmail('patient@medcare.demo');
                      setPassword('Patient@123');
                    }
                  }}
                  className="font-bold text-[#1B4332] hover:underline"
                >
                  Use Demo
                </button>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-full bg-[#1B4332] py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#234E3A] disabled:opacity-60"
              >
                {submitting ? 'Creating Account...' : 'Create Account'}
              </button>
            </form>
          )}

          {mode !== 'staff' && (
            <div className="mt-5">
              <div className="relative flex items-center justify-center">
                <div className="w-full border-t border-[#EAEFEA]" />
                <span className="shrink-0 whitespace-nowrap bg-white px-3 text-[11px] font-medium text-[#6B7A72]">
                  or continue with
                </span>
                <div className="w-full border-t border-[#EAEFEA]" />
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={handleGoogleLogin}
                className="mt-3.5 flex w-full items-center justify-center gap-2.5 rounded-full border border-[#DDE4DF] bg-white py-2.5 text-xs font-bold text-[#141A17] shadow-2xs transition-colors hover:bg-[#F7F8F5] disabled:opacity-60 sm:text-sm"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.48 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.13H1.02v3.14C3.03 21.15 7.21 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.03 14.02A7.18 7.18 0 0 1 4.65 12c0-.7.13-1.38.38-2.02V6.84H1.02A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.02 5.16l4.01-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.85c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.29 0 12 0 7.21 0 3.03 2.85 1.02 6.84l4.01 3.14C6.01 7.04 8.76 4.85 12 4.85Z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>
            </div>
          )}

          <p className="mt-6 text-center text-xs text-[#5D6B63]">
            {mode === 'register' ? (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('otp')}
                  className="font-bold text-[#1B4332] hover:underline"
                >
                  Sign In
                </button>
              </>
            ) : (
              <>
                New to MedCare?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="font-bold text-[#1B4332] hover:underline"
                >
                  Create an account
                </button>
              </>
            )}
          </p>
        </div>
      </section>
    </div>
  );
}
