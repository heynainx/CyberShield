import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Languages,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  checkPasswordPwnedHIBP,
  evaluatePasswordLocally,
  safePostJson,
} from '../../utils/securityHelpers';

export default function PasswordChecker({ apiKeyConfigured = true }) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [hibpCount, setHibpCount] = useState(null); // null = unchecked/loading, number = breach count
  const [hibpLoading, setHibpLoading] = useState(false);
  const [hibpError, setHibpError] = useState('');
  const [aiAdvice, setAiAdvice] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [romanUrdu, setRomanUrdu] = useState(false);

  const baseMetrics = evaluatePasswordLocally(password);
  const isCompromised = baseMetrics.isCommonLeaked || (typeof hibpCount === 'number' && hibpCount > 0);
  const metrics = {
    ...baseMetrics,
    hibpCount: typeof hibpCount === 'number' ? hibpCount : 0,
    score: isCompromised && password ? Math.min(baseMetrics.score, 10) : baseMetrics.score,
    strengthLabel: isCompromised && password ? 'Weak' : baseMetrics.strengthLabel,
  };

  // Debounced live HIBP k-anonymity check + Gemini AI suggestions while typing
  useEffect(() => {
    if (!password) {
      setHibpCount(null);
      setHibpLoading(false);
      setHibpError('');
      setAiAdvice(null);
      setAiError('');
      setAiLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setHibpLoading(true);
      setHibpError('');
      let liveCount = 0;

      try {
        liveCount = await checkPasswordPwnedHIBP(password, controller.signal);
        if (!controller.signal.aborted) {
          setHibpCount(liveCount);
        }
      } catch (err) {
        if (err.name === 'AbortError') return;
        setHibpCount(null);
        setHibpError('HIBP lookup temporarily unavailable.');
      } finally {
        if (!controller.signal.aborted) {
          setHibpLoading(false);
        }
      }

      if (!apiKeyConfigured) {
        setAiAdvice(null);
        setAiLoading(false);
        setAiError('Add your GEMINI_API_KEY in .env and restart the server to get live AI password suggestions.');
        return;
      }

      setAiLoading(true);
      setAiError('');
      try {
        const nextCompromised = baseMetrics.isCommonLeaked || liveCount > 0;
        const payload = {
          ...baseMetrics,
          hibpCount: liveCount,
          score: nextCompromised ? Math.min(baseMetrics.score, 10) : baseMetrics.score,
          strengthLabel: nextCompromised ? 'Weak' : baseMetrics.strengthLabel,
        };
        const data = await safePostJson('/api/analyze-password', payload, controller.signal);
        setAiAdvice(data);
        setAiError('');
      } catch (err) {
        if (err.name === 'AbortError') return;
        setAiAdvice(null);
        setAiError(err.message || 'AI suggestions temporarily unavailable.');
      } finally {
        if (!controller.signal.aborted) {
          setAiLoading(false);
        }
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [password, apiKeyConfigured]);

  const strengthStyles = {
    Empty: { bar: 'w-0 bg-slate-700', text: 'text-slate-400', badge: 'bg-slate-800 text-slate-400' },
    Weak: { bar: 'w-1/4 bg-rose-500', text: 'text-rose-400', badge: 'bg-rose-500/15 text-rose-300 border-rose-500/40' },
    Medium: { bar: 'w-2/4 bg-amber-500', text: 'text-amber-400', badge: 'bg-amber-500/15 text-amber-300 border-amber-500/40' },
    Strong: { bar: 'w-3/4 bg-cyan-400', text: 'text-cyan-300', badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40' },
    'Very Strong': { bar: 'w-full bg-emerald-400', text: 'text-emerald-400', badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' },
  };

  const style = strengthStyles[metrics.strengthLabel] || strengthStyles.Empty;

  const checks = [
    { label: 'At least 8 characters', ok: metrics.length >= 8 },
    { label: '12+ characters (recommended)', ok: metrics.length >= 12 },
    { label: 'Uppercase letter (A-Z)', ok: metrics.hasUpper },
    { label: 'Lowercase letter (a-z)', ok: metrics.hasLower },
    { label: 'Number (0-9)', ok: metrics.hasNumber },
    { label: 'Symbol (!@#$%^&*)', ok: metrics.hasSymbol },
    { label: 'Not in common leaked list', ok: password.length > 0 && !metrics.isCommonLeaked },
  ];

  return (
    <div className="space-y-5">
      <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-100 flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-emerald-400" />
            Real-Time Password Strength & Leak Checker
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Checks happen live as you type. Your actual password never leaves your browser—only structural metrics are sent to Gemini AI for tips.
          </p>
        </div>

        {/* Live Password Input */}
        <div className="relative">
          <input
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Start typing a password to test in real time..."
            autoComplete="off"
            className="w-full pl-4 pr-12 py-3.5 rounded-xl bg-slate-950/80 border border-slate-700/80 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 outline-none text-sm sm:text-base font-mono text-slate-100 placeholder:text-slate-500 transition-all"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
          </button>
        </div>

        {/* Live Strength Meter */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wider font-semibold text-slate-400">
              Live Strength Meter
            </span>
            <span
              className={`text-xs font-bold px-3 py-1 rounded-full border ${style.badge}`}
            >
              {metrics.strengthLabel === 'Empty' ? 'Waiting for input' : `${metrics.strengthLabel} (${metrics.score}/100)`}
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-800/90 overflow-hidden">
            <div className={`h-full rounded-full transition-all duration-300 ${style.bar}`} />
          </div>
        </div>

        {/* Have I Been Pwned Live Breach Status */}
        {password && (
          <div
            className={`p-3.5 rounded-xl border text-xs sm:text-sm flex items-center justify-between gap-3 animate-fade-up ${
              hibpLoading
                ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-200'
                : hibpCount > 0 || metrics.isCommonLeaked
                ? 'bg-rose-500/15 border-rose-500/45 text-rose-200'
                : hibpError
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                : 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {hibpCount > 0 || metrics.isCommonLeaked ? (
                <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              )}
              <span>
                {hibpLoading ? (
                  'Checking Have I Been Pwned database (SHA-1 k-anonymity)...'
                ) : hibpCount > 0 ? (
                  <>
                    <strong>Have I Been Pwned Alert:</strong> This password appeared{' '}
                    <strong className="font-mono text-rose-300">
                      {hibpCount.toLocaleString()}
                    </strong>{' '}
                    times in real data breaches! Never use it.
                  </>
                ) : metrics.isCommonLeaked ? (
                  <>
                    <strong>Danger:</strong> This password is in the top common leaked passwords list. Hackers crack it in under 1 second!
                  </>
                ) : hibpError ? (
                  hibpError
                ) : (
                  <>
                    <strong>Have I Been Pwned:</strong> 0 matches found in real-world leaked password databases.
                  </>
                )}
              </span>
            </div>
            <span className="text-[11px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-950/60 border border-white/10 shrink-0">
              HIBP API
            </span>
          </div>
        )}

        {/* Local Checklist */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          {checks.map((item) => (
            <div
              key={item.label}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs sm:text-sm transition-colors ${
                item.ok
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                  : 'bg-slate-900/60 border-slate-800 text-slate-400'
              }`}
            >
              {item.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 text-slate-500 shrink-0" />
              )}
              <span>{item.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Gemini AI Suggestions */}
      {password && (
        <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-4 animate-fade-up">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-cyan-400" />
              <h3 className="text-sm font-bold text-slate-100">
                Gemini AI Security Suggestions
              </h3>
              {aiLoading && (
                <span className="text-xs font-mono text-cyan-400 animate-pulse">
                  Analyzing...
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => setRomanUrdu((prev) => !prev)}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                romanUrdu
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                  : 'bg-slate-900/70 border-slate-700 text-slate-300 hover:border-cyan-400/50'
              }`}
            >
              <Languages className="w-3.5 h-3.5" />
              {romanUrdu ? 'Roman Urdu: ON' : 'Read in Roman Urdu'}
            </button>
          </div>

          {aiError && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs sm:text-sm">
              {aiError}
            </div>
          )}

          {aiAdvice && !aiLoading && (
            <div className="space-y-4">
              {aiAdvice.breachStatus && (
                <div
                  className={`p-3.5 rounded-xl border space-y-1.5 ${
                    aiAdvice.breachStatus === 'No Common Breach Match'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-100'
                      : 'bg-rose-500/10 border-rose-500/35 text-rose-100'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs uppercase tracking-wider font-bold">
                      Breach & Leak Check: {aiAdvice.breachStatus}
                    </span>
                    <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-slate-950/60 border border-white/10">
                      Breach Risk: {aiAdvice.breachRiskPercentage ?? 0}%
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm opacity-90">
                    {romanUrdu ? aiAdvice.breachDetailsRomanUrdu : aiAdvice.breachDetails}
                  </p>
                </div>
              )}

              <p className="text-sm text-slate-200 leading-relaxed">
                {romanUrdu ? aiAdvice.explanationRomanUrdu : aiAdvice.explanation}
              </p>

              <div className="space-y-2">
                <h4 className="text-xs uppercase tracking-wider font-semibold text-cyan-400">
                  {romanUrdu ? 'Behtar Banane Ke Mashwaray' : 'How to Make It Stronger'}
                </h4>
                <ul className="space-y-1.5">
                  {(romanUrdu ? aiAdvice.suggestionsRomanUrdu : aiAdvice.suggestions)?.map(
                    (tip, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-sm text-slate-200">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{tip}</span>
                      </li>
                    )
                  )}
                </ul>
              </div>

              {(metrics.strengthLabel === 'Weak' || metrics.isCommonLeaked) && (
                <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 space-y-2">
                  <h4 className="text-xs uppercase tracking-wider font-semibold text-rose-300">
                    {romanUrdu ? 'Abhi Kya Karein (What You Should Do Now)' : 'What You Should Do Now'}
                  </h4>
                  <ul className="space-y-1.5">
                    {(romanUrdu ? aiAdvice.whatToDoNowRomanUrdu : aiAdvice.whatToDoNow)?.map(
                      (step, idx) => (
                        <li key={idx} className="flex items-start gap-2 text-sm text-rose-100">
                          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                          <span>{step}</span>
                        </li>
                      )
                    )}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
