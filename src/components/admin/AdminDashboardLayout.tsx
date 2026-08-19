import React, { useState, useEffect } from 'react';
import { LayoutDashboard, Users, HelpCircle, FileText, Settings, ShieldCheck, Menu, X, ShieldAlert, GraduationCap, MoreVertical, SlidersHorizontal, Activity } from 'lucide-react';
import { Student, Question, ExamResult, ActiveExamSession } from '../../types';
import { storageService, subscribeStorage } from '../../services/storageService';
import { DashboardOverview } from './DashboardOverview';
import { StudentManagement } from './StudentManagement';
import { QuestionBank } from './QuestionBank';
import { ResultsManagement } from './ResultsManagement';
import { AntiCheatMonitor } from './AntiCheatMonitor';
import { SecurityAuditLogs } from './SecurityAuditLogs';
import { AdminSettings } from './AdminSettings';
import { ExamControl } from './ExamControl';
import { isDemoStudent } from '../../utils/demoUtils';

interface AdminDashboardLayoutProps {
  students: Student[];
  questions: Question[];
  results: ExamResult[];
  onRefreshData: () => void;
  showToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export type AdminTab = 'dashboard' | 'examcontrol' | 'anticheat' | 'students' | 'questions' | 'results' | 'security' | 'settings';

export const AdminDashboardLayout: React.FC<AdminDashboardLayoutProps> = ({
  students,
  questions,
  results,
  onRefreshData,
  showToast,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeSessions, setActiveSessions] = useState<ActiveExamSession[]>(() => storageService.getActiveSessions());

  useEffect(() => {
    const update = () => setActiveSessions(storageService.getActiveSessions());
    const unsub = subscribeStorage(update);
    return () => unsub();
  }, []);

  const isLiveSession = (s: ActiveExamSession) => {
    const st = String(s.status || '').toLowerCase();
    return st !== 'terminated' && st !== 'submitted' && st !== 'time expired' && st !== 'completed';
  };


  const liveActiveCount = activeSessions.filter(isLiveSession).length;
  const liveViolationCount = activeSessions.reduce((acc, s) => acc + (isLiveSession(s) ? s.violations_count : 0), 0);

  const actualResults = results.filter((r) => !isDemoStudent(r.student_id, r.student_name));

  const navItems = [
    { id: 'dashboard' as AdminTab, label: 'Dashboard', icon: LayoutDashboard },
    { id: 'examcontrol' as AdminTab, label: 'Exam Control', icon: SlidersHorizontal },
    {
      id: 'anticheat' as AdminTab,
      label: 'Anti-Cheat Live',
      icon: ShieldAlert,
      badge: liveActiveCount > 0 ? `${liveActiveCount} Live` : undefined,
      badgeColor: liveViolationCount > 0 ? 'bg-rose-500 text-white animate-pulse' : 'bg-emerald-600 text-white',
    },
    { id: 'students' as AdminTab, label: 'Students', icon: Users, badge: String(students.length) },
    { id: 'questions' as AdminTab, label: 'Question Bank', icon: HelpCircle, badge: String(questions.length) },
    { id: 'results' as AdminTab, label: 'Results', icon: FileText, badge: String(actualResults.length) },
    { id: 'security' as AdminTab, label: 'Security & Logs', icon: ShieldCheck },
    { id: 'settings' as AdminTab, label: 'Settings', icon: Settings },
  ];


  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-8">
      {/* Top Fixed Admin Panel Navigation Header Bar */}
      <div className="mb-4 sm:mb-6 bg-zinc-900/90 backdrop-blur-xl p-3.5 sm:p-4 rounded-3xl border border-zinc-800/80 shadow-2xl space-y-3">
        <div className="flex items-center justify-between gap-2 sm:gap-4 flex-wrap sm:flex-nowrap">
          <div className="flex items-center gap-2.5 font-bold text-zinc-100 text-xs sm:text-sm min-w-0">
            <div className="w-8 h-8 rounded-xl bg-blue-600/20 text-blue-400 border border-blue-500/30 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4.5 h-4.5" />
            </div>
            <div className="truncate">
              <span className="block font-extrabold text-sm sm:text-base leading-none text-zinc-100">Admin Panel</span>
              <span className="text-[10px] text-zinc-400 font-mono mt-0.5 block truncate">
                Active: <span className="text-blue-400 font-semibold">{navItems.find((n) => n.id === activeTab)?.label}</span>
              </span>
            </div>


          </div>

          <div className="flex items-center gap-2.5 shrink-0 ml-auto sm:ml-0">
            {liveActiveCount > 0 && (
              <button
                onClick={() => setActiveTab('anticheat')}
                className="text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center gap-1 animate-pulse"
              >
                <ShieldAlert className="w-3 h-3" /> {liveActiveCount} Live
              </button>
            )}



            {/* 3 Dots / Menu Button */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className={`p-2 rounded-xl border transition-all cursor-pointer ${
                mobileMenuOpen
                  ? 'bg-blue-600 text-white border-blue-500 shadow-md'
                  : 'border-zinc-800 bg-zinc-950/80 text-zinc-300 hover:bg-zinc-800'
              }`}
              title="Admin Options Menu"
            >
              {mobileMenuOpen ? <X className="w-4.5 h-4.5" /> : <MoreVertical className="w-4.5 h-4.5" />}
            </button>
          </div>
        </div>

        {/* Quick Horizontal Tab Ribbon Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1 pb-0.5 -mx-1 px-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`text-[11px] font-semibold px-3.5 py-1.5 rounded-xl border whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-all cursor-pointer ${
                  isActive
                    ? 'bg-blue-600 text-white border-blue-500 shadow-md font-bold'
                    : 'bg-zinc-950/60 text-zinc-400 border-zinc-800/80 hover:bg-zinc-800 hover:text-zinc-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span className={`text-[9px] font-mono px-1.5 py-0.2 rounded ${item.badgeColor || 'bg-zinc-800 text-zinc-300'}`}>
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Admin Selection Options Pop-up Modal */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in zoom-in-95"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-xs sm:max-w-sm w-full p-5 shadow-2xl space-y-4 relative overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-zinc-800/80 pb-3.5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold shadow-lg shadow-blue-600/30 shrink-0">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-zinc-100 tracking-tight">
                    SmartCT
                  </h3>
                  <p className="text-[10px] font-extrabold text-blue-400 uppercase tracking-wider mt-0.5">
                    Admin Panel Options
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-white cursor-pointer transition-colors"
                title="Close Menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>



            {/* Selection Options List */}
            <div className="space-y-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full text-left px-3.5 py-3 rounded-2xl text-xs font-bold transition-all flex items-center justify-between cursor-pointer ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30'
                        : 'text-zinc-300 hover:bg-zinc-800/80 hover:text-white bg-zinc-950/40 border border-zinc-800/50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`p-1.5 rounded-xl ${isActive ? 'bg-white/20' : 'bg-zinc-800 text-zinc-400'}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-xs font-extrabold">{item.label}</span>
                    </div>
                    {item.badge !== undefined && (
                      <span
                        className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-lg ${
                          item.badgeColor
                            ? item.badgeColor
                            : isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-zinc-800 text-zinc-400 border border-zinc-700/50'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 lg:gap-8 items-start">
        {/* Sidebar Navigation */}
        <aside className="hidden lg:block lg:col-span-1 bg-zinc-900/60 backdrop-blur-xl rounded-3xl border border-zinc-800/80 p-3 shadow-2xl space-y-1 sticky top-20 z-20">
          <div className="p-3.5 border-b border-zinc-800/80 mb-2.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold shadow-md shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="overflow-hidden">
              <h3 className="text-xs font-extrabold text-zinc-100 tracking-tight leading-snug">
                SmartCT
              </h3>
              <p className="text-[10px] font-semibold text-blue-400 uppercase tracking-wider mt-0.5">
                Admin Panel
              </p>
            </div>
          </div>

          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full text-left px-3.5 py-3 rounded-2xl text-xs font-semibold transition-all flex items-center justify-between cursor-pointer ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/25 font-bold'
                    : 'text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-100'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </div>
                {item.badge !== undefined && (
                  <span
                    className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-lg ${
                      item.badgeColor
                        ? item.badgeColor
                        : isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-zinc-800 text-zinc-400 border border-zinc-700/50'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        {/* Main Admin Tab View Content */}
        <main className="lg:col-span-4 min-h-[500px]">
          {activeTab === 'dashboard' && (
            <DashboardOverview
              students={students}
              questions={questions}
              results={results}
              onNavigateTab={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'examcontrol' && (
            <ExamControl onRefreshData={onRefreshData} showToast={showToast} />
          )}

          {activeTab === 'anticheat' && <AntiCheatMonitor showToast={showToast} />}


          {activeTab === 'students' && (
            <StudentManagement
              students={students}
              onRefreshData={onRefreshData}
              showToast={showToast}
            />
          )}

          {activeTab === 'questions' && (
            <QuestionBank
              questions={questions}
              onRefreshData={onRefreshData}
              showToast={showToast}
            />
          )}

          {activeTab === 'results' && (
            <ResultsManagement
              results={results}
              onRefreshData={onRefreshData}
              showToast={showToast}
            />
          )}

          {activeTab === 'security' && <SecurityAuditLogs />}

          {activeTab === 'settings' && (
            <AdminSettings onRefreshData={onRefreshData} showToast={showToast} />
          )}
        </main>
      </div>
    </div>
  );
};
