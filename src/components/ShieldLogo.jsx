import React from 'react';

export default function ShieldLogo({ className = 'w-10 h-10' }) {
  return (
    <div className={`relative inline-flex items-center justify-center ${className}`}>
      <div className="absolute inset-0 rounded-xl bg-gradient-to-tr from-emerald-500/35 to-cyan-500/35 blur-md animate-pulse" />
      <svg
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative w-full h-full drop-shadow-[0_0_12px_rgba(16,185,129,0.5)]"
      >
        <defs>
          <linearGradient id="shieldGrad" x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
            <stop stopColor="#10B981" />
            <stop offset="0.55" stopColor="#06B6D4" />
            <stop offset="1" stopColor="#3B82F6" />
          </linearGradient>
          <linearGradient id="shieldFill" x1="24" y1="6" x2="24" y2="42" gradientUnits="userSpaceOnUse">
            <stop stopColor="#064E3B" stopOpacity="0.65" />
            <stop offset="1" stopColor="#0F172A" stopOpacity="0.92" />
          </linearGradient>
        </defs>
        <path
          d="M24 4L8 10.5V22.5C8 33.1 14.8 41.6 24 44.5C33.2 41.6 40 33.1 40 22.5V10.5L24 4Z"
          fill="url(#shieldFill)"
          stroke="url(#shieldGrad)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M18.5 24.5L22.2 28.2L30 19.5"
          stroke="#34D399"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="24" cy="13" r="1.7" fill="#38BDF8" />
      </svg>
    </div>
  );
}
