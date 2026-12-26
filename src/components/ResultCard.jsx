import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Languages,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import RiskMeter from './RiskMeter';

export default function ResultCard({ result, subtitle }) {
  const [romanUrdu, setRomanUrdu] = useState(false);

  if (!result) return null;

  const verdict = result.verdict || 'Suspicious';
  const isSafe = verdict === 'Safe';
  const isPhishing = verdict === 'Phishing' || verdict === 'High Risk';

  const badgeStyle = isSafe
    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
    : isPhishing
    ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
    : 'bg-amber-500/15 text-amber-300 border-amber-500/40';

  const VerdictIcon = isSafe ? ShieldCheck : isPhishing ? ShieldAlert : AlertTriangle;

  const explanation =
    romanUrdu && result.explanationRomanUrdu ? result.explanationRomanUrdu : result.explanation;
  const actions =
    romanUrdu && result.whatToDoNowRomanUrdu?.length
      ? result.whatToDoNowRomanUrdu
      : result.whatToDoNow || [];

  return (
    <div className="glass-card rounded-2xl p-5 sm:p-6 animate-fade-up space-y-5">
      {/* Top Row: Risk Meter + Verdict + Roman Urdu Toggle */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-5 pb-5 border-b border-slate-800/80">
        <div className="flex flex-col sm:flex-row items-center gap-5 text-center sm:text-left">
          <RiskMeter percentage={result.riskPercentage} />
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-semibold border ${badgeStyle}`}
              >
                <VerdictIcon className="w-4 h-4" />
                {verdict}
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-cyan-300/90 bg-cyan-500/10 border border-cyan-500/25 px-2.5 py-1 rounded-full">
                <Sparkles className="w-3.5 h-3.5" />
                Gemini AI Verified
              </span>
            </div>
            {subtitle && (
              <p className="text-xs sm:text-sm font-mono text-slate-400 break-all max-w-md">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        {/* Roman Urdu Toggle */}
        <button
          type="button"
          onClick={() => setRomanUrdu((prev) => !prev)}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer shrink-0 ${
            romanUrdu
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 glow-emerald'
              : 'bg-slate-900/70 border-slate-700 text-slate-300 hover:border-cyan-400/50 hover:text-cyan-200'
          }`}
        >
          <Languages className="w-4 h-4" />
          {romanUrdu ? 'Roman Urdu: ON' : 'Read in Roman Urdu'}
        </button>
      </div>

      {/* Correct Original Website (if impersonated) */}
      {result.correctOriginalWebsite && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
          <div className="flex items-center gap-2 text-sm text-emerald-200">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              <strong>Official Website:</strong>{' '}
              <span className="font-mono text-emerald-300">{result.correctOriginalWebsite}</span>
            </span>
          </div>
          <a
            href={result.correctOriginalWebsite}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300 hover:text-emerald-200 underline underline-offset-4"
          >
            Visit Safe Site <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}

      {/* Breach & Leak Status (when provided, e.g. Email Checker) */}
      {result.breachStatus && (
        <div
          className={`p-4 rounded-xl border space-y-2.5 ${
            result.breachStatus === 'No Known Breach Indicators'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-100'
              : result.breachStatus === 'Potential Exposure'
              ? 'bg-amber-500/10 border-amber-500/30 text-amber-100'
              : 'bg-rose-500/10 border-rose-500/35 text-rose-100'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs uppercase tracking-wider font-bold">
              Breach & Leak Check: {result.breachStatus}
            </p>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-slate-950/60 border border-white/10">
              {result.hibpMode === 'account' ? 'HIBP Account API' : 'HIBP Breaches Catalog'}
            </span>
          </div>
          <p className="text-sm opacity-90">
            {romanUrdu && result.breachDetailsRomanUrdu
              ? result.breachDetailsRomanUrdu
              : result.breachDetails}
          </p>

          {result.hibpBreaches && result.hibpBreaches.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              {result.hibpBreaches.map((b, idx) => (
                <div
                  key={`${b.name}-${idx}`}
                  className="p-2.5 rounded-lg bg-slate-950/60 border border-white/10 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-100">{b.name}</span>
                    {b.breachDate && (
                      <span className="font-mono text-[11px] text-slate-400">{b.breachDate}</span>
                    )}
                  </div>
                  {typeof b.pwnCount === 'number' && (
                    <p className="text-[11px] text-rose-300 font-mono">
                      {b.pwnCount.toLocaleString()} accounts exposed
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Simple Explanation */}
      <div className="space-y-1.5">
        <h3 className="text-xs uppercase tracking-wider font-semibold text-cyan-400">
          {romanUrdu ? 'Aasaan Wazahat (Roman Urdu)' : 'Simple Explanation'}
        </h3>
        <p className="text-sm sm:text-base text-slate-200 leading-relaxed">{explanation}</p>
      </div>

      {/* Red Flags */}
      {result.redFlags && result.redFlags.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs uppercase tracking-wider font-semibold text-rose-400">
            Red Flags Detected ({result.redFlags.length})
          </h3>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {result.redFlags.map((flag, i) => (
              <li
                key={i}
                className="flex items-start gap-2 text-xs sm:text-sm text-rose-200/90 bg-rose-500/10 border border-rose-500/20 rounded-xl px-3 py-2"
              >
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{flag}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* What You Should Do Now */}
      {actions.length > 0 && (
        <div className="p-4 rounded-xl bg-cyan-500/10 border border-cyan-500/25 space-y-2.5">
          <h3 className="text-xs uppercase tracking-wider font-semibold text-cyan-300">
            {romanUrdu ? 'Abhi Kya Karein (What You Should Do Now)' : 'What You Should Do Now'}
          </h3>
          <ul className="space-y-1.5">
            {actions.map((step, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-slate-200">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{step}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
