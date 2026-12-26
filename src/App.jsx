import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  KeyRound,
  Link2,
  Mail,
  MessageSquareWarning,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import ShieldLogo from './components/ShieldLogo';
import LinkQrScanner from './components/tabs/LinkQrScanner';
import SmsEmailChecker from './components/tabs/SmsEmailChecker';
import PasswordChecker from './components/tabs/PasswordChecker';
import EmailChecker from './components/tabs/EmailChecker';
import RecentHistory from './components/RecentHistory';

const TABS = [
  { id: 'link', label: 'Link & QR Scanner', icon: Link2 },
  { id: 'sms', label: 'SMS & Email Checker', icon: MessageSquareWarning },
  { id: 'password', label: 'Password Checker', icon: KeyRound },
  { id: 'email', label: 'Email Checker', icon: Mail },
];

export default function App() {
  const [activeTab, setActiveTab] = useState('link');
  const [apiKeyConfigured, setApiKeyConfigured] = useState(true);
  const [demoTrigger, setDemoTrigger] = useState(null);
  const [restoredScan, setRestoredScan] = useState(null);
  const [history, setHistory] = useState(() => {
    try {
      const saved = localStorage.getItem('cybershield_history');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => {
        if (typeof data.apiKeyConfigured === 'boolean') {
          setApiKeyConfigured(data.apiKeyConfigured);
        }
      })
      .catch(() => {
        // Keep silent if health check temporarily fails
      });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('cybershield_history', JSON.stringify(history));
    } catch {
      // Ignore storage quota errors
    }
  }, [history]);

  const handleScanComplete = (entry) => {
    const newItem = {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timeLabel: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setHistory((prev) => [newItem, ...prev].slice(0, 9));
  };

  const handleSelectHistory = (item) => {
    setActiveTab(item.type);
    setRestoredScan({ ...item, _ts: Date.now() });
  };

  const triggerFakeMeezan = () => {
    setActiveTab('link');
    setDemoTrigger({ url: 'http://meezan-bank-login.xyz/verify-otp', _ts: Date.now() });
  };

  const triggerFakeJazzCash = () => {
    setActiveTab('sms');
    setDemoTrigger({
      sms: 'URGENT: Your JazzCash account is blocked! You have a prize won of Rs. 50,000. Click immediately to verify now and enter your OTP at http://jazzcash-verify.top',
      _ts: Date.now(),
    });
  };

  const triggerSafeGoogle = () => {
    setActiveTab('link');
    setDemoTrigger({ url: 'https://www.google.com', _ts: Date.now() });
  };

  return (
    <div className="min-h-screen cyber-bg flex flex-col">
      {/* Header */}
      <header className="border-b border-slate-800/70 bg-slate-950/60 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <ShieldLogo className="w-10 h-10" />
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white flex items-center gap-2">
                CyberShield
                <span className="text-[11px] font-mono font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  AI Defense
                </span>
              </h1>
              <p className="text-xs text-slate-400">
                GDG Buildathon • Powered by Google Gemini
              </p>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-full glass-subtle">
            <span
              className={`w-2 h-2 rounded-full ${
                apiKeyConfigured ? 'bg-emerald-400 shadow-[0_0_8px_#10b981]' : 'bg-amber-400'
              }`}
            />
            <span className="text-slate-300">
              {apiKeyConfigured ? 'Gemini Engine Ready' : 'API Key Needed in .env'}
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Missing API Key Banner */}
        {!apiKeyConfigured && (
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/35 text-amber-200 text-xs sm:text-sm flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-amber-100">
                Gemini API Key Not Configured
              </p>
              <p className="text-amber-200/85 mt-0.5">
                Open the <code className="font-mono bg-slate-900/80 px-1.5 py-0.5 rounded">.env</code> file, paste your key after{' '}
                <code className="font-mono bg-slate-900/80 px-1.5 py-0.5 rounded">GEMINI_API_KEY=</code>, and restart the server to enable AI threat analysis.
              </p>
            </div>
          </div>
        )}

        {/* Quick Demo Buttons */}
        <div className="glass-subtle rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-300">
            <Zap className="w-4 h-4 text-emerald-400" />
            Live Demos:
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={triggerFakeMeezan}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border border-rose-500/30 transition-all cursor-pointer"
            >
              Try Fake Meezan Bank Link
            </button>
            <button
              type="button"
              onClick={triggerFakeJazzCash}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-500/30 transition-all cursor-pointer"
            >
              Try Fake JazzCash SMS
            </button>
            <button
              type="button"
              onClick={triggerSafeGoogle}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border border-emerald-500/30 transition-all cursor-pointer"
            >
              Try Safe Google Link
            </button>
          </div>
        </div>

        {/* 4 Navigation Tabs */}
        <nav
          aria-label="Security Tools"
          className="grid grid-cols-2 lg:grid-cols-4 gap-2.5"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center justify-center gap-2 px-3.5 py-3 rounded-xl text-xs sm:text-sm font-semibold border transition-all cursor-pointer ${
                  isActive
                    ? 'bg-gradient-to-r from-emerald-500/20 to-cyan-500/20 border-emerald-400/50 text-white glow-emerald'
                    : 'bg-slate-900/55 border-slate-800/90 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-emerald-400' : ''}`} />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Active Tab View */}
        <section>
          {activeTab === 'link' && (
            <LinkQrScanner
              onScanComplete={handleScanComplete}
              demoTrigger={demoTrigger}
              restoredScan={restoredScan}
            />
          )}
          {activeTab === 'sms' && (
            <SmsEmailChecker
              onScanComplete={handleScanComplete}
              demoTrigger={demoTrigger}
              restoredScan={restoredScan}
            />
          )}
          {activeTab === 'password' && <PasswordChecker apiKeyConfigured={apiKeyConfigured} />}
          {activeTab === 'email' && (
            <EmailChecker
              onScanComplete={handleScanComplete}
              restoredScan={restoredScan}
            />
          )}
        </section>

        {/* Recent Scans History */}
        <RecentHistory
          history={history}
          onSelect={handleSelectHistory}
          onClear={() => setHistory([])}
        />
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/70 bg-slate-950/60 backdrop-blur-md py-5 px-4 text-center">
        <div className="max-w-5xl mx-auto flex flex-col items-center justify-center gap-2 text-xs sm:text-sm text-slate-400">
          <div className="flex items-center gap-2 font-medium text-slate-300">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Build for GDG Buildathon by Nainx</span>
          </div>
          <p className="text-[11px] sm:text-xs text-slate-500">
            Tools: Google Gemini API • Have I Been Pwned (HIBP) API • React • Vite • Tailwind CSS • jsQR
          </p>
        </div>
      </footer>
    </div>
  );
}
