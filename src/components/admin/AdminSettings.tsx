import React, { useState, useEffect } from 'react';
import { RotateCcw, AlertTriangle, Cloud, CloudOff, RefreshCw, CheckCircle2, Clock, Save, Activity, XCircle, ShieldCheck, KeyRound, Lock, ShieldAlert } from 'lucide-react';
import { storageService } from '../../services/storageService';
import { isSupabaseConfigured } from '../../services/supabaseClient';
import { authService, rateLimiter } from '../../services/authService';

interface AdminSettingsProps {
  onRefreshData: () => void;
  showToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const AdminSettings: React.FC<AdminSettingsProps> = ({ onRefreshData, showToast }) => {
  const [showClearResultsModal, setShowClearResultsModal] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [examDurationInput, setExamDurationInput] = useState<number>(() => storageService.getExamDuration());
  const [adminEmail, setAdminEmail] = useState<string>('');
  const [emailVerified, setEmailVerified] = useState<boolean>(true);
  const supabaseConnected = isSupabaseConfigured();

  useEffect(() => {
    authService.getCurrentUser().then((user) => {
      if (user) {
        setAdminEmail(user.email || 'admin@smartct.com');
        setEmailVerified(authService.isEmailVerified(user));
      }
    });
  }, []);

  const results = storageService.getResults();

  const handleConfirmClearAllResults = () => {
    storageService.clearAllResults();
    showToast('success', 'All student exam results cleared! All students can now retake the exam.');
    setShowClearResultsModal(false);
    onRefreshData();
  };

  const handleSyncToSupabase = async () => {
    if (!supabaseConnected) {
      showToast('error', 'Please configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your .env file first.');
      return;
    }

    setIsSyncing(true);
    const result = await storageService.pushLocalDataToSupabase();
    setIsSyncing(false);

    if (result.success) {
      showToast('success', result.message);
      onRefreshData();
    } else {
      showToast('error', result.message);
    }
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResult(null);
    const result = await storageService.testSupabaseConnection();
    setIsTesting(false);
    setTestResult({ success: result.success, message: result.message });

    if (result.success) {
      showToast('success', 'Supabase connection test SUCCESSFUL!');
    } else {
      showToast('error', 'Supabase connection test FAILED!');
    }
  };

  const handleSaveDuration = (e: React.FormEvent) => {
    e.preventDefault();
    const durationNum = parseInt(String(examDurationInput), 10);
    if (isNaN(durationNum) || durationNum < 1 || durationNum > 300) {
      showToast('error', 'Exam duration must be between 1 and 300 minutes.');
      return;
    }

    storageService.saveExamDuration(durationNum);
    showToast('success', `Exam duration updated to ${durationNum} Minutes. Students will see this limit before starting.`);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Clear All Completed Exam Results Card */}
      <div className="bg-zinc-900/60 backdrop-blur-xl rounded-3xl border border-amber-500/30 p-6 sm:p-8 shadow-2xl space-y-5 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/10 rounded-full blur-2xl pointer-events-none"></div>

        <div className="flex items-center gap-3.5 border-b border-zinc-800 pb-4">
          <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center font-bold">
            <RotateCcw className="w-5.5 h-5.5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-zinc-100 flex items-center gap-2">
              Clear All Completed Exam Results
              <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30 font-mono">
                {results.length} Recorded
              </span>
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">Reset submitted student exam results so students can take the exam again</p>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 space-y-3 text-xs">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-bold text-amber-300 text-sm">Clear Completed Results ({results.length} Records)</h4>
              <p className="text-amber-200/80 text-[11px] mt-0.5 leading-relaxed">
                Clears all submitted exam scores and student attempt records. Question bank and enrolled student accounts will stay intact.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowClearResultsModal(true)}
            disabled={results.length === 0}
            className="w-full bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-zinc-950 font-extrabold py-3 px-4 rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer text-xs uppercase tracking-wider"
          >
            <RotateCcw className="w-4 h-4" /> Clear All Completed Exam Results
          </button>
        </div>
      </div>

      {/* Authentication & Session Security Posture Card */}
      <div className="bg-zinc-900/60 backdrop-blur-xl rounded-3xl border border-blue-500/30 p-6 sm:p-8 shadow-2xl space-y-5 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 rounded-full blur-2xl pointer-events-none"></div>

        <div className="flex items-center gap-3.5 border-b border-zinc-800 pb-4">
          <div className="w-11 h-11 rounded-2xl bg-blue-500/15 border border-blue-500/30 text-blue-400 flex items-center justify-center font-bold">
            <ShieldCheck className="w-5.5 h-5.5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-zinc-100 flex items-center gap-2">
              Authentication &amp; Session Security
              <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-mono">
                Hardened
              </span>
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">Enterprise security policies protecting educator access and exam management</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {/* Active Admin Account */}
          <div className="p-3.5 rounded-2xl bg-zinc-950/70 border border-zinc-800/80 space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Active Admin</span>
              {emailVerified ? (
                <span className="text-[10px] text-emerald-400 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Email Verified
                </span>
              ) : (
                <span className="text-[10px] text-amber-400 font-semibold flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" /> Unverified
                </span>
              )}
            </div>
            <p className="text-sm font-bold text-zinc-100 font-mono truncate">{adminEmail || 'admin@smartct.com'}</p>
          </div>

          {/* Idle Timeout Status */}
          <div className="p-3.5 rounded-2xl bg-zinc-950/70 border border-zinc-800/80 space-y-1">
            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Idle Session Timeout</span>
            <p className="text-sm font-bold text-blue-400 font-mono flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-blue-400" /> 30 Minutes Inactivity
            </p>
          </div>

          {/* Rate Limiting Defense */}
          <div className="p-3.5 rounded-2xl bg-zinc-950/70 border border-zinc-800/80 space-y-1">
            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Brute-Force Protection</span>
            <p className="text-sm font-bold text-emerald-400 font-mono flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-emerald-400" /> 5 Attempts / Lockout
            </p>
          </div>

          {/* Password Security Standard */}
          <div className="p-3.5 rounded-2xl bg-zinc-950/70 border border-zinc-800/80 space-y-1">
            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Password Hashing &amp; Entropy</span>
            <p className="text-sm font-bold text-zinc-200 font-mono flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-indigo-400" /> Bcrypt / Argon2id (Salted)
            </p>
          </div>
        </div>
      </div>

      {/* Exam Duration Configuration Card */}
      <div className="bg-zinc-900/60 backdrop-blur-xl rounded-3xl border border-zinc-800/80 p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex items-center gap-3.5 border-b border-zinc-800 pb-4">
          <div className="w-11 h-11 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center font-bold">
            <Clock className="w-5.5 h-5.5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-zinc-100">Exam Time Limit Settings</h3>
            <p className="text-xs text-zinc-400 mt-0.5">Adjust the total allotted time for students taking the examination</p>
          </div>
        </div>

        <form onSubmit={handleSaveDuration} className="space-y-4">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-zinc-300">
              Exam Time Limit (Minutes)
            </label>
            <div className="flex items-center gap-3">
              <input
                type="number"
                min="1"
                max="300"
                value={examDurationInput}
                onChange={(e) => setExamDurationInput(parseInt(e.target.value, 10) || 0)}
                className="w-40 px-4 py-3 bg-zinc-950/80 border border-zinc-800 rounded-2xl text-zinc-100 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent font-bold"
                required
              />
              <span className="text-xs text-zinc-400 font-semibold uppercase tracking-wider">Minutes</span>
            </div>
          </div>

          {/* Quick Preset Duration Buttons */}
          <div className="space-y-1.5">
            <p className="text-[11px] text-zinc-500 font-medium">Quick Presets:</p>
            <div className="flex flex-wrap gap-2">
              {[5, 10, 15, 30, 45, 60].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setExamDurationInput(mins)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-mono font-semibold transition-all cursor-pointer ${
                    examDurationInput === mins
                      ? 'bg-blue-600 border-blue-500 text-white shadow-md'
                      : 'bg-zinc-950/60 border-zinc-800 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
                  }`}
                >
                  {mins} mins
                </button>
              ))}
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              className="bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 px-6 rounded-xl text-xs transition-all shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" /> Save Exam Time Limit
            </button>
          </div>
        </form>
      </div>

      {/* Supabase Connection Status & Diagnostic Test Card */}
      <div className="bg-zinc-900/60 backdrop-blur-xl rounded-3xl border border-zinc-800/80 p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
          <div className="flex items-center gap-3.5">
            <div className={`w-11 h-11 rounded-2xl border flex items-center justify-center font-bold ${supabaseConnected ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 'bg-amber-500/10 border-amber-500/30 text-amber-400'}`}>
              {supabaseConnected ? <Cloud className="w-5.5 h-5.5" /> : <CloudOff className="w-5.5 h-5.5" />}
            </div>
            <div>
              <h3 className="text-base font-bold text-zinc-100 flex items-center gap-2">
                Supabase Realtime Database
                {supabaseConnected ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
                    <CheckCircle2 className="w-3 h-3" /> Configured
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-400">
                    Placeholder / Local Mode
                  </span>
                )}
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">Real-time cross-device synchronization and live anti-cheating monitoring</p>
            </div>
          </div>

          <button
            onClick={handleTestConnection}
            disabled={isTesting}
            className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-xs rounded-xl border border-zinc-700/80 flex items-center gap-2 cursor-pointer transition-all disabled:opacity-50"
          >
            <Activity className={`w-4 h-4 text-blue-400 ${isTesting ? 'animate-spin' : ''}`} />
            {isTesting ? 'Testing...' : 'Test Connection'}
          </button>
        </div>

        {/* Live Test Diagnostic Result Banner */}
        {testResult && (
          <div className={`p-4 rounded-2xl border text-xs flex items-start gap-3 animate-in fade-in ${testResult.success ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200' : 'bg-rose-500/10 border-rose-500/30 text-rose-200'}`}>
            {testResult.success ? <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" /> : <XCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />}
            <div>
              <p className="font-bold text-sm">{testResult.success ? 'Supabase Connection Success!' : 'Supabase Connection Failed'}</p>
              <p className="mt-1 leading-relaxed opacity-90">{testResult.message}</p>
            </div>
          </div>
        )}

        {supabaseConnected ? (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-300 space-y-1.5">
              <p className="font-bold flex items-center gap-2 text-sm">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Database Credentials Detected
              </p>
              <p className="text-emerald-300/80 leading-relaxed">
                Your application is configured with Supabase credentials! Click "Test Connection" above to verify table reachability, or click below to sync local questions and student records to Supabase.
              </p>
            </div>

            <button
              onClick={handleSyncToSupabase}
              disabled={isSyncing}
              className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold py-3 px-4 rounded-xl transition-all shadow-lg shadow-emerald-600/25 flex items-center justify-center gap-2 cursor-pointer text-xs"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
              {isSyncing ? 'Pushing Data to Supabase...' : 'Sync Local Questions & Students to Supabase'}
            </button>
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-2xl bg-zinc-950/60 border border-zinc-800 space-y-2">
              <h4 className="font-bold text-zinc-200 flex items-center gap-2 text-sm">
                Why is it currently in Local Storage Mode?
              </h4>
              <p className="text-zinc-400 leading-relaxed">
                Your <code className="bg-zinc-800 text-zinc-200 px-1.5 py-0.5 rounded border border-zinc-700">.env</code> file currently contains placeholder credentials:
              </p>
              <div className="my-2 p-3 rounded-xl bg-zinc-900 border border-zinc-800 font-mono text-[11px] text-amber-400 space-y-1">
                <div>VITE_SUPABASE_URL=https://your-project-id.supabase.co</div>
                <div>VITE_SUPABASE_ANON_KEY=your-anon-key-here</div>
              </div>
              <h4 className="font-bold text-zinc-200 pt-2 text-sm">To connect your real Supabase project:</h4>
              <ol className="list-decimal list-inside text-zinc-400 space-y-1.5 leading-relaxed">
                <li>Log in to your <a href="https://supabase.com" target="_blank" rel="noreferrer" className="text-blue-400 hover:underline">Supabase Dashboard</a> and select your project.</li>
                <li>Go to <strong>Project Settings -&gt; API</strong> and copy your <strong>URL</strong> and <strong>`anon` `public` key</strong>.</li>
                <li>Open your <code className="bg-zinc-800 text-zinc-200 px-1.5 py-0.5 rounded border border-zinc-700">.env</code> file and replace the placeholder text with your real values.</li>
                <li>Execute <code className="bg-zinc-800 text-zinc-200 px-1.5 py-0.5 rounded border border-zinc-700">supabase_schema.sql</code> in your Supabase SQL Editor.</li>
              </ol>
            </div>
          </div>
        )}
      </div>

      {/* Clear All Results Modal */}
      {showClearResultsModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center font-bold mx-auto">
              <RotateCcw className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-lg font-bold text-zinc-100">Clear All Student Exam Results?</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                This will clear all {results.length} student submission records and reset their exam status so they can take the exam again. Your question bank and student roster will NOT be deleted.
              </p>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowClearResultsModal(false)}
                className="flex-1 py-2.5 border border-zinc-800 text-zinc-300 font-semibold text-xs rounded-xl hover:bg-zinc-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmClearAllResults}
                className="flex-1 py-2.5 bg-amber-600 hover:bg-amber-500 text-zinc-950 font-extrabold text-xs rounded-xl shadow-lg shadow-amber-600/25 transition-all cursor-pointer"
              >
                Confirm Clear Results
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
