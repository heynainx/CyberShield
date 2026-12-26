import jsQR from 'jsqr';

const SHORTENERS = [
  'bit.ly',
  'tinyurl.com',
  't.co',
  'cutt.ly',
  'goo.gl',
  'ow.ly',
  'rb.gy',
  'is.gd',
  'shorturl.at',
  'tiny.cc',
];

const RISKY_TLDS = ['.xyz', '.top', '.click', '.tk', '.ml', '.ga', '.cf', '.gq', '.buzz', '.work', '.cam'];

const SUSPICIOUS_KEYWORDS = [
  'login',
  'verify',
  'secure',
  'update',
  'account',
  'bank',
  'otp',
  'prize',
  'reward',
  'wallet',
  'kyc',
  'confirm',
  'signin',
  'password',
  'support',
];

const KNOWN_BRANDS = [
  { brand: 'google', official: 'https://www.google.com' },
  { brand: 'meezan', official: 'https://www.meezanbank.com' },
  { brand: 'jazzcash', official: 'https://www.jazzcash.com.pk' },
  { brand: 'easypaisa', official: 'https://easypaisa.com.pk' },
  { brand: 'hbl', official: 'https://www.hbl.com' },
  { brand: 'ubl', official: 'https://www.ubldigital.com' },
  { brand: 'paypal', official: 'https://www.paypal.com' },
  { brand: 'facebook', official: 'https://www.facebook.com' },
  { brand: 'instagram', official: 'https://www.instagram.com' },
  { brand: 'whatsapp', official: 'https://www.whatsapp.com' },
  { brand: 'microsoft', official: 'https://www.microsoft.com' },
  { brand: 'apple', official: 'https://www.apple.com' },
  { brand: 'amazon', official: 'https://www.amazon.com' },
];

export function analyzeUrlLocally(rawInput) {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) return null;

  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed;
  try {
    parsed = new URL(normalized);
  } catch {
    return { valid: false, error: 'Invalid URL format' };
  }

  const host = parsed.hostname.toLowerCase();
  const fullLower = trimmed.toLowerCase();
  const hasHttps = /^https:\/\//i.test(trimmed);
  const explicitlyHttp = /^http:\/\//i.test(trimmed);

  const isIpAddress = /^(\d{1,3}\.){3}\d{1,3}$/.test(host) || host.includes(':');
  const isShortener = SHORTENERS.some((d) => host === d || host.endsWith(`.${d}`));
  const riskyTld = RISKY_TLDS.find((tld) => host.endsWith(tld)) || null;
  const matchedKeywords = SUSPICIOUS_KEYWORDS.filter((kw) => fullLower.includes(kw));

  // Detect number-for-letter substitutions like g0ogle, paypa1, faceb00k
  const deLeetHost = host
    .replace(/0/g, 'o')
    .replace(/1/g, 'l')
    .replace(/3/g, 'e')
    .replace(/5/g, 's')
    .replace(/4/g, 'a')
    .replace(/@/g, 'a');

  const hasNumberSubstitution =
    /\d/.test(host.split('.')[0]) &&
    KNOWN_BRANDS.some((b) => deLeetHost.includes(b.brand) && !host.includes(b.brand));

  const matchedBrandImpersonation = KNOWN_BRANDS.find((b) => {
    const cleanBrand = b.brand;
    const officialHost = new URL(b.official).hostname.replace(/^www\./, '');
    const isExactOfficial = host === officialHost || host === `www.${officialHost}`;
    if (isExactOfficial) return false;
    return host.includes(cleanBrand) || deLeetHost.includes(cleanBrand);
  });

  const excessiveHyphens = (host.match(/-/g) || []).length >= 2;

  return {
    valid: true,
    normalizedUrl: parsed.href,
    hostname: host,
    explicitlyHttp,
    hasHttps,
    isIpAddress,
    isShortener,
    riskyTld,
    matchedKeywords,
    hasNumberSubstitution,
    impersonatedBrand: matchedBrandImpersonation || null,
    excessiveHyphens,
  };
}

/**
 * Decodes QR codes from an uploaded image file (including small QR codes inside posters/screenshots).
 * Uses multi-pass canvas scanning: full image, high-contrast pass, center crop, and 3x3 overlapping tiles.
 */
export function decodeQrFromFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        try {
          const maxDim = 1800;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));

          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          canvas.width = w;
          canvas.height = h;
          ctx.drawImage(img, 0, 0, w, h);

          const tryScan = (sx, sy, sw, sh, contrastBoost = false) => {
            const tempCanvas = document.createElement('canvas');
            const tempCtx = tempCanvas.getContext('2d', { willReadFrequently: true });
            // Upscale small regions so jsQR can read tiny QR codes on posters
            const upscale = sw < 500 || sh < 500 ? 2 : 1;
            tempCanvas.width = sw * upscale;
            tempCanvas.height = sh * upscale;
            tempCtx.imageSmoothingEnabled = false;
            tempCtx.drawImage(canvas, sx, sy, sw, sh, 0, 0, tempCanvas.width, tempCanvas.height);

            const imageData = tempCtx.getImageData(0, 0, tempCanvas.width, tempCanvas.height);
            if (contrastBoost) {
              const d = imageData.data;
              for (let i = 0; i < d.length; i += 4) {
                const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
                const bw = gray > 128 ? 255 : 0;
                d[i] = bw;
                d[i + 1] = bw;
                d[i + 2] = bw;
              }
            }
            const code = jsQR(imageData.data, imageData.width, imageData.height, {
              inversionAttempts: 'attemptBoth',
            });
            return code?.data || null;
          };

          // Pass 1: Full image normal + high contrast
          let found = tryScan(0, 0, w, h, false) || tryScan(0, 0, w, h, true);
          if (found) return resolve(found);

          // Pass 2: Center crop (60% of image)
          const cw = Math.round(w * 0.6);
          const ch = Math.round(h * 0.6);
          const cx = Math.round((w - cw) / 2);
          const cy = Math.round((h - ch) / 2);
          found = tryScan(cx, cy, cw, ch, false) || tryScan(cx, cy, cw, ch, true);
          if (found) return resolve(found);

          // Pass 3: 3x3 overlapping tiles for small QR codes in posters/corners
          const tileW = Math.round(w * 0.45);
          const tileH = Math.round(h * 0.45);
          const stepX = Math.max(1, Math.round((w - tileW) / 2));
          const stepY = Math.max(1, Math.round((h - tileH) / 2));

          for (let row = 0; row < 3; row++) {
            for (let col = 0; col < 3; col++) {
              const sx = Math.min(w - tileW, col * stepX);
              const sy = Math.min(h - tileH, row * stepY);
              found = tryScan(sx, sy, tileW, tileH, false) || tryScan(sx, sy, tileW, tileH, true);
              if (found) return resolve(found);
            }
          }

          resolve(null);
        } catch (err) {
          reject(err);
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export const DANGEROUS_WORDS = [
  'account blocked',
  'click immediately',
  'verify now',
  'prize won',
  'urgent',
  'otp',
  'suspended',
  'claim now',
  'congratulations',
  'limited time',
  'kyc update',
  'pin code',
  'expire',
  'immediately',
  'winner',
  'blocked',
];

export function findDangerousWords(text) {
  if (!text) return [];
  const lower = text.toLowerCase();
  return DANGEROUS_WORDS.filter((word) => lower.includes(word));
}

export function highlightDangerousSegments(text) {
  if (!text) return [{ text: '', danger: false }];
  const escaped = DANGEROUS_WORDS.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(regex);
  return parts
    .filter((p) => p.length > 0)
    .map((part) => ({
      text: part,
      danger: DANGEROUS_WORDS.some((w) => w.toLowerCase() === part.toLowerCase()),
    }));
}

const COMMON_LEAKED_PASSWORDS = new Set([
  '123456',
  'password',
  'qwerty',
  'pakistan123',
  '12345678',
  '123456789',
  '1234567890',
  '111111',
  'abc123',
  'admin',
  'admin123',
  'letmein',
  'welcome',
  'iloveyou',
  '123123',
  '000000',
  'karachi123',
  'lahore123',
  'peshawar123',
  'islamabad123',
  'pakistan',
  'pakistan786',
  'allah786',
  'bismillah',
  'qwerty123',
  'qwertyuiop',
  'password123',
  'password1',
  'pass123',
  '12345',
  '1234',
  '1234567',
  '654321',
  '987654321',
  '1q2w3e4r',
  'asdfgh',
  'zxcvbn',
  'dragon',
  'baseball',
  'football',
  'monkey',
  'sunshine',
  'princess',
  'master',
  'shadow',
  'superman',
  'batman',
  'trustno1',
  'michael',
  'ashley',
  'bailey',
  'passw0rd',
  'p@ssword',
  'welcome123',
  'changeme',
  'default',
  'guest',
  'root',
  'toor',
  'test123',
  'user123',
]);

export function evaluatePasswordLocally(password) {
  const length = password.length;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);
  const isCommonLeaked = COMMON_LEAKED_PASSWORDS.has(password.toLowerCase());
  const hasWeakPattern =
    /(.)\1{2,}/.test(password) ||
    /(0123|1234|2345|3456|4567|5678|6789|abcd|qwer|asdf|zxcv)/i.test(password);

  let score = 0;
  if (length > 0) {
    if (length >= 8) score += 20;
    if (length >= 12) score += 20;
    if (length >= 16) score += 10;
    if (hasUpper) score += 12;
    if (hasLower) score += 12;
    if (hasNumber) score += 13;
    if (hasSymbol) score += 13;
  }

  if (isCommonLeaked) {
    score = Math.min(score, 10);
  } else if (hasWeakPattern) {
    score = Math.max(10, score - 15);
  }

  let strengthLabel = 'Weak';
  if (length === 0) {
    strengthLabel = 'Empty';
  } else if (isCommonLeaked || score < 40) {
    strengthLabel = 'Weak';
  } else if (score < 65) {
    strengthLabel = 'Medium';
  } else if (score < 85) {
    strengthLabel = 'Strong';
  } else {
    strengthLabel = 'Very Strong';
  }

  return {
    length,
    hasUpper,
    hasLower,
    hasNumber,
    hasSymbol,
    isCommonLeaked,
    hasWeakPattern,
    score: Math.min(100, score),
    strengthLabel,
  };
}

export function validateEmailFormat(email) {
  const trimmed = (email || '').trim();
  const isValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
  if (!isValid) {
    return { isValid: false, domain: '', isDisposable: false };
  }
  const domain = trimmed.split('@')[1].toLowerCase();
  const disposableDomains = [
    'tempmail.com',
    '10minutemail.com',
    'guerrillamail.com',
    'mailinator.com',
    'yopmail.com',
    'trashmail.com',
    'getnada.com',
  ];
  return {
    isValid: true,
    domain,
    isDisposable: disposableDomains.includes(domain),
  };
}

export async function safePostJson(url, payload, signal) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(
      res.ok
        ? 'Received an unexpected response from the server.'
        : `Server returned ${res.status}: ${text.slice(0, 140) || res.statusText}`
    );
  }
  if (!res.ok) {
    throw new Error(data?.message || `Request failed with status ${res.status}`);
  }
  return data;
}

// Pure-JS SHA-1 fallback for non-HTTPS origins where crypto.subtle may be unavailable
function sha1PureJs(str) {
  const utf8 = new TextEncoder().encode(str);
  const words = [];
  for (let i = 0; i < utf8.length; i++) {
    words[i >> 2] |= utf8[i] << (24 - (i % 4) * 8);
  }
  const bitLen = utf8.length * 8;
  words[bitLen >> 5] |= 0x80 << (24 - (bitLen % 32));
  words[(((bitLen + 64) >> 9) << 4) + 15] = bitLen;

  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;
  const w = new Array(80);

  const rol = (n, c) => (n << c) | (n >>> (32 - c));

  for (let i = 0; i < words.length; i += 16) {
    for (let j = 0; j < 16; j++) w[j] = words[i + j] | 0;
    for (let j = 16; j < 80; j++) w[j] = rol(w[j - 3] ^ w[j - 8] ^ w[j - 14] ^ w[j - 16], 1);

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;

    for (let j = 0; j < 80; j++) {
      let f;
      let k;
      if (j < 20) {
        f = (b & c) | (~b & d);
        k = 0x5a827999;
      } else if (j < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (j < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }
      const temp = (rol(a, 5) + f + e + k + w[j]) | 0;
      e = d;
      d = c;
      c = rol(b, 30);
      b = a;
      a = temp;
    }

    h0 = (h0 + a) | 0;
    h1 = (h1 + b) | 0;
    h2 = (h2 + c) | 0;
    h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0;
  }

  return [h0, h1, h2, h3, h4]
    .map((n) => (n >>> 0).toString(16).padStart(8, '0'))
    .join('')
    .toUpperCase();
}

export async function sha1Hex(text) {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    try {
      const buf = new TextEncoder().encode(text);
      const hashBuffer = await window.crypto.subtle.digest('SHA-1', buf);
      return Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase();
    } catch {
      return sha1PureJs(text);
    }
  }
  return sha1PureJs(text);
}

/**
 * Privacy-preserving Have I Been Pwned k-anonymity check.
 * Only the first 5 characters of the SHA-1 hash are sent to the server.
 */
export async function checkPasswordPwnedHIBP(password, signal) {
  if (!password) return 0;
  const hash = await sha1Hex(password);
  const prefix = hash.slice(0, 5);
  const suffix = hash.slice(5);

  const res = await fetch(`/api/hibp-range/${prefix}`, { signal });
  if (!res.ok) {
    throw new Error('Could not query Have I Been Pwned password database.');
  }
  const body = await res.text();
  const lines = body.split(/\r?\n/);
  for (const line of lines) {
    const [lineSuffix, countStr] = line.split(':');
    if (lineSuffix && lineSuffix.trim().toUpperCase() === suffix) {
      return parseInt(countStr, 10) || 0;
    }
  }
  return 0;
}


