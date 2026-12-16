const { createHash, randomBytes } = require('crypto');

const LOGIN_CODE_TTL = 5 * 60 * 1000;
const SESSION_TOKEN_TTL = 12 * 60 * 60 * 1000;
const loginCodes = new Map();
const sessionTokens = new Map();

const hash = (value) => createHash('sha256').update(value).digest('hex');
const purgeExpired = (entries, now = Date.now()) => {
  for (const [key, expiresAt] of entries) if (expiresAt <= now) entries.delete(key);
};

function createLoginCode() {
  purgeExpired(loginCodes);
  const code = randomBytes(24).toString('base64url');
  loginCodes.set(hash(code), Date.now() + LOGIN_CODE_TTL);
  return code;
}

function createSessionToken() {
  purgeExpired(sessionTokens);
  const token = randomBytes(32).toString('base64url');
  sessionTokens.set(hash(token), Date.now() + SESSION_TOKEN_TTL);
  return token;
}

function redeemLoginCode(code) {
  const value = typeof code === 'string' ? code.trim() : '';
  if (value.length !== 32) throw new Error('Invalid or expired master key. Generate a new one with .key.');
  const key = hash(value);
  const expiresAt = loginCodes.get(key);
  if (!expiresAt || expiresAt <= Date.now()) {
    loginCodes.delete(key);
    throw new Error('Invalid or expired master key. Generate a new one with .key.');
  }
  loginCodes.delete(key);
  return createSessionToken();
}

function isSessionTokenValid(token) {
  if (typeof token !== 'string' || token.length !== 43) return false;
  const key = hash(token);
  const expiresAt = sessionTokens.get(key);
  if (!expiresAt || expiresAt <= Date.now()) {
    sessionTokens.delete(key);
    return false;
  }
  return true;
}

module.exports = { createLoginCode, redeemLoginCode, isSessionTokenValid };
