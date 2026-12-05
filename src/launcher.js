'use strict';

const fs = require('fs');
const path = require('path');
const { spawn, execFile } = require('child_process');

const POLICY_KEY = 'HKCU\\SOFTWARE\\Policies\\Microsoft\\Edge\\WebView2\\AdditionalBrowserArguments';
const POLICY_KEY_HKLM = 'HKLM\\SOFTWARE\\Policies\\Microsoft\\Edge\\WebView2\\AdditionalBrowserArguments';
const POLICY_VALUE = 'github.exe';
const EXE_NAME = 'github.exe';

function run(cmd, args, timeout = 8000) {
  return new Promise((resolve) => {
    try {
      execFile(cmd, args, { windowsHide: true, timeout }, (err, stdout, stderr) => {
        resolve({ ok: !err, stdout: stdout || '', stderr: stderr || '', error: err || null });
      });
    } catch (e) {
      resolve({ ok: false, stdout: '', stderr: '', error: e });
    }
  });
}

const CONFIG_PATH = path.join(__dirname, '..', 'config.json');

function loadConfig() {
  try { return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')); } catch (e) { return {}; }
}

function saveConfig(patch) {
  const next = Object.assign(loadConfig(), patch);
  try { fs.writeFileSync(CONFIG_PATH, JSON.stringify(next, null, 2) + '\n'); } catch (e) {}
}

function candidates() {
  return [
    process.env.COPILOT_ZH_APP,
    'D:\\GitHub Copilot\\github.exe',
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs', 'GitHub Copilot', 'github.exe'),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'GitHub Copilot', 'github.exe'),
    process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, 'GitHub Copilot', 'github.exe'),
    process.env['PROGRAMFILES(X86)'] && path.join(process.env['PROGRAMFILES(X86)'], 'GitHub Copilot', 'github.exe')
  ].filter(Boolean);
}

async function runningPath() {
  const ps = "(Get-Process github -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Path)";
  const r = await run('powershell.exe', ['-NoProfile', '-Command', ps], 8000);
  const p = (r.stdout || '').trim();
  return r.ok && p && fs.existsSync(p) ? p : null;
}

async function registryPath() {
  const ps = "Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like '*Copilot*' } | Select-Object -First 1 -ExpandProperty InstallLocation";
  const r = await run('powershell.exe', ['-NoProfile', '-Command', ps], 12000);
  const dir = (r.stdout || '').trim();
  if (!r.ok || !dir) return null;
  const exe = path.join(dir, 'github.exe');
  return fs.existsSync(exe) ? exe : null;
}

// 依次尝试：环境变量 → 上次记住的位置 → 正在运行的进程 → 常见目录 → 安装记录
async function resolveApp() {
  const cfg = loadConfig();
  if (cfg.app && fs.existsSync(cfg.app)) return cfg.app;

  const rp = await runningPath();
  if (rp) { saveConfig({ app: rp }); return rp; }

  for (const p of candidates()) {
    try {
      if (fs.existsSync(p)) { saveConfig({ app: p }); return p; }
    } catch (e) {}
  }

  const reg = await registryPath();
  if (reg) { saveConfig({ app: reg }); return reg; }

  return null;
}

async function isRunning() {
  const r = await run('tasklist', ['/FI', 'IMAGENAME eq ' + EXE_NAME, '/NH']);
  return r.ok && r.stdout.toLowerCase().includes(EXE_NAME);
}

async function readPolicy() {
  const r = await run('reg', ['query', POLICY_KEY, '/v', POLICY_VALUE]);
  if (!r.ok) return null;
  const m = r.stdout.match(/REG_SZ\s+(.+)/);
  return m ? m[1].trim() : null;
}

async function readPolicyHklm() {
  const r = await run('reg', ['query', POLICY_KEY_HKLM, '/v', POLICY_VALUE]);
  if (!r.ok) return null;
  const m = r.stdout.match(/REG_SZ\s+(.+)/);
  return m ? m[1].trim() : null;
}

function policyValue(port) {
  return '--remote-debugging-port=' + port + ' --lang=zh-CN';
}

async function writePolicy(port) {
  const value = policyValue(port);
  const r = await run('reg', ['add', POLICY_KEY, '/v', POLICY_VALUE, '/t', 'REG_SZ', '/d', value, '/f']);
  return { ok: r.ok, value, error: r.error };
}

function policyCovers(value, port) {
  if (!value) return false;
  return new RegExp('--remote-debugging-port=' + port + '(\\s|$)').test(value);
}

function policyHasLang(value) {
  return !!value && /--lang=zh-CN/i.test(value);
}

function launch(app) {
  try {
    const child = spawn(app, [], { detached: true, stdio: 'ignore', windowsHide: false });
    child.unref();
    return child.pid;
  } catch (e) {
    return null;
  }
}

function version(app) {
  return new Promise((resolve) => {
    const ps = [
      '-NoProfile',
      '-Command',
      "$v=(Get-Item '" + app.replace(/'/g, "''") + "').VersionInfo; Write-Output ($v.FileVersion)"
    ];
    try {
      execFile('powershell.exe', ps, { windowsHide: true, timeout: 8000 }, (err, stdout) => {
        resolve(err ? null : String(stdout || '').trim());
      });
    } catch (e) {
      resolve(null);
    }
  });
}

module.exports = {
  POLICY_KEY,
  POLICY_KEY_HKLM,
  POLICY_VALUE,
  EXE_NAME,
  CONFIG_PATH,
  run,
  loadConfig,
  saveConfig,
  resolveApp,
  isRunning,
  readPolicy,
  readPolicyHklm,
  writePolicy,
  policyCovers,
  policyHasLang,
  launch,
  version
};
