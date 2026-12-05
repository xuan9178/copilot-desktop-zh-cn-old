'use strict';

// 页面内翻译引擎。整个函数会被 toString() 后注入 WebView2，
// 因此不能引用外部变量，所有数据通过参数 D 传入。

function pageMain(D) {
  const VERSION = 2;
  const SKIP = 'script,style,noscript,pre,code,kbd,samp,textarea,[contenteditable=""],[contenteditable="true"],[data-cpzh-skip]';
  const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];

  const norm = (s) => String(s)
    .replace(/\u00a0/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

  const cjk = (s) => /[\u4e00-\u9fff]/.test(s);

  let TEXTS = {}, ATTRS_MAP = {}, WHOLE = {}, TPA = [], APA = [];

  function load(d) {
    TEXTS = (d && d.texts) || {};
    ATTRS_MAP = (d && d.attrs) || {};
    WHOLE = (d && d.whole) || {};
    TPA = ((d && d.textPatterns) || []).map(([p, r, f]) => [new RegExp(p, f || ''), r]);
    APA = ((d && d.attrPatterns) || []).map(([p, r, f]) => [new RegExp(p, f || ''), r]);
  }

  const origText = new Map();
  const origAttr = new Map();
  const seen = new Map();
  const seenPending = [];
  let lastWhole = 0;
  let paused = false;
  let observer = null;
  let debounce = null;
  let poll = null;
  let lastRun = { text: 0, attr: 0, whole: 0 };

  function trText(raw) {
    if (!raw || cjk(raw)) return null;
    const n = norm(raw);
    if (n.length < 2 || n.length > 300) return null;
    const hit = TEXTS[n];
    if (hit !== undefined) return hit;
    for (let i = 0; i < TPA.length; i++) {
      const [re, rep] = TPA[i];
      if (re.test(n)) {
        const out = n.replace(re, rep);
        if (out !== n) return out;
      }
    }
    return null;
  }

  function trAttr(raw) {
    if (!raw || cjk(raw)) return null;
    const n = norm(raw);
    const hit = ATTRS_MAP[n];
    if (hit !== undefined) return hit;
    for (let i = 0; i < APA.length; i++) {
      const [re, rep] = APA[i];
      if (re.test(n)) {
        const out = n.replace(re, rep);
        if (out !== n) return out;
      }
    }
    // 属性里的文案经常和正文标签一致（如 placeholder="Search"），回退到文本词典
    return trText(n);
  }

  function noteSeen(raw) {
    if (!raw) return;
    const t = norm(raw);
    if (t.length < 2 || t.length > 160) return;
    if (cjk(t) || !/[A-Za-z]/.test(t)) return;
    const cur = seen.get(t);
    if (cur !== undefined) { seen.set(t, cur + 1); return; }
    if (seen.size >= 3000) return;
    seen.set(t, 1);
    seenPending.push(t);
  }

  function applyText() {
    let count = 0;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent || parent.closest(SKIP)) continue;
      const raw = node.nodeValue;
      if (!raw || !raw.trim()) continue;
      noteSeen(raw);
      const zh = trText(raw);
      if (zh === null) continue;
      const lead = (raw.match(/^\s*/) || [''])[0];
      const trail = (raw.match(/\s*$/) || [''])[0];
      const next = lead + zh + trail;
      if (raw === next) continue;
      if (!origText.has(node)) origText.set(node, raw);
      node.nodeValue = next;
      count++;
    }
    return count;
  }

  function applyAttrs() {
    let count = 0;
    const nodes = document.querySelectorAll('[placeholder],[aria-label],[title],[alt]');
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (el.closest(SKIP)) continue;
      for (let j = 0; j < ATTRS.length; j++) {
        const attr = ATTRS[j];
        const val = el.getAttribute(attr);
        if (!val) continue;
        noteSeen(val);
        const zh = trAttr(val);
        if (zh === null || zh === val) continue;
        let rec = origAttr.get(el);
        if (!rec) { rec = {}; origAttr.set(el, rec); }
        if (rec[attr] === undefined) rec[attr] = val;
        el.setAttribute(attr, zh);
        count++;
      }
    }
    return count;
  }

  function applyWhole() {
    let count = 0;
    const nodes = document.querySelectorAll('body *');
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (el.children.length) continue;
      if (el.closest(SKIP)) continue;
      const texts = [];
      for (let c = el.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 3 && c.textContent.trim()) texts.push(c);
      }
      if (texts.length < 2) continue;
      const full = norm(el.textContent);
      const zh = WHOLE[full] !== undefined ? WHOLE[full] : TEXTS[full];
      if (zh === undefined) continue;
      if (norm(el.textContent) === zh) continue;
      if (!origText.has(texts[0])) origText.set(texts[0], texts[0].nodeValue);
      texts[0].nodeValue = zh;
      for (let k = 1; k < texts.length; k++) texts[k].nodeValue = '';
      count++;
    }
    return count;
  }

  function apply() {
    if (paused || !document.body) return;
    const now = Date.now();
    let whole = 0;
    try {
      // 整句扫描最贵，最多 1.5 秒一次
      if (now - lastWhole >= 1500) { whole = applyWhole(); lastWhole = now; }
      lastRun = { whole, text: applyText(), attr: applyAttrs() };
    } catch (e) {
      lastRun = { text: 0, attr: 0, whole: 0, error: String(e && e.message) };
    }
  }

  function schedule() {
    if (paused) return;
    clearTimeout(debounce);
    debounce = setTimeout(apply, 120);
  }

  function stats() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node, total = 0, zh = 0, en = 0;
    const samples = [];
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent || parent.closest(SKIP)) continue;
      const t = (node.nodeValue || '').trim();
      if (!t || t.length < 2) continue;
      total++;
      if (cjk(t)) zh++;
      else if (/[A-Za-z]/.test(t)) {
        en++;
        if (samples.length < 20) samples.push(t.slice(0, 80));
      }
    }
    return { total, zh, en, samples, lastRun };
  }

  function harvest() {
    const map = new Map(seen);
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent || parent.closest(SKIP)) continue;
      const t = (node.nodeValue || '').trim();
      if (!t || t.length < 2 || t.length > 160) continue;
      if (cjk(t) || !/[A-Za-z]/.test(t)) continue;
      map.set(t, (map.get(t) || 0) + 1);
    }
    const attrs = document.querySelectorAll('[placeholder],[aria-label],[title]');
    for (let i = 0; i < attrs.length; i++) {
      for (let j = 0; j < 3; j++) {
        const v = attrs[i].getAttribute(['placeholder', 'aria-label', 'title'][j]);
        if (!v || cjk(v) || !/[A-Za-z]/.test(v)) continue;
        map.set(v, (map.get(v) || 0) + 1);
      }
    }
    return [...map.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([s, c]) => ({ s, c }));
  }

  function seenList() {
    return [...seen.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([s, c]) => ({ s, c }));
  }

  function takeSeen() {
    const out = seenPending.splice(0, seenPending.length);
    return out.map((s) => ({ s, c: seen.get(s) || 1 }));
  }

  function restore() {
    paused = true;
    for (const [node, raw] of origText) {
      try { node.nodeValue = raw; } catch (e) {}
    }
    for (const [el, rec] of origAttr) {
      for (const a in rec) {
        try { el.setAttribute(a, rec[a]); } catch (e) {}
      }
    }
    origText.clear();
    origAttr.clear();
  }

  function toggle() {
    if (paused) {
      paused = false;
      apply();
      return 'on';
    }
    restore();
    return 'off';
  }

  function reload(d) {
    load(d);
    paused = false;
    apply();
    return 'reloaded';
  }

  function boot() {
    if (!document.body) { setTimeout(boot, 50); return; }
    if (observer) observer.disconnect();
    observer = new MutationObserver(schedule);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRS
    });
    if (poll) clearInterval(poll);
    poll = setInterval(() => { if (!paused) apply(); }, 8000);
    apply();
  }

  load(D);
  window.__cpzh = {
    version: VERSION,
    reload,
    stats,
    harvest,
    seen: seenList,
    takeSeen,
    restore,
    toggle,
    ping: () => (paused ? 'paused' : 'ok')
  };
  boot();
  return 'installed';
}

function dictData(dict) {
  return {
    texts: dict.texts || {},
    textPatterns: dict.textPatterns || [],
    attrs: dict.attrs || {},
    attrPatterns: dict.attrPatterns || [],
    whole: dict.wholeElements || {}
  };
}

function buildPayload(dict) {
  return '(' + pageMain.toString() + ')(' + JSON.stringify(dictData(dict)) + ')';
}

function normalize(s) {
  return String(s)
    .replace(/\u00a0/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function makeMatcher(dict) {
  const texts = dict.texts || {};
  const tpa = (dict.textPatterns || []).map(([p, r, f]) => [new RegExp(p, f || ''), r]);
  return function translate(raw) {
    const n = normalize(raw);
    if (!n || /[\u4e00-\u9fff]/.test(n)) return null;
    if (texts[n] !== undefined) return texts[n];
    for (const [re, rep] of tpa) {
      if (re.test(n)) {
        const out = n.replace(re, rep);
        if (out !== n) return out;
      }
    }
    return null;
  };
}

module.exports = { buildPayload, dictData, normalize, makeMatcher, pageMain };
