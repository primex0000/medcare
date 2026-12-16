import { createHmac, timingSafeEqual } from 'node:crypto';

const DEFAULT_EXPIRY_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getSecret() {
  return process.env.JWT_SECRET || 'medcare-dev-secret-2026';
}

function base64UrlEncode(input) {
  const buffer = Buffer.isBuffer(input) ? input : Buffer.from(JSON.stringify(input), 'utf8');
  return buffer.toString('base64url');
}

function base64UrlDecode(segment) {
  return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'));
}

/**
 * Create an HMAC-SHA256 signed JWT token.
 * @param {object} payload
 * @param {number} [expiresInSeconds]
 * @returns {string}
 */
export function signToken(payload, expiresInSeconds = DEFAULT_EXPIRY_SECONDS) {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'HS256', typ: 'JWT' };
  const body = { ...payload, iat: now, exp: now + expiresInSeconds };

  const signingInput = `${base64UrlEncode(header)}.${base64UrlEncode(body)}`;
  const signature = createHmac('sha256', getSecret())
    .update(signingInput)
    .digest('base64url');

  return `${signingInput}.${signature}`;
}

/**
 * Verify and decode an HMAC-SHA256 JWT token.
 * @param {string} token
 * @returns {object | null}
 */
export function verifyToken(token) {
  if (!token || typeof token !== 'string') {
    return null;
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }

  const [headerSeg, payloadSeg, signatureSeg] = parts;
  const signingInput = `${headerSeg}.${payloadSeg}`;
  const expectedSig = createHmac('sha256', getSecret())
    .update(signingInput)
    .digest('base64url');

  const actualBuf = Buffer.from(signatureSeg, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (actualBuf.length !== expectedBuf.length || !timingSafeEqual(actualBuf, expectedBuf)) {
    return null;
  }

  try {
    const payload = base64UrlDecode(payloadSeg);
    const now = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp < now) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}
