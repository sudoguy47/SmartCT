import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Lock, User, AlertCircle, ArrowRight, Loader2 } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../../services/supabaseClient';

interface AdminLoginProps {
  onLoginSuccess: () => void;
}

export const AdminLogin: React.FC<AdminLoginProps> = ({ onLoginSuccess }) => {
  const [emailOrUser, setEmailOrUser] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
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
        setError(authErr.message || 'Invalid email or password.');
        setIsLoading(false);
        return;
      }

      if (data?.session || data?.user) {
        setIsLoading(false);
        onLoginSuccess();
        navigate('/admin');
        return;
      }
    } catch (err: any) {
      setError(err.message || 'Supabase authentication failed.');
      setIsLoading(false);
      return;
    }

    setIsLoading(false);
    setError('Invalid credentials.');
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12 sm:py-16">
      <div className="bg-zinc-900/70 backdrop-blur-xl rounded-3xl border border-zinc-800/80 p-6 sm:p-8 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 rounded-full blur-2xl pointer-events-none" />

        <div className="w-14 h-14 rounded-2xl bg-zinc-800 text-zinc-100 border border-zinc-700/80 flex items-center justify-center font-bold mx-auto mb-5 shadow-lg">
          <ShieldCheck className="w-7 h-7 text-blue-400" />
        </div>

        <div className="text-center mb-6">
          <h2 className="text-2xl font-bold text-zinc-100 tracking-tight">Admin & Educator Portal</h2>
          <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
            Sign in with your registered Supabase Admin account
          </p>
        </div>

        {error && (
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
                placeholder="admin@smartct.com"
                required
                className="w-full pl-10 pr-4 py-3 bg-zinc-950/80 border border-zinc-800 rounded-2xl text-zinc-100 text-sm placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500/80 focus:border-transparent transition-all font-medium"
              />
              <User className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3.5" />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1.5">
              Password
            </label>
            <div className="relative">
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                className="w-full pl-10 pr-4 py-3 bg-zinc-950/80 border border-zinc-800 rounded-2xl text-zinc-100 text-sm placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500/80 focus:border-transparent transition-all font-medium"
              />
              <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3.5" />
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full mt-2 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 disabled:opacity-50 text-white font-bold py-3.5 px-4 rounded-2xl text-sm transition-all shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Authenticating with Supabase...
              </>
            ) : (
              <>
                Sign In to Dashboard <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};

