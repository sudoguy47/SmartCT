import React, { useState, useEffect } from 'react';
import { Search, Upload, Download, Plus, Trash2, CheckCircle2, UserCheck, AlertCircle, FileSpreadsheet, Sparkles, GraduationCap, ShieldAlert } from 'lucide-react';
import { Student } from '../../types';
import { storageService, subscribeStorage } from '../../services/storageService';
import { abuseProtectionService } from '../../services/abuseProtectionService';
import { inputValidator } from '../../services/inputValidator';
import { parseStudentsExcel, downloadStudentSampleExcel, exportStudentRosterWithResultsToExcel } from '../../utils/excelUtils';
import { isDemoStudent } from '../../utils/demoUtils';


interface StudentManagementProps {
  students: Student[];
  onRefreshData: () => void;
  showToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const StudentManagement: React.FC<StudentManagementProps> = ({
  students,
  onRefreshData,
  showToast,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'pending'>('all');
  const [accountCategory, setAccountCategory] = useState<'all' | 'actual' | 'demo'>('actual');
  const [demoExamOpen, setDemoExamOpen] = useState<boolean>(() => storageService.getDemoExamOpen());

  useEffect(() => {
    const update = () => setDemoExamOpen(storageService.getDemoExamOpen());
    const unsub = subscribeStorage(update);
    return () => unsub();
  }, []);

  const [showAddModal, setShowAddModal] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showDeleteAllModal, setShowDeleteAllModal] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const [studentToDelete, setStudentToDelete] = useState<{ id: string; name: string; student_id: string } | null>(null);

  // New Student Form state
  const [newStudentId, setNewStudentId] = useState('');
  const [newName, setNewName] = useState('');
  const [newRoll, setNewRoll] = useState('');
  const [newCourse, setNewCourse] = useState('B.A. English Literature');

  const actualStudents = students.filter((s) => !isDemoStudent(s.student_id, s.name));
  const demoStudents = students.filter((s) => isDemoStudent(s.student_id, s.name));

  const completedCount = students.filter((s) => s.has_taken_exam).length;
  const pendingCount = students.length - completedCount;

  const filteredStudents = students.filter((s) => {
    const isDemo = isDemoStudent(s.student_id, s.name);
    // If Demo Exam is closed globally, hide demo profiles completely
    if (!demoExamOpen && isDemo) return false;
    if (accountCategory === 'actual' && isDemo) return false;
    if (accountCategory === 'demo' && !isDemo) return false;


    const matchesSearch =
      s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.student_id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.roll.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.course.toLowerCase().includes(searchTerm.toLowerCase());

    if (!matchesSearch) return false;

    if (statusFilter === 'completed') return s.has_taken_exam;
    if (statusFilter === 'pending') return !s.has_taken_exam;
    return true;
  });

  const handleAddSingleStudent = (e: React.FormEvent) => {
    e.preventDefault();

    // 1. Rate Limit Check
    const rateStatus = abuseProtectionService.consumeToken('account_creation');
    if (!rateStatus.isAllowed) {
      showToast('error', `Creation rate limit reached. Please wait ${rateStatus.retryAfterSeconds}s before adding more students.`);
      return;
    }

    // 2. Strict Input Validation & Injection Sanitization
    const studentValidation = inputValidator.validateStudent({
      student_id: newStudentId,
      name: newName,
      roll: newRoll || 'N/A',
      course: newCourse || 'General English',
    });

    if (!studentValidation.isValid || !studentValidation.sanitizedValue) {
      showToast('error', studentValidation.error || 'Invalid student information.');
      return;
    }

    const clean = studentValidation.sanitizedValue;

    // 3. Uniqueness Check
    const existing = storageService.findStudentById(clean.student_id);
    if (existing) {
      showToast('error', `Student ID "${clean.student_id}" already exists.`);
      return;
    }

    storageService.addStudent(clean);

    showToast('success', `Student ${clean.name} added successfully.`);
    setNewStudentId('');
    setNewName('');
    setNewRoll('');
    setShowAddModal(false);
    onRefreshData();
  };

  const handleExcelFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    try {
      const parsedStudents = await parseStudentsExcel(file);
      if (parsedStudents.length === 0) {
        showToast('error', 'No valid student rows found in Excel file. Check format.');
        setIsUploading(false);
        return;
      }

      const count = storageService.bulkAddStudents(parsedStudents);
      showToast('success', `Successfully imported ${count} new student(s) from Excel.`);
      setShowUploadModal(false);
      onRefreshData();
    } catch (err: any) {
      showToast('error', err.message || 'Error processing Excel file.');
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  const confirmDelete = () => {
    if (!studentToDelete) return;
    storageService.deleteStudent(studentToDelete.id);
    showToast('info', `Deleted student ${studentToDelete.name}.`);
    setStudentToDelete(null);
    onRefreshData();
  };

  const confirmDeleteAll = () => {
    storageService.deleteAllStudents();
    showToast('info', 'All students deleted successfully.');
    setShowDeleteAllModal(false);
    onRefreshData();
  };

  return (
    <div className="space-y-6">
      {/* Header and Controls — Mobile User Friendly Compact Layout */}
      <div className="bg-zinc-900/60 backdrop-blur-xl rounded-2xl sm:rounded-3xl border border-zinc-800/80 p-3.5 sm:p-5 shadow-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-zinc-100">Student Directory</h2>
          <p className="text-[11px] sm:text-xs text-zinc-400 mt-0.5">
            Total Enrolled: <strong className="text-zinc-200 font-bold">{actualStudents.length} Students</strong>
            {demoExamOpen && demoStudents.length > 0 && (
              <span className="text-amber-400 font-medium ml-1">({demoStudents.length} Demo Profiles)</span>
            )}
          </p>

        </div>

        {/* Mobile Friendly Compact Action Buttons */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
          <button
            onClick={() => setShowAddModal(true)}
            className="text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white px-3 py-2 sm:px-4 sm:py-2.5 rounded-xl transition-all shadow-lg shadow-blue-600/25 flex items-center gap-1.5 cursor-pointer active:scale-[0.98]"
          >
            <Plus className="w-3.5 h-3.5" /> <span>Add Student</span>
          </button>

          <button
            onClick={() => {
              const results = storageService.getResults();
              exportStudentRosterWithResultsToExcel(students, results);
            }}
            disabled={students.length === 0}
            className="text-xs font-bold bg-emerald-600/90 hover:bg-emerald-500 text-white px-3 py-2 sm:px-3.5 sm:py-2.5 rounded-xl transition-all shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            title="Download Student Roster with Exam Scores & Submission Times"
          >
            <Download className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Export Info & Results</span><span className="sm:hidden">Export</span>
          </button>

          <button
            onClick={() => setShowUploadModal(true)}
            className="text-xs font-bold bg-zinc-800 hover:bg-zinc-700 text-zinc-100 px-3 py-2 sm:px-3.5 sm:py-2.5 rounded-xl transition-all border border-zinc-700/80 flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Import Excel</span><span className="sm:hidden">Import</span>
          </button>

          <button
            onClick={downloadStudentSampleExcel}
            className="text-xs font-semibold border border-zinc-800 hover:bg-zinc-800 text-zinc-300 hover:text-white px-2.5 py-2 sm:px-3 sm:py-2.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
            title="Download Excel Template"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-blue-400" /> <span className="hidden sm:inline">Sample Excel</span><span className="sm:hidden">Sample</span>
          </button>

          <button
            onClick={() => setShowDeleteAllModal(true)}
            disabled={students.length === 0}
            className="text-xs font-bold bg-rose-600/10 hover:bg-rose-600 text-rose-400 hover:text-white border border-rose-500/20 px-2.5 py-2 sm:px-3 sm:py-2.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            title="Delete all enrolled students"
          >
            <Trash2 className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Delete All</span>
          </button>
        </div>
      </div>


      {/* Search & Category Filter Bar */}
      <div className="bg-zinc-900/60 backdrop-blur-xl rounded-2xl border border-zinc-800/80 p-4 shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div className="relative max-w-md w-full">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by Name, Student ID, Batch, or Course..."
            className="w-full pl-9 pr-4 py-2.5 border border-zinc-800 rounded-xl bg-zinc-950 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-3" />
        </div>

        {/* Category & Status Filter Tabs */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Account Type Tabs (Only shown if Demo Mode is Open) */}
          {demoExamOpen && (
            <div className="flex items-center gap-1 bg-zinc-950/80 p-1 rounded-xl text-xs font-medium border border-zinc-800">
              <button
                type="button"
                onClick={() => setAccountCategory('actual')}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1 ${
                  accountCategory === 'actual'
                    ? 'bg-blue-600 text-white font-bold shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <GraduationCap className="w-3 h-3" /> Actual ({actualStudents.length})
              </button>
              <button
                type="button"
                onClick={() => setAccountCategory('demo')}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1 ${
                  accountCategory === 'demo'
                    ? 'bg-amber-600 text-white font-bold shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Sparkles className="w-3 h-3" /> Demo ({demoStudents.length})
              </button>
              <button
                type="button"
                onClick={() => setAccountCategory('all')}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  accountCategory === 'all'
                    ? 'bg-zinc-800 text-zinc-100 font-bold border border-zinc-700/60 shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                All ({students.length})
              </button>
            </div>
          )}


          {/* Exam Status Pills */}
          <div className="flex items-center gap-1 bg-zinc-950/80 p-1 rounded-xl text-xs font-medium border border-zinc-800">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                statusFilter === 'all' ? 'bg-zinc-800 text-zinc-100 font-bold' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              All Status
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('completed')}
              className={`px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                statusFilter === 'completed' ? 'bg-emerald-600/20 text-emerald-400 font-bold' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Completed
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('pending')}
              className={`px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                statusFilter === 'pending' ? 'bg-amber-600/20 text-amber-400 font-bold' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Pending
            </button>
          </div>
        </div>
      </div>

      {/* Student List Table */}
      <div className="bg-zinc-900/60 backdrop-blur-xl rounded-3xl border border-zinc-800/80 shadow-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-zinc-950/80 text-zinc-400 font-semibold border-b border-zinc-800">
              <tr>
                <th className="py-3.5 px-4">Student ID</th>
                <th className="py-3.5 px-4">Name</th>
                <th className="py-3.5 px-4">Batch Number</th>
                <th className="py-3.5 px-4">Program</th>
                <th className="py-3.5 px-4">Exam Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60 text-zinc-200">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-zinc-500">
                    No students found matching your search and filter criteria.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((s) => {
                  return (
                    <tr key={s.id} className="hover:bg-zinc-800/40 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-blue-400">{s.student_id}</td>
                      <td className="py-3.5 px-4 font-semibold text-zinc-100">{s.name}</td>
                      <td className="py-3.5 px-4 font-mono text-zinc-400">{s.roll}</td>

                      <td className="py-3.5 px-4 text-zinc-300">{s.course}</td>
                      <td className="py-3.5 px-4">
                        {s.has_taken_exam ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 text-[11px] font-semibold border border-emerald-500/20">
                            <CheckCircle2 className="w-3 h-3 text-emerald-400" /> Completed
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-zinc-800 text-zinc-400 text-[11px] font-medium border border-zinc-700/50">
                            Pending
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={() => setStudentToDelete({ id: s.id, name: s.name, student_id: s.student_id })}
                          className="p-1.5 text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
                          title="Delete Student"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>


      {/* Add Single Student Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h3 className="text-base font-bold text-zinc-100 flex items-center gap-2">
                <Plus className="w-4 h-4 text-blue-400" /> Add New Enrolled Student
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-zinc-500 hover:text-zinc-300 text-xs font-bold"
              >
                Cancel
              </button>
            </div>

            <form onSubmit={handleAddSingleStudent} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-zinc-300 mb-1">Student ID *</label>
                <input
                  type="text"
                  value={newStudentId}
                  onChange={(e) => setNewStudentId(e.target.value)}
                  placeholder="e.g. 2025200000117"
                  required
                  className="w-full p-3 border border-zinc-800 rounded-xl bg-zinc-950 font-mono text-zinc-100 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-zinc-300 mb-1">Student Full Name *</label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. SREYAS KUMAR CHOWHAN"
                  required
                  className="w-full p-3 border border-zinc-800 rounded-xl bg-zinc-950 text-zinc-100 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-zinc-300 mb-1">Batch Number</label>
                <input
                  type="text"
                  value={newRoll}
                  onChange={(e) => setNewRoll(e.target.value)}
                  placeholder="e.g. 71"
                  className="w-full p-3 border border-zinc-800 rounded-xl bg-zinc-950 font-mono text-zinc-100 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-zinc-300 mb-1">Program / Course</label>
                <input
                  type="text"
                  value={newCourse}
                  onChange={(e) => setNewCourse(e.target.value)}
                  placeholder="e.g. B.A. English Literature"
                  className="w-full p-3 border border-zinc-800 rounded-xl bg-zinc-950 text-zinc-100 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 py-3 border border-zinc-800 text-zinc-300 font-semibold rounded-xl hover:bg-zinc-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-500 shadow-lg shadow-blue-600/30 cursor-pointer"
                >
                  Save Student
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Excel Upload Dialog Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold mx-auto">
              <FileSpreadsheet className="w-6 h-6" />
            </div>

            <div className="text-center">
              <h3 className="text-lg font-bold text-zinc-100">Upload Students Excel File</h3>
              <p className="text-xs text-zinc-400 mt-1">
                Upload a <code className="bg-zinc-950 px-1.5 py-0.5 rounded border border-zinc-800 text-zinc-300 font-mono">.xlsx</code> or{' '}
                <code className="bg-zinc-950 px-1.5 py-0.5 rounded border border-zinc-800 text-zinc-300 font-mono">.csv</code> containing columns:
                <br />
                <strong className="text-emerald-400 font-bold">Student ID, Name, Batch, Program</strong>
              </p>
            </div>

            <div className="border-2 border-dashed border-zinc-800 rounded-2xl p-6 text-center hover:border-emerald-500/50 transition-colors bg-zinc-950/60">
              <input
                type="file"
                accept=".xlsx, .xls, .csv"
                onChange={handleExcelFileUpload}
                disabled={isUploading}
                id="excel-student-input"
                className="hidden"
              />
              <label htmlFor="excel-student-input" className="cursor-pointer space-y-2 block">
                <Upload className="w-8 h-8 text-emerald-400 mx-auto" />
                <span className="text-xs font-semibold text-zinc-200 block">
                  {isUploading ? 'Parsing Excel...' : 'Click to select Excel file'}
                </span>
                <span className="text-[11px] text-zinc-500 block">Supports .xlsx and .csv</span>
              </label>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={downloadStudentSampleExcel}
                className="text-xs text-blue-400 hover:underline flex items-center gap-1 font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Download Template
              </button>
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="py-2.5 px-4 border border-zinc-800 text-zinc-300 text-xs font-semibold rounded-xl hover:bg-zinc-800 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Delete Student Confirmation Modal */}
      {studentToDelete && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center font-bold mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-lg font-bold text-zinc-100">Delete Student Record?</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Are you sure you want to delete <strong className="text-zinc-200">{studentToDelete.name}</strong> ({studentToDelete.student_id})?
                This action cannot be undone.
              </p>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setStudentToDelete(null)}
                className="flex-1 py-2.5 border border-zinc-800 text-zinc-300 font-semibold text-xs rounded-xl hover:bg-zinc-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-rose-600/25 transition-all cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete All Students Confirmation Modal */}
      {showDeleteAllModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center font-bold mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-lg font-bold text-zinc-100">Delete All Enrolled Students?</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Are you sure you want to delete all <strong className="text-zinc-200">{students.length}</strong> student records?
                This action will remove all enrolled students from the system and cannot be undone.
              </p>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteAllModal(false)}
                className="flex-1 py-2.5 border border-zinc-800 text-zinc-300 font-semibold text-xs rounded-xl hover:bg-zinc-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteAll}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-rose-600/25 transition-all cursor-pointer"
              >
                Confirm Delete All
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
