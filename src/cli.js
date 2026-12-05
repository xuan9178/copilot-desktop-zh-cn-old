#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const cdp = require('./cdp');
const L = require('./launcher');
const { loadDictionary, Session, sleep, ROOT } = require('./injector');
const { buildPayload, dictData } = require('./payload');

const PORT = Number(process.env.CPZH_PORT || 9222);
let APP = null;
const LOG = path.join(ROOT, '运行日志.txt');
const PID_FILE = path.join(ROOT, 'injector.pid');

function writePid() {
  try { fs.writeFileSync(PID_FILE, String(process.pid)); } catch (e) {}
}
function clearPid() {
  try { fs.unlinkSync(PID_FILE); } catch (e) {}
}
function readPid() {
  try { return Number(fs.readFileSync(PID_FILE, 'utf8').trim()) || null; } catch (e) { return null; }
}
function pidAlive(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return false; }
}

function logLine(s) {
  try { fs.appendFileSync(LOG, s + '\n'); } catch (e) {}
}
function line(s) { console.log(s); logLine(s); }
function ok(s) { line('  [OK]   ' + s); }
function bad(s) { line('  [FAIL] ' + s); }
function warn(s) { line('  [WARN] ' + s); }

async function webviewArgs() {
  const ps = "Get-CimInstance Win32_Process -Filter \"Name='msedgewebview2.exe'\" | Select-Object -ExpandProperty CommandLine";
  const r = await L.run('powershell.exe', ['-NoProfile', '-Command', ps], 15000);
  if (!r.ok) return null;
  return r.stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
}

function printHklmHint() {
  line('');
  line('  用户级策略写入失败，请用管理员终端执行一次：');
  line('  reg add "HKLM\\SOFTWARE\\Policies\\Microsoft\\Edge\\WebView2\\AdditionalBrowserArguments" /v github.exe /t REG_SZ /d "--remote-debugging-port=' + PORT + ' --lang=zh-CN" /f');
  line('');
}

async function cmdStart() {
  let dict;
  try { dict = loadDictionary(); } catch (e) { bad('词典读取失败：' + e.message); return 1; }
  const payload = buildPayload(dict);

  line('Copilot 中文层 v0.1.1');
  line('  词典：' + Object.keys(dict.texts).length + ' 条文本 / ' + Object.keys(dict.attrs).length + ' 条属性');
  line('  端口：' + PORT);
  line('');

  const runningPid = readPid();
  if (runningPid && runningPid !== process.pid && pidAlive(runningPid)) {
    ok('已经有一个汉化进程在运行（PID ' + runningPid + '），不重复启动。');
    line('  要重启，先双击 停止.vbs。');
    return 0;
  }

  if (!APP) {
    bad('找不到 Copilot。');
    line('  先把 Copilot 打开一次，再运行本程序；');
    line('  或者手动指定位置：set COPILOT_ZH_APP=D:\\...\\github.exe');
    return 1;
  }
  ok('应用：' + APP);
  writePid();

  let ver = await cdp.getVersion(PORT);
  if (!ver && await L.isRunning()) {
    line('  Copilot 已在运行，等待调试端口（最多 30 秒）…');
    ver = await cdp.waitForPort(PORT, 30000, () => process.stdout.write('.'));
    line('');
  }

  if (ver) {
    ok('调试端口已开启：' + (ver.Browser || 'unknown'));
  } else {
    if (await L.isRunning()) {
      bad('Copilot 正在运行，但没有调试端口。');
      line('  请完全退出 Copilot（含托盘图标）后重新运行本程序。');
      clearPid();
      return 2;
    }
    const polHklm = await L.readPolicyHklm();
    const pol = await L.readPolicy();
    if (L.policyCovers(polHklm, PORT)) {
      ok('机器级设置已存在：' + polHklm);
      if (!L.policyHasLang(polHklm)) {
        warn('机器级设置缺少中文参数，系统右键菜单可能还是英文。');
        line('  请重新双击 管理员运行.cmd 更新设置。');
      }
    } else if (L.policyCovers(pol, PORT) && L.policyHasLang(pol)) {
      ok('用户级设置已存在：' + pol);
    } else {
      const w = await L.writePolicy(PORT);
      if (!w.ok) {
        bad('写入用户级设置失败。');
        printHklmHint();
        clearPid();
        return 3;
      }
      ok('已写入用户级设置：' + w.value);
    }
    line('  启动 Copilot…');
    L.launch(APP);
    const v = await cdp.waitForPort(PORT, 60000, () => process.stdout.write('.'));
    line('');
    if (!v) {
      bad('60 秒内调试端口没有打开。');
      line('  1) 先完全退出 Copilot（含托盘），再运行一次');
      line('  2) 双击 管理员运行.cmd（会弹一次“是否允许”，点“是”）');
      line('  3) 运行 诊断.cmd，把 doctor-output.txt 发我');
      clearPid();
      return 4;
    }
    ok('调试端口已开启：' + (v.Browser || 'unknown'));
  }

  const session = new Session(PORT, payload, (m) => line('[注入] ' + m));
  await session.tick();
  const timer = setInterval(() => { session.tick().catch(() => {}); }, 5000);
  line('');
  line('汉化已生效。保持此窗口打开；关闭窗口后刷新页面会恢复英文。');
  line('按 Ctrl+C 退出。');
  return new Promise(() => {
    process.on('SIGINT', () => {
      clearInterval(timer);
      session.stop();
      clearPid();
      process.exit(0);
    });
    process.on('exit', clearPid);
  });
}

async function cmdDoctor() {
  line('Copilot 中文层 · 诊断');
  line('');
  line('1) 应用');
  if (APP) {
    ok('路径：' + APP);
    const v = await L.version(APP);
    if (v) ok('版本：' + v);
  } else {
    bad('找不到 Copilot');
    line('  先把 Copilot 打开一次，再运行诊断；');
    line('  或者手动指定：set COPILOT_ZH_APP=D:\\...\\github.exe');
  }

  line('');
  line('2) 进程');
  const running = await L.isRunning();
  running ? ok('github.exe 正在运行') : warn('github.exe 未运行');

  line('');
  line('3) 设置');
  const polCu = await L.readPolicy();
  const polHk = await L.readPolicyHklm();
  if (polCu) ok('用户级：' + polCu);
  else warn('用户级：没有');
  if (polHk) ok('机器级：' + polHk);
  else warn('机器级：没有');

  line('');
  line('4) 调试端口');
  const ver = await cdp.getVersion(PORT);
  if (ver) {
    ok('127.0.0.1:' + PORT + ' 已响应');
    ok('Browser：' + (ver.Browser || 'unknown'));
  } else {
    bad('127.0.0.1:' + PORT + ' 无响应');
  }

  line('');
  line('4.5) Copilot 的浏览器进程参数');
  const allArgs = await webviewArgs();
  const args = (allArgs || []).filter((a) => /com\.github\.githubapp|GitHub Copilot|github\.exe/i.test(a));
  if (!args.length) {
    warn('没有找到 Copilot 的浏览器进程（Copilot 没在运行？）');
  } else {
    const withPort = args.filter((a) => a.includes('--remote-debugging-port'));
    if (withPort.length) ok('有 ' + withPort.length + ' 个进程带调试端口参数');
    else warn('进程参数里没有调试端口 —— 设置没被读到');
    line('  样例：' + args[0].slice(0, 240));
  }

  line('');
  line('5) 页面');
  const targets = await cdp.getTargets(PORT);
  if (!targets.length) {
    bad('拿不到页面列表');
  } else {
    for (const t of targets) line('  - [' + t.type + '] ' + (t.title || '') + ' | ' + (t.url || ''));
    const page = cdp.pickPage(targets);
    if (page) {
      try {
        const client = await cdp.CDP.attach(page.webSocketDebuggerUrl);
        const title = await client.evaluate('document.title');
        const stats = await client.evaluate('window.__cpzh ? JSON.stringify(window.__cpzh.stats()) : null');
        ok('可执行 JS，标题：' + title);
        if (stats) ok('注入状态：' + stats);
        else warn('尚未注入（运行 start 即可）');
        client.close();
      } catch (e) {
        bad('页面连接失败：' + e.message);
      }
    }
  }

  line('');
  line('结论');
  if (ver && targets.length) line('  可以注入。运行 node src/cli.js start');
  else if (polCu || polHk) line('  设置写了但端口没开：先完全退出 Copilot 再启动；还不行就双击 诊断.cmd，把 doctor-output.txt 发我');
  else line('  先运行 启动.cmd；不行就双击 管理员运行.cmd');
  return 0;
}

async function cmdHarvest() {
  const a = await attachOrFail();
  if (!a) return 1;
  const payload = buildPayload(loadDictionary());
  await a.client.evaluate(payload);
  const raw = await a.client.evaluate('JSON.stringify(window.__cpzh.harvest())');
  const list = JSON.parse(raw || '[]');
  const out = path.join(ROOT, 'harvest.json');

  const merged = new Map();
  try {
    const old = JSON.parse(fs.readFileSync(out, 'utf8'));
    if (Array.isArray(old)) for (const x of old) if (x && x.s) merged.set(x.s, x.c || 1);
  } catch (e) {}
  for (const x of list) if (x && x.s) merged.set(x.s, Math.max(merged.get(x.s) || 0, x.c || 1));

  const arr = [...merged.entries()].sort((x, y) => y[1] - x[1]).map(([s, c]) => ({ s, c }));
  fs.writeFileSync(out, JSON.stringify(arr, null, 2));
  a.client.close();
  ok('已导出 ' + arr.length + ' 条未译文本：' + out);
  line('');
  line('出现频率最高的 30 条：');
  for (const x of arr.slice(0, 30)) line('  ' + String(x.c).padStart(3) + '  ' + x.s);
  return 0;
}

async function cmdReload() {
  const a = await attachOrFail();
  if (!a) return 1;
  const data = dictData(loadDictionary());
  const r = await a.client.evaluate('window.__cpzh ? window.__cpzh.reload(' + JSON.stringify(data) + ') : "not-installed"');
  a.client.close();
  ok('已重新载入词典：' + r);
  return 0;
}

async function cmdRestore() {
  const a = await attachOrFail();
  if (!a) return 1;
  const r = await a.client.evaluate('window.__cpzh ? window.__cpzh.toggle() : "not-installed"');
  a.client.close();
  line('切换结果：' + r);
  return 0;
}

async function attachOrFail() {
  const ver = await cdp.getVersion(PORT);
  if (!ver) {
    bad('调试端口未开启，先运行 node src/cli.js start');
    return null;
  }
  const a = await require('./injector').attach(PORT);
  if (!a) {
    bad('找不到可注入的页面');
    return null;
  }
  return a;
}

async function main() {
  try { fs.writeFileSync(LOG, '=== ' + new Date().toLocaleString() + ' ===\n'); } catch (e) {}
  APP = process.env.COPILOT_ZH_APP || await L.resolveApp();
  const cmd = process.argv[2] || 'start';
  if (cmd === 'start') return cmdStart();
  if (cmd === 'doctor') return cmdDoctor();
  if (cmd === 'harvest') return cmdHarvest();
  if (cmd === 'reload') return cmdReload();
  if (cmd === 'restore') return cmdRestore();
  if (cmd === 'version' || cmd === '--version') {
    line('copilot-zh 0.1.1');
    return 0;
  }
  line('用法：node src/cli.js [start|doctor|harvest|reload|restore|version]');
  return 0;
}

main().then((code) => {
  process.exit(typeof code === 'number' ? code : 0);
}).catch((e) => {
  const msg = e && e.stack || String(e);
  console.error(msg);
  try { fs.appendFileSync(LOG, msg + '\n'); } catch (err) {}
  process.exit(1);
});
