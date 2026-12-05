'use strict';

const http = require('http');

function httpGet(port, path, timeout = 2500) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path, timeout }, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve(data));
    });
    req.on('error', () => resolve(null));
    req.on('timeout', () => { req.destroy(); resolve(null); });
  });
}

async function getVersion(port) {
  const raw = await httpGet(port, '/json/version');
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

async function getTargets(port) {
  const raw = await httpGet(port, '/json/list');
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch (e) {
    return [];
  }
}

async function waitForPort(port, timeoutMs = 60000, onTick) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const v = await getVersion(port);
    if (v) return v;
    if (onTick) onTick();
    await new Promise((r) => setTimeout(r, 1000));
  }
  return null;
}

function pickPage(targets) {
  const pages = targets.filter((t) => t.type === 'page' && t.webSocketDebuggerUrl);
  return pages.find((t) => /tauri\.localhost/i.test(t.url || '')) || pages[0] || null;
}

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 0;
    this.pending = new Map();
    this.closed = false;
    ws.onmessage = (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch (e) { return; }
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject, timer } = this.pending.get(msg.id);
        clearTimeout(timer);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || 'CDP error'));
        else resolve(msg.result);
      }
    };
    ws.onclose = () => {
      this.closed = true;
      for (const [, p] of this.pending) {
        clearTimeout(p.timer);
        p.reject(new Error('CDP closed'));
      }
      this.pending.clear();
    };
    ws.onerror = () => { this.closed = true; };
  }

  static attach(wsUrl, timeout = 8000) {
    return new Promise((resolve, reject) => {
      let ws;
      try { ws = new WebSocket(wsUrl); } catch (e) { return reject(e); }
      const timer = setTimeout(() => {
        try { ws.close(); } catch (e) {}
        reject(new Error('CDP connect timeout'));
      }, timeout);
      ws.onopen = () => { clearTimeout(timer); resolve(new CDP(ws)); };
      ws.onerror = () => { clearTimeout(timer); reject(new Error('CDP connect failed')); };
    });
  }

  send(method, params = {}, timeout = 10000) {
    if (this.closed) return Promise.reject(new Error('CDP closed'));
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('CDP timeout: ' + method));
      }, timeout);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression, timeout = 10000) {
    const r = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true
    }, timeout);
    if (r && r.exceptionDetails) {
      throw new Error(r.exceptionDetails.text || 'evaluate failed');
    }
    return r && r.result ? r.result.value : undefined;
  }

  close() {
    try { this.ws.close(); } catch (e) {}
  }
}

module.exports = { httpGet, getVersion, getTargets, waitForPort, pickPage, CDP };
