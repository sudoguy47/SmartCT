// ============================================================================
// CENTRAL ABUSE PROTECTION, ANTI-BOT & MULTI-BUCKET RATE LIMITING ENGINE
// ============================================================================

import { securityLogger } from './securityLogger';

export type RateLimitBucket =
  | 'auth_login'
  | 'account_creation'
  | 'ai_generation'
  | 'student_lookup'
  | 'api_endpoint'
  | 'exam_submission';

export interface BucketPolicy {
  maxRequests: number;
  windowMs: number;
  lockoutDurationMs: number;
  label: string;
}

export interface RateLimitStatus {
  isAllowed: boolean;
  remainingRequests: number;
  maxRequests: number;
  resetTimeMs: number;
  retryAfterSeconds: number;
  isLocked: boolean;
}

const BUCKET_POLICIES: Record<RateLimitBucket, BucketPolicy> = {
  auth_login: {
    maxRequests: 5,
    windowMs: 60 * 1000, // 1 minute
    lockoutDurationMs: 5 * 60 * 1000, // 5 minutes
    label: 'Login Attempts',
  },
  account_creation: {
    maxRequests: 5,
    windowMs: 60 * 1000,
    lockoutDurationMs: 2 * 60 * 1000,
    label: 'Account / Student Creation',
  },
  ai_generation: {
    maxRequests: 5,
    windowMs: 60 * 1000,
    lockoutDurationMs: 60 * 1000,
    label: 'AI Question Generation',
  },
  student_lookup: {
    maxRequests: 8,
    windowMs: 30 * 1000, // 30 seconds
    lockoutDurationMs: 60 * 1000,
    label: 'Student Portal Lookup',
  },
  api_endpoint: {
    maxRequests: 50,
    windowMs: 60 * 1000,
    lockoutDurationMs: 30 * 1000,
    label: 'API Request Rate',
  },
  exam_submission: {
    maxRequests: 3,
    windowMs: 60 * 1000,
    lockoutDurationMs: 2 * 60 * 1000,
    label: 'Exam Result Submission',
  },
};

const STORAGE_PREFIX = 'ees_ratelimit_';

interface BucketRecord {
  timestamps: number[];
  lockoutUntil: number;
}

function getBucketKey(bucket: RateLimitBucket, customKey?: string): string {
  return `${STORAGE_PREFIX}${bucket}_${customKey || 'global'}`;
}

function loadBucketRecord(key: string): BucketRecord {
  if (typeof window === 'undefined') return { timestamps: [], lockoutUntil: 0 };
  try {
    const raw = sessionStorage.getItem(key) || localStorage.getItem(key);
    if (!raw) return { timestamps: [], lockoutUntil: 0 };
    return JSON.parse(raw);
  } catch {
    return { timestamps: [], lockoutUntil: 0 };
  }
}

function saveBucketRecord(key: string, record: BucketRecord): void {
  if (typeof window === 'undefined') return;
  try {
    const serialized = JSON.stringify(record);
    sessionStorage.setItem(key, serialized);
    localStorage.setItem(key, serialized);
  } catch {
    // Ignore storage write errors
  }
}

export const abuseProtectionService = {
  getPolicy(bucket: RateLimitBucket): BucketPolicy {
    return BUCKET_POLICIES[bucket];
  },

  getAllPolicies(): Record<RateLimitBucket, BucketPolicy> {
    return BUCKET_POLICIES;
  },

  /**
   * Evaluates the current rate limit status for a given bucket without incrementing the counter.
   */
  checkRateLimit(bucket: RateLimitBucket, customKey?: string): RateLimitStatus {
    const policy = BUCKET_POLICIES[bucket];
    const key = getBucketKey(bucket, customKey);
    const now = Date.now();
    const record = loadBucketRecord(key);

    // 1. Check if actively locked out
    if (record.lockoutUntil > now) {
      const remainingSec = Math.ceil((record.lockoutUntil - now) / 1000);
      return {
        isAllowed: false,
        remainingRequests: 0,
        maxRequests: policy.maxRequests,
        resetTimeMs: record.lockoutUntil,
        retryAfterSeconds: remainingSec,
        isLocked: true,
      };
    }

    // 2. Filter out timestamps outside active window
    const validTimestamps = record.timestamps.filter((ts) => now - ts <= policy.windowMs);
    const isAllowed = validTimestamps.length < policy.maxRequests;
    const remaining = Math.max(0, policy.maxRequests - validTimestamps.length);
    const oldestTs = validTimestamps[0] || now;
    const resetTimeMs = oldestTs + policy.windowMs;
    const retryAfter = isAllowed ? 0 : Math.max(1, Math.ceil((resetTimeMs - now) / 1000));

    return {
      isAllowed,
      remainingRequests: remaining,
      maxRequests: policy.maxRequests,
      resetTimeMs,
      retryAfterSeconds: retryAfter,
      isLocked: false,
    };
  },

  /**
   * Consumes 1 request token from the bucket. If quota is exceeded, triggers lockout and security log.
   */
  consumeToken(bucket: RateLimitBucket, customKey?: string): RateLimitStatus {
    const policy = BUCKET_POLICIES[bucket];
    const key = getBucketKey(bucket, customKey);
    const now = Date.now();
    let record = loadBucketRecord(key);

    // 1. Check if currently locked out
    if (record.lockoutUntil > now) {
      const remainingSec = Math.ceil((record.lockoutUntil - now) / 1000);
      securityLogger.log(
        'WARN',
        'TRAFFIC',
        'RATE_LIMIT_BLOCKED',
        `Blocked request on '${policy.label}' during active cooldown (${remainingSec}s remaining)`,
        { bucket, customKey, remainingSec }
      );
      return {
        isAllowed: false,
        remainingRequests: 0,
        maxRequests: policy.maxRequests,
        resetTimeMs: record.lockoutUntil,
        retryAfterSeconds: remainingSec,
        isLocked: true,
      };
    }

    // 2. Filter sliding window
    const validTimestamps = record.timestamps.filter((ts) => now - ts <= policy.windowMs);

    if (validTimestamps.length >= policy.maxRequests) {
      // Exceeded limit: Enforce lockout
      const lockoutUntil = now + policy.lockoutDurationMs;
      record = {
        timestamps: validTimestamps,
        lockoutUntil,
      };
      saveBucketRecord(key, record);

      const lockoutSec = Math.ceil(policy.lockoutDurationMs / 1000);
      securityLogger.log(
        'CRITICAL',
        'TRAFFIC',
        'RATE_LIMIT_EXCEEDED',
        `Rate limit exceeded for '${policy.label}' (${validTimestamps.length}/${policy.maxRequests} requests). Imposed ${lockoutSec}s cooldown.`,
        { bucket, customKey, lockoutDurationMs: policy.lockoutDurationMs }
      );

      return {
        isAllowed: false,
        remainingRequests: 0,
        maxRequests: policy.maxRequests,
        resetTimeMs: lockoutUntil,
        retryAfterSeconds: lockoutSec,
        isLocked: true,
      };
    }

    // 3. Record new timestamp
    validTimestamps.push(now);
    record = {
      timestamps: validTimestamps,
      lockoutUntil: 0,
    };
    saveBucketRecord(key, record);

    const remaining = policy.maxRequests - validTimestamps.length;
    const resetTimeMs = validTimestamps[0] + policy.windowMs;

    return {
      isAllowed: true,
      remainingRequests: remaining,
      maxRequests: policy.maxRequests,
      resetTimeMs,
      retryAfterSeconds: 0,
      isLocked: false,
    };
  },

  /**
   * Resets rate limit counters for a specific bucket upon successful human action.
   */
  resetBucket(bucket: RateLimitBucket, customKey?: string): void {
    const key = getBucketKey(bucket, customKey);
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem(key);
      localStorage.removeItem(key);
    }
  },

  // ============================================================================
  // ANTI-BOT & ANTI-SCRAPING DEFENSES
  // ============================================================================

  /**
   * Validates invisible honeypot trap field. If filled, the request originates from an automated bot/scraper.
   */
  validateHoneypot(trapFieldValue?: string, formSource = 'form'): boolean {
    if (trapFieldValue && trapFieldValue.trim().length > 0) {
      securityLogger.log(
        'CRITICAL',
        'TRAFFIC',
        'BOT_HONEYPOT_TRIGGERED',
        `Automated bot detected and blocked via invisible honeypot field on '${formSource}'`,
        { formSource, trapValue: trapFieldValue.slice(0, 50) }
      );
      return false; // Bot detected!
    }
    return true; // Human/Clean
  },

  /**
   * Validates form submission duration. If submitted in < 400ms from render, it is an automated script.
   */
  validateHumanTiming(formMountedAt: number, minDurationMs = 400, formSource = 'form'): boolean {
    const elapsed = Date.now() - formMountedAt;
    if (elapsed < minDurationMs) {
      securityLogger.log(
        'WARN',
        'TRAFFIC',
        'BOT_RAPID_SUBMISSION_DETECTED',
        `Suspicious automated submission speed (${elapsed}ms < ${minDurationMs}ms threshold) detected on '${formSource}'`,
        { formSource, elapsedMs: elapsed, thresholdMs: minDurationMs }
      );
      return false;
    }
    return true;
  },

  /**
   * Protects against automated scrapers rapidly scanning student rosters or question banks.
   */
  detectScrapingAttempt(resourceName: string, queryCount: number, timeWindowSeconds = 10): boolean {
    if (queryCount > 20) {
      securityLogger.log(
        'CRITICAL',
        'TRAFFIC',
        'SCRAPING_ANOMALY_BLOCKED',
        `High-frequency scraping pattern detected on resource '${resourceName}' (${queryCount} queries in ${timeWindowSeconds}s)`,
        { resourceName, queryCount, timeWindowSeconds }
      );
      return true;
    }
    return false;
  },
};
