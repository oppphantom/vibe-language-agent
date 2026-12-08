'use strict';

const memory = (() => {
  const values = new Map();
  const alive = entry => entry && (!entry.expiresAt || entry.expiresAt > Date.now());
  return {
    kind: 'memory',
    async get(key) {
      const entry = values.get(key);
      if (!alive(entry)) { values.delete(key); return null; }
      return entry.value;
    },
    async set(key, value, { ttlSec = 0 } = {}) {
      values.set(key, { value, expiresAt: ttlSec ? Date.now() + ttlSec * 1000 : 0 });
      return true;
    },
    async create(key, value, { ttlSec = 0 } = {}) {
      if (alive(values.get(key))) return false;
      return this.set(key, value, { ttlSec });
    },
    async cas(key, expected, next, { ttlSec = 0 } = {}) {
      const entry = values.get(key);
      const current = alive(entry) ? entry.value : null;
      if (current !== expected) return false;
      return this.set(key, next, { ttlSec });
    },
    async del(key) { values.delete(key); return true; },
    async ping() { return true; }
  };
})();

let injected = null;

function credentials() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ''), token } : null;
}

function upstash(url, token) {
  async function command(args) {
    const response = await fetch(url + '/pipeline', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify([args]),
      redirect: 'error'
    });
    if (!response.ok) throw Object.assign(Error('存储服务返回 HTTP ' + response.status), { code: 'STORAGE_UPSTREAM' });
    const payload = await response.json();
    const entry = Array.isArray(payload) ? payload[0] : null;
    if (!entry) throw Object.assign(Error('存储服务响应无效'), { code: 'STORAGE_UPSTREAM' });
    if (entry.error) throw Object.assign(Error(String(entry.error).slice(0, 160)), { code: 'STORAGE_UPSTREAM' });
    return entry.result;
  }
  const casScript = "local c=redis.call('GET',KEYS[1]); if c==ARGV[1] then redis.call('SET',KEYS[1],ARGV[2]); if tonumber(ARGV[3])>0 then redis.call('EXPIRE',KEYS[1],tonumber(ARGV[3])) end; return 1 else return 0 end";
  const createScript = "if redis.call('EXISTS',KEYS[1])==0 then redis.call('SET',KEYS[1],ARGV[1]); if tonumber(ARGV[2])>0 then redis.call('EXPIRE',KEYS[1],tonumber(ARGV[2])) end; return 1 else return 0 end";
  return {
    kind: 'upstash',
    async get(key) { return command(['GET', key]); },
    async set(key, value, { ttlSec = 0 } = {}) {
      if (ttlSec) return command(['SET', key, value, 'EX', String(ttlSec)]);
      return command(['SET', key, value]);
    },
    async create(key, value, { ttlSec = 0 } = {}) {
      return Number(await command(['EVAL', createScript, '1', key, value, String(ttlSec)])) === 1;
    },
    async cas(key, expected, next, { ttlSec = 0 } = {}) {
      return Number(await command(['EVAL', casScript, '1', key, expected, next, String(ttlSec)])) === 1;
    },
    async del(key) { return command(['DEL', key]); },
    async ping() { return (await command(['PING'])) === 'PONG'; }
  };
}

function getStore() {
  if (injected) return injected;
  const config = credentials();
  return config ? upstash(config.url, config.token) : memory;
}

function setStoreForTests(store) { injected = store || null; }
function clearStoreForTests() { injected = null; }
function storeStatus() {
  const store = getStore();
  return { kind: store.kind, available: store.kind === 'upstash' || !process.env.VIBE_PUBLIC_MODE };
}

module.exports = { getStore, setStoreForTests, clearStoreForTests, storeStatus, memory };
