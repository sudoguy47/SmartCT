import React, { useState, useEffect, useMemo } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Activity,
  Download,
  Trash2,
  Filter,
  Search,
  RefreshCw,
  Lock,
  Server,
  Globe,
  Terminal,
  Radio,
  Clock,
  CheckCircle2,
  FileCode,
  FileSpreadsheet,
} from 'lucide-react';
import { securityLogger, SecurityEvent, SecurityLogLevel, SecurityCategory } from '../../services/securityLogger';
import { abuseProtectionService } from '../../services/abuseProtectionService';

export const SecurityAuditLogs: React.FC = () => {
  const [logs, setLogs] = useState<SecurityEvent[]>(() => securityLogger.getLogs());
  const [selectedLevel, setSelectedLevel] = useState<string>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isCopied, setIsCopied] = useState(false);

  const rateLimitPolicies = useMemo(() => {
    return Object.entries(abuseProtectionService.getAllPolicies());
  }, []);

  useEffect(() => {
    const update = () => {
      setLogs(securityLogger.getLogs());
    };
    const unsubscribe = securityLogger.subscribe(update);
    return () => unsubscribe();
  }, []);

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (selectedLevel !== 'ALL' && log.level !== selectedLevel) return false;
      if (selectedCategory !== 'ALL' && log.category !== selectedCategory) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesEvent = (log.event || '').toLowerCase().includes(q);
        const matchesMsg = (log.message || '').toLowerCase().includes(q);
        const matchesCat = (log.category || '').toLowerCase().includes(q);
        const matchesMeta = JSON.stringify(log.metadata || {}).toLowerCase().includes(q);
        if (!matchesEvent && !matchesMsg && !matchesCat && !matchesMeta) return false;
      }
      return true;
    });
  }, [logs, selectedLevel, selectedCategory, searchQuery]);

  const stats = useMemo(() => {
    return {
      total: logs.length,
      critical: logs.filter((l) => l.level === 'CRITICAL').length,
      error: logs.filter((l) => l.level === 'ERROR').length,
      warn: logs.filter((l) => l.level === 'WARN').length,
      info: logs.filter((l) => l.level === 'INFO').length,
      auth: logs.filter((l) => l.category === 'AUTH').length,
      traffic: logs.filter((l) => l.category === 'TRAFFIC').length,
      api: logs.filter((l) => l.category === 'API').length,
    };
  }, [logs]);

  const handleExportJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(securityLogger.exportLogsAsJson());
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `smartct_security_audit_${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleExportCsv = () => {
    const dataStr = 'data:text/csv;charset=utf-8,' + encodeURIComponent(securityLogger.exportLogsAsCsv());
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `smartct_security_audit_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleClearLogs = () => {
    if (window.confirm('Are you sure you want to purge all stored security telemetry logs? This cannot be undone.')) {
      securityLogger.clearLogs();
    }
  };

  const getLevelBadgeClass = (level: SecurityLogLevel) => {
    switch (level) {
      case 'CRITICAL':
        return 'bg-rose-500/20 text-rose-300 border-rose-500/40 animate-pulse';
      case 'ERROR':
        return 'bg-red-500/15 text-red-300 border-red-500/30';
      case 'WARN':
        return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
      case 'INFO':
      default:
        return 'bg-blue-500/15 text-blue-300 border-blue-500/30';
    }
  };

  const getCategoryBadgeClass = (cat: SecurityCategory) => {
    switch (cat) {
      case 'AUTH':
        return 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30';
      case 'API':
        return 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30';
      case 'TRAFFIC':
        return 'bg-orange-500/15 text-orange-300 border-orange-500/30';
      case 'IDOR':
        return 'bg-purple-500/15 text-purple-300 border-purple-500/30';
      case 'SYSTEM':
      default:
        return 'bg-zinc-500/15 text-zinc-300 border-zinc-500/30';
    }
  };

  return (
    <div className="space-y-6">
      {/* ─── Top Metrics Bar ─── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-zinc-900/60 backdrop-blur-xl border border-zinc-800/80 p-4 rounded-2xl">
          <div className="flex items-center justify-between text-zinc-400 text-xs font-medium">
            <span>Total Events</span>
            <Activity className="w-4 h-4 text-blue-400" />
          </div>
          <p className="text-2xl font-black text-zinc-100 mt-2 font-mono">{stats.total}</p>
          <span className="text-[10px] text-zinc-500">Telemetry window buffer</span>
        </div>

        <div className="bg-zinc-900/60 backdrop-blur-xl border border-zinc-800/80 p-4 rounded-2xl">
          <div className="flex items-center justify-between text-zinc-400 text-xs font-medium">
            <span>Critical / Lockouts</span>
            <ShieldAlert className="w-4 h-4 text-rose-400" />
          </div>
          <p className="text-2xl font-black text-rose-400 mt-2 font-mono">{stats.critical}</p>
          <span className="text-[10px] text-rose-500/80">Security blockades</span>
        </div>

        <div className="bg-zinc-900/60 backdrop-blur-xl border border-zinc-800/80 p-4 rounded-2xl">
          <div className="flex items-center justify-between text-zinc-400 text-xs font-medium">
            <span>Auth & Logins</span>
            <Lock className="w-4 h-4 text-indigo-400" />
          </div>
          <p className="text-2xl font-black text-indigo-300 mt-2 font-mono">{stats.auth}</p>
          <span className="text-[10px] text-indigo-400/80">Auth audits tracked</span>
        </div>

        <div className="bg-zinc-900/60 backdrop-blur-xl border border-zinc-800/80 p-4 rounded-2xl">
          <div className="flex items-center justify-between text-zinc-400 text-xs font-medium">
            <span>Traffic Anomaly Bursts</span>
            <Radio className="w-4 h-4 text-orange-400" />
          </div>
          <p className="text-2xl font-black text-orange-400 mt-2 font-mono">{stats.traffic}</p>
          <span className="text-[10px] text-orange-400/80">Rate surge detections</span>
        </div>
      </div>

      {/* ─── Security Configuration & Deployment Guard Card ─── */}
      <div className="bg-gradient-to-r from-blue-950/40 via-zinc-900/80 to-purple-950/40 p-5 rounded-3xl border border-blue-900/30 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-500/30 text-blue-400 flex items-center justify-center">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                Production Deployment & Perimeter Hardening
                <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px] px-2 py-0.5 rounded-full font-mono">
                  HTTPS ENFORCED
                </span>
              </h3>
              <p className="text-xs text-zinc-400">
                HSTS 2-Year Preload, Content-Security-Policy with frame-ancestors 'none', and restricted direct database access.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <div className="bg-zinc-900/80 p-3 rounded-xl border border-zinc-800 text-xs space-y-1">
            <span className="text-zinc-400 font-medium flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-emerald-400" /> Transport Layer
            </span>
            <p className="text-[11px] text-zinc-200 font-mono">HSTS max-age=63072000</p>
            <p className="text-[10px] text-zinc-500">upgrade-insecure-requests active</p>
          </div>

          <div className="bg-zinc-900/80 p-3 rounded-xl border border-zinc-800 text-xs space-y-1">
            <span className="text-zinc-400 font-medium flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-indigo-400" /> Database Exposure
            </span>
            <p className="text-[11px] text-zinc-200 font-mono">Row Level Security (RLS)</p>
            <p className="text-[10px] text-zinc-500">Port 5432 Direct Access Blocked</p>
          </div>

          <div className="bg-zinc-900/80 p-3 rounded-xl border border-zinc-800 text-xs space-y-1">
            <span className="text-zinc-400 font-medium flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-cyan-400" /> Anomaly Detector
            </span>
            <p className="text-[11px] text-zinc-200 font-mono">Burst Detection Active</p>
            <p className="text-[10px] text-zinc-500">&gt;25 req/5s triggers alert</p>
          </div>
        </div>
      </div>

      {/* ─── Active Rate Limit & Anti-Bot Defense Policies ─── */}
      <div className="bg-zinc-900/60 backdrop-blur-xl border border-zinc-800/80 p-5 rounded-3xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <h4 className="text-xs font-bold text-zinc-200 uppercase tracking-wider">
              Active Abuse Protection &amp; Token Bucket Quotas
            </h4>
          </div>
          <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded-full font-mono">
            Honeypots &amp; Speed Traps Enabled
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {rateLimitPolicies.map(([bucketKey, policy]) => (
            <div
              key={bucketKey}
              className="bg-zinc-950/70 border border-zinc-800/80 p-3.5 rounded-2xl space-y-1.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-200">{policy.label}</span>
                <span className="text-[10px] font-mono font-bold text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded-md border border-blue-500/20">
                  {policy.maxRequests} req / {policy.windowMs / 1000}s
                </span>
              </div>
              <div className="flex items-center justify-between text-[10px] text-zinc-500 font-mono">
                <span>Cooldown Penalty:</span>
                <span className="text-zinc-400 font-bold">{policy.lockoutDurationMs / 1000} seconds</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ─── Controls & Filter Toolbar ─── */}
      <div className="bg-zinc-900/70 backdrop-blur-xl border border-zinc-800/80 p-4 rounded-2xl flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search events, messages, IP or metadata..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-zinc-950/60 border border-zinc-800 rounded-xl pl-9 pr-4 py-2 text-xs text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Level Filter */}
          <select
            value={selectedLevel}
            onChange={(e) => setSelectedLevel(e.target.value)}
            className="bg-zinc-950/60 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">All Severities</option>
            <option value="CRITICAL">Critical Only</option>
            <option value="ERROR">Error Only</option>
            <option value="WARN">Warnings Only</option>
            <option value="INFO">Info Only</option>
          </select>

          {/* Category Filter */}
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="bg-zinc-950/60 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">All Categories</option>
            <option value="AUTH">Authentication</option>
            <option value="TRAFFIC">Traffic Anomaly</option>
            <option value="API">Database & API</option>
            <option value="IDOR">IDOR Prevention</option>
          </select>

          {/* Export CSV */}
          <button
            onClick={handleExportCsv}
            title="Export CSV"
            className="flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer border border-zinc-700/50"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">CSV</span>
          </button>

          {/* Export JSON */}
          <button
            onClick={handleExportJson}
            title="Export JSON"
            className="flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer border border-zinc-700/50"
          >
            <FileCode className="w-3.5 h-3.5 text-blue-400" />
            <span className="hidden sm:inline">JSON</span>
          </button>

          {/* Clear Logs */}
          <button
            onClick={handleClearLogs}
            title="Purge logs"
            className="flex items-center gap-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer border border-rose-500/20"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Clear</span>
          </button>
        </div>
      </div>

      {/* ─── Events Log Stream ─── */}
      <div className="bg-zinc-900/60 backdrop-blur-xl border border-zinc-800/80 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-zinc-800/80 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-zinc-400" />
            <span className="text-xs font-bold text-zinc-200 uppercase tracking-wider">
              Security Audit Stream ({filteredLogs.length} events)
            </span>
          </div>
          <span className="text-[10px] text-zinc-500 font-mono">Realtime buffer</span>
        </div>

        <div className="divide-y divide-zinc-800/60 max-h-[520px] overflow-y-auto font-mono text-xs">
          {filteredLogs.length === 0 ? (
            <div className="p-12 text-center text-zinc-500 space-y-2">
              <ShieldCheck className="w-8 h-8 mx-auto text-zinc-600" />
              <p className="text-xs">No security events match the active filters.</p>
            </div>
          ) : (
            filteredLogs.map((log) => (
              <div
                key={log.id}
                className="p-3 sm:p-4 hover:bg-zinc-800/30 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full border font-bold uppercase ${getLevelBadgeClass(
                        log.level
                      )}`}
                    >
                      {log.level}
                    </span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold ${getCategoryBadgeClass(
                        log.category
                      )}`}
                    >
                      {log.category}
                    </span>
                    <span className="text-zinc-200 font-bold text-xs">{log.event}</span>
                    <span className="text-[10px] text-zinc-500">
                      {new Date(log.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                  </div>

                  <p className="text-xs text-zinc-300 break-words font-sans">{log.message}</p>

                  {log.metadata && Object.keys(log.metadata).length > 0 && (
                    <div className="bg-zinc-950/70 p-2 rounded-lg border border-zinc-800/80 text-[11px] text-zinc-400 overflow-x-auto">
                      <code>{JSON.stringify(log.metadata)}</code>
                    </div>
                  )}
                </div>

                <div className="text-[10px] text-zinc-500 sm:text-right shrink-0">
                  <span className="block font-mono">{new Date(log.timestamp).toISOString().slice(0, 10)}</span>
                  <span className="block font-mono text-[9px] text-zinc-600 truncate max-w-[140px]">{log.id}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
