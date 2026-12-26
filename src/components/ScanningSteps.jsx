import React, { useEffect, useState } from 'react';
import { CheckCircle2, Cpu, Globe, ShieldCheck, SpellCheck } from 'lucide-react';

const STEPS = [
  { label: 'Checking domain', icon: Globe },
  { label: 'Checking spelling', icon: SpellCheck },
  { label: 'Checking security', icon: ShieldCheck },
  { label: 'Asking AI', icon: Cpu },
];

export default function ScanningSteps({ active }) {
  const [currentStep, setCurrentStep] = useState(0);

  useEffect(() => {
    if (!active) {
      setCurrentStep(0);
      return;
    }
    setCurrentStep(0);
    const interval = setInterval(() => {
      setCurrentStep((prev) => (prev < STEPS.length - 1 ? prev + 1 : prev));
    }, 300);
    return () => clearInterval(interval);
  }, [active]);

  if (!active) return null;

  return (
    <div className="glass-card rounded-2xl p-5 sm:p-6 animate-fade-up border-cyan-500/25">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500" />
          </span>
          <span className="text-sm font-semibold text-emerald-300 tracking-wide">
            Deep Threat Scan in Progress...
          </span>
        </div>
        <span className="text-xs font-mono text-cyan-400">
          Step {currentStep + 1}/{STEPS.length}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {STEPS.map((step, idx) => {
          const Icon = step.icon;
          const isDone = idx < currentStep;
          const isCurrent = idx === currentStep;

          return (
            <div
              key={step.label}
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border transition-all duration-300 ${
                isDone
                  ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                  : isCurrent
                  ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-200 animate-scan-pulse'
                  : 'bg-slate-900/50 border-slate-800 text-slate-500'
              }`}
            >
              {isDone ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <Icon className={`w-4 h-4 shrink-0 ${isCurrent ? 'text-cyan-400 animate-pulse' : ''}`} />
              )}
              <span className="text-xs font-medium leading-tight">{step.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
