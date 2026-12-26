import React, { useEffect, useState } from 'react';

export default function RiskMeter({ percentage = 0, label = 'Risk Score' }) {
  const target = Math.max(0, Math.min(100, Number(percentage) || 0));
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    let rafId;
    const duration = 700;
    const start = performance.now();

    const animate = (now) => {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.round(eased * target));
      if (progress < 1) {
        rafId = requestAnimationFrame(animate);
      }
    };

    rafId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafId);
  }, [target]);

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (displayValue / 100) * circumference;

  const getColor = (val) => {
    if (val <= 25) {
      return {
        stroke: '#10b981',
        glow: 'rgba(16, 185, 129, 0.45)',
        text: 'text-emerald-400',
      };
    }
    if (val <= 64) {
      return {
        stroke: '#f59e0b',
        glow: 'rgba(245, 158, 11, 0.45)',
        text: 'text-amber-400',
      };
    }
    return {
      stroke: '#f43f5e',
      glow: 'rgba(244, 63, 94, 0.5)',
      text: 'text-rose-400',
    };
  };

  const theme = getColor(target);

  return (
    <div className="flex flex-col items-center justify-center shrink-0">
      <div className="relative w-32 h-32 flex items-center justify-center">
        <svg className="w-32 h-32 -rotate-90" viewBox="0 0 128 128">
          <circle
            cx="64"
            cy="64"
            r={radius}
            fill="none"
            stroke="rgba(148, 163, 184, 0.14)"
            strokeWidth="10"
          />
          <circle
            cx="64"
            cy="64"
            r={radius}
            fill="none"
            stroke={theme.stroke}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            style={{
              transition: 'stroke-dashoffset 0.15s ease-out',
              filter: `drop-shadow(0 0 8px ${theme.glow})`,
            }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className={`text-3xl font-bold font-display tabular-nums ${theme.text}`}>
            {displayValue}%
          </span>
          <span className="text-[11px] uppercase tracking-wider text-slate-400 font-medium">
            {label}
          </span>
        </div>
      </div>
    </div>
  );
}
