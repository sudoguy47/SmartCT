import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { GraduationCap, ShieldCheck, LogOut, ArrowLeft, Sparkles } from 'lucide-react';
import { storageService, subscribeStorage } from '../services/storageService';


interface NavbarProps {
  adminLoggedIn: boolean;
  onAdminLogout: () => void;
  studentName?: string;
}

export const Navbar: React.FC<NavbarProps> = ({
  adminLoggedIn = false,
  onAdminLogout,
  studentName,
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const pathname = location.pathname;

  const [demoExamOpen, setDemoExamOpen] = useState<boolean>(() => storageService.getDemoExamOpen());

  useEffect(() => {
    const update = () => setDemoExamOpen(storageService.getDemoExamOpen());
    const unsub = subscribeStorage(update);
    return () => unsub();
  }, []);

  const isExam = pathname === '/exam';
  const isResult = pathname === '/result';
  const isLanding = pathname === '/';
  const isAdminDashboard = pathname === '/admin';
  const isAdminLogin = pathname === '/admin/login';

  return (
    <header className="sticky top-0 z-40 bg-zinc-950/90 backdrop-blur-xl border-b border-zinc-800/80 shadow-2xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-2">

        {/* Logo & System Name */}
        <Link
          to={isExam ? '#' : (adminLoggedIn ? '/admin' : '/')}
          className={`flex items-center gap-2 sm:gap-2.5 group shrink-0 min-w-0 ${isExam ? 'pointer-events-none' : ''}`}
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold shadow-lg shadow-blue-500/20 transition-all group-hover:scale-105 shrink-0">
            <GraduationCap className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0 flex flex-col justify-center">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <h1 className="text-sm sm:text-base font-extrabold text-zinc-100 tracking-tight leading-none group-hover:text-blue-400 transition-colors shrink-0">
                SmartCT
              </h1>
              <span className="text-[10px] sm:text-[11px] font-semibold text-zinc-300 bg-zinc-900/90 border border-zinc-800 px-2 py-0.5 rounded-full inline-flex items-center gap-1 shrink-0">
                Made with <span className="text-rose-500 animate-pulse text-xs">❤️</span> <strong className="text-zinc-100 font-bold">Shreyas</strong>
              </span>
            </div>
            <p className="text-[10px] text-zinc-400 mt-0.5 hidden sm:block font-medium">Advanced Class Test Examination System</p>
          </div>
        </Link>


        {/* Right Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Try Demo Action Button on Header (Only when Demo Exam is Open) */}
          {!isExam && !isResult && !isAdminDashboard && demoExamOpen && (
            <Link
              to="/student?demo=true"
              id="nav-try-demo-btn"
              className="h-9 px-3 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 hover:text-amber-200 border border-amber-500/30 text-xs font-bold transition-all flex items-center gap-1.5 active:scale-[0.98]"
              title="Try Instant Demo Exam with Random Data"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400 fill-amber-400 shrink-0" />
              <span>Try Demo</span>
            </Link>
          )}




          {/* Student name pill during exam */}
          {isExam && studentName && (
            <div className="flex items-center gap-1.5 bg-blue-500/10 border border-blue-500/30 px-2.5 py-1.5 rounded-full">
              <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse shrink-0" />
              <span className="text-[11px] sm:text-xs font-semibold text-blue-300 truncate max-w-[90px] sm:max-w-[160px]">
                {studentName}
              </span>
            </div>
          )}

          {/* Back to Home button (only on Admin Login page or non-student routes) */}
          {!isLanding && !isExam && !pathname.startsWith('/student') && (
            <Link
              to="/"
              className="h-9 px-3 rounded-xl bg-zinc-900/60 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white text-xs font-medium transition-all flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden xs:inline">Home</span>
            </Link>
          )}

          {/* Admin controls / Prominent Top-Right Admin Button */}
          {adminLoggedIn ? (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <Link
                to="/admin"
                className={`h-10 px-3.5 sm:px-4 rounded-xl border text-xs sm:text-sm font-bold transition-all flex items-center gap-2 ${
                  isAdminDashboard
                    ? 'bg-blue-600 text-white border-blue-500 shadow-lg shadow-blue-600/25'
                    : 'bg-zinc-900 text-zinc-200 border-zinc-800 hover:bg-zinc-800 hover:text-white'
                }`}
              >
                <ShieldCheck className="w-5 h-5 text-blue-400 shrink-0" />
                <span className="hidden sm:inline">Dashboard</span>
              </Link>
              <button
                onClick={() => {
                  onAdminLogout();
                  navigate('/admin/login');
                }}
                className="h-10 px-3 sm:px-3.5 rounded-xl border border-rose-500/20 text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 hover:border-rose-500/40 text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer"
                title="Log Out Admin"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          ) : (
            isLanding && (
              <Link
                to="/admin/login"
                id="top-right-admin-btn"
                className="h-10 px-3.5 sm:px-4 rounded-xl bg-gradient-to-r from-blue-600/20 to-indigo-600/20 hover:from-blue-600/30 hover:to-indigo-600/30 text-zinc-100 border border-blue-500/40 hover:border-blue-500/70 text-xs sm:text-sm font-bold transition-all flex items-center gap-2 shadow-lg shadow-blue-500/10 active:scale-[0.98]"
                title="Admin Panel Login"
              >
                <ShieldCheck className="w-5 h-5 text-blue-400 shrink-0 animate-pulse" />
                <span>Admin Login</span>
              </Link>
            )
          )}
        </div>
      </div>
    </header>
  );
};
