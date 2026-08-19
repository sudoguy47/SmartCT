import React, { useState, useEffect, useCallback } from 'react';
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { ToastContainer, ToastMessage } from './components/Toast';
import { LandingPage } from './components/LandingPage';
import { StudentPortal } from './components/student/StudentPortal';
import { ExamRunner } from './components/student/ExamRunner';
import { ResultView } from './components/student/ResultView';
import { AdminLogin } from './components/admin/AdminLogin';
import { AdminResetPassword } from './components/admin/AdminResetPassword';
import { AdminDashboardLayout } from './components/admin/AdminDashboardLayout';
import { Student, Question, ExamResult } from './types';
import { storageService, subscribeStorage } from './services/storageService';
import { isSupabaseConfigured, supabase } from './services/supabaseClient';
import { authService } from './services/authService';

export default function App() {
  const navigate = useNavigate();
  const [adminLoggedIn, setAdminLoggedIn] = useState(false);

  // Active student and active result
  const [activeStudent, setActiveStudent] = useState<Student | null>(() => storageService.getPersistedStudent());
  const [activeResult, setActiveResult] = useState<ExamResult | null>(null);

  // System Data state
  const [students, setStudents] = useState<Student[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [results, setResults] = useState<ExamResult[]>([]);

  // Toast messages
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    const id = 'toast-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4);
    setToasts((prev) => [...prev, { id, type, text }]);
  }, []);

  const handleDismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshData = useCallback(() => {
    setStudents(storageService.getStudents());
    setQuestions(storageService.getQuestions());
    setResults(storageService.getResults());
  }, []);

  useEffect(() => {
    refreshData();
    const unsubscribe = subscribeStorage(refreshData);
    return () => unsubscribe();
  }, [refreshData]);

  // Check initial Supabase authentication session & setup Auth Listener
  useEffect(() => {
    if (!isSupabaseConfigured() || !supabase) return;

    // Check active existing session on app startup
    const checkInitialSession = async () => {
      const user = await authService.getCurrentUser();
      if (user && authService.isEmailVerified(user)) {
        setAdminLoggedIn(true);
      } else {
        setAdminLoggedIn(false);
      }
    };

    checkInitialSession();

    // Subscribe to Auth State Changes (e.g. multi-tab login/logout, token refresh, password recovery)
    const { data: authListener } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (session?.user && authService.isEmailVerified(session.user)) {
        setAdminLoggedIn(true);
      } else if (event === 'SIGNED_OUT') {
        setAdminLoggedIn(false);
      }
    });

    return () => {
      authListener?.subscription?.unsubscribe();
    };
  }, []);

  // Admin Inactivity / Idle Timeout Security Monitor (30 Minutes)
  useEffect(() => {
    if (!adminLoggedIn) return;

    const stopMonitor = authService.initInactivityMonitor(() => {
      authService.signOut();
      setAdminLoggedIn(false);
      showToast('error', 'Admin session expired due to 30 minutes of inactivity. Please sign in again.');
      navigate('/admin/login');
    });

    return () => {
      stopMonitor();
    };
  }, [adminLoggedIn, showToast, navigate]);

  const handleStartExam = (student: Student) => {
    const existing = storageService.getResultForStudent(student.student_id);
    if (existing) {
      setActiveResult(existing);
      showToast('info', 'You have already submitted this exam.');
      navigate('/result', { replace: true });
      return;
    }
    storageService.savePersistedStudent(student);
    setActiveStudent(student);
    showToast('info', `Good luck ${student.name}! Your exam has started.`);
    navigate('/exam');
  };

  const handleFinishExam = (result: ExamResult) => {
    storageService.clearPersistedStudent();
    setActiveStudent(null);
    setActiveResult(result);
    refreshData();
    showToast('success', `Exam submitted! You scored ${result.score} out of ${result.total_possible_score}.`);
    navigate('/result', { replace: true });
  };

  const handleAdminLogout = async () => {
    await authService.signOut();
    setAdminLoggedIn(false);
    showToast('info', 'Admin logged out securely.');
    navigate('/admin/login');
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 font-sans flex flex-col selection:bg-blue-500/30 selection:text-blue-200 relative overflow-x-hidden">
      {/* Subtle ambient lighting glows */}
      <div className="fixed top-0 left-1/4 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="fixed bottom-0 right-1/4 w-96 h-96 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none -z-10" />

      <ToastContainer toasts={toasts} onDismiss={handleDismissToast} />

      <Navbar
        adminLoggedIn={adminLoggedIn}
        onAdminLogout={handleAdminLogout}
        studentName={activeStudent?.name}
      />

      <main className="flex-1 pb-16">
        <Routes>
          <Route
            path="/"
            element={
              <LandingPage
                adminLoggedIn={adminLoggedIn}
                studentCount={students.length}
                questionCount={questions.length}
              />
            }
          />
          <Route
            path="/student"
            element={
              <StudentPortal
                onStartExam={handleStartExam}
                onViewResult={(res) => setActiveResult(res)}
              />
            }
          />
          <Route
            path="/exam"
            element={
              activeStudent && !storageService.getResultForStudent(activeStudent.student_id) ? (
                <ExamRunner student={activeStudent} onFinishExam={handleFinishExam} />
              ) : activeResult ? (
                <Navigate to="/result" replace />
              ) : (
                <Navigate to="/student" replace />
              )
            }
          />
          <Route
            path="/result"
            element={
              activeResult ? (
                <ResultView
                  result={activeResult}
                  onHome={() => {
                    setActiveStudent(null);
                    setActiveResult(null);
                  }}
                />
              ) : (
                <Navigate to="/student" replace />
              )
            }
          />
          <Route
            path="/admin/login"
            element={
              adminLoggedIn ? (
                <Navigate to="/admin" replace />
              ) : (
                <AdminLogin
                  onLoginSuccess={() => {
                    setAdminLoggedIn(true);
                    showToast('success', 'Logged in securely as Administrator.');
                  }}
                />
              )
            }
          />
          <Route
            path="/admin/reset-password"
            element={<AdminResetPassword />}
          />
          <Route
            path="/admin"
            element={
              adminLoggedIn ? (
                <AdminDashboardLayout
                  students={students}
                  questions={questions}
                  results={results}
                  onRefreshData={refreshData}
                  showToast={showToast}
                />
              ) : (
                <Navigate to="/admin/login" replace />
              )
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}
