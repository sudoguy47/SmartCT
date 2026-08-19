import React, { useState, useEffect } from 'react';
import { Users, CheckCircle, ShieldAlert, Clock, Square, Eye, RefreshCw, ChevronDown, ChevronUp, AlertTriangle, Lock, Sparkles, GraduationCap } from 'lucide-react';
import { Student, Question, ExamResult, ActiveExamSession } from '../../types';
import { storageService, subscribeStorage } from '../../services/storageService';
import { isDemoStudent } from '../../utils/demoUtils';

interface DashboardOverviewProps {
  students: Student[];
  questions: Question[];
  results: ExamResult[];
  onNavigateTab: (tab: 'students' | 'questions' | 'results' | 'anticheat' | 'security' | 'settings') => void;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  students,
  results,
  onNavigateTab,
}) => {
  const [activeSessions, setActiveSessions] = useState<ActiveExamSession[]>([]);
  const [sessionToTerminate, setSessionToTerminate] = useState<ActiveExamSession | null>(null);
  const [expandedLogs, setExpandedLogs] = useState<Record<string, boolean>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [completedCategory, setCompletedCategory] = useState<'all' | 'actual' | 'demo'>('all');
  const [liveCategory, setLiveCategory] = useState<'all' | 'actual' | 'demo'>('all');
  const [demoExamOpen, setDemoExamOpen] = useState<boolean>(() => storageService.getDemoExamOpen());

  useEffect(() => {
    const updateDemo = () => setDemoExamOpen(storageService.getDemoExamOpen());
    const unsub = subscribeStorage(updateDemo);
    return () => unsub();
  }, []);


  const loadSessions = () => {
    setActiveSessions(storageService.getActiveSessions());
  };

  useEffect(() => {
    loadSessions();
    const unsub = subscribeStorage(loadSessions);
    const interval = setInterval(loadSessions, 1000); // 1s live poll
    return () => {
      unsub();
      clearInterval(interval);
    };
  }, []);

  const toggleExpand = (studentId: string) => {
    setExpandedLogs((prev) => ({
      ...prev,
      [studentId]: !prev[studentId],
    }));
  };

  const handleConfirmTerminate = () => {
    if (!sessionToTerminate) return;
    storageService.terminateExamSession(sessionToTerminate.student_id, true);
    setSessionToTerminate(null);
    loadSessions();
  };

  // Live Takers Filter (Exclude Submitted, Terminated & Time Expired)
  const liveExamTakers = activeSessions.filter((s) => {
    const st = String(s.status || '').toLowerCase();
    return st !== 'submitted' && st !== 'terminated' && st !== 'time expired' && st !== 'completed';
  });
  const violationsCount = liveExamTakers.reduce((acc, s) => acc + s.violations_count, 0);

  // Filtered by search query (Name, ID, Roll, Course) & Live Category
  const filteredLiveTakers = liveExamTakers.filter((s) => {
    const isDemo = isDemoStudent(s.student_id, s.student_name);
    if (!demoExamOpen && isDemo) return false;
    if (liveCategory === 'actual' && isDemo) return false;
    if (liveCategory === 'demo' && !isDemo) return false;

    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      s.student_name.toLowerCase().includes(q) ||
      s.student_id.toLowerCase().includes(q) ||
      s.roll.toLowerCase().includes(q) ||
      s.course.toLowerCase().includes(q)
    );
  });

  const actualResults = results.filter((r) => !isDemoStudent(r.student_id, r.student_name));
  const demoResults = results.filter((r) => isDemoStudent(r.student_id, r.student_name));

  const baseResults = demoExamOpen ? results : actualResults;

  const filteredCompletedResults = !demoExamOpen
    ? actualResults
    : completedCategory === 'actual'
    ? actualResults
    : completedCategory === 'demo'
    ? demoResults
    : results;


  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Connected':
        return { label: 'Connected', bg: 'bg-blue-500/15 text-blue-400 border-blue-500/30 font-bold' };
      case 'In Progress':
      case 'active':
        return { label: 'In Progress', bg: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30 font-extrabold' };
      case 'Reconnected':
        return { label: 'Reconnected', bg: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30 font-bold' };
      case 'Disconnected':
        return { label: 'Disconnected', bg: 'bg-amber-500/15 text-amber-400 border-amber-500/30 font-bold animate-pulse' };
      case 'Submitted':
      case 'completed':
        return { label: 'Submitted', bg: 'bg-purple-500/15 text-purple-400 border-purple-500/30 font-bold' };
      case 'Time Expired':
        return { label: 'Time Expired', bg: 'bg-rose-500/15 text-rose-300 border-rose-500/30 font-bold' };
      case 'Terminated':
      case 'terminated':
        return { label: 'Terminated', bg: 'bg-rose-600/20 text-rose-400 border-rose-600/40 font-extrabold' };
      default:
        return { label: status, bg: 'bg-zinc-800 text-zinc-300 border-zinc-700 font-bold' };
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">

      {/* Quick Summary Counter Bar — Compact 2-Column Grid on Mobile */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
        {/* Metric 1: Live Exam Takers */}
        <div
          onClick={() => onNavigateTab('anticheat')}
          className={`p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border backdrop-blur-xl shadow-xl transition-all cursor-pointer group ${
            violationsCount > 0
              ? 'bg-rose-500/10 border-rose-500/40 hover:border-rose-500'
              : 'bg-zinc-900/80 border-zinc-800/80 hover:border-blue-500/50'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-zinc-400 truncate">Live Exam Takers</span>
            <div
              className={`w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl flex items-center justify-center font-bold transition-all shrink-0 ${
                violationsCount > 0
                  ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30 animate-pulse'
                  : 'bg-blue-500/10 text-blue-400 border border-blue-500/20 group-hover:bg-blue-600 group-hover:text-white'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5 sm:w-4.5 sm:h-4.5" />
            </div>
          </div>
          <div className="flex items-baseline gap-1.5 sm:gap-2 mt-2 sm:mt-3">
            <p className="text-2xl sm:text-3xl font-black text-zinc-100 tracking-tight">{liveExamTakers.length}</p>
            {liveExamTakers.length > 0 && (
              <span className="text-[10px] sm:text-xs font-bold text-emerald-400 animate-pulse hidden xs:inline">● Live</span>
            )}
          </div>
          <p className="text-[10px] sm:text-xs text-zinc-400 mt-1 font-medium truncate">
            {liveExamTakers.filter((s) => !isDemoStudent(s.student_id, s.student_name)).length} Enrolled Students
            {demoExamOpen && (
              <span> | {liveExamTakers.filter((s) => isDemoStudent(s.student_id, s.student_name)).length} Demo</span>
            )}
          </p>
        </div>

        {/* Metric 2: Completed Exams */}
        <div
          onClick={() => onNavigateTab('results')}
          className="bg-zinc-900/80 backdrop-blur-xl p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-zinc-800/80 shadow-xl hover:border-purple-500/50 transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-zinc-400 truncate">Completed Exams</span>
            <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400 flex items-center justify-center font-bold group-hover:bg-purple-600 group-hover:text-white transition-all shrink-0">
              <CheckCircle className="w-3.5 h-3.5 sm:w-4.5 sm:h-4.5" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-zinc-100 mt-2 sm:mt-3 tracking-tight">
            {demoExamOpen ? results.length : actualResults.length}
          </p>
          <p className="text-[10px] sm:text-xs text-zinc-400 mt-1 font-medium truncate">
            <strong className="text-blue-400 font-bold">{actualResults.length}</strong> Enrolled Students
            {demoExamOpen && (
              <> | <strong className="text-amber-400 font-bold">{demoResults.length}</strong> Demo</>
            )}
          </p>
        </div>
      </div>


      {/* SECTION 1: Real-time Exam Monitor */}
      <div className="bg-zinc-900/80 backdrop-blur-xl rounded-3xl border border-zinc-800/80 p-5 sm:p-6 shadow-2xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping"></span>
              <h3 className="text-base font-extrabold text-zinc-100">Live Exam Takers ({filteredLiveTakers.length} Active)</h3>
            </div>
            <p className="text-xs text-zinc-400 mt-0.5">
              {demoExamOpen
                ? 'Real-time session monitor separated by Actual Students vs Demo Mode users'
                : 'Real-time session monitor for active exam sessions'}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Live Filter Pills (Only shown if Demo Exam is Open) */}
            {demoExamOpen && (
              <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs">
                <button
                  type="button"
                  onClick={() => setLiveCategory('all')}
                  className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                    liveCategory === 'all' ? 'bg-zinc-800 text-zinc-100 font-bold' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  All ({liveExamTakers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setLiveCategory('actual')}
                  className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                    liveCategory === 'actual' ? 'bg-blue-600 text-white font-bold' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Actual ({liveExamTakers.filter((s) => !isDemoStudent(s.student_id, s.student_name)).length})
                </button>
                <button
                  type="button"
                  onClick={() => setLiveCategory('demo')}
                  className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                    liveCategory === 'demo' ? 'bg-amber-600 text-white font-bold' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Demo ({liveExamTakers.filter((s) => isDemoStudent(s.student_id, s.student_name)).length})
                </button>
              </div>
            )}


            <input
              type="text"
              placeholder="Search Name, ID, Batch..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="px-3 py-1.5 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-1 focus:ring-blue-500 w-36 sm:w-48"
            />

            <button
              onClick={loadSessions}
              className="p-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl border border-zinc-700/60 text-xs flex items-center gap-1 cursor-pointer"
              title="Refresh live list"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {liveExamTakers.length === 0 ? (
          <div className="text-center py-10 px-4 rounded-2xl border border-dashed border-zinc-800 bg-zinc-950/40 space-y-2">
            <div className="w-10 h-10 rounded-xl bg-zinc-800/80 text-zinc-400 flex items-center justify-center mx-auto">
              <Clock className="w-5 h-5 text-blue-400" />
            </div>
            <h4 className="text-sm font-bold text-zinc-300">No Students Currently Answering Exam</h4>
            <p className="text-xs text-zinc-500 max-w-sm mx-auto">
              When students start an exam session, their live session status will appear here.
            </p>
          </div>
        ) : filteredLiveTakers.length === 0 ? (
          <div className="text-center py-8 text-zinc-400 text-xs">
            No live takers found matching filter settings.
          </div>
        ) : (
          /* High-Density Table View */
          <div className="max-h-[500px] overflow-y-auto pr-1">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-950 text-zinc-400 font-semibold sticky top-0 border-b border-zinc-800 z-10">
                <tr>
                  <th className="py-2.5 px-3">Mode</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Student Name</th>
                  <th className="py-2.5 px-3">ID / Batch</th>
                  <th className="py-2.5 px-3">Course</th>
                  <th className="py-2.5 px-3">Warnings</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60 text-zinc-200 font-mono">
                {filteredLiveTakers.map((session) => {
                  const isDemo = isDemoStudent(session.student_id, session.student_name);
                  const badge = getStatusBadge(session.status);
                  const hasViolations = session.violations_count > 0;
                  const isExpanded = !!expandedLogs[session.student_id];

                  return (
                    <React.Fragment key={session.student_id}>
                      <tr className="hover:bg-zinc-800/40 transition-colors">
                        <td className="py-2.5 px-3 font-sans">
                          {isDemo ? (
                            <span className="inline-flex items-center gap-1 text-[9px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
                              <Sparkles className="w-2.5 h-2.5" /> Demo
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[9px] font-extrabold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20">
                              <GraduationCap className="w-2.5 h-2.5" /> Actual
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border ${badge.bg}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${session.status === 'Disconnected' ? 'bg-amber-400' : 'bg-emerald-400 animate-ping'}`}></span>
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-bold text-zinc-100 font-sans">{session.student_name}</td>
                        <td className="py-2.5 px-3 text-zinc-400 font-mono">{session.student_id} ({session.roll})</td>
                        <td className="py-2.5 px-3 font-sans text-zinc-300">{session.course}</td>
                        <td className="py-2.5 px-3 font-mono">
                          <span className={`font-extrabold px-2 py-0.5 rounded ${
                            hasViolations ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30' : 'text-emerald-400'
                          }`}>
                            {session.violations_count}/3
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-sans">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => toggleExpand(session.student_id)}
                              className="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 text-zinc-200 text-[11px] flex items-center gap-1 font-sans cursor-pointer transition-colors"
                            >
                              <Eye className="w-3 h-3 text-blue-400" />
                              Logs ({session.logs.length})
                              {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => setSessionToTerminate(session)}
                              className="bg-rose-600 hover:bg-rose-500 text-white font-bold text-[11px] px-2.5 py-1 rounded-lg cursor-pointer transition-all shadow-sm flex items-center gap-1"
                            >
                              <Square className="w-3 h-3 fill-current" /> Stop
                            </button>
                          </div>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr>
                          <td colSpan={7} className="p-3 bg-zinc-950/80 border-b border-zinc-800 font-sans">
                            <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1.5">
                              <span className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 block mb-1">
                                Student Activity Log Audit — {session.student_name} ({session.student_id})
                              </span>
                              <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
                                {session.logs.map((log, idx) => (
                                  <div key={idx} className="p-1.5 rounded bg-zinc-950 border border-zinc-800/60 text-[11px] flex items-start gap-2 font-mono">
                                    <Clock className="w-3 h-3 text-zinc-500 shrink-0 mt-0.5" />
                                    <div className="min-w-0">
                                      <span className="text-zinc-400 font-bold mr-1.5">
                                        {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                                      </span>
                                      <span
                                        className={`font-semibold ${
                                          log.type === 'FORCE_TERMINATED'
                                            ? 'text-rose-400 font-bold'
                                            : log.type === 'TAB_SWITCH' || log.type === 'WINDOW_BLUR'
                                            ? 'text-amber-300'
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
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* SECTION 3: Completed Exam Submissions */}
      <div className="bg-zinc-900/80 backdrop-blur-xl rounded-3xl border border-zinc-800/80 p-6 shadow-2xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 pb-4">
          <div>
            <h3 className="text-base font-extrabold text-zinc-100">Completed Exam Submissions</h3>
            <p className="text-xs text-zinc-400 mt-0.5">Automated evaluation records for completed exams</p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Category Filter Pills (Only shown if Demo Mode is Open) */}
            {demoExamOpen && (
              <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setCompletedCategory('actual')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1 ${
                    completedCategory === 'actual'
                      ? 'bg-blue-600 text-white font-bold shadow'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <GraduationCap className="w-3.5 h-3.5" /> Actual ({actualResults.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCompletedCategory('demo')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1 ${
                    completedCategory === 'demo'
                      ? 'bg-amber-600 text-white font-bold shadow'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" /> Demo ({demoResults.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCompletedCategory('all')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                    completedCategory === 'all'
                      ? 'bg-zinc-800 text-zinc-100 font-bold border border-zinc-700'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  All ({results.length})
                </button>
              </div>
            )}

            <button
              onClick={() => onNavigateTab('results')}
              className="text-xs font-bold text-purple-400 hover:text-purple-300 flex items-center gap-1 cursor-pointer ml-2"
            >
              Results Hub &rarr;
            </button>
          </div>

        </div>

        {filteredCompletedResults.length === 0 ? (
          <div className="text-center py-8 text-zinc-500 text-xs">
            No completed exams in this section.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-950/80 text-zinc-400 font-semibold border-b border-zinc-800">
                <tr>
                  <th className="py-3.5 px-4">Exam Mode</th>
                  <th className="py-3.5 px-4">Student Name</th>
                  <th className="py-3.5 px-4">Batch No.</th>
                  <th className="py-3.5 px-4">Program</th>
                  <th className="py-3.5 px-4">Score</th>
                  <th className="py-3.5 px-4">Correct / Wrong</th>
                  <th className="py-3.5 px-4">Submission Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60 text-zinc-200">
                {filteredCompletedResults.map((r) => {
                  const isDemo = isDemoStudent(r.student_id, r.student_name);
                  const pct = Math.round((r.score / (r.total_possible_score || 10)) * 100);
                  return (
                    <tr key={r.id} className="hover:bg-zinc-800/40 transition-colors">
                      <td className="py-3.5 px-4 font-sans">
                        {isDemo ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
                            <Sparkles className="w-3 h-3 text-amber-400" /> Demo Mode
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20">
                            <GraduationCap className="w-3 h-3 text-blue-400" /> Actual Student
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-zinc-100">{r.student_name}</td>
                      <td className="py-3.5 px-4 font-mono text-zinc-400">{r.roll}</td>
                      <td className="py-3.5 px-4 text-zinc-300">{r.course}</td>
                      <td className="py-3.5 px-4">
                        <span className="font-extrabold text-blue-400">{r.score} / {r.total_possible_score}</span>{' '}
                        <span className="text-zinc-500 font-mono">({pct}%)</span>
                      </td>
                      <td className="py-3.5 px-4 font-mono">
                        <span className="text-emerald-400 font-bold">{r.correct_count} ✓</span> /{' '}
                        <span className="text-rose-400 font-bold">{r.wrong_count} ✗</span>
                      </td>
                      <td className="py-3.5 px-4 text-zinc-400 font-mono">
                        {new Date(r.submitted_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Force Stop Modal */}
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
                Their exam session will immediately terminate and submit.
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


