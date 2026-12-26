import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Link2,
  QrCode,
  ScanLine,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { analyzeUrlLocally, decodeQrFromFile, safePostJson } from '../../utils/securityHelpers';
import ScanningSteps from '../ScanningSteps';
import ResultCard from '../ResultCard';

export default function LinkQrScanner({ onScanComplete, demoTrigger, restoredScan }) {
  const [urlInput, setUrlInput] = useState('');
  const [qrPreview, setQrPreview] = useState(null);
  const [qrSourceText, setQrSourceText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [scannedTarget, setScannedTarget] = useState('');
  const fileInputRef = useRef(null);

  const localChecks = urlInput.trim() ? analyzeUrlLocally(urlInput) : null;

  const runScan = async (targetUrl, isFromQr = false) => {
    const cleanUrl = (targetUrl || '').trim();
    if (!cleanUrl) {
      setError('Please paste a link or upload a QR code image first.');
      return;
    }

    const checks = analyzeUrlLocally(cleanUrl);
    if (!checks || !checks.valid) {
      setError('Please enter a valid website URL (e.g. https://google.com or meezan-bank-login.xyz).');
      return;
    }

    setError('');
    setResult(null);
    setLoading(true);
    setScannedTarget(checks.normalizedUrl);

    try {
      const data = await safePostJson('/api/analyze-link', {
        url: checks.normalizedUrl,
        localChecks: checks,
        qrDetected: isFromQr,
      });
      setResult(data);
      onScanComplete?.({
        type: 'link',
        target: checks.hostname,
        fullTarget: checks.normalizedUrl,
        verdict: data.verdict,
        riskPercentage: data.riskPercentage,
        result: data,
      });
    } catch (err) {
      setError(err.message || 'Something went wrong while scanning.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (demoTrigger?.url) {
      setUrlInput(demoTrigger.url);
      setQrPreview(null);
      setQrSourceText('');
      runScan(demoTrigger.url, false);
    }
  }, [demoTrigger]);

  useEffect(() => {
    if (restoredScan?.type === 'link') {
      setUrlInput(restoredScan.fullTarget || restoredScan.target);
      setScannedTarget(restoredScan.fullTarget || restoredScan.target);
      setResult(restoredScan.result);
      setError('');
    }
  }, [restoredScan]);

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    setError('');
    setResult(null);
    setQrSourceText('');

    if (qrPreview) {
      URL.revokeObjectURL(qrPreview);
    }
    const previewUrl = URL.createObjectURL(file);
    setQrPreview(previewUrl);

    try {
      const decoded = await decodeQrFromFile(file);
      if (!decoded) {
        setError(
          'No QR code could be detected in this image. Try cropping closer to the QR code or ensuring good lighting.'
        );
        return;
      }
      setQrSourceText(decoded);
      setUrlInput(decoded);
      await runScan(decoded, true);
    } catch (err) {
      setError(err.message || 'Could not decode QR image.');
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    runScan(urlInput, Boolean(qrSourceText));
  };

  return (
    <div className="space-y-5">
      <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-100 flex items-center gap-2">
              <Link2 className="w-5 h-5 text-emerald-400" />
              Link & QR Code Threat Scanner
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
              Detect lookalike domains, fake bank links, risky TLDs, or upload a poster/screenshot with a QR code.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  setQrSourceText('');
                }}
                placeholder="Paste URL (e.g. meezan-bank-login.xyz or https://google.com)"
                className="w-full pl-10 pr-10 py-3 rounded-xl bg-slate-950/80 border border-slate-700/80 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 outline-none text-sm font-mono text-slate-100 placeholder:text-slate-500 transition-all"
              />
              {urlInput && (
                <button
                  type="button"
                  onClick={() => {
                    setUrlInput('');
                    setQrPreview(null);
                    setQrSourceText('');
                    setResult(null);
                    setError('');
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                  aria-label="Clear URL"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 disabled:opacity-50 text-slate-950 font-bold text-sm shadow-lg shadow-emerald-500/20 transition-all cursor-pointer shrink-0 flex items-center justify-center gap-2"
            >
              <ScanLine className="w-4 h-4" />
              {loading ? 'Scanning...' : 'Scan Link'}
            </button>
          </div>

          {/* QR Upload Dropzone */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl border border-dashed border-cyan-500/40 bg-cyan-500/5 hover:bg-cyan-500/10 text-cyan-300 text-xs sm:text-sm font-medium transition-all cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Upload QR Image, Screenshot, or Poster Photo
              <QrCode className="w-4 h-4 text-emerald-400" />
            </button>

            {qrPreview && (
              <div className="flex items-center gap-3 px-3 py-2 rounded-xl glass-subtle">
                <img
                  src={qrPreview}
                  alt="Uploaded QR preview"
                  className="w-10 h-10 object-cover rounded-lg border border-slate-700"
                />
                <div className="text-xs">
                  <p className="font-semibold text-emerald-300">
                    {qrSourceText ? 'QR Decoded' : 'Image Loaded'}
                  </p>
                  <p className="text-slate-400 font-mono truncate max-w-[180px]">
                    {qrSourceText || 'Scanning tiles...'}
                  </p>
                </div>
              </div>
            )}
          </div>
        </form>

        {/* Live Local Heuristic Chips */}
        {localChecks?.valid && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              Instant Pre-Check:
            </span>
            {localChecks.explicitlyHttp && (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                No HTTPS
              </span>
            )}
            {localChecks.isIpAddress && (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30">
                Raw IP Address
              </span>
            )}
            {localChecks.isShortener && (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                URL Shortener
              </span>
            )}
            {localChecks.riskyTld && (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30">
                Risky TLD ({localChecks.riskyTld})
              </span>
            )}
            {localChecks.hasNumberSubstitution && (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30">
                Number-for-Letter Spoof
              </span>
            )}
            {localChecks.impersonatedBrand && (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30">
                Possible {localChecks.impersonatedBrand.brand} Impersonation
              </span>
            )}
            {localChecks.matchedKeywords.length > 0 && (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                Keywords: {localChecks.matchedKeywords.slice(0, 3).join(', ')}
              </span>
            )}
            {!localChecks.explicitlyHttp &&
              !localChecks.isIpAddress &&
              !localChecks.isShortener &&
              !localChecks.riskyTld &&
              !localChecks.hasNumberSubstitution &&
              !localChecks.impersonatedBrand &&
              localChecks.matchedKeywords.length === 0 && (
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  Clean Structure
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

      <ScanningSteps active={loading} />
      <ResultCard result={result} subtitle={scannedTarget} />
    </div>
  );
}
