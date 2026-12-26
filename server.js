import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);

const PORT = Number(process.env.PORT) || 8080;

const configuredModel = (process.env.GEMINI_MODEL || '').trim();
const GEMINI_MODELS = [
  ...new Set(
    [
      configuredModel,
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
      'gemini-2.5-flash-lite',
    ].filter(Boolean)
  ),
];

const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors((req, callback) => {
    const origin = req.header('Origin');
    if (!origin) {
      return callback(null, { origin: true });
    }

    const host = req.header('Host');
    const sameOriginHttp = host ? `http://${host}` : '';
    const sameOriginHttps = host ? `https://${host}` : '';

    if (
      origin === sameOriginHttp ||
      origin === sameOriginHttps ||
      allowedOrigins.includes(origin)
    ) {
      return callback(null, { origin: true });
    }

    return callback(new Error('CORS_NOT_ALLOWED'));
  })
);

app.use(express.json({ limit: '15mb' }));

// Return JSON 413 for oversized payloads and JSON 403 for disallowed CORS origins
app.use((err, _req, res, next) => {
  if (err?.type === 'entity.too.large' || err?.status === 413) {
    return res.status(413).json({
      error: 'PAYLOAD_TOO_LARGE',
      message: 'Request payload exceeds the 15MB limit.',
    });
  }
  if (err?.message === 'CORS_NOT_ALLOWED') {
    return res.status(403).json({
      error: 'CORS_FORBIDDEN',
      message: 'Origin not allowed by CORS policy.',
    });
  }
  return next(err);
});

const analyzeLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      error: 'RATE_LIMITED',
      message: 'Too many requests, try again in a minute.',
    });
  },
});

app.use(/^\/api\/analyze-/, analyzeLimiter);

// Lightweight in-memory TTL cache for faster repeat scans & HIBP lookups
const responseCache = new Map();
function getCached(key) {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    responseCache.delete(key);
    return null;
  }
  return entry.value;
}
function setCached(key, value, ttlMs = 5 * 60 * 1000) {
  if (responseCache.size > 200) {
    const firstKey = responseCache.keys().next().value;
    responseCache.delete(firstKey);
  }
  responseCache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

// In-memory cache for HIBP public breaches catalog (free, no API key required)
let hibpCatalogCache = { data: null, fetchedAt: 0 };
const HIBP_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

async function getHibpBreachesCatalog() {
  const now = Date.now();
  if (hibpCatalogCache.data && now - hibpCatalogCache.fetchedAt < HIBP_CACHE_TTL_MS) {
    return hibpCatalogCache.data;
  }
  try {
    const res = await fetch('https://haveibeenpwned.com/api/v3/breaches', {
      headers: { 'user-agent': 'CyberShield-App' },
    });
    if (!res.ok) return hibpCatalogCache.data || [];
    const data = await res.json();
    if (Array.isArray(data)) {
      hibpCatalogCache = { data, fetchedAt: now };
      return data;
    }
  } catch (err) {
    console.warn('HIBP catalog fetch warning:', err?.message);
  }
  return hibpCatalogCache.data || [];
}

async function checkHibpEmail(email) {
  const hibpKey = (process.env.HIBP_API_KEY || '').trim();
  const domain = email.split('@')[1]?.toLowerCase() || '';
  let warning = null;

  // 1. If HIBP_API_KEY is configured, query exact account breaches
  if (hibpKey) {
    try {
      const res = await fetch(
        `https://haveibeenpwned.com/api/v3/breachedaccount/${encodeURIComponent(email)}?truncateResponse=false`,
        {
          headers: {
            'hibp-api-key': hibpKey,
            'user-agent': 'CyberShield-App',
          },
        }
      );
      if (res.status === 404) {
        return { mode: 'account', checked: true, breaches: [] };
      }
      if (res.ok) {
        const list = await res.json();
        return {
          mode: 'account',
          checked: true,
          breaches: (Array.isArray(list) ? list : []).map((b) => ({
            name: b.Title || b.Name,
            domain: b.Domain,
            breachDate: b.BreachDate,
            pwnCount: b.PwnCount,
            dataClasses: b.DataClasses || [],
          })),
        };
      }
      warning = `HIBP account lookup failed (HTTP ${res.status}); fell back to public breach catalog.`;
      console.warn(warning);
    } catch (err) {
      warning = `HIBP account lookup failed (${err?.message || 'network error'}); fell back to public breach catalog.`;
      console.warn(warning);
    }
  }

  // 2. Fallback: Free HIBP public breaches catalog (domain-level check)
  const catalog = await getHibpBreachesCatalog();
  const domainMatches = catalog
    .filter((b) => b.Domain && b.Domain.toLowerCase() === domain)
    .sort((a, b) => (b.PwnCount || 0) - (a.PwnCount || 0))
    .slice(0, 6)
    .map((b) => ({
      name: b.Title || b.Name,
      domain: b.Domain,
      breachDate: b.BreachDate,
      pwnCount: b.PwnCount,
      dataClasses: b.DataClasses || [],
    }));

  return {
    mode: 'domain-catalog',
    checked: true,
    breaches: domainMatches,
    ...(warning ? { warning } : {}),
  };
}

function getGeminiClient() {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
}

function handleMissingKey(res) {
  return res.status(503).json({
    error: 'GEMINI_API_KEY_MISSING',
    message:
      'GEMINI_API_KEY is not configured. Please paste your Google Gemini API key into the .env file (GEMINI_API_KEY=your_key) and restart the server.',
  });
}

function extractCleanErrorMessage(err) {
  const raw = err?.message || String(err || 'Unexpected AI service error.');
  try {
    const parsed = JSON.parse(raw);
    const msg = parsed?.error?.message || parsed?.message;
    if (msg) return msg;
  } catch {
    const match = raw.match(/"message"\s*:\s*"([^"]+)"/);
    if (match?.[1]) return match[1];
  }
  return raw;
}

async function generateWithFallback(ai, { contents, config }) {
  let lastError;
  for (let i = 0; i < GEMINI_MODELS.length; i++) {
    const model = GEMINI_MODELS[i];
    try {
      return await ai.models.generateContent({ model, contents, config });
    } catch (err) {
      lastError = err;
      const msg = (err?.message || '').toLowerCase();
      const isRetryable =
        msg.includes('503') ||
        msg.includes('429') ||
        msg.includes('404') ||
        msg.includes('unavailable') ||
        msg.includes('high demand') ||
        msg.includes('resource_exhausted');
      if (!isRetryable || i === GEMINI_MODELS.length - 1) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 350));
    }
  }
  throw lastError;
}

function parseGeminiJson(text) {
  if (!text) throw new Error('Empty response from Gemini API');
  const cleaned = text
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

app.get('/api/health', (_req, res) => {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  const hibpKey = (process.env.HIBP_API_KEY || '').trim();
  res.json({
    ok: true,
    apiKeyConfigured: Boolean(apiKey),
    hibpKeyConfigured: Boolean(hibpKey),
    model: GEMINI_MODELS[0],
  });
});

// HIBP Pwned Passwords k-Anonymity Range Proxy (100% free, no API key required)
app.get('/api/hibp-range/:prefix', async (req, res) => {
  try {
    const prefix = (req.params.prefix || '').toUpperCase().trim();
    if (!/^[0-9A-F]{5}$/.test(prefix)) {
      return res.status(400).json({ error: 'INVALID_PREFIX', message: 'Prefix must be 5 hex characters.' });
    }
    const cacheKey = `hibp-range:${prefix}`;
    const cached = getCached(cacheKey);
    if (cached !== null) {
      return res.type('text/plain').send(cached);
    }
    const hibpRes = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: {
        'Add-Padding': 'true',
        'user-agent': 'CyberShield-App',
      },
    });
    if (!hibpRes.ok) {
      return res.status(502).json({ error: 'HIBP_UNAVAILABLE', message: 'Have I Been Pwned password service unavailable.' });
    }
    const text = await hibpRes.text();
    setCached(cacheKey, text, 10 * 60 * 1000);
    res.type('text/plain').send(text);
  } catch (err) {
    console.error('Error in /api/hibp-range:', err);
    res.status(502).json({ error: 'HIBP_ERROR', message: 'Could not reach Have I Been Pwned API.' });
  }
});

// 1. LINK & QR SCANNER
app.post('/api/analyze-link', async (req, res) => {
  try {
    const ai = getGeminiClient();
    if (!ai) return handleMissingKey(res);

    const { url, localChecks, qrDetected } = req.body || {};
    if (!url || typeof url !== 'string' || !url.trim()) {
      return res.status(400).json({ error: 'INVALID_INPUT', message: 'Please provide a valid URL to scan.' });
    }

    const cleanUrl = url.trim();
    const cacheKey = `link:${cleanUrl.toLowerCase()}:${Boolean(qrDetected)}`;
    const cached = getCached(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    const prompt = `You are CyberShield, an expert cybersecurity phishing and URL analyst.
Analyze the following URL and local heuristic signals.

URL to analyze: ${cleanUrl}
Extracted from QR code: ${Boolean(qrDetected)}
Local heuristic findings: ${JSON.stringify(localChecks || {}, null, 2)}

Rules:
1. Check for typosquatting / lookalike domains (e.g., g0ogle.com vs google.com, meezan-bank-login.xyz vs meezanbank.com, jazzcash-reward.top vs jazzcash.com.pk), numbers replacing letters (0 for o, 1 for l/i, 3 for e, 5 for s), suspicious keywords (login, verify, secure, update, bank, otp, prize), missing HTTPS, raw IP addresses, URL shorteners, and high-risk TLDs (.xyz, .top, .click, .tk, .buzz).
2. Legitimate, well-known safe websites like google.com, https://www.google.com, meezanbank.com, github.com, youtube.com, wikipedia.org MUST receive a riskPercentage between 0 and 5 and verdict "Safe".
3. Be accurate, concise, and helpful for everyday users in Pakistan and globally.
4. Provide BOTH a simple English explanation AND a natural Roman Urdu explanation.
5. Provide actionable "What You Should Do Now" steps in both English and Roman Urdu.`;

    const response = await generateWithFallback(ai, {
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            riskPercentage: { type: Type.INTEGER },
            verdict: { type: Type.STRING, enum: ['Safe', 'Suspicious', 'Phishing'] },
            redFlags: { type: Type.ARRAY, items: { type: Type.STRING } },
            correctOriginalWebsite: { type: Type.STRING, nullable: true },
            explanation: { type: Type.STRING },
            explanationRomanUrdu: { type: Type.STRING },
            whatToDoNow: { type: Type.ARRAY, items: { type: Type.STRING } },
            whatToDoNowRomanUrdu: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: [
            'riskPercentage',
            'verdict',
            'redFlags',
            'explanation',
            'explanationRomanUrdu',
            'whatToDoNow',
            'whatToDoNowRomanUrdu',
          ],
        },
      },
    });

    const data = parseGeminiJson(response.text);
    data.riskPercentage = Math.max(0, Math.min(100, Number(data.riskPercentage) || 0));
    setCached(cacheKey, data);
    res.json(data);
  } catch (err) {
    console.error('Error in /api/analyze-link:', err);
    res.status(503).json({
      error: 'AI_ANALYSIS_FAILED',
      message: extractCleanErrorMessage(err),
    });
  }
});

// 2. SMS & EMAIL CHECKER (Text + Gemini Vision Screenshot)
app.post('/api/analyze-message', async (req, res) => {
  try {
    const ai = getGeminiClient();
    if (!ai) return handleMissingKey(res);

    const { text, imageBase64, mimeType } = req.body || {};
    if (!text?.trim() && !imageBase64) {
      return res.status(400).json({
        error: 'INVALID_INPUT',
        message: 'Please paste an SMS/email message or upload a screenshot.',
      });
    }

    const parts = [];
    if (imageBase64) {
      const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '');
      parts.push({
        inlineData: {
          mimeType: mimeType || 'image/png',
          data: cleanBase64,
        },
      });
      parts.push({
        text: `First, inspect this image carefully. Is this a screenshot or photo of an SMS, WhatsApp message, chat message, or Email?
If it is NOT an SMS, email, or messaging app screenshot (for example: a selfie, nature photo, meme, random document, code, or unrelated picture), set "isMessageScreenshot" to false, set "extractedText" to "", and set "riskPercentage" to 0.
If it IS a message screenshot, set "isMessageScreenshot" to true, transcribe the full message text into "extractedText", and analyze it for scams, phishing, social engineering, fake bank/JazzCash/Easypaisa/BISP alerts, OTP theft, urgency, and suspicious links.`,
      });
    } else {
      parts.push({
        text: `Set "isMessageScreenshot" to true and "extractedText" to the exact message below. Analyze this SMS or Email message for scams, phishing, urgency tactics, fake bank/JazzCash/Easypaisa/BISP alerts, OTP theft, prize scams, and suspicious links:\n\n"""${text.trim()}"""`,
      });
    }

    parts.push({
      text: `Provide:
- riskPercentage (0-100)
- verdict ("Safe", "Suspicious", or "Phishing")
- redFlags (list of specific warning signs found)
- explanation (simple, clear English)
- explanationRomanUrdu (natural, clear Roman Urdu)
- whatToDoNow (actionable steps in English)
- whatToDoNowRomanUrdu (actionable steps in Roman Urdu)`,
    });

    const response = await generateWithFallback(ai, {
      contents: parts,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            isMessageScreenshot: { type: Type.BOOLEAN },
            extractedText: { type: Type.STRING },
            riskPercentage: { type: Type.INTEGER },
            verdict: { type: Type.STRING, enum: ['Safe', 'Suspicious', 'Phishing'] },
            redFlags: { type: Type.ARRAY, items: { type: Type.STRING } },
            explanation: { type: Type.STRING },
            explanationRomanUrdu: { type: Type.STRING },
            whatToDoNow: { type: Type.ARRAY, items: { type: Type.STRING } },
            whatToDoNowRomanUrdu: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: [
            'isMessageScreenshot',
            'extractedText',
            'riskPercentage',
            'verdict',
            'redFlags',
            'explanation',
            'explanationRomanUrdu',
            'whatToDoNow',
            'whatToDoNowRomanUrdu',
          ],
        },
      },
    });

    const data = parseGeminiJson(response.text);
    if (imageBase64 && data.isMessageScreenshot === false) {
      return res.status(422).json({
        error: 'NOT_A_MESSAGE_SCREENSHOT',
        message: 'This does not look like a message screenshot.',
      });
    }

    data.riskPercentage = Math.max(0, Math.min(100, Number(data.riskPercentage) || 0));
    res.json(data);
  } catch (err) {
    console.error('Error in /api/analyze-message:', err);
    res.status(503).json({
      error: 'AI_ANALYSIS_FAILED',
      message: extractCleanErrorMessage(err),
    });
  }
});

// 3. PASSWORD CHECKER (AI suggestions + HIBP Breach Leak Assessment)
app.post('/api/analyze-password', async (req, res) => {
  try {
    const ai = getGeminiClient();
    if (!ai) return handleMissingKey(res);

    const {
      length,
      hasUpper,
      hasLower,
      hasNumber,
      hasSymbol,
      isCommonLeaked,
      hasWeakPattern,
      hibpCount,
      strengthLabel,
      score,
    } = req.body || {};

    const pwnedTimes = Number(hibpCount) || 0;
    const isPwned = pwnedTimes > 0 || Boolean(isCommonLeaked);

    const prompt = `You are CyberShield's password security & breach leak advisor.
A user typed a password (kept private in their browser via k-anonymity SHA-1 check) with these exact verified metrics:
- Length: ${Number(length) || 0} characters
- Contains uppercase letters: ${Boolean(hasUpper)}
- Contains lowercase letters: ${Boolean(hasLower)}
- Contains numbers: ${Boolean(hasNumber)}
- Contains symbols: ${Boolean(hasSymbol)}
- Have I Been Pwned (HIBP) live database matches: ${pwnedTimes} times
- Matches local common leaked wordlist: ${Boolean(isCommonLeaked)}
- Contains sequential/repeated weak pattern: ${Boolean(hasWeakPattern)}
- Strength rating: ${strengthLabel || 'Weak'} (score ${score ?? 0}/100)

Provide:
1. breachStatus:
   - "Leaked / Compromised" if hibpCount > 0 or isCommonLeaked is true
   - "High Breach Risk" if strengthLabel is "Weak" or hasWeakPattern is true or length < 8
   - "No Common Breach Match" if hibpCount == 0 and not weak
2. breachRiskPercentage (0-100): 95-100 if hibpCount > 0, otherwise based on crackability.
3. breachDetails (mention the exact HIBP breach count if > 0) & breachDetailsRomanUrdu.
4. Specific, practical suggestions to make this password stronger.
5. Simple English explanation and natural Roman Urdu explanation.
6. Clear "What You Should Do Now" steps in both English and Roman Urdu.`;

    const response = await generateWithFallback(ai, {
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            breachStatus: {
              type: Type.STRING,
              enum: ['Leaked / Compromised', 'High Breach Risk', 'No Common Breach Match'],
            },
            breachRiskPercentage: { type: Type.INTEGER },
            breachDetails: { type: Type.STRING },
            breachDetailsRomanUrdu: { type: Type.STRING },
            suggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
            suggestionsRomanUrdu: { type: Type.ARRAY, items: { type: Type.STRING } },
            explanation: { type: Type.STRING },
            explanationRomanUrdu: { type: Type.STRING },
            whatToDoNow: { type: Type.ARRAY, items: { type: Type.STRING } },
            whatToDoNowRomanUrdu: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: [
            'breachStatus',
            'breachRiskPercentage',
            'breachDetails',
            'breachDetailsRomanUrdu',
            'suggestions',
            'suggestionsRomanUrdu',
            'explanation',
            'explanationRomanUrdu',
            'whatToDoNow',
            'whatToDoNowRomanUrdu',
          ],
        },
      },
    });

    const data = parseGeminiJson(response.text);
    if (isPwned) {
      data.breachStatus = 'Leaked / Compromised';
      data.breachRiskPercentage = Math.max(95, Number(data.breachRiskPercentage) || 95);
    } else {
      data.breachRiskPercentage = Math.max(0, Math.min(100, Number(data.breachRiskPercentage) || 0));
    }
    res.json(data);
  } catch (err) {
    console.error('Error in /api/analyze-password:', err);
    res.status(503).json({
      error: 'AI_ANALYSIS_FAILED',
      message: extractCleanErrorMessage(err),
    });
  }
});

// 4. EMAIL CHECKER (Have I Been Pwned + Gemini AI Breach Risk Analysis)
app.post('/api/analyze-email', async (req, res) => {
  try {
    const ai = getGeminiClient();
    if (!ai) return handleMissingKey(res);

    const { email } = req.body || {};
    if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({
        error: 'INVALID_EMAIL',
        message: 'Please enter a valid email address.',
      });
    }

    const cleanEmail = email.trim();
    const hibpResult = await checkHibpEmail(cleanEmail);

    const prompt = `You are CyberShield's email breach & leak intelligence analyst.
Analyze this email address using BOTH the Have I Been Pwned (HIBP) data below and threat intelligence:
- Email: ${cleanEmail}
- HIBP Lookup Mode: ${hibpResult.mode === 'account' ? 'Exact Account Breach Lookup (HIBP API v3)' : 'Public HIBP Breaches Catalog (Domain Match)'}
- HIBP Matched Breaches: ${JSON.stringify(hibpResult.breaches)}

Rules:
1. If HIBP mode is "account" and breaches.length > 0, set breachStatus to "Exposed / High Breach Risk" and summarize the exact breaches found.
2. If HIBP mode is "domain-catalog" and breaches.length > 0 (e.g. yahoo.com, adobe.com), set breachStatus to "Exposed / High Breach Risk" or "Potential Exposure" and mention the documented HIBP domain breaches.
3. If no HIBP matches, assess structural/credential-stuffing risk honestly.
4. Provide riskPercentage (0-100), verdict ("Safe", "Suspicious", or "High Risk"), redFlags, explanation, explanationRomanUrdu, whatToDoNow, and whatToDoNowRomanUrdu.`;

    const response = await generateWithFallback(ai, {
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            breachStatus: {
              type: Type.STRING,
              enum: [
                'Exposed / High Breach Risk',
                'Potential Exposure',
                'No Known Breach Indicators',
              ],
            },
            breachDetails: { type: Type.STRING },
            breachDetailsRomanUrdu: { type: Type.STRING },
            riskPercentage: { type: Type.INTEGER },
            verdict: { type: Type.STRING, enum: ['Safe', 'Suspicious', 'High Risk'] },
            redFlags: { type: Type.ARRAY, items: { type: Type.STRING } },
            explanation: { type: Type.STRING },
            explanationRomanUrdu: { type: Type.STRING },
            whatToDoNow: { type: Type.ARRAY, items: { type: Type.STRING } },
            whatToDoNowRomanUrdu: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: [
            'breachStatus',
            'breachDetails',
            'breachDetailsRomanUrdu',
            'riskPercentage',
            'verdict',
            'redFlags',
            'explanation',
            'explanationRomanUrdu',
            'whatToDoNow',
            'whatToDoNowRomanUrdu',
          ],
        },
      },
    });

    const data = parseGeminiJson(response.text);
    data.riskPercentage = Math.max(0, Math.min(100, Number(data.riskPercentage) || 0));
    data.mode = hibpResult.mode;
    data.hibpMode = hibpResult.mode;
    data.hibpBreaches = hibpResult.breaches;
    if (hibpResult.warning) {
      data.warning = hibpResult.warning;
    }
    res.json(data);
  } catch (err) {
    console.error('Error in /api/analyze-email:', err);
    res.status(503).json({
      error: 'AI_ANALYSIS_FAILED',
      message: extractCleanErrorMessage(err),
    });
  }
});

// Catch-all 404 for unknown /api routes (must be before static and SPA "*" catch-all)
app.use('/api', (_req, res) => {
  res.status(404).json({
    error: 'NOT_FOUND',
    message: 'Unknown API route',
  });
});

// Serve built Vite frontend in production
const distPath = path.join(__dirname, 'dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  if (!(process.env.GEMINI_API_KEY || '').trim()) {
    console.warn('WARNING: GEMINI_API_KEY is not set. AI analysis endpoints will return 503 until configured.');
  }
  if (!(process.env.HIBP_API_KEY || '').trim()) {
    console.warn('WARNING: HIBP_API_KEY is not set. Email breach checks will use the public HIBP domain catalog fallback.');
  }
  console.log(`CyberShield server listening on http://0.0.0.0:${PORT}`);
  // Pre-warm HIBP public breaches catalog in background so first email check is instant
  getHibpBreachesCatalog().catch(() => {});
});
