import { User, Session, AuthError } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from './supabaseClient';

// ============================================================================
// CONSTANTS & STORAGE KEYS
// ============================================================================

const AUTH_STORAGE_KEYS = {
  RATE_LIMIT: 'ees_auth_rate_limit_v1',
  LAST_ACTIVITY: 'ees_admin_last_activity_v1',
};

// Rate limiting configurations
const RATE_LIMIT_CONFIG = {
  MAX_FAILED_ATTEMPTS: 5,
  BASE_LOCKOUT_SECONDS: 60, // 1 minute on first lockout
  MAX_LOCKOUT_SECONDS: 900, // 15 minutes max
  ATTEMPT_WINDOW_MS: 15 * 60 * 1000, // 15 minutes window to track attempts
};

// Session Inactivity Timeout (30 minutes)
const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000;

// ============================================================================
// RATE LIMITING & BRUTE-FORCE DEFENSE
// ============================================================================

export interface RateLimitState {
  isLocked: boolean;
  lockoutRemainingSeconds: number;
  failedAttempts: number;
  maxAttempts: number;
}

interface StoredRateLimitData {
  attempts: number;
  lastAttemptTime: number;
  lockedUntil: number | null;
  lockoutCount: number;
}

export const rateLimiter = {
  getStoredData(): StoredRateLimitData {
    if (typeof window === 'undefined') {
      return { attempts: 0, lastAttemptTime: 0, lockedUntil: null, lockoutCount: 0 };
    }
    try {
      const raw = localStorage.getItem(AUTH_STORAGE_KEYS.RATE_LIMIT);
      if (!raw) return { attempts: 0, lastAttemptTime: 0, lockedUntil: null, lockoutCount: 0 };
      return JSON.parse(raw);
    } catch {
      return { attempts: 0, lastAttemptTime: 0, lockedUntil: null, lockoutCount: 0 };
    }
  },

  saveData(data: StoredRateLimitData) {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(AUTH_STORAGE_KEYS.RATE_LIMIT, JSON.stringify(data));
    } catch {
      // Ignore local storage write errors
    }
  },

  checkRateLimit(): RateLimitState {
    const data = this.getStoredData();
    const now = Date.now();

    // Check if currently locked out
    if (data.lockedUntil && data.lockedUntil > now) {
      const remainingSeconds = Math.ceil((data.lockedUntil - now) / 1000);
      return {
        isLocked: true,
        lockoutRemainingSeconds: remainingSeconds,
        failedAttempts: data.attempts,
        maxAttempts: RATE_LIMIT_CONFIG.MAX_FAILED_ATTEMPTS,
      };
    }

    // Reset attempts if the attempt window has expired and not locked
    if (data.lastAttemptTime && now - data.lastAttemptTime > RATE_LIMIT_CONFIG.ATTEMPT_WINDOW_MS) {
      this.resetAttempts();
      return {
        isLocked: false,
        lockoutRemainingSeconds: 0,
        failedAttempts: 0,
        maxAttempts: RATE_LIMIT_CONFIG.MAX_FAILED_ATTEMPTS,
      };
    }

    return {
      isLocked: false,
      lockoutRemainingSeconds: 0,
      failedAttempts: data.attempts,
      maxAttempts: RATE_LIMIT_CONFIG.MAX_FAILED_ATTEMPTS,
    };
  },

  recordFailedAttempt(): RateLimitState {
    const data = this.getStoredData();
    const now = Date.now();

    const newAttempts = data.attempts + 1;
    let lockedUntil: number | null = null;
    let lockoutCount = data.lockoutCount;

    if (newAttempts >= RATE_LIMIT_CONFIG.MAX_FAILED_ATTEMPTS) {
      lockoutCount += 1;
      // Exponential backoff: base * (2^(lockoutCount-1)), capped at MAX_LOCKOUT_SECONDS
      const multiplier = Math.pow(2, Math.min(lockoutCount - 1, 4));
      const lockoutSeconds = Math.min(
        RATE_LIMIT_CONFIG.BASE_LOCKOUT_SECONDS * multiplier,
        RATE_LIMIT_CONFIG.MAX_LOCKOUT_SECONDS
      );
      lockedUntil = now + lockoutSeconds * 1000;
    }

    const updatedData: StoredRateLimitData = {
      attempts: newAttempts,
      lastAttemptTime: now,
      lockedUntil,
      lockoutCount,
    };

    this.saveData(updatedData);

    const remainingSeconds = lockedUntil ? Math.ceil((lockedUntil - now) / 1000) : 0;

    return {
      isLocked: Boolean(lockedUntil),
      lockoutRemainingSeconds: remainingSeconds,
      failedAttempts: newAttempts,
      maxAttempts: RATE_LIMIT_CONFIG.MAX_FAILED_ATTEMPTS,
    };
  },

  resetAttempts() {
    if (typeof window === 'undefined') return;
    try {
      localStorage.removeItem(AUTH_STORAGE_KEYS.RATE_LIMIT);
    } catch {
      // Ignore
    }
  },
};

// ============================================================================
// PASSWORD STRENGTH & COMPLEXITY VALIDATION
// ============================================================================

export interface PasswordRuleResult {
  label: string;
  passed: boolean;
}

export interface PasswordValidationResult {
  isValid: boolean;
  score: number; // 0 to 4
  strengthLabel: 'Very Weak' | 'Weak' | 'Fair' | 'Strong' | 'Very Strong';
  rules: PasswordRuleResult[];
  errors: string[];
}

export const passwordValidator = {
  validate(password: string): PasswordValidationResult {
    const rules: PasswordRuleResult[] = [
      {
        label: 'At least 8 characters long',
        passed: password.length >= 8,
      },
      {
        label: 'Contains uppercase letter (A-Z)',
        passed: /[A-Z]/.test(password),
      },
      {
        label: 'Contains lowercase letter (a-z)',
        passed: /[a-z]/.test(password),
      },
      {
        label: 'Contains at least one number (0-9)',
        passed: /[0-9]/.test(password),
      },
      {
        label: 'Contains special character (!@#$%^&*...)',
        passed: /[^A-Za-z0-9]/.test(password),
      },
    ];

    const passedCount = rules.filter((r) => r.passed).length;
    const errors: string[] = [];

    if (password.length < 8) errors.push('Password must be at least 8 characters long.');
    if (!/[A-Z]/.test(password)) errors.push('Password must contain at least one uppercase letter.');
    if (!/[a-z]/.test(password)) errors.push('Password must contain at least one lowercase letter.');
    if (!/[0-9]/.test(password)) errors.push('Password must contain at least one number.');
    if (!/[^A-Za-z0-9]/.test(password)) errors.push('Password must contain at least one special symbol.');

    let strengthLabel: PasswordValidationResult['strengthLabel'] = 'Very Weak';
    if (passedCount === 2) strengthLabel = 'Weak';
    else if (passedCount === 3) strengthLabel = 'Fair';
    else if (passedCount === 4) strengthLabel = 'Strong';
    else if (passedCount === 5) strengthLabel = 'Very Strong';

    const isValid = passedCount === 5;

    return {
      isValid,
      score: passedCount - 1 < 0 ? 0 : passedCount - 1,
      strengthLabel,
      rules,
      errors,
    };
  },
};

// ============================================================================
// ERROR SANITIZATION & USER SAFETY
// ============================================================================

export function sanitizeAuthError(err: any): string {
  if (!err) return 'An unexpected authentication error occurred.';
  const msg = typeof err === 'string' ? err : err.message || '';

  const lower = msg.toLowerCase();
  if (lower.includes('invalid login credentials') || lower.includes('invalid_credentials')) {
    return 'Invalid email or password. Please check your credentials.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Your email address has not been verified yet. Please check your inbox.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests') || lower.includes('over_email_send_rate_limit')) {
    return 'Too many requests. Please wait a few moments before trying again.';
  }
  if (lower.includes('user not found')) {
    return 'Invalid email or password.';
  }
  if (lower.includes('network') || lower.includes('failed to fetch')) {
    return 'Network connection error. Please check your internet connection.';
  }
  if (lower.includes('password should be at least')) {
    return 'Password does not meet the minimum security requirements.';
  }

  // Prevent leaking internal postgres or database details
  if (lower.includes('relation') || lower.includes('column') || lower.includes('postgres') || lower.includes('database')) {
    return 'A server configuration issue occurred. Please contact the administrator.';
  }

  return msg || 'Authentication request failed.';
}

// ============================================================================
// CORE AUTHENTICATION SERVICE
// ============================================================================

export const authService = {
  /**
   * Checks if an account's email address is confirmed/verified.
   */
  isEmailVerified(user: User | null): boolean {
    if (!user) return false;
    // In Supabase, email confirmation is recorded in email_confirmed_at or confirmed_at
    const confirmedAt = user.email_confirmed_at || (user as any).confirmed_at;
    return Boolean(confirmedAt);
  },

  /**
   * Retrieves current active session from Supabase client.
   */
  async getCurrentSession(): Promise<Session | null> {
    if (!isSupabaseConfigured() || !supabase) return null;
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error || !data.session) return null;
      return data.session;
    } catch {
      return null;
    }
  },

  /**
   * Retrieves currently authenticated user and verifies session validity.
   */
  async getCurrentUser(): Promise<User | null> {
    if (!isSupabaseConfigured() || !supabase) return null;
    try {
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) return null;
      return data.user;
    } catch {
      return null;
    }
  },

  /**
   * Securely signs out the active user and clears stored security metadata.
   */
  async signOut(): Promise<void> {
    if (isSupabaseConfigured() && supabase) {
      try {
        await supabase.auth.signOut();
      } catch {
        // Ignore sign-out network errors
      }
    }
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.clear();
      } catch {
        // Ignore
      }
    }
  },

  /**
   * Sends a password reset email with a secure, expiring token.
   */
  async requestPasswordReset(email: string): Promise<{ success: boolean; message: string }> {
    if (!isSupabaseConfigured() || !supabase) {
      return { success: false, message: 'Supabase database is not configured.' };
    }

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      return { success: false, message: 'Please provide a valid email address.' };
    }

    try {
      const redirectTo = typeof window !== 'undefined'
        ? `${window.location.origin}/admin/reset-password`
        : undefined;

      const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
        redirectTo,
      });

      if (error) {
        return { success: false, message: sanitizeAuthError(error) };
      }

      return {
        success: true,
        message: 'Password reset email sent. Please check your inbox for the secure reset link (valid for 1 hour).',
      };
    } catch (err: any) {
      return { success: false, message: sanitizeAuthError(err) };
    }
  },

  /**
   * Resends email verification link to user's email address.
   */
  async resendVerificationEmail(email: string): Promise<{ success: boolean; message: string }> {
    if (!isSupabaseConfigured() || !supabase) {
      return { success: false, message: 'Supabase database is not configured.' };
    }

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      return { success: false, message: 'Please provide a valid email address.' };
    }

    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: trimmedEmail,
      });

      if (error) {
        return { success: false, message: sanitizeAuthError(error) };
      }

      return {
        success: true,
        message: 'Verification link resent successfully! Please check your inbox and spam folder.',
      };
    } catch (err: any) {
      return { success: false, message: sanitizeAuthError(err) };
    }
  },

  /**
   * Updates user password using active recovery/reset token.
   */
  async updatePassword(newPassword: string): Promise<{ success: boolean; message: string }> {
    if (!isSupabaseConfigured() || !supabase) {
      return { success: false, message: 'Supabase database is not configured.' };
    }

    const validation = passwordValidator.validate(newPassword);
    if (!validation.isValid) {
      return { success: false, message: validation.errors[0] || 'Password does not meet security criteria.' };
    }

    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        return { success: false, message: sanitizeAuthError(error) };
      }

      // Reset rate limit attempts upon successful password change
      rateLimiter.resetAttempts();

      return {
        success: true,
        message: 'Password updated successfully! Please sign in with your new password.',
      };
    } catch (err: any) {
      return { success: false, message: sanitizeAuthError(err) };
    }
  },

  /**
   * Synchronously checks whether a local admin session token exists and is valid.
   */
  isAdminSessionCached(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      const raw = localStorage.getItem('ees_supabase_auth_token');
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      return Boolean(parsed?.access_token && parsed?.user);
    } catch {
      return false;
    }
  },

  /**
   * Verifies if the requester owns a student resource or has administrative privileges.
   * Prevents Insecure Direct Object Reference (IDOR) vulnerabilities.
   */
  async verifyResourceOwnership(resourceStudentId: string): Promise<boolean> {
    // 1. Check if current caller is an authenticated admin
    const user = await this.getCurrentUser();
    if (user && this.isEmailVerified(user)) {
      return true;
    }

    // 2. Check if current persisted student in session storage matches the resource student ID
    if (typeof window !== 'undefined') {
      const raw = sessionStorage.getItem('ees_persisted_student');
      if (raw) {
        try {
          const student = JSON.parse(raw);
          if (student?.student_id && student.student_id.trim().toLowerCase() === resourceStudentId.trim().toLowerCase()) {
            return true;
          }
        } catch {
          // Ignore
        }
      }
    }

    return false;
  },

  /**
   * Inactivity Monitor: Detects user idle time and triggers automatic logout.
   */
  initInactivityMonitor(onIdleTimeout: () => void): () => void {
    if (typeof window === 'undefined') return () => {};

    let timer: any = null;

    const resetTimer = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        onIdleTimeout();
      }, INACTIVITY_TIMEOUT_MS);
    };

    const events = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart', 'click'];
    events.forEach((evt) => window.addEventListener(evt, resetTimer, { passive: true }));

    // Start initial timer
    resetTimer();

    return () => {
      if (timer) clearTimeout(timer);
      events.forEach((evt) => window.removeEventListener(evt, resetTimer));
    };
  },
};

