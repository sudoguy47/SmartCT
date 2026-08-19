// ============================================================================
// SECURITY AUDIT LOGGING & ANOMALY DETECTION ENGINE
// ============================================================================

export type SecurityLogLevel = 'INFO' | 'WARN' | 'ERROR' | 'CRITICAL';
export type SecurityCategory = 'AUTH' | 'API' | 'TRAFFIC' | 'IDOR' | 'SYSTEM';

export interface SecurityEvent {
  id: string;
  timestamp: string;
  level: SecurityLogLevel;
  category: SecurityCategory;
  event: string;
  message: string;
  metadata?: Record<string, any>;
  userAgent?: string;
}

const STORAGE_KEY = 'ees_security_audit_logs_v1';
const MAX_LOGS_LIMIT = 500;

// Rate of traffic monitoring (Anomaly Detection)
const TRAFFIC_WINDOW_MS = 5000; // 5 seconds
const TRAFFIC_BURST_THRESHOLD = 25; // >25 requests in 5s triggers unusual traffic alert

let trafficTimestamps: number[] = [];
type LogListener = () => void;
const listeners: Set<LogListener> = new Set();

export const securityLogger = {
  subscribe(listener: LogListener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  notify() {
    listeners.forEach((l) => l());
  },

  getLogs(): SecurityEvent[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      return JSON.parse(raw);
    } catch {
      return [];
    }
  },

  saveLogs(logs: SecurityEvent[]) {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(logs.slice(0, MAX_LOGS_LIMIT)));
      this.notify();
    } catch {
      // Ignore storage write errors
    }
  },

  log(
    level: SecurityLogLevel,
    category: SecurityCategory,
    event: string,
    message: string,
    metadata?: Record<string, any>
  ): SecurityEvent {
    const newEvent: SecurityEvent = {
      id: 'sec-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
      timestamp: new Date().toISOString(),
      level,
      category,
      event,
      message,
      metadata: metadata ? sanitizeMetadata(metadata) : undefined,
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
    };

    const logs = this.getLogs();
    logs.unshift(newEvent);
    this.saveLogs(logs);

    // Console output in dev with distinct styling
    const color =
      level === 'CRITICAL'
        ? 'color: red; font-weight: bold'
        : level === 'ERROR'
        ? 'color: #ff6b6b'
        : level === 'WARN'
        ? 'color: #fcc419'
        : 'color: #51cf66';
    
    if (level === 'CRITICAL' || level === 'ERROR') {
      console.warn(`%c[Security ${level}] [${category}] ${event}: ${message}`, color, metadata || '');
    }

    return newEvent;
  },

  // Specialized Helper Loggers
  logAuthSuccess(emailOrUser: string, metadata?: Record<string, any>) {
    return this.log('INFO', 'AUTH', 'AUTH_LOGIN_SUCCESS', `Successful administrator login for: ${emailOrUser}`, {
      user: emailOrUser,
      ...metadata,
    });
  },

  logAuthFailure(emailOrUser: string, reason: string, attempts: number) {
    const level: SecurityLogLevel = attempts >= 3 ? 'WARN' : 'INFO';
    return this.log(level, 'AUTH', 'AUTH_LOGIN_FAILED', `Failed login attempt for ${emailOrUser}: ${reason} (Attempt #${attempts})`, {
      user: emailOrUser,
      reason,
      attempts,
    });
  },

  logLockout(emailOrUser: string, lockoutSeconds: number) {
    return this.log('CRITICAL', 'AUTH', 'AUTH_LOCKOUT_TRIGGERED', `Security lockout enforced for ${emailOrUser} for ${lockoutSeconds}s due to consecutive failures.`, {
      user: emailOrUser,
      lockoutSeconds,
    });
  },

  logApiError(endpointOrTable: string, errorMsg: string, details?: any) {
    return this.log('ERROR', 'API', 'API_ERROR', `Database/API error on ${endpointOrTable}: ${errorMsg}`, {
      table: endpointOrTable,
      details,
    });
  },

  logIdorAttempt(resource: string, targetId: string, currentSessionId?: string) {
    return this.log('CRITICAL', 'IDOR', 'IDOR_VIOLATION_BLOCKED', `Unauthorized access attempt on ${resource} (Target ID: ${targetId}, Caller: ${currentSessionId || 'anonymous'})`, {
      resource,
      targetId,
      callerId: currentSessionId,
    });
  },

  /**
   * Records an API / database traffic ping and detects suspicious burst activity.
   */
  recordTrafficPing(sourceTag: string) {
    const now = Date.now();
    trafficTimestamps.push(now);
    // Keep timestamps within current window
    trafficTimestamps = trafficTimestamps.filter((t) => now - t <= TRAFFIC_WINDOW_MS);

    if (trafficTimestamps.length >= TRAFFIC_BURST_THRESHOLD) {
      // Trigger anomaly log once per burst
      if (trafficTimestamps.length === TRAFFIC_BURST_THRESHOLD) {
        this.log(
          'WARN',
          'TRAFFIC',
          'UNUSUAL_TRAFFIC_BURST',
          `Unusual burst traffic detected: ${trafficTimestamps.length} requests in 5s from source '${sourceTag}'`,
          { burstCount: trafficTimestamps.length, windowMs: TRAFFIC_WINDOW_MS, source: sourceTag }
        );
      }
    }
  },

  clearLogs() {
    if (typeof window === 'undefined') return;
    localStorage.removeItem(STORAGE_KEY);
    this.notify();
  },

  exportLogsAsJson(): string {
    const logs = this.getLogs();
    return JSON.stringify(logs, null, 2);
  },

  exportLogsAsCsv(): string {
    const logs = this.getLogs();
    const headers = ['ID', 'Timestamp', 'Level', 'Category', 'Event', 'Message', 'Metadata'];
    const rows = logs.map((l) => [
      l.id,
      l.timestamp,
      l.level,
      l.category,
      l.event,
      `"${(l.message || '').replace(/"/g, '""')}"`,
      `"${JSON.stringify(l.metadata || {}).replace(/"/g, '""')}"`,
    ]);
    return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  },
};

function sanitizeMetadata(data: Record<string, any>): Record<string, any> {
  const sanitized: Record<string, any> = {};
  for (const key of Object.keys(data)) {
    const lowerKey = key.toLowerCase();
    if (lowerKey.includes('password') || lowerKey.includes('secret') || lowerKey.includes('token') || lowerKey.includes('apikey')) {
      sanitized[key] = '[REDACTED_SECRET]';
    } else {
      sanitized[key] = data[key];
    }
  }
  return sanitized;
}
