// ============================================================================
// CENTRAL INPUT VALIDATION, SANITIZATION & INJECTION DEFENSE ENGINE
// ============================================================================

import { Student, Question, MCQQuestion, FillInBlankQuestion } from '../types';
import { securityLogger } from './securityLogger';

export type QuestionPayload = Omit<MCQQuestion, 'id'> | Omit<FillInBlankQuestion, 'id'>;

export interface ValidationResult<T> {
  isValid: boolean;
  sanitizedValue?: T;
  error?: string;
}

// Maximum allowed upload size (5 MB)
export const MAX_UPLOAD_FILE_SIZE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_EXCEL_EXTENSIONS = ['.xlsx', '.xls', '.csv'];
export const ALLOWED_EXCEL_MIME_TYPES = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
  'application/csv',
  'text/plain',
];

export const inputValidator = {
  // ============================================================================
  // 1. STRING SANITIZATION & INJECTION DEFENSE
  // ============================================================================

  /**
   * Sanitizes string to prevent Cross-Site Scripting (XSS) and script injection.
   * Strips HTML tags, script delimiters, and dangerous URI schemes.
   */
  sanitizeString(input: unknown, maxLength = 2000): string {
    if (typeof input !== 'string') {
      if (input === null || input === undefined) return '';
      return String(input).slice(0, maxLength);
    }

    let sanitized = input
      .slice(0, maxLength)
      // Strip script tags and HTML elements
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/<[^>]+>/g, '')
      // Strip javascript: data: vbscript: URI payloads
      .replace(/(javascript|vbscript|data):/gi, '')
      // Strip dangerous event attributes
      .replace(/on\w+\s*=/gi, '')
      .trim();

    return sanitized;
  },

  /**
   * Escapes HTML entities for safe rendering in DOM.
   */
  escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  },

  /**
   * Sanitizes text to prevent CSV / Spreadsheet Formula Injection (CSV Injection).
   * If text starts with =, +, -, @, \t, or \r, prefixes with single quote to enforce literal display.
   */
  sanitizeForSpreadsheet(input: string): string {
    if (!input || typeof input !== 'string') return '';
    const trimmed = input.trim();
    if (/^[=+\-@\t\r]/.test(trimmed)) {
      return `'${trimmed}`;
    }
    return trimmed;
  },

  /**
   * Detects and blocks SQL injection attempt patterns.
   */
  detectSqlInjection(input: string, fieldName = 'input'): boolean {
    if (!input || typeof input !== 'string') return false;
    const sqlPattern = /(\b(UNION(\s+ALL)?|SELECT|INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|EXEC|DECLARE)\b.*(\bFROM\b|\bINTO\b|\bTABLE\b|\bDATABASE\b))|(--|\/\*|\*\/|;|\bOR\b\s+['"\d\w]+\s*=\s*['"\d\w]+|\bAND\b\s+['"\d\w]+\s*=\s*['"\d\w]+)/i;
    
    if (sqlPattern.test(input)) {
      securityLogger.log(
        'CRITICAL',
        'IDOR',
        'SQL_INJECTION_ATTEMPT_BLOCKED',
        `SQL injection pattern detected on field '${fieldName}'`,
        { field: fieldName, payloadSnippet: input.slice(0, 100) }
      );
      return true;
    }
    return false;
  },

  /**
   * Detects and blocks Command Injection attempt patterns.
   */
  detectCommandInjection(input: string, fieldName = 'input'): boolean {
    if (!input || typeof input !== 'string') return false;
    const cmdPattern = /[;&|`$><\r\n]/;
    if (cmdPattern.test(input)) {
      // Flag if contains command chaining tokens combined with shell commands
      const dangerousShellCommands = /\b(bash|sh|cmd|powershell|curl|wget|nc|chmod|rm|cat|echo|eval)\b/i;
      if (dangerousShellCommands.test(input)) {
        securityLogger.log(
          'CRITICAL',
          'IDOR',
          'COMMAND_INJECTION_ATTEMPT_BLOCKED',
          `Command injection pattern detected on field '${fieldName}'`,
          { field: fieldName, payloadSnippet: input.slice(0, 100) }
        );
        return true;
      }
    }
    return false;
  },

  // ============================================================================
  // 2. STRICT SCHEMA & ENTITY VALIDATORS
  // ============================================================================

  /**
   * Validates and sanitizes a Student ID string.
   */
  validateStudentId(rawId: unknown): ValidationResult<string> {
    if (typeof rawId !== 'string' || !rawId.trim()) {
      return { isValid: false, error: 'Student ID is required.' };
    }

    const clean = this.sanitizeString(rawId, 50);

    if (this.detectSqlInjection(clean, 'student_id') || this.detectCommandInjection(clean, 'student_id')) {
      return { isValid: false, error: 'Invalid characters in Student ID.' };
    }

    // Must be alphanumeric, dashes, underscores, 2-40 characters
    const validIdPattern = /^[a-zA-Z0-9_\-./\s]{2,40}$/;
    if (!validIdPattern.test(clean)) {
      return { isValid: false, error: 'Student ID must be 2-40 characters and contain only letters, numbers, and hyphens.' };
    }

    return { isValid: true, sanitizedValue: clean };
  },

  /**
   * Validates and sanitizes a complete Student object.
   */
  validateStudent(student: unknown): ValidationResult<Omit<Student, 'id'>> {
    if (!student || typeof student !== 'object') {
      return { isValid: false, error: 'Student data must be an object.' };
    }

    const s = student as Partial<Student>;
    const idValidation = this.validateStudentId(s.student_id);
    if (!idValidation.isValid || !idValidation.sanitizedValue) {
      return { isValid: false, error: idValidation.error || 'Invalid Student ID.' };
    }

    const name = this.sanitizeString(s.name, 100);
    if (!name || name.length < 2) {
      return { isValid: false, error: 'Student name must be at least 2 characters.' };
    }

    const roll = this.sanitizeString(s.roll || 'N/A', 50);
    const course = this.sanitizeString(s.course || 'General English', 100);

    return {
      isValid: true,
      sanitizedValue: {
        student_id: idValidation.sanitizedValue,
        name,
        roll,
        course,
        has_taken_exam: Boolean(s.has_taken_exam),
      },
    };
  },

  /**
   * Validates and sanitizes a Question object.
   */
  validateQuestion(question: unknown): ValidationResult<QuestionPayload> {
    if (!question || typeof question !== 'object') {
      return { isValid: false, error: 'Question data must be an object.' };
    }

    const q = question as Partial<Question>;
    const qText = this.sanitizeString(q.question, 2000);
    if (!qText || qText.length < 3) {
      return { isValid: false, error: 'Question text must be at least 3 characters long.' };
    }

    const topic = this.sanitizeString(q.topic || 'General English', 100);
    let marks = typeof q.marks === 'number' ? q.marks : parseFloat(q.marks as any);
    if (isNaN(marks) || marks <= 0 || marks > 100) {
      marks = 0.5;
    }

    const explanation = q.explanation ? this.sanitizeString(q.explanation, 1000) : undefined;

    if (q.type === 'mcq') {
      const mcq = q as Partial<MCQQuestion>;
      const optA = this.sanitizeString(mcq.option_a, 500);
      const optB = this.sanitizeString(mcq.option_b, 500);
      const optC = this.sanitizeString(mcq.option_c, 500);
      const optD = this.sanitizeString(mcq.option_d, 500);

      if (!optA || !optB || !optC || !optD) {
        return { isValid: false, error: 'All 4 options (A, B, C, D) are required for MCQ questions.' };
      }

      const validKeys: ('A' | 'B' | 'C' | 'D')[] = ['A', 'B', 'C', 'D'];
      const rawKey = String(mcq.correct_answer || 'A').toUpperCase().trim() as 'A' | 'B' | 'C' | 'D';
      const correct_answer = validKeys.includes(rawKey) ? rawKey : 'A';

      return {
        isValid: true,
        sanitizedValue: {
          type: 'mcq',
          question: qText,
          option_a: optA,
          option_b: optB,
          option_c: optC,
          option_d: optD,
          correct_answer,
          marks,
          topic,
          explanation,
        },
      };
    } else if (q.type === 'fill_in_blank') {
      const fill = q as Partial<FillInBlankQuestion>;
      let accepted: string[] = [];
      if (Array.isArray(fill.accepted_answers)) {
        accepted = fill.accepted_answers
          .map((a) => this.sanitizeString(a, 100).toLowerCase())
          .filter(Boolean);
      } else if (typeof fill.accepted_answers === 'string') {
        accepted = (fill.accepted_answers as string)
          .split(/[,;\n]/)
          .map((a) => this.sanitizeString(a, 100).toLowerCase())
          .filter(Boolean);
      }

      if (accepted.length === 0) {
        return { isValid: false, error: 'At least one accepted answer is required for Fill in the Blank questions.' };
      }

      return {
        isValid: true,
        sanitizedValue: {
          type: 'fill_in_blank',
          question: qText,
          accepted_answers: accepted,
          marks,
          topic,
          explanation,
        },
      };
    }

    return { isValid: false, error: 'Invalid question type. Must be "mcq" or "fill_in_blank".' };
  },

  /**
   * Validates and sanitizes a Student's typed answer during the examination.
   */
  validateStudentAnswer(answer: unknown): string {
    if (typeof answer !== 'string') return '';
    return this.sanitizeString(answer, 300);
  },

  // ============================================================================
  // 3. SECURE FILE UPLOAD VALIDATION
  // ============================================================================

  /**
   * Validates uploaded files against dangerous extensions, MIME spoofing, and excessive file sizes.
   */
  validateUploadedFile(file: File): { isValid: boolean; error?: string } {
    if (!file) {
      return { isValid: false, error: 'No file provided.' };
    }

    // 1. File Size Verification (Max 5MB)
    if (file.size > MAX_UPLOAD_FILE_SIZE_BYTES) {
      const maxMb = MAX_UPLOAD_FILE_SIZE_BYTES / (1024 * 1024);
      securityLogger.log(
        'WARN',
        'API',
        'EXCESSIVE_FILE_UPLOAD_BLOCKED',
        `File upload blocked: Size (${(file.size / 1024 / 1024).toFixed(2)} MB) exceeded ${maxMb} MB limit`,
        { filename: file.name, size: file.size }
      );
      return { isValid: false, error: `File size exceeds the ${maxMb}MB limit.` };
    }

    // 2. Extension Verification
    const nameLower = file.name.toLowerCase();
    const hasValidExtension = ALLOWED_EXCEL_EXTENSIONS.some((ext) => nameLower.endsWith(ext));
    if (!hasValidExtension) {
      securityLogger.log(
        'WARN',
        'API',
        'INVALID_FILE_EXTENSION_BLOCKED',
        `File upload blocked: Invalid extension for file '${file.name}'`,
        { filename: file.name }
      );
      return { isValid: false, error: 'Invalid file format. Only .xlsx, .xls, and .csv files are supported.' };
    }

    // 3. MIME Type Verification
    if (file.type && !ALLOWED_EXCEL_MIME_TYPES.includes(file.type)) {
      // In some browsers CSV types might be empty, but if provided, must be spreadsheet/csv
      const isSpreadsheetType = file.type.includes('excel') || file.type.includes('sheet') || file.type.includes('csv') || file.type.includes('text');
      if (!isSpreadsheetType) {
        securityLogger.log(
          'WARN',
          'API',
          'SUSPICIOUS_MIME_TYPE_BLOCKED',
          `File upload blocked: Suspicious MIME type '${file.type}' for file '${file.name}'`,
          { filename: file.name, type: file.type }
        );
        return { isValid: false, error: 'Invalid file MIME type. Please upload a standard Excel or CSV spreadsheet.' };
      }
    }

    return { isValid: true };
  },
};
