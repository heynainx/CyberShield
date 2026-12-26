import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Mail, ScanLine, X } from 'lucide-react';
import { safePostJson, validateEmailFormat } from '../../utils/securityHelpers';
import ScanningSteps from '../ScanningSteps';
import ResultCard from '../ResultCard';

export default function EmailChecker({ onScanComplete, restoredScan }) {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [scannedEmail, setScannedEmail] = useState('');

  const formatCheck = email.trim() ? validateEmailFormat(email) : null;

  useEffect(() => {
    if (restoredScan?.type === 'email') {
      setEmail(restoredScan.target);
      setScannedEmail(restoredScan.target);
      setResult(restoredScan.result);
      setError('');
    }
  }, [restoredScan]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = email.trim();
    const check = validateEmailFormat(trimmed);

    if (!check.isValid) {
      setError('Please enter a valid email address (e.g. name@gmail.com).');
      return;
    }

    setError('');
    setResult(null);
    setLoading(true);
    setScannedEmail(trimmed);

    try {
      const data = await safePostJson('/api/analyze-email', { email: trimmed });

      setResult(data);
      onScanComplete?.({
        type: 'email',
        target: trimmed,
        fullTarget: trimmed,
        verdict: data.verdict,
        riskPercentage: data.riskPercentage,
        result: data,
      });
    } catch (err) {
      setError(err.message || 'Something went wrong while analyzing email.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-100 flex items-center gap-2">
            <Mail className="w-5 h-5 text-cyan-400" />
            Email Breach & Exposure Risk Checker
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Validate email format locally and analyze breach exposure, domain risk, and account protection steps with Gemini AI.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter email address (e.g. yourname@gmail.com)"
              className="w-full pl-10 pr-10 py-3 rounded-xl bg-slate-950/80 border border-slate-700/80 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/20 outline-none text-sm font-mono text-slate-100 placeholder:text-slate-500 transition-all"
            />
            {email && (
              <button
                type="button"
                onClick={() => {
                  setEmail('');
                  setResult(null);
                  setError('');
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                aria-label="Clear email"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 disabled:opacity-50 text-slate-950 font-bold text-sm shadow-lg shadow-cyan-500/20 transition-all cursor-pointer shrink-0 flex items-center justify-center gap-2"
          >
            <ScanLine className="w-4 h-4" />
            {loading ? 'Checking...' : 'Check Email'}
          </button>
        </form>

        {formatCheck && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              Local Format Check:
            </span>
            {formatCheck.isValid ? (
              <span className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Valid Format ({formatCheck.domain})
              </span>
            ) : (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30">
                Invalid Email Format
              </span>
            )}
            {formatCheck.isDisposable && (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                Disposable Email Provider
              </span>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/35 text-rose-200 text-sm flex items-start gap-2.5 animate-fade-up">
          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {result?.warning && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/35 text-amber-200 text-sm flex items-start gap-2.5 animate-fade-up">
          <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <span>{result.warning}</span>
        </div>
      )}

      <ScanningSteps active={loading} />
      <ResultCard result={result} subtitle={scannedEmail} />
    </div>
  );
}
