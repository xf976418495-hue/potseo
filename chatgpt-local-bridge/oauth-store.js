import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';

const DATA_DIR = path.join(os.homedir(), '.potseo-chatgpt-bridge');
const STATE_FILE = path.join(DATA_DIR, 'state.enc.json');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

/**
 * 基于当前本机用户环境派生本地加密密钥（仅用于保护本机磁盘上的 Token 文件）
 */
function deriveLocalKey() {
  const material = [
    os.hostname(),
    os.userInfo().username,
    os.homedir(),
    process.platform,
    'potseo-siwc-local-bridge-v1'
  ].join('|');
  return crypto.scryptSync(material, 'potseo-local-salt-2026', 32);
}

function encryptJson(obj) {
  const key = deriveLocalKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(obj), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    v: 1,
    alg: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: encrypted.toString('base64')
  };
}

function decryptJson(payload) {
  if (!payload || payload.v !== 1 || !payload.iv || !payload.tag || !payload.data) {
    return null;
  }
  const key = deriveLocalKey();
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(payload.iv, 'base64')
  );
  decipher.setAuthTag(Buffer.from(payload.tag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(payload.data, 'base64')),
    decipher.final()
  ]);
  return JSON.parse(decrypted.toString('utf8'));
}

export function loadConfig() {
  ensureDataDir();
  let cfg = {};
  if (fs.existsSync(CONFIG_FILE)) {
    try {
      cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    } catch {
      cfg = {};
    }
  }
  let dirty = false;
  if (!cfg.extAgentHostId) {
    cfg.extAgentHostId = `urn:uuid:${crypto.randomUUID()}`;
    dirty = true;
  }
  if (!cfg.localApiKey) {
    cfg.localApiKey = `potseo-local-${crypto.randomBytes(18).toString('hex')}`;
    dirty = true;
  }
  if (cfg.proxyUrl === undefined) {
    cfg.proxyUrl = '';
    dirty = true;
  }
  if (dirty) {
    saveConfig(cfg);
  }
  return cfg;
}

export function saveConfig(cfg) {
  ensureDataDir();
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), { encoding: 'utf8', mode: 0o600 });
}

export function loadAuthState() {
  ensureDataDir();
  if (!fs.existsSync(STATE_FILE)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    return decryptJson(raw);
  } catch {
    return null;
  }
}

export function saveAuthState(state) {
  ensureDataDir();
  const encrypted = encryptJson(state);
  const tmpFile = `${STATE_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(encrypted, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpFile, STATE_FILE);
}

export function clearAuthState() {
  if (fs.existsSync(STATE_FILE)) {
    try {
      fs.unlinkSync(STATE_FILE);
    } catch {
      // ignore
    }
  }
}

export function generatePkcePair() {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

export function decodeJwtPayload(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length < 2) return null;
  try {
    const json = Buffer.from(parts[1], 'base64url').toString('utf8');
    return JSON.parse(json);
  } catch {
    return null;
  }
}

export function getDataDir() {
  return DATA_DIR;
}
