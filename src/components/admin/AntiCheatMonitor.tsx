import React, { useState, useEffect } from 'react';
import { ShieldAlert, Square, Eye, Clock, RefreshCw, ChevronDown, ChevronUp, Lock, Unlock, Plus, PlusCircle, CheckCircle2, Sparkles, GraduationCap } from 'lucide-react';
import { ActiveExamSession, ExamStatus } from '../../types';
import { storageService, subscribeStorage } from '../../services/storageService';
import { isDemoStudent } from '../../utils/demoUtils';

interface AntiCheatMonitorProps {
  showToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const AntiCheatMonitor: React.FC<AntiCheatMonitorProps> = ({ showToast }) => {
  const [sessions, setSessions] = useState<ActiveExamSession[]>([]);
  const [filter, setFilter] = useState<'all' | 'live' | 'flagged' | 'terminated' | 'completed'>('all');
  const [modeFilter, setModeFilter] = useState<'all' | 'actual' | 'demo'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(null);
  const [sessionToTerminate, setSessionToTerminate] = useState<ActiveExamSession | null>(null);
  const [customExtraTimeModal, setCustomExtraTimeModal] = useState<ActiveExamSession | null>(null);
  const [customMinutesInput, setCustomMinutesInput] = useState<number>(5);

  // Global Exam Permission, Duration & Anti-Cheat Mode
  const [examStatus, setExamStatus] = useState<ExamStatus>(() => storageService.getExamStatus());
  const [examDuration, setExamDuration] = useState<number>(() => storageService.getExamDuration());
  const [antiCheatMode, setAntiCheatMode] = useState<'auto' | 'manual'>(() => storageService.getAntiCheatMode());
  const [demoExamOpen, setDemoExamOpen] = useState<boolean>(() => storageService.getDemoExamOpen());

  const loadData = () => {
    setSessions(storageService.getActiveSessions());
    setExamStatus(storageService.getExamStatus());
    setExamDuration(storageService.getExamDuration());
    setAntiCheatMode(storageService.getAntiCheatMode());
    setDemoExamOpen(storageService.getDemoExamOpen());
  };

  useEffect(() => {
    loadData();
    const unsubscribe = subscribeStorage(loadData);
    const interval = setInterval(loadData, 1000); // Live poll every 1s

    return () => {
      unsubscribe();
      clearInterval(interval);
    };
  }, []);

  const handleToggleExamStatus = (newStatus: ExamStatus) => {
    storageService.saveExamStatus(newStatus);
    setExamStatus(newStatus);
    if (newStatus === 'open') {
      showToast('success', 'Exam is now OPEN! Students can begin taking their exams.');
    } else {
      showToast('info', 'Exam is now CLOSED. Student registration & exam start is blocked.');
    }
  };

  const handleToggleAntiCheatMode = (mode: 'auto' | 'manual') => {
    storageService.saveAntiCheatMode(mode);
    setAntiCheatMode(mode);
    if (mode === 'auto') {
      showToast('info', 'Anti-Cheat Policy set to AUTOMATIC: Exams will auto-terminate after 3 warnings.');
    } else {
      showToast('success', 'Anti-Cheat Policy set to MANUAL: Warnings will be logged, Admin manually suspends.');
    }
  };

  const handleSaveDuration = (newDuration: number) => {
    if (newDuration < 1) return;
    storageService.saveExamDuration(newDuration);
    setExamDuration(newDuration);
    showToast('success', `Default exam duration set to ${newDuration} minutes for new sessions.`);
  };

  const handleAddExtraTime = (studentId: string, studentName: string, minutes: number) => {
    if (minutes <= 0) return;
    storageService.addExtraTime(studentId, minutes);
    showToast('success', `Added +${minutes} minutes extra time to ${studentName}'s exam!`);
    loadData();
  };

  const handleCustomExtraTimeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customExtraTimeModal || customMinutesInput <= 0) return;
    handleAddExtraTime(customExtraTimeModal.student_id, customExtraTimeModal.student_name, customMinutesInput);
    setCustomExtraTimeModal(null);
  };

  const handleConfirmTerminate = () => {
    if (!sessionToTerminate) return;
    storageService.terminateExamSession(sessionToTerminate.student_id, true);
    showToast('error', `Exam forcibly stopped for ${sessionToTerminate.student_name} (${sessionToTerminate.student_id}).`);
    setSessionToTerminate(null);
    loadData();
  };

  const liveTakersCount = sessions.filter((s) => {
    const isDemo = isDemoStudent(s.student_id, s.student_name);
    if (!demoExamOpen && isDemo) return false;
    const st = String(s.status || '').toLowerCase();
    return st !== 'submitted' && st !== 'terminated' && st !== 'time expired' && st !== 'completed';
  }).length;

  const flaggedCount = sessions.filter((s) => {
    const isDemo = isDemoStudent(s.student_id, s.student_name);
    if (!demoExamOpen && isDemo) return false;
    const st = String(s.status || '').toLowerCase();
    return s.violations_count > 0 && st !== 'terminated' && st !== 'submitted' && st !== 'completed';
  }).length;

  const terminatedCount = sessions.filter((s) => {
    const isDemo = isDemoStudent(s.student_id, s.student_name);
    if (!demoExamOpen && isDemo) return false;
    return String(s.status || '').toLowerCase() === 'terminated';
  }).length;

  const filteredSessions = sessions.filter((s) => {
    const isDemo = isDemoStudent(s.student_id, s.student_name);
    if (!demoExamOpen && isDemo) return false;
    if (modeFilter === 'actual' && isDemo) return false;
    if (modeFilter === 'demo' && !isDemo) return false;


    const st = String(s.status || '').toLowerCase();
    if (filter === 'live' && (st === 'submitted' || st === 'terminated' || st === 'time expired' || st === 'completed')) return false;
    if (filter === 'flagged' && (s.violations_count === 0 || st === 'terminated' || st === 'submitted' || st === 'completed')) return false;
    if (filter === 'terminated' && st !== 'terminated') return false;
    if (filter === 'completed' && st !== 'submitted' && st !== 'completed') return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      return (
        s.student_name.toLowerCase().includes(q) ||
        s.student_id.toLowerCase().includes(q) ||
        s.roll.toLowerCase().includes(q) ||
        s.course.toLowerCase().includes(q)
      );
    }
    return true;
  });

  // Calculate live remaining time string for a session
  const getRemainingTimeString = (session: ActiveExamSession): string => {
    if (session.status === 'Submitted' || (session.status as any) === 'completed') return 'Submitted';
    if (session.status === 'Terminated' || (session.status as any) === 'terminated') return 'Terminated';

    const startedMs = new Date(session.started_at).getTime();
    const durationMins = session.duration_minutes || examDuration;
    const extraMins = session.extra_minutes || 0;
    const totalAllowedMs = (durationMins + extraMins) * 60 * 1000;
    const targetEndMs = startedMs + totalAllowedMs;
    const remainingMs = targetEndMs - Date.now();

    if (remainingMs <= 0) return 'Time Expired';

    const totalSecs = Math.floor(remainingMs / 1000);
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins}m ${secs}s`;
  };

  return (
    <div className="space-y-6">
      {/* Live Overview Header Banner — Compact & Responsive */}
      <div className="bg-gradient-to-r from-zinc-900 via-zinc-900 to-red-950/40 border border-zinc-800/80 rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 shadow-xl backdrop-blur-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <div className="flex items-center gap-2 mb-0.5">
            <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping"></span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-rose-400">Live Security Operations</span>
          </div>
          <h2 className="text-base sm:text-lg font-extrabold text-zinc-100">Live Student Monitoring & Control</h2>
          <p className="text-[11px] text-zinc-400 mt-0.5">
            Real-time session status, extra time (+5m, +10m), and anti-cheat enforcement
          </p>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto justify-between sm:justify-end">
          <div className="bg-zinc-950/80 border border-zinc-800 px-3 py-1.5 rounded-xl text-center flex-1 sm:flex-none">
            <span className="text-lg sm:text-2xl font-black text-blue-400 block leading-none">{liveTakersCount}</span>
            <span className="text-[9px] uppercase tracking-wider text-zinc-500 font-bold">Live Takers</span>
          </div>
          <div className="bg-zinc-950/80 border border-rose-500/30 px-3 py-1.5 rounded-xl text-center flex-1 sm:flex-none">
            <span className="text-lg sm:text-2xl font-black text-rose-400 block leading-none">{flaggedCount}</span>
            <span className="text-[9px] uppercase tracking-wider text-rose-400 font-bold">Flagged</span>
          </div>
          <button
            onClick={loadData}
            className="p-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl border border-zinc-700/60 transition-all cursor-pointer shrink-0"
            title="Refresh Live Feed"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>


      {/* 4. Active Exam Takers Monitor Grid / List */}
      <div className="bg-zinc-900/60 backdrop-blur-xl rounded-3xl border border-zinc-800/80 p-6 shadow-2xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800 pb-4">
          <h3 className="text-base font-bold text-zinc-100 flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-rose-400" /> Student Session Records ({filteredSessions.length})
          </h3>

          {/* Filter Pills & Search Input */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Actual vs Demo Mode Filter (Only shown if Demo Exam is Open) */}
            {demoExamOpen && (
              <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setModeFilter('actual')}
                  className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer flex items-center gap-1 ${
                    modeFilter === 'actual' ? 'bg-blue-600 text-white font-bold' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <GraduationCap className="w-3 h-3" /> Actual
                </button>
                <button
                  type="button"
                  onClick={() => setModeFilter('demo')}
                  className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer flex items-center gap-1 ${
                    modeFilter === 'demo' ? 'bg-amber-600 text-white font-bold' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Sparkles className="w-3 h-3" /> Demo
                </button>
                <button
                  type="button"
                  onClick={() => setModeFilter('all')}
                  className={`px-2 py-1 rounded-lg transition-colors cursor-pointer ${
                    modeFilter === 'all' ? 'bg-zinc-800 text-zinc-100 font-bold' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  All Modes
                </button>
              </div>
            )}


            <input
              type="text"
              placeholder="Search student ID, name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="px-3 py-1.5 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-1 focus:ring-blue-500 w-36 sm:w-48"
            />

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {(
                [
                  { id: 'all', label: 'All', count: sessions.length },
                  { id: 'live', label: 'Live', count: liveTakersCount },
                  { id: 'flagged', label: 'Flagged', count: flaggedCount },
                  { id: 'terminated', label: 'Terminated', count: terminatedCount },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFilter(f.id)}
                  className={`text-xs font-semibold px-2.5 py-1 rounded-xl border whitespace-nowrap transition-all cursor-pointer ${
                    filter === f.id
                      ? 'bg-blue-600 text-white border-blue-500 shadow-md font-bold'
                      : 'bg-zinc-950/60 text-zinc-400 border-zinc-800 hover:bg-zinc-800 hover:text-zinc-200'
                  }`}
                >
                  {f.label} ({f.count})
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredSessions.length === 0 ? (
          <div className="text-center py-12 px-4 rounded-2xl border border-dashed border-zinc-800 bg-zinc-950/40 space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-zinc-800 text-zinc-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-zinc-200">No Active Exam Sessions</h4>
              <p className="text-xs text-zinc-500 max-w-md mx-auto mt-1 leading-relaxed">
                When a student begins an exam, their start time, remaining time, extra time controls, and violation logs will appear here.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
            {filteredSessions.map((s) => {
              const isDemo = isDemoStudent(s.student_id, s.student_name);
              const isTerminated = s.status === 'Terminated' || (s.status as any) === 'terminated';
              const isCompleted = s.status === 'Submitted' || (s.status as any) === 'completed';
              const isLive = s.status === 'In Progress' || s.status === 'Connected' || s.status === 'Reconnected' || (s.status as any) === 'active' || (s.status as any) === 'warning';
              const isExpanded = expandedStudentId === s.student_id;
              const hasViolations = s.violations_count > 0;
              const remainingText = getRemainingTimeString(s);
              const isTimeExpired = remainingText === 'Time Expired';

              const startTimeFormatted = new Date(s.started_at).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              });

              return (
                <div
                  key={s.student_id}
                  className={`rounded-2xl border transition-all overflow-hidden ${
                    isTerminated
                      ? 'bg-zinc-950/80 border-zinc-800/80 opacity-60'
                      : hasViolations
                      ? 'bg-rose-500/5 border-rose-500/30'
                      : 'bg-zinc-950/60 border-zinc-800/80'
                  }`}
                >
                  <div className="p-4 flex flex-wrap items-center justify-between gap-4">
                    {/* Student Metadata */}
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                          isTerminated
                            ? 'bg-zinc-800 text-zinc-500'
                            : s.status === 'Disconnected'
                            ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                            : hasViolations
                            ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                            : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                        }`}
                      >
                        {s.student_id.slice(-3)}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-sm font-bold text-zinc-100">{s.student_name}</h4>
                          {isDemo ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
                              <Sparkles className="w-2.5 h-2.5" /> Demo Mode
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20">
                              <GraduationCap className="w-2.5 h-2.5" /> Actual Student
                            </span>
                          )}
                          <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">
                            {s.roll}
                          </span>
                          {/* Live Status Badge */}
                          <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border flex items-center gap-1 ${
                            s.status === 'In Progress' || (s.status as any) === 'active'
                              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                              : s.status === 'Connected'
                              ? 'bg-blue-500/10 text-blue-400 border-blue-500/20'
                              : s.status === 'Reconnected'
                              ? 'bg-cyan-500/10 text-cyan-300 border-cyan-500/20'
                              : s.status === 'Disconnected'
                              ? 'bg-amber-500/10 text-amber-400 border-amber-500/20 animate-pulse'
                              : s.status === 'Submitted' || (s.status as any) === 'completed'
                              ? 'bg-purple-500/10 text-purple-400 border-purple-500/20'
                              : isTerminated
                              ? 'bg-rose-600/10 text-rose-400 border-rose-600/20'
                              : 'bg-zinc-800 text-zinc-400 border-zinc-700'
                          }`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${
                              isLive ? 'bg-emerald-400 animate-pulse' :
                              s.status === 'Disconnected' ? 'bg-amber-400' :
                              'bg-zinc-500'
                            }`} />
                            {s.status}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-zinc-400 font-mono mt-0.5 flex-wrap">
                          <span>ID: {s.student_id}</span>
                          <span>|</span>
                          <span>Started: {startTimeFormatted}</span>
                          {s.extra_minutes && s.extra_minutes > 0 ? (
                            <span className="text-emerald-400 font-bold">(+{s.extra_minutes}m Extra)</span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    {/* Live Remaining Time Badge */}
                    <div className="flex items-center gap-3">
                      <div className="bg-zinc-900 border border-zinc-800 px-3 py-1.5 rounded-xl text-center">
                        <span className="text-[10px] uppercase font-bold text-zinc-500 block">Remaining Time</span>
                        <span className={`text-xs font-mono font-bold ${isTimeExpired ? 'text-amber-400' : isLive ? 'text-blue-400' : 'text-zinc-400'}`}>
                          {remainingText}
                        </span>
                      </div>

                      {/* Individual Extra Time Controls */}
                      {isLive && !isTimeExpired && (
                        <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
                          <button
                            onClick={() => handleAddExtraTime(s.student_id, s.student_name, 5)}
                            className="px-2 py-1 rounded-lg bg-blue-600/20 hover:bg-blue-600 hover:text-white border border-blue-500/30 text-blue-300 font-bold text-[11px] transition-all cursor-pointer"
                            title="Add 5 Minutes Extra Time"
                          >
                            +5m
                          </button>
                          <button
                            onClick={() => handleAddExtraTime(s.student_id, s.student_name, 10)}
                            className="px-2 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600 hover:text-white border border-emerald-500/30 text-emerald-300 font-bold text-[11px] transition-all cursor-pointer"
                            title="Add 10 Minutes Extra Time"
                          >
                            +10m
                          </button>
                          <button
                            onClick={() => {
                              setCustomExtraTimeModal(s);
                              setCustomMinutesInput(5);
                            }}
                            className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-bold text-[11px] transition-all flex items-center gap-1 cursor-pointer"
                            title="Add Custom Minutes Extra Time"
                          >
                            <PlusCircle className="w-3 h-3" /> Custom
                          </button>
                        </div>
                      )}

                      {/* Log Toggle Button */}
                      <button
                        onClick={() => setExpandedStudentId(isExpanded ? null : s.student_id)}
                        className="p-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl border border-zinc-700/60 text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> Log ({s.logs.length})
                        {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                      </button>

                      {/* Immediate Stop Exam Button */}
                      {!isTerminated && !isCompleted && (
                        <button
                          onClick={() => setSessionToTerminate(s)}
                          className="bg-rose-600/90 hover:bg-rose-600 text-white font-bold text-xs px-3 py-1.5 rounded-xl shadow-md flex items-center gap-1 transition-all cursor-pointer"
                        >
                          <Square className="w-3 h-3 fill-current" /> Stop
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Expanded Event Log Details */}
                  {isExpanded && (
                    <div className="p-4 border-t border-zinc-800/80 bg-zinc-950/80 space-y-2">
                      <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider block">
                        Real-Time Anti-Cheat Activity Audit
                      </span>
                      <div className="space-y-1.5 max-h-40 overflow-y-auto">
                        {s.logs.map((log, idx) => (
                          <div
                            key={idx}
                            className="p-2 rounded-lg bg-zinc-900 border border-zinc-800/80 text-xs flex items-start gap-2"
                          >
                            <Clock className="w-3.5 h-3.5 text-zinc-500 shrink-0 mt-0.5" />
                            <div>
                              <span className="font-mono text-[11px] text-zinc-400 font-semibold mr-2">
                                {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                              </span>
                              <span
                                className={`font-semibold ${
                                  log.type === 'FORCE_TERMINATED'
                                    ? 'text-rose-400 font-bold'
                                    : log.type === 'TAB_SWITCH' || log.type === 'WINDOW_BLUR' || log.type === 'FULLSCREEN_EXIT'
                                    ? 'text-amber-300'
                                    : log.type === 'RECONNECTED' || log.type === 'CONNECTED'
                                    ? 'text-cyan-300'
                                    : log.type === 'EXAM_SUBMITTED'
                                    ? 'text-purple-300'
                                    : log.type === 'DISCONNECTED' || log.type === 'PAGE_REFRESH'
                                    ? 'text-orange-300'
                                    : 'text-zinc-300'
                                }`}
                              >
                                {log.message}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );

            })}
          </div>
        )}
      </div>


      {/* Custom Extra Time Input Modal */}
      {customExtraTimeModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="w-12 h-12 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center font-bold mx-auto">
              <Plus className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-lg font-bold text-zinc-100">Grant Individual Extra Time</h3>
              <p className="text-xs text-zinc-400">
                Granting additional time to <strong className="text-zinc-200">{customExtraTimeModal.student_name}</strong> ({customExtraTimeModal.student_id}).
              </p>
            </div>

            <form onSubmit={handleCustomExtraTimeSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 uppercase tracking-wider mb-2">
                  Extra Minutes to Add
                </label>
                <input
                  type="number"
                  min="1"
                  max="180"
                  value={customMinutesInput}
                  onChange={(e) => setCustomMinutesInput(parseInt(e.target.value, 10) || 1)}
                  className="w-full px-4 py-3 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-bold"
                  required
                />
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setCustomExtraTimeModal(null)}
                  className="flex-1 py-2.5 border border-zinc-800 text-zinc-300 font-semibold text-xs rounded-xl hover:bg-zinc-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-blue-600/25 transition-all cursor-pointer"
                >
                  Grant Extra Time
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Modal for Terminating Exam */}
      {sessionToTerminate && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-zinc-900 border-2 border-rose-600 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center font-bold mx-auto">
              <Square className="w-6 h-6 fill-current" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-lg font-bold text-zinc-100">Force Stop Exam Session?</h3>
              <p className="text-xs text-zinc-300 leading-relaxed">
                Are you sure you want to stop and terminate the exam for{' '}
                <strong className="text-rose-400">{sessionToTerminate.student_name}</strong> ({sessionToTerminate.student_id})?
                Their exam session will immediately close, and answers recorded so far will be forcibly submitted.
              </p>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setSessionToTerminate(null)}
                className="flex-1 py-2.5 border border-zinc-800 text-zinc-300 font-semibold text-xs rounded-xl hover:bg-zinc-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmTerminate}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-rose-600/25 transition-all cursor-pointer"
              >
                Confirm Terminate
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
