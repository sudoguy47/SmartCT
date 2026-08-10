import React, { useState, useEffect } from 'react';
import { SlidersHorizontal, Unlock, Lock, Clock, ShieldAlert, Eye, RotateCcw, AlertTriangle, Save, CheckCircle2, Zap, Sparkles } from 'lucide-react';
import { storageService, subscribeStorage } from '../../services/storageService';
import { ExamStatus } from '../../types';

interface ExamControlProps {
  onRefreshData?: () => void;
  showToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const ExamControl: React.FC<ExamControlProps> = ({ onRefreshData, showToast }) => {
  const [examStatus, setExamStatus] = useState<ExamStatus>(() => storageService.getExamStatus());
  const [examDuration, setExamDuration] = useState<number>(() => storageService.getExamDuration());
  const [examDurationInput, setExamDurationInput] = useState<number>(() => storageService.getExamDuration());
  const [antiCheatMode, setAntiCheatMode] = useState<'auto' | 'manual'>(() => storageService.getAntiCheatMode());
  const [resultsPublished, setResultsPublished] = useState<boolean>(() => storageService.getResultsPublished());
  const [demoExamOpen, setDemoExamOpen] = useState<boolean>(() => storageService.getDemoExamOpen());
  const [showClearResultsModal, setShowClearResultsModal] = useState(false);

  const results = storageService.getResults();

  const loadData = () => {
    setExamStatus(storageService.getExamStatus());
    setExamDuration(storageService.getExamDuration());
    setExamDurationInput(storageService.getExamDuration());
    setAntiCheatMode(storageService.getAntiCheatMode());
    setResultsPublished(storageService.getResultsPublished());
    setDemoExamOpen(storageService.getDemoExamOpen());
  };

  useEffect(() => {
    loadData();
    const unsub = subscribeStorage(loadData);
    return () => unsub();
  }, []);

  const handleToggleExamStatus = (newStatus: ExamStatus) => {
    storageService.saveExamStatus(newStatus);
    setExamStatus(newStatus);
    if (newStatus === 'open') {
      showToast('success', 'Exam is now OPEN! Enrolled students can begin taking exams.');
    } else {
      showToast('info', 'Exam is now CLOSED. Student registration & exam entry is locked.');
    }
  };

  const handleToggleDemoExam = (open: boolean) => {
    storageService.saveDemoExamOpen(open);
    setDemoExamOpen(open);
    if (open) {
      showToast('success', 'Demo Exam Mode is now OPEN! Demo buttons and trial profiles are enabled in UI/UX.');
    } else {
      showToast('info', 'Demo Exam Mode is now CLOSED. Demo options and demo profiles are hidden from UI/UX.');
    }
  };


  const handleToggleAntiCheatMode = (mode: 'auto' | 'manual') => {
    storageService.saveAntiCheatMode(mode);
    setAntiCheatMode(mode);
    if (mode === 'auto') {
      showToast('info', 'Anti-Cheat set to AUTOMATIC: Exams auto-terminate after 3 warnings.');
    } else {
      showToast('success', 'Anti-Cheat set to MANUAL: Warnings logged; Admin manually suspends.');
    }
  };

  const handleTogglePublishResults = () => {
    const next = !resultsPublished;
    storageService.saveResultsPublished(next);
    setResultsPublished(next);
    showToast(
      next ? 'success' : 'info',
      next
        ? 'Results & Solutions Published! Students can now view full question breakdowns.'
        : 'Results Unpublished! Detailed question solutions are locked for students.'
    );
  };

  const handleSaveDuration = (mins: number) => {
    if (mins < 1) {
      showToast('error', 'Exam duration must be at least 1 minute.');
      return;
    }
    storageService.saveExamDuration(mins);
    setExamDuration(mins);
    setExamDurationInput(mins);
    showToast('success', `Default exam duration set to ${mins} Minutes.`);
  };

  const handleSaveDurationForm = (e: React.FormEvent) => {
    e.preventDefault();
    handleSaveDuration(examDurationInput);
  };

  const handleConfirmClearAllResults = () => {
    storageService.clearAllResults();
    showToast('success', 'All student exam results cleared! Students can now retake the exam.');
    setShowClearResultsModal(false);
    if (onRefreshData) onRefreshData();
  };

  return (
    <div className="space-y-3.5 max-w-4xl mx-auto">
      {/* Control Grid — Minimalist & Mobile User Friendly */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
        {/* 1. Global Exam Permission (Open / Close) */}
        <div className="bg-zinc-900/60 backdrop-blur-xl rounded-2xl border border-zinc-800/80 p-3.5 sm:p-4 shadow-xl space-y-3 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <div className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold shrink-0 ${
                examStatus === 'open' ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400' : 'bg-rose-500/10 border border-rose-500/30 text-rose-400'
              }`}>
                {examStatus === 'open' ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              </div>
              <div className="min-w-0">
                <h3 className="text-xs sm:text-sm font-bold text-zinc-100 flex items-center gap-1.5">
                  Global Exam Status
                  <span className={`text-[9px] font-extrabold px-2 py-0.2 rounded-full border uppercase ${
                    examStatus === 'open' ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400' : 'bg-rose-500/15 border-rose-500/30 text-rose-400'
                  }`}>
                    {examStatus === 'open' ? 'Open' : 'Closed'}
                  </span>
                </h3>
                <p className="text-[10px] sm:text-[11px] text-zinc-400 truncate">Control student exam launch permission</p>
              </div>
            </div>

            <p className="text-[10px] sm:text-[11px] text-zinc-300 leading-relaxed bg-zinc-950/60 p-2 rounded-xl border border-zinc-800/50">
              {examStatus === 'open'
                ? 'Exam is OPEN. Enrolled students can log in and submit test answers.'
                : 'Exam is CLOSED. Student registration & test launch are locked.'}
            </p>
          </div>

          <div className="flex items-center gap-1.5 bg-zinc-950 p-1 rounded-xl border border-zinc-800/80">
            <button
              type="button"
              onClick={() => handleToggleExamStatus('open')}
              className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                examStatus === 'open'
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 font-bold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Unlock className="w-3.5 h-3.5" /> Open Exam
            </button>
            <button
              type="button"
              onClick={() => handleToggleExamStatus('closed')}
              className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                examStatus === 'closed'
                  ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40 font-bold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Lock className="w-3.5 h-3.5" /> Close Exam
            </button>
          </div>
        </div>

        {/* 2. Results & Solutions Publishing Control */}
        <div className="bg-zinc-900/60 backdrop-blur-xl rounded-2xl border border-zinc-800/80 p-3.5 sm:p-4 shadow-xl space-y-3 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <div className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold shrink-0 ${
                resultsPublished ? 'bg-amber-500/10 border border-amber-500/30 text-amber-400' : 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400'
              }`}>
                {resultsPublished ? <Lock className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </div>
              <div className="min-w-0">
                <h3 className="text-xs sm:text-sm font-bold text-zinc-100 flex items-center gap-1.5">
                  Results Publishing
                  <span className={`text-[9px] font-extrabold px-2 py-0.2 rounded-full border uppercase ${
                    resultsPublished ? 'bg-amber-500/15 border-amber-500/30 text-amber-300' : 'bg-zinc-800 border-zinc-700 text-zinc-400'
                  }`}>
                    {resultsPublished ? 'Published' : 'Hidden'}
                  </span>
                </h3>
                <p className="text-[10px] sm:text-[11px] text-zinc-400 truncate">Solution keys & answer breakdown access</p>
              </div>
            </div>

            <p className="text-[10px] sm:text-[11px] text-zinc-300 leading-relaxed bg-zinc-950/60 p-2 rounded-xl border border-zinc-800/50">
              {resultsPublished
                ? 'Results & Solutions are PUBLISHED for students to view.'
                : 'Results are UNPUBLISHED. Solutions are locked after test completion.'}
            </p>
          </div>

          <button
            type="button"
            onClick={handleTogglePublishResults}
            className={`w-full py-1.5 px-3 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer border ${
              resultsPublished
                ? 'bg-zinc-950 text-amber-300 border-amber-500/30 hover:bg-zinc-900'
                : 'bg-zinc-950 text-emerald-400 border-emerald-500/30 hover:bg-zinc-900'
            }`}
          >
            {resultsPublished ? (
              <>
                <Lock className="w-3.5 h-3.5 text-amber-400" /> Unpublish Solution Keys
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5 text-emerald-400" /> Publish Results & Keys
              </>
            )}
          </button>
        </div>

        {/* 3. Demo Exam Access Control */}
        <div className="bg-zinc-900/60 backdrop-blur-xl rounded-2xl border border-zinc-800/80 p-3.5 sm:p-4 shadow-xl space-y-3 flex flex-col justify-between md:col-span-2">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <div className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold shrink-0 ${
                demoExamOpen ? 'bg-amber-500/10 border border-amber-500/30 text-amber-400' : 'bg-zinc-800 text-zinc-500'
              }`}>
                <Sparkles className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs sm:text-sm font-bold text-zinc-100 flex items-center gap-1.5">
                  Demo Exam Access
                  <span className={`text-[9px] font-extrabold px-2 py-0.2 rounded-full border uppercase ${
                    demoExamOpen ? 'bg-amber-500/15 border-amber-500/30 text-amber-300' : 'bg-zinc-800 border-zinc-700 text-zinc-400'
                  }`}>
                    {demoExamOpen ? 'Open' : 'Closed'}
                  </span>
                </h3>
                <p className="text-[10px] sm:text-[11px] text-zinc-400 truncate">Control demo exam feature visibility in UI/UX</p>
              </div>
            </div>

            <p className="text-[10px] sm:text-[11px] text-zinc-300 leading-relaxed bg-zinc-950/60 p-2 rounded-xl border border-zinc-800/50">
              {demoExamOpen
                ? 'Demo Mode is OPEN. Try Demo options & trial profiles are enabled in UI/UX.'
                : 'Demo Mode is CLOSED. All demo buttons & shortcuts are completely hidden from UI/UX.'}
            </p>
          </div>

          <div className="flex items-center gap-1.5 bg-zinc-950 p-1 rounded-xl border border-zinc-800/80">
            <button
              type="button"
              onClick={() => handleToggleDemoExam(true)}
              className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                demoExamOpen
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Open Demo Exam
            </button>

            <button
              type="button"
              onClick={() => handleToggleDemoExam(false)}
              className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                !demoExamOpen
                  ? 'bg-zinc-800 text-zinc-300 border border-zinc-700 font-bold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Close Demo Exam
            </button>
          </div>
        </div>

        {/* 4. Default Exam Time Limit Configuration */}
        <div className="bg-zinc-900/60 backdrop-blur-xl rounded-2xl border border-zinc-800/80 p-3.5 sm:p-4 shadow-xl space-y-3 md:col-span-2">
          <div className="flex items-center gap-2.5 border-b border-zinc-800/80 pb-2">
            <div className="w-7 h-7 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center font-bold shrink-0">
              <Clock className="w-3.5 h-3.5" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-zinc-100">Default Exam Time Limit</h3>
              <p className="text-[10px] sm:text-[11px] text-zinc-400">Current Allotted Time: <strong className="text-blue-400">{examDuration} Mins</strong></p>
            </div>
          </div>

          <form onSubmit={handleSaveDurationForm} className="space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="1"
                  max="300"
                  value={examDurationInput}
                  onChange={(e) => setExamDurationInput(parseInt(e.target.value, 10) || 1)}
                  className="w-24 px-2.5 py-1 bg-zinc-950 border border-zinc-800/80 rounded-lg text-zinc-100 font-mono text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 font-bold"
                  required
                />
                <span className="text-xs text-zinc-400 font-medium">Minutes</span>
              </div>

              <div className="flex items-center gap-1 flex-wrap">
                <span className="text-[10px] text-zinc-500 font-medium mr-1">Presets:</span>
                {[10, 15, 20, 25, 30, 45, 60].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => handleSaveDuration(mins)}
                    className={`px-2 py-0.5 rounded-lg border text-[11px] font-mono font-semibold transition-all cursor-pointer ${
                      examDuration === mins
                        ? 'bg-blue-600/20 text-blue-400 border-blue-500/40 font-bold'
                        : 'bg-zinc-950/60 border-zinc-800/80 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {mins}m
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-1 flex justify-end">
              <button
                type="submit"
                className="bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 border border-blue-500/40 font-semibold py-1.5 px-3 rounded-lg text-xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" /> Save Time Limit
              </button>
            </div>
          </form>
        </div>

        {/* 5. Anti-Cheat Enforcement Policy */}
        <div className="bg-zinc-900/60 backdrop-blur-xl rounded-2xl border border-zinc-800/80 p-3.5 sm:p-4 shadow-xl space-y-3 md:col-span-2">
          <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2 flex-wrap gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center font-bold shrink-0">
                <ShieldAlert className="w-3.5 h-3.5" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-zinc-100 flex items-center gap-1.5">
                  Anti-Cheat Policy
                  <span className={`text-[9px] font-extrabold px-2 py-0.2 rounded border uppercase ${
                    antiCheatMode === 'auto'
                      ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                      : 'bg-blue-500/15 border-blue-500/30 text-blue-300'
                  }`}>
                    {antiCheatMode === 'auto' ? 'Auto Mode' : 'Manual Mode'}
                  </span>
                </h3>
                <p className="text-[10px] sm:text-[11px] text-zinc-400">Violation enforcement for tab switches</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 bg-zinc-950 p-1 rounded-xl border border-zinc-800/80 shrink-0">
              <button
                type="button"
                onClick={() => handleToggleAntiCheatMode('auto')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  antiCheatMode === 'auto'
                    ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40 font-bold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                ⚡ Auto (3 Warnings)
              </button>
              <button
                type="button"
                onClick={() => handleToggleAntiCheatMode('manual')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  antiCheatMode === 'manual'
                    ? 'bg-blue-500/20 text-blue-400 border border-blue-500/40 font-bold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                🖐️ Manual Mode
              </button>
            </div>
          </div>

          <p className="text-[10px] sm:text-[11px] text-zinc-400 leading-relaxed">
            {antiCheatMode === 'auto'
              ? 'Automatic Policy: Swapping tabs 3 times forcibly terminates & submits student test.'
              : 'Manual Policy: Tab switches are logged in audit monitor; Admin manually suspends sessions.'}
          </p>
        </div>

        {/* 6. Mass Reset All Submissions */}
        <div className="bg-zinc-900/60 backdrop-blur-xl rounded-2xl border border-rose-500/20 p-3.5 sm:p-4 shadow-xl space-y-2.5 md:col-span-2">
          <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center font-bold shrink-0">
                <RotateCcw className="w-3.5 h-3.5" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-zinc-100 flex items-center gap-1.5">
                  Reset All Submissions
                  <span className="text-[9px] font-extrabold uppercase px-2 py-0.2 rounded bg-rose-500/15 text-rose-400 border border-rose-500/30 font-mono">
                    {results.length} Logs
                  </span>
                </h3>
                <p className="text-[10px] sm:text-[11px] text-zinc-400">Clear student exam scores to allow retaking</p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowClearResultsModal(true)}
            disabled={results.length === 0}
            className="w-full bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-40 text-rose-400 border border-rose-500/30 font-semibold py-2 px-3 rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer text-xs"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset & Clear All Completed Results ({results.length})
          </button>
        </div>
      </div>



      {/* Clear All Results Modal */}
      {showClearResultsModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center font-bold mx-auto">
              <RotateCcw className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-lg font-bold text-zinc-100">Clear All Student Exam Results?</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                This action will clear all {results.length} student submission records and reset their exam status so they can take the exam again. Your question bank and student roster will remain intact.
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
