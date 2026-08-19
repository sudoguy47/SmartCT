import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Lock, User, AlertCircle, ArrowRight, Loader2, Mail, CheckCircle2, Eye, EyeOff, KeyRound, Clock, ShieldAlert, X } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../../services/supabaseClient';
import { authService, rateLimiter, RateLimitState, sanitizeAuthError } from '../../services/authService';
import { securityLogger } from '../../services/securityLogger';

interface AdminLoginProps {
  onLoginSuccess: () => void;
}

export const AdminLogin: React.FC<AdminLoginProps> = ({ onLoginSuccess }) => {
  const [emailOrUser, setEmailOrUser] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  
  // Rate Limit & Lockout State
  const [rateLimitState, setRateLimitState] = useState<RateLimitState>(() => rateLimiter.checkRateLimit());
  const [countdown, setCountdown] = useState<number>(rateLimitState.lockoutRemainingSeconds);

  // Email Verification Modal State
  const [showVerificationModal, setShowVerificationModal] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState('');
  const [resendStatus, setResendStatus] = useState<{ isSending: boolean; success: boolean; message: string } | null>(null);

  // Forgot Password Modal State
  const [showForgotPasswordModal, setShowForgotPasswordModal] = useState(false);
  const [forgotPasswordEmail, setForgotPasswordEmail] = useState('');
  const [forgotPasswordStatus, setForgotPasswordStatus] = useState<{ isSending: boolean; success: boolean; message: string } | null>(null);

  const navigate = useNavigate();

  // Active Countdown Timer for Rate Limiting
  useEffect(() => {
    if (!rateLimitState.isLocked || countdown <= 0) return;

    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setRateLimitState(rateLimiter.checkRateLimit());
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [rateLimitState.isLocked, countdown]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    // Check rate limit before executing
    const currentRate = rateLimiter.checkRateLimit();
    if (currentRate.isLocked) {
      setRateLimitState(currentRate);
      setCountdown(currentRate.lockoutRemainingSeconds);
      setError(`Too many failed login attempts. Account temporarily locked for ${currentRate.lockoutRemainingSeconds}s.`);
      return;
    }

    setIsLoading(true);

    const input = emailOrUser.trim();

    if (!isSupabaseConfigured() || !supabase) {
      setIsLoading(false);
      setError('Supabase is not configured. Please add your Supabase URL & Anon Key to environment variables.');
      return;
    }

    try {
      const email = input.includes('@') ? input : `${input}@smartct.com`;
      const { data, error: authErr } = await supabase.auth.signInWithPassword({
        email: email,
        password: password,
      });

      if (authErr) {
        // Record failed attempt in rate limiter
        const updatedRate = rateLimiter.recordFailedAttempt();
        setRateLimitState(updatedRate);
        if (updatedRate.isLocked) {
          setCountdown(updatedRate.lockoutRemainingSeconds);
          securityLogger.logLockout(email, updatedRate.lockoutRemainingSeconds);
          setError(`Too many failed attempts. Security lockout active for ${updatedRate.lockoutRemainingSeconds} seconds.`);
        } else {
          securityLogger.logAuthFailure(email, authErr.message, updatedRate.failedAttempts);
          const sanitized = sanitizeAuthError(authErr);
          const remainingAttempts = updatedRate.maxAttempts - updatedRate.failedAttempts;
          setError(`${sanitized} (${remainingAttempts} attempt${remainingAttempts === 1 ? '' : 's'} remaining before lockout)`);
        }
        setIsLoading(false);
        return;
      }

      if (data?.session && data?.user) {
        // Check Email Verification Status
        const isVerified = authService.isEmailVerified(data.user);
        
        // If email confirmation is required and user is unverified
        if (!isVerified && data.user.email) {
          setUnverifiedEmail(data.user.email);
          setShowVerificationModal(true);
          securityLogger.log('WARN', 'AUTH', 'UNVERIFIED_LOGIN_BLOCKED', `Unverified account login blocked for ${data.user.email}`, { user: data.user.email });
          // Sign out immediately so unverified sessions cannot access protected resources
          await authService.signOut();
          setIsLoading(false);
          return;
        }

        // Authentication succeeded and email is verified: Reset Rate Limiter
        rateLimiter.resetAttempts();
        securityLogger.logAuthSuccess(email, { userId: data.user.id });
        setIsLoading(false);
        onLoginSuccess();
        navigate('/admin');
        return;
      }
    } catch (err: any) {
      const updatedRate = rateLimiter.recordFailedAttempt();
      setRateLimitState(updatedRate);
      securityLogger.logApiError('supabase.auth.signInWithPassword', err.message || 'Unknown auth error');
      setError(sanitizeAuthError(err));
      setIsLoading(false);
      return;
    }

    setIsLoading(false);
    setError('Invalid credentials.');
  };

  const handleResendVerification = async () => {
    if (!unverifiedEmail) return;
    setResendStatus({ isSending: true, success: false, message: '' });
    const res = await authService.resendVerificationEmail(unverifiedEmail);
    setResendStatus({ isSending: false, success: res.success, message: res.message });
  };

  const handleRequestPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotPasswordEmail) return;
    setForgotPasswordStatus({ isSending: true, success: false, message: '' });
    const res = await authService.requestPasswordReset(forgotPasswordEmail);
    setForgotPasswordStatus({ isSending: false, success: res.success, message: res.message });
  };

  return (
    <div className="max-w-md mx-auto px-4 py-10 sm:py-16">
      <div className="bg-zinc-900/70 backdrop-blur-xl rounded-3xl border border-zinc-800/80 p-6 sm:p-8 shadow-2xl relative overflow-hidden">
        {/* Ambient Top Lighting Glow */}
        <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 rounded-full blur-2xl pointer-events-none" />

        <div className="w-14 h-14 rounded-2xl bg-zinc-800 text-zinc-100 border border-zinc-700/80 flex items-center justify-center font-bold mx-auto mb-5 shadow-lg">
          <ShieldCheck className="w-7 h-7 text-blue-400" />
        </div>

        <div className="text-center mb-6">
          <h2 className="text-2xl font-bold text-zinc-100 tracking-tight">Admin &amp; Educator Portal</h2>
          <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
            Sign in with your registered Supabase Admin account
          </p>
        </div>

        {/* Rate Limiting Active Lockout Warning Banner */}
        {rateLimitState.isLocked && (
          <div className="mb-5 p-4 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs flex items-start gap-3 animate-in fade-in">
            <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-rose-200 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-rose-400" /> Security Lockout Active
              </p>
              <p className="text-[11px] text-rose-300/90 mt-1 leading-relaxed">
                Too many failed login attempts. For your security, this terminal is temporarily locked for{' '}
                <span className="font-bold font-mono text-white underline">{countdown}s</span>.
              </p>
            </div>
          </div>
        )}

        {/* Error Notification */}
        {error && !rateLimitState.isLocked && (
          <div className="mb-5 p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1.5">
              Admin Email
            </label>
            <div className="relative">
              <input
                type="text"
                value={emailOrUser}
                onChange={(e) => setEmailOrUser(e.target.value)}
                disabled={rateLimitState.isLocked || isLoading}
                placeholder="admin@smartct.com"
                required
                className="w-full pl-10 pr-4 py-3 bg-zinc-950/80 border border-zinc-800 disabled:opacity-50 rounded-2xl text-zinc-100 text-sm placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500/80 focus:border-transparent transition-all font-medium"
              />
              <User className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3.5" />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
                Password
              </label>
              <button
                type="button"
                onClick={() => {
                  setForgotPasswordEmail(emailOrUser.includes('@') ? emailOrUser : '');
                  setForgotPasswordStatus(null);
                  setShowForgotPasswordModal(true);
                }}
                className="text-[11px] text-blue-400 hover:text-blue-300 transition-colors font-semibold cursor-pointer"
              >
                Forgot Password?
              </button>
            </div>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={rateLimitState.isLocked || isLoading}
                placeholder="••••••••••••"
                required
                className="w-full pl-10 pr-11 py-3 bg-zinc-950/80 border border-zinc-800 disabled:opacity-50 rounded-2xl text-zinc-100 text-sm placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500/80 focus:border-transparent transition-all font-medium font-mono"
              />
              <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3.5" />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 top-3.5 text-zinc-500 hover:text-zinc-300 cursor-pointer"
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading || rateLimitState.isLocked}
            className="w-full mt-2 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 disabled:opacity-50 text-white font-bold py-3.5 px-4 rounded-2xl text-sm transition-all shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Authenticating with Supabase...
              </>
            ) : rateLimitState.isLocked ? (
              <>
                <Clock className="w-4 h-4" /> Locked ({countdown}s)
              </>
            ) : (
              <>
                Sign In to Dashboard <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Security Feature Badges Footer */}
        <div className="mt-6 pt-5 border-t border-zinc-800/80 flex items-center justify-between text-[10px] text-zinc-500 font-mono">
          <span className="flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> PKCE Protected
          </span>
          <span>30m Idle Expiry</span>
          <span>Bcrypt/Argon2</span>
        </div>
      </div>

      {/* Email Verification Required Pop-up Modal */}
      {showVerificationModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl w-full max-w-md p-6 sm:p-7 shadow-2xl space-y-4 relative">
            <button
              onClick={() => setShowVerificationModal(false)}
              className="absolute top-4 right-4 p-2 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded-xl transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center font-bold">
              <Mail className="w-6 h-6" />
            </div>

            <div>
              <h3 className="text-lg font-bold text-zinc-100">Email Verification Required</h3>
              <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                For administrative security, your account email (<span className="text-zinc-200 font-mono font-medium">{unverifiedEmail}</span>) must be confirmed before accessing the admin dashboard.
              </p>
            </div>

            {resendStatus && (
              <div
                className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                  resendStatus.success
                    ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-300'
                    : 'bg-rose-500/10 border border-rose-500/20 text-rose-300'
                }`}
              >
                {resendStatus.success ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                )}
                <span>{resendStatus.message}</span>
              </div>
            )}

            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={handleResendVerification}
                disabled={resendStatus?.isSending}
                className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-bold py-3 px-4 rounded-xl text-xs transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
              >
                {resendStatus?.isSending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Sending Verification Email...
                  </>
                ) : (
                  <>
                    <Mail className="w-4 h-4" /> Resend Verification Link
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowVerificationModal(false)}
                className="w-full bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-medium py-2.5 px-4 rounded-xl text-xs transition-all cursor-pointer"
              >
                Close &amp; Check Inbox
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Forgot Password Request Modal */}
      {showForgotPasswordModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl w-full max-w-md p-6 sm:p-7 shadow-2xl space-y-4 relative">
            <button
              onClick={() => setShowForgotPasswordModal(false)}
              className="absolute top-4 right-4 p-2 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded-xl transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-12 h-12 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center font-bold">
              <KeyRound className="w-6 h-6" />
            </div>

            <div>
              <h3 className="text-lg font-bold text-zinc-100">Reset Admin Password</h3>
              <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                Enter your admin email address. We will send a secure password reset link with a 1-hour expiration token.
              </p>
            </div>

            {forgotPasswordStatus && (
              <div
                className={`p-3.5 rounded-xl text-xs flex items-center gap-2 ${
                  forgotPasswordStatus.success
                    ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-300'
                    : 'bg-rose-500/10 border border-rose-500/20 text-rose-300'
                }`}
              >
                {forgotPasswordStatus.success ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                )}
                <span>{forgotPasswordStatus.message}</span>
              </div>
            )}

            {!forgotPasswordStatus?.success && (
              <form onSubmit={handleRequestPasswordReset} className="space-y-4 pt-1">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1.5">
                    Account Email
                  </label>
                  <input
                    type="email"
                    value={forgotPasswordEmail}
                    onChange={(e) => setForgotPasswordEmail(e.target.value)}
                    placeholder="admin@smartct.com"
                    required
                    className="w-full px-4 py-3 bg-zinc-950/80 border border-zinc-800 rounded-xl text-zinc-100 text-sm placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
                  />
                </div>

                <div className="space-y-2 pt-1">
                  <button
                    type="submit"
                    disabled={forgotPasswordStatus?.isSending}
                    className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-bold py-3 px-4 rounded-xl text-xs transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {forgotPasswordStatus?.isSending ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> Sending Reset Link...
                      </>
                    ) : (
                      <>
                        <Mail className="w-4 h-4" /> Send Secure Reset Link
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowForgotPasswordModal(false)}
                    className="w-full bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-medium py-2.5 px-4 rounded-xl text-xs transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {forgotPasswordStatus?.success && (
              <button
                type="button"
                onClick={() => setShowForgotPasswordModal(false)}
                className="w-full bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold py-2.5 px-4 rounded-xl text-xs transition-all cursor-pointer mt-3"
              >
                Done
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
