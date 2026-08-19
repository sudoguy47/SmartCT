import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Lock, ShieldCheck, CheckCircle2, XCircle, AlertCircle, ArrowRight, Loader2, Eye, EyeOff, KeyRound } from 'lucide-react';
import { authService, passwordValidator } from '../../services/authService';
import { isSupabaseConfigured, supabase } from '../../services/supabaseClient';

export const AdminResetPassword: React.FC = () => {
  const navigate = useNavigate();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isVerifyingSession, setIsVerifyingSession] = useState(true);
  const [hasValidToken, setHasValidToken] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Password validation analysis
  const validation = passwordValidator.validate(newPassword);
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;

  useEffect(() => {
    let isMounted = true;

    const verifyRecoverySession = async () => {
      if (!isSupabaseConfigured() || !supabase) {
        if (isMounted) {
          setErrorMsg('Supabase is not configured. Please check your environment variables.');
          setIsVerifyingSession(false);
        }
        return;
      }

      // Check current session from Supabase
      const session = await authService.getCurrentSession();
      if (session) {
        if (isMounted) {
          setHasValidToken(true);
          setIsVerifyingSession(false);
        }
        return;
      }

      // Listen for auth state change in case of asynchronous hash/token parsing
      const { data: authListener } = supabase.auth.onAuthStateChange(async (event, currentSession) => {
        if (!isMounted) return;
        if (event === 'PASSWORD_RECOVERY' || currentSession) {
          setHasValidToken(true);
          setIsVerifyingSession(false);
        }
      });

      // Timeout fallback after 3.5s if no valid recovery token was detected in URL
      const timer = setTimeout(() => {
        if (isMounted && isVerifyingSession) {
          setIsVerifyingSession(false);
          // If no session after timeout, token might be missing or expired
          setHasValidToken(false);
        }
      }, 3500);

      return () => {
        authListener?.subscription?.unsubscribe();
        clearTimeout(timer);
      };
    };

    verifyRecoverySession();

    return () => {
      isMounted = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!validation.isValid) {
      setErrorMsg('Please ensure your new password satisfies all security requirements.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match. Please re-enter.');
      return;
    }

    setIsLoading(true);

    try {
      const result = await authService.updatePassword(newPassword);

      if (!result.success) {
        setErrorMsg(result.message);
        setIsLoading(false);
        return;
      }

      setSuccessMsg('Your password has been successfully reset! Redirecting to login...');
      
      // Sign out from the temporary recovery session so user can log in cleanly
      await authService.signOut();

      setTimeout(() => {
        navigate('/admin/login', { replace: true });
      }, 2500);
    } catch (err: any) {
      setErrorMsg(err.message || 'An error occurred while updating your password.');
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-10 sm:py-16">
      <div className="bg-zinc-900/70 backdrop-blur-xl rounded-3xl border border-zinc-800/80 p-6 sm:p-8 shadow-2xl relative overflow-hidden">
        {/* Decorative ambient blur */}
        <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 rounded-full blur-2xl pointer-events-none" />

        {/* Top Icon */}
        <div className="w-14 h-14 rounded-2xl bg-blue-500/10 text-blue-400 border border-blue-500/20 flex items-center justify-center font-bold mx-auto mb-5 shadow-lg">
          <KeyRound className="w-7 h-7" />
        </div>

        {/* Header */}
        <div className="text-center mb-6">
          <h2 className="text-2xl font-bold text-zinc-100 tracking-tight">Create New Password</h2>
          <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
            Enter a strong, secure password for your administrator account.
          </p>
        </div>

        {/* Loading session check state */}
        {isVerifyingSession && (
          <div className="p-8 text-center space-y-3">
            <Loader2 className="w-8 h-8 animate-spin text-blue-400 mx-auto" />
            <p className="text-xs text-zinc-400">Verifying secure recovery token...</p>
          </div>
        )}

        {/* Invalid or Expired Token State */}
        {!isVerifyingSession && !hasValidToken && !successMsg && (
          <div className="space-y-5">
            <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs space-y-2">
              <div className="flex items-center gap-2 font-bold text-rose-200">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                <span>Password Reset Link Expired or Invalid</span>
              </div>
              <p className="text-[11px] leading-relaxed text-rose-300/80">
                For security reasons, password reset links expire after 1 hour and can only be used once. Please request a new password reset link.
              </p>
            </div>

            <Link
              to="/admin/login"
              className="w-full bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold py-3 px-4 rounded-2xl text-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              Return to Admin Login <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        )}

        {/* Error Notification */}
        {errorMsg && (
          <div className="mb-5 p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Success Notification */}
        {successMsg && (
          <div className="mb-5 p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-3 animate-in fade-in">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <div>
              <p className="font-bold text-emerald-200">Password Reset Successful</p>
              <p className="text-[11px] text-emerald-300/90 mt-0.5">{successMsg}</p>
            </div>
          </div>
        )}

        {/* Active Reset Password Form */}
        {!isVerifyingSession && hasValidToken && !successMsg && (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* New Password Input */}
            <div>
              <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1.5">
                New Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••••••"
                  required
                  className="w-full pl-10 pr-11 py-3 bg-zinc-950/80 border border-zinc-800 rounded-2xl text-zinc-100 text-sm placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500/80 focus:border-transparent transition-all font-mono"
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

            {/* Password Complexity Checklist & Strength Meter */}
            {newPassword.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-zinc-950/70 border border-zinc-800/80 space-y-2.5">
                {/* Strength Meter Bar */}
                <div className="flex items-center justify-between text-[10px] font-semibold text-zinc-400">
                  <span>Password Strength</span>
                  <span
                    className={`font-bold ${
                      validation.strengthLabel === 'Very Strong'
                        ? 'text-emerald-400'
                        : validation.strengthLabel === 'Strong'
                        ? 'text-blue-400'
                        : validation.strengthLabel === 'Fair'
                        ? 'text-amber-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {validation.strengthLabel}
                  </span>
                </div>
                <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden flex gap-1">
                  {[0, 1, 2, 3, 4].map((step) => (
                    <div
                      key={step}
                      className={`h-full flex-1 rounded-full transition-all duration-300 ${
                        step <= validation.score
                          ? validation.score >= 4
                            ? 'bg-emerald-500'
                            : validation.score >= 3
                            ? 'bg-blue-500'
                            : validation.score >= 2
                            ? 'bg-amber-500'
                            : 'bg-rose-500'
                          : 'bg-zinc-800'
                      }`}
                    />
                  ))}
                </div>

                {/* Granular Rules Checklist */}
                <div className="grid grid-cols-1 gap-1 text-[11px] pt-1">
                  {validation.rules.map((rule, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      {rule.passed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-zinc-600 shrink-0" />
                      )}
                      <span className={rule.passed ? 'text-zinc-300 font-medium' : 'text-zinc-500'}>
                        {rule.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Confirm New Password Input */}
            <div>
              <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1.5">
                Confirm New Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••••••"
                  required
                  className="w-full pl-10 pr-10 py-3 bg-zinc-950/80 border border-zinc-800 rounded-2xl text-zinc-100 text-sm placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500/80 focus:border-transparent transition-all font-mono"
                />
                <ShieldCheck className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3.5" />
                {confirmPassword && (
                  <div className="absolute right-3.5 top-3.5">
                    {passwordsMatch ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-400" />
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading || !validation.isValid || !passwordsMatch}
              className="w-full mt-2 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold py-3.5 px-4 rounded-2xl text-sm transition-all shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Updating Password Securely...
                </>
              ) : (
                <>
                  Set New Password &amp; Continue <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <div className="text-center pt-2">
              <Link
                to="/admin/login"
                className="text-xs text-zinc-400 hover:text-zinc-200 transition-colors"
              >
                Back to Admin Login
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
