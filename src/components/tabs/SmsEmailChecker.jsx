import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Image as ImageIcon,
  MessageSquareWarning,
  ScanLine,
  Upload,
  X,
} from 'lucide-react';
import { findDangerousWords, highlightDangerousSegments, safePostJson } from '../../utils/securityHelpers';
import ScanningSteps from '../ScanningSteps';
import ResultCard from '../ResultCard';

export default function SmsEmailChecker({ onScanComplete, demoTrigger, restoredScan }) {
  const [messageText, setMessageText] = useState('');
  const [imageData, setImageData] = useState(null); // { base64, mimeType, previewUrl }
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const fileInputRef = useRef(null);

  const activeText = result?.extractedText || messageText;
  const dangerousWords = findDangerousWords(activeText);
  const highlightedSegments = highlightDangerousSegments(activeText);

  const runAnalysis = async (textOverride, imgOverride) => {
    const textToUse = textOverride !== undefined ? textOverride : messageText;
    const imgToUse = imgOverride !== undefined ? imgOverride : imageData;

    if (!textToUse.trim() && !imgToUse) {
      setError('Please paste an SMS/email text or upload a message screenshot.');
      return;
    }

    setError('');
    setResult(null);
    setLoading(true);

    try {
      const data = await safePostJson('/api/analyze-message', {
        text: imgToUse ? '' : textToUse.trim(),
        imageBase64: imgToUse?.base64 || null,
        mimeType: imgToUse?.mimeType || null,
      });

      setResult(data);
      const summary = (data.extractedText || textToUse).slice(0, 48);
      onScanComplete?.({
        type: 'sms',
        target: summary + (summary.length >= 48 ? '...' : ''),
        fullTarget: data.extractedText || textToUse,
        verdict: data.verdict,
        riskPercentage: data.riskPercentage,
        result: data,
      });
    } catch (err) {
      setError(err.message || 'Something went wrong while analyzing the message.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (demoTrigger?.sms) {
      setMessageText(demoTrigger.sms);
      setImageData(null);
      runAnalysis(demoTrigger.sms, null);
    }
  }, [demoTrigger]);

  useEffect(() => {
    if (restoredScan?.type === 'sms') {
      setMessageText(restoredScan.fullTarget || '');
      setImageData(null);
      setResult(restoredScan.result);
      setError('');
    }
  }, [restoredScan]);

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    const reader = new FileReader();
    reader.onload = () => {
      const imgObj = {
        base64: reader.result,
        mimeType: file.type || 'image/png',
        previewUrl: reader.result,
      };
      setImageData(imgObj);
      setMessageText('');
      runAnalysis('', imgObj);
    };
    reader.onerror = () => setError('Could not read the uploaded screenshot.');
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-5">
      <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-100 flex items-center gap-2">
            <MessageSquareWarning className="w-5 h-5 text-cyan-400" />
            SMS, WhatsApp & Email Scam Checker
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Paste suspicious messages or upload a screenshot. Gemini Vision reads the screenshot and flags scam phrases.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runAnalysis();
          }}
          className="space-y-4"
        >
          <div className="relative">
            <textarea
              rows={4}
              value={messageText}
              onChange={(e) => {
                setMessageText(e.target.value);
                if (imageData) setImageData(null);
              }}
              placeholder="Paste SMS, WhatsApp, or Email text here (e.g. 'URGENT: Your JazzCash account is blocked! Click immediately to verify OTP...')"
              className="w-full p-4 rounded-xl bg-slate-950/80 border border-slate-700/80 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/20 outline-none text-sm text-slate-100 placeholder:text-slate-500 transition-all resize-y"
            />
            {(messageText || imageData) && (
              <button
                type="button"
                onClick={() => {
                  setMessageText('');
                  setImageData(null);
                  setResult(null);
                  setError('');
                }}
                className="absolute right-3 top-3 text-slate-400 hover:text-slate-200 cursor-pointer"
                aria-label="Clear message"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-dashed border-cyan-500/40 bg-cyan-500/5 hover:bg-cyan-500/10 text-cyan-300 text-xs sm:text-sm font-medium transition-all cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Upload SMS / Email / WhatsApp Screenshot
              <ImageIcon className="w-4 h-4 text-emerald-400" />
            </button>

            <button
              type="submit"
              disabled={loading}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 disabled:opacity-50 text-slate-950 font-bold text-sm shadow-lg shadow-cyan-500/20 transition-all cursor-pointer shrink-0 flex items-center justify-center gap-2"
            >
              <ScanLine className="w-4 h-4" />
              {loading ? 'Analyzing...' : 'Check Message'}
            </button>
          </div>
        </form>

        {imageData && (
          <div className="flex items-center gap-3 p-3 rounded-xl glass-subtle">
            <img
              src={imageData.previewUrl}
              alt="Message screenshot"
              className="w-14 h-14 object-cover rounded-lg border border-slate-700"
            />
            <div className="text-xs space-y-0.5">
              <p className="font-semibold text-cyan-300">Screenshot Attached</p>
              <p className="text-slate-400">
                Gemini Vision will verify this is a message screenshot and inspect its contents.
              </p>
            </div>
          </div>
        )}

        {/* Dangerous Word Highlighting */}
        {activeText.trim() && (
          <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs uppercase tracking-wider font-semibold text-slate-400">
                Dangerous Keyword Highlighter
              </span>
              {dangerousWords.length > 0 ? (
                <span className="text-xs font-semibold text-rose-400">
                  {dangerousWords.length} trigger phrase{dangerousWords.length > 1 ? 's' : ''} found
                </span>
              ) : (
                <span className="text-xs text-emerald-400">No common scam trigger words</span>
              )}
            </div>
            <p className="text-sm leading-relaxed text-slate-200 break-words">
              {highlightedSegments.map((seg, idx) =>
                seg.danger ? (
                  <mark
                    key={idx}
                    className="bg-rose-500/25 text-rose-200 border border-rose-500/50 rounded px-1 py-0.5 font-semibold mx-0.5"
                  >
                    {seg.text}
                  </mark>
                ) : (
                  <span key={idx}>{seg.text}</span>
                )
              )}
            </p>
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
      <ResultCard result={result} />
    </div>
  );
}
