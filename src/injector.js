'use strict';

const fs = require('fs');
const path = require('path');
const cdp = require('./cdp');
const { buildPayload } = require('./payload');

const ROOT = path.join(__dirname, '..');

function loadDictionary(file) {
  const p = file || path.join(ROOT, 'dictionary', 'zh-CN.json');
  const dict = JSON.parse(fs.readFileSync(p, 'utf8'));
  if (!dict.texts || typeof dict.texts !== 'object') {
    throw new Error('dictionary/zh-CN.json 缺少 texts 字段');
  }
  return dict;
}

async function attach(port) {
  const targets = await cdp.getTargets(port);
  const page = cdp.pickPage(targets);
  if (!page) return null;
  const client = await cdp.CDP.attach(page.webSocketDebuggerUrl);
  return { client, page, targets };
}

async function inject(client, payload) {
  try { await client.send('Page.enable'); } catch (e) {}
  try {
    await client.send('Page.addScriptToEvaluateOnNewDocument', { source: payload });
  } catch (e) {}
  return client.evaluate(payload);
}

class Session {
  constructor(port, payload, log) {
    this.port = port;
    this.payload = payload;
    this.log = log || (() => {});
    this.client = null;
    this.stopped = false;
    this.state = 'idle';
    this.tickCount = 0;
    this.seenPath = path.join(ROOT, 'harvest.json');
    this.seen = new Map();
    try {
      const arr = JSON.parse(fs.readFileSync(this.seenPath, 'utf8'));
      if (Array.isArray(arr)) {
        for (const x of arr) if (x && x.s) this.seen.set(x.s, x.c || 1);
      }
    } catch (e) {}
  }

  currentPayload() {
    try { return buildPayload(loadDictionary()); } catch (e) { return this.payload; }
  }

  async flushSeen() {
    if (!this.client) return;
    try {
      const raw = await this.client.evaluate('window.__cpzh && window.__cpzh.takeSeen ? JSON.stringify(window.__cpzh.takeSeen()) : null');
      if (!raw) return;
      const list = JSON.parse(raw);
      let added = 0;
      for (const x of list) {
        if (!x || !x.s) continue;
        if (!this.seen.has(x.s)) { this.seen.set(x.s, x.c || 1); added++; }
      }
      if (added) {
        const arr = [...this.seen.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([s, c]) => ({ s, c }));
        fs.writeFileSync(this.seenPath, JSON.stringify(arr, null, 2));
        this.log('已记录 ' + added + ' 条新英文（累计 ' + this.seen.size + ' 条）');
      }
    } catch (e) {}
  }

  async tick() {
    await this._tick();
    this.tickCount++;
    if (this.tickCount % 3 === 0) this.flushSeen().catch(() => {});
  }

  async _tick() {
    if (this.stopped) return;
    if (!this.client || this.client.closed) {
      const a = await attach(this.port);
      if (!a) {
        if (this.state !== 'waiting') { this.state = 'waiting'; this.log('等待调试端口…'); }
        return;
      }
      this.client = a.client;
      try {
        const r = await inject(this.client, this.currentPayload());
        this.state = 'injected';
        this.log('已注入：' + r);
      } catch (e) {
        this.state = 'inject-failed';
        this.log('注入失败：' + e.message);
      }
      return;
    }
    try {
      const v = await this.client.evaluate('window.__cpzh ? window.__cpzh.ping() : "missing"');
      if (v === 'missing') {
        const r = await inject(this.client, this.currentPayload());
        this.state = 'injected';
        this.log('页面重载，已重新注入：' + r);
      } else if (v === 'ok' && this.state !== 'injected') {
        this.state = 'injected';
      }
    } catch (e) {
      this.client = null;
      this.state = 'reconnecting';
    }
  }

  async stats() {
    if (!this.client) return null;
    return this.client.evaluate('window.__cpzh ? JSON.stringify(window.__cpzh.stats()) : null');
  }

  async harvest() {
    if (!this.client) return null;
    return this.client.evaluate('window.__cpzh ? JSON.stringify(window.__cpzh.harvest()) : null');
  }

  async restore() {
    if (!this.client) return null;
    return this.client.evaluate('window.__cpzh ? window.__cpzh.toggle() : null');
  }

  stop() {
    this.stopped = true;
    if (this.client) this.client.close();
  }
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

module.exports = { ROOT, loadDictionary, attach, inject, Session, sleep };
