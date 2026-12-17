#!/usr/bin/env node
/**
 * Antigravity Enhanced Daemon Wrapper (v2.4.0 · Win10 / Win11 / macOS / Linux)
 * - Delegates cleanly to chuanban core/daemon.mjs (supports --keep-alive, --once, --cleanup-only, --safe-mode)
 * - Zero-Black-Window Windows GUI Launcher (`wscript.exe //B //NoLogo launch_antigravity_auto.vbs`) + 1.5s Post-Update 7890 Proxy+CDP Takeover
 * - Automatic Upstream Chuanban GitHub / Cloudflare R2 Hot-Sync (`autoSyncUpstreamChuanbanIfAvailable`) + Wrapper Self-Heal Shield
 * - Built-in SKILL.md / plugin.json / sidecar.json auto-localizer (builtin + config/skills + config/plugins + ~/.agents/skills)
 * - Third-party plugin:// Sidecar iframe i18n injector
 * - Zero-ASAR AreSet01 5 creative skins (phantom / matcha / doodle / pixel / glass) CDP live bridge
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import { execFile } from 'node:child_process';
import { pathToFileURL } from 'node:url';

process.on('uncaughtException', (err) => {
  try {
    console.error('[Daemon] uncaughtException:', err?.message || err);
  } catch {}
});
process.on('unhandledRejection', (err) => {
  try {
    console.error('[Daemon] unhandledRejection:', err?.message || err);
  } catch {}
});

const HOME = os.homedir();
const SCRIPTS_DIR = path.join(HOME, '.gemini', 'antigravity', 'scripts');
const THEME_PATCH_ROOT = path.join(HOME, '.gemini', 'antigravity', 'theme-patch');
const CORE_DAEMON_PATH = path.join(THEME_PATCH_ROOT, 'core', 'daemon.mjs');
const CORE_DAEMON_URL = pathToFileURL(CORE_DAEMON_PATH).href;

// Fast-path: skip long-lived bridges only for one-shot / cleanup / safe-mode invocations.
// (`--keep-alive` exits synchronously inside core/daemon.mjs if already running, or stays alive as the main daemon if not!)
const CLI_ARGS = process.argv.slice(2);
const IS_SHORT_LIVED_CLI = CLI_ARGS.some(
  (a) => a === '--once' || a === '--cleanup-only' || a === '--safe-mode'
);

await import(CORE_DAEMON_URL);

if (!IS_SHORT_LIVED_CLI) {
  const IS_WIN = process.platform === 'win32';
  const APPDATA = process.env.APPDATA || path.join(HOME, 'AppData', 'Roaming');
  const LOCALAPPDATA = process.env.LOCALAPPDATA || path.join(HOME, 'AppData', 'Local');
  const SYSTEM_ROOT = process.env.SystemRoot || 'C:\\Windows';
  const POWERSHELL_EXE = path.join(SYSTEM_ROOT, 'System32\\WindowsPowerShell\\v1.0\\powershell.exe');
  const WSCRIPT_EXE = path.join(SYSTEM_ROOT, 'System32\\wscript.exe');
  const LAUNCHER_PS1 = path.join(SCRIPTS_DIR, 'launch_antigravity_auto.ps1');
  const LAUNCHER_VBS = path.join(SCRIPTS_DIR, 'launch_antigravity_auto.vbs');
  const ENHANCED_SELF = path.join(SCRIPTS_DIR, 'antigravity-enhanced-daemon.mjs');
  const WRAPPER_TARGET = path.join(SCRIPTS_DIR, 'antigravity-font-daemon.mjs');
  const ANTIGRAVITY_EXE = path.join(LOCALAPPDATA, 'Programs', 'antigravity', 'Antigravity.exe');
  const ANTIGRAVITY_ASAR = path.join(LOCALAPPDATA, 'Programs', 'antigravity', 'resources', 'app.asar');
  const USER_CONFIG_PATH = path.join(THEME_PATCH_ROOT, 'user', 'config.json');
  const USER_I18N_PATH = path.join(THEME_PATCH_ROOT, 'user', 'i18n.override.json');
  const CORE_I18N_PATH = path.join(THEME_PATCH_ROOT, 'core', 'i18n.json');
  const DEVTOOLS_PORT_FILE = IS_WIN
    ? path.join(APPDATA, 'Antigravity', 'DevToolsActivePort')
    : process.platform === 'darwin'
      ? path.join(HOME, 'Library', 'Application Support', 'Antigravity', 'DevToolsActivePort')
      : path.join(process.env.XDG_CONFIG_HOME || path.join(HOME, '.config'), 'Antigravity', 'DevToolsActivePort');

  function getPortFileInfo() {
    try {
      if (!fs.existsSync(DEVTOOLS_PORT_FILE)) return null;
      const st = fs.statSync(DEVTOOLS_PORT_FILE);
      const firstLine = fs.readFileSync(DEVTOOLS_PORT_FILE, 'utf8').trim().split(/\r?\n/)[0];
      const port = parseInt(firstLine, 10);
      if (!Number.isFinite(port) || port <= 0) return null;
      return { sig: `${st.mtimeMs}:${port}`, port };
    } catch {
      return null;
    }
  }

  function isTcpListening(host, port, timeoutMs = 300) {
    return new Promise((resolve) => {
      const sock = new net.Socket();
      let done = false;
      const finish = (ok) => {
        if (done) return;
        done = true;
        sock.destroy();
        resolve(ok);
      };
      sock.setTimeout(timeoutMs);
      sock.once('connect', () => finish(true));
      sock.once('error', () => finish(false));
      sock.once('timeout', () => finish(false));
      sock.connect(port, host);
    });
  }

  // Self-shield: keep antigravity-enhanced-daemon.mjs & antigravity-font-daemon.mjs in sync
  function ensureWrapperShieldIntact() {
    try {
      if (fs.existsSync(ENHANCED_SELF)) {
        const masterStat = fs.statSync(ENHANCED_SELF);
        if (masterStat.size >= 4096) {
          const curStat = fs.existsSync(WRAPPER_TARGET) ? fs.statSync(WRAPPER_TARGET) : null;
          if (!curStat || curStat.size < 4096) {
            fs.copyFileSync(ENHANCED_SELF, WRAPPER_TARGET);
          }
        }
      }
    } catch {}
  }

  // 1. Dynamic safe loader for localize-local-skills.mjs
  let lastAppPkgSig = '';
  async function ensureLocalSkillsLocalized(force = false) {
    let curSig = 'none';
    try {
      const bin = IS_WIN && fs.existsSync(ANTIGRAVITY_ASAR) ? ANTIGRAVITY_ASAR : IS_WIN && fs.existsSync(ANTIGRAVITY_EXE) ? ANTIGRAVITY_EXE : '';
      const binSt = bin ? fs.statSync(bin) : { mtimeMs: 0, size: 0 };
      const i18nSt = fs.existsSync(USER_I18N_PATH) ? fs.statSync(USER_I18N_PATH) : { mtimeMs: 0, size: 0 };
      const dirMtimes = [
        path.join(HOME, '.gemini', 'antigravity', 'builtin'),
        path.join(HOME, '.gemini', 'config', 'skills'),
        path.join(HOME, '.gemini', 'config', 'plugins'),
        path.join(HOME, '.agents', 'skills')
      ]
        .map((d) => (fs.existsSync(d) ? Math.round(fs.statSync(d).mtimeMs) : 0))
        .join(',');
      curSig = `${binSt.mtimeMs}:${binSt.size}|${i18nSt.mtimeMs}:${i18nSt.size}|${dirMtimes}`;
    } catch {}
    if (!force && lastAppPkgSig && curSig === lastAppPkgSig) return;
    lastAppPkgSig = curSig;

    try {
      const locScript = path.join(THEME_PATCH_ROOT, 'scripts', 'localize-local-skills.mjs');
      if (fs.existsSync(locScript)) {
        const mod = await import(`${pathToFileURL(locScript).href}?t=${Date.now()}`).catch(() => null);
        if (mod && typeof mod.localizeAllLocalSkills === 'function') {
          const count = mod.localizeAllLocalSkills(undefined, true);
          if (count > 0) {
            console.log(`[SelfHeal] Localized ${count} local skill/plugin/sidecar manifests.`);
          }
        }
      }
    } catch {}
  }

  // 2. Windows Zero-Black-Window GUI Shortcut Healer (`wscript.exe //B //NoLogo launch_antigravity_auto.vbs`) + 1.5s Proxy+CDP Relay
  let lastHealedExeSig = '';
  let isHealingWinShortcuts = false;
  function healWinProxyShortcutsIfUpdated(curExeSig, force = false) {
    if (!IS_WIN || isHealingWinShortcuts || !fs.existsSync(LAUNCHER_VBS) || !fs.existsSync(ANTIGRAVITY_EXE) || !fs.existsSync(POWERSHELL_EXE)) return;
    if (!force && curExeSig && curExeSig === lastHealedExeSig) return;
    isHealingWinShortcuts = true;
    const escVbs = LAUNCHER_VBS.replace(/'/g, "''");
    const escWscript = WSCRIPT_EXE.replace(/'/g, "''");
    const escExe = ANTIGRAVITY_EXE.replace(/'/g, "''");
    const escHome = HOME.replace(/'/g, "''");
    const psHeal = [
      `$ErrorActionPreference = 'SilentlyContinue'`,
      `$wsh = New-Object -ComObject WScript.Shell`,
      `$dirs = @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'), (Join-Path $env:APPDATA 'Microsoft\\Internet Explorer\\Quick Launch\\User Pinned\\TaskBar')) | Where-Object { $_ -and (Test-Path -LiteralPath $_) }`,
      `foreach ($d in $dirs) {`,
      `  Get-ChildItem -LiteralPath $d -Filter '*Antigravity*.lnk' -File -Recurse -Depth 2 -ErrorAction SilentlyContinue | Where-Object { $_.Name -notmatch 'Debug-Chrome|Insiders' } | ForEach-Object {`,
      `    $sc = $wsh.CreateShortcut($_.FullName)`,
      `    $leaf = [IO.Path]::GetFileName([string]$sc.TargetPath)`,
      `    if ($leaf -ieq 'Antigravity.exe' -or ([string]$sc.Arguments -match 'launch_antigravity_auto\\.(ps1|vbs)')) {`,
      `      $wantArgs = '//B //NoLogo "' + '${escVbs}' + '"'`,
      `      if ($sc.TargetPath -notmatch 'wscript\\.exe$' -or $sc.Arguments -ne $wantArgs) {`,
      `        $sc.TargetPath = '${escWscript}'`,
      `        $sc.Arguments = $wantArgs`,
      `        $sc.WorkingDirectory = '${escHome}'`,
      `        $sc.IconLocation = '${escExe},0'`,
      `        $sc.WindowStyle = 7`,
      `        $sc.Save()`,
      `      }`,
      `    }`,
      `  }`,
      `}`
    ].join('\n');
    execFile(
      POWERSHELL_EXE,
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psHeal],
      { windowsHide: true, timeout: 10000 },
      (err) => {
        isHealingWinShortcuts = false;
        if (!err && curExeSig) lastHealedExeSig = curExeSig;
      }
    );
  }

  let isCheckingWinProc = false;
  let lastRelaunchTs = 0;
  let verifiedSessionSig = '';
  const exemptedPids = new Set();

  async function ensureWinProxiedProcessIfNeeded() {
    if (!IS_WIN || isCheckingWinProc || !fs.existsSync(LAUNCHER_PS1) || !fs.existsSync(POWERSHELL_EXE)) return;

    ensureWrapperShieldIntact();

    let exeSig = '';
    try {
      if (fs.existsSync(ANTIGRAVITY_EXE)) {
        const st = fs.statSync(ANTIGRAVITY_EXE);
        exeSig = `${Math.round(st.mtimeMs)}:${st.size}`;
      }
    } catch {}

    if (exeSig && exeSig !== lastHealedExeSig) {
      healWinProxyShortcutsIfUpdated(exeSig);
    }

    if (Date.now() - lastRelaunchTs < 18000) return;

    const portInfo = getPortFileInfo();
    const cdpUp = portInfo ? await isTcpListening('127.0.0.1', portInfo.port, 220) : false;
    const candidateSig = cdpUp && portInfo ? `${exeSig}|${portInfo.sig}` : '';

    if (candidateSig && candidateSig === verifiedSessionSig) {
      return;
    }

    const proxy7890Up = await isTcpListening('127.0.0.1', 7890, 220);
    if (!proxy7890Up && cdpUp) {
      if (candidateSig) verifiedSessionSig = candidateSig;
      return;
    }

    isCheckingWinProc = true;
    try {
      const psCheck = [
        `$upd = Get-Process -Name 'AntigravitySetup*','_iu*' -ErrorAction SilentlyContinue`,
        `if ($upd) { Write-Output '{"updating":true}'; exit 0 }`,
        `$now = Get-Date`,
        `$list = @(Get-CimInstance Win32_Process -Filter "Name='Antigravity.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine -notmatch '--type=' -and $_.CommandLine -notmatch '--uninstall' -and $_.CommandLine -notmatch 'sidecars/' -and $_.CommandLine -notmatch 'sidecar_sdk' -and $_.CommandLine -notmatch '--import=' } | ForEach-Object {`,
        `  $age = if ($_.CreationDate) { [math]::Round(($now - $_.CreationDate).TotalSeconds, 1) } else { 0 }`,
        `  [pscustomobject]@{ ProcessId = $_.ProcessId; CommandLine = $_.CommandLine; AgeSec = $age }`,
        `})`,
        `@{ updating = $false; procs = $list } | ConvertTo-Json -Compress -Depth 3`
      ].join('\n');

      execFile(
        POWERSHELL_EXE,
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psCheck],
        { windowsHide: true, timeout: 6000 },
        (err, stdout) => {
          isCheckingWinProc = false;
          if (err || !stdout || !stdout.trim()) return;
          try {
            const parsed = JSON.parse(stdout.trim());
            if (parsed.updating) return;
            const rawList = Array.isArray(parsed.procs) ? parsed.procs : parsed.procs ? [parsed.procs] : [];
            const list = rawList.filter((p) => p && p.ProcessId && typeof p.CommandLine === 'string');
            if (!list.length) return;

            const needFix = list.filter((p) => {
              if (exemptedPids.has(Number(p.ProcessId))) return false;
              const hasCdp = p.CommandLine.includes('--remote-debugging-port');
              const hasProxy = p.CommandLine.includes('--proxy-server=');
              return !hasCdp || (proxy7890Up && !hasProxy);
            });

            if (needFix.length === 0) {
              if (candidateSig) verifiedSessionSig = candidateSig;
              return;
            }

            const freshTargets = needFix.filter((p) => Number(p.AgeSec || 0) <= 45);
            for (const old of needFix) {
              if (Number(old.AgeSec || 0) > 45) exemptedPids.add(Number(old.ProcessId));
            }
            if (freshTargets.length > 0 && freshTargets.length === list.length) {
              lastRelaunchTs = Date.now();
              verifiedSessionSig = '';
              const pids = freshTargets.map((p) => Number(p.ProcessId)).filter(Boolean);
              const launchInvoke = fs.existsSync(LAUNCHER_VBS)
                ? `Start-Process -FilePath '${WSCRIPT_EXE.replace(/'/g, "''")}' -ArgumentList '//B','//NoLogo','"${LAUNCHER_VBS.replace(/'/g, "''")}"'`
                : `& '${LAUNCHER_PS1.replace(/'/g, "''")}'`;
              const relaunchCmd = [
                `foreach ($id in @(${pids.join(',')})) {`,
                `  $gp = Get-Process -Id $id -ErrorAction SilentlyContinue`,
                `  if ($gp) { [void]$gp.CloseMainWindow(); if (-not $gp.WaitForExit(900)) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue } }`,
                `}`,
                `Start-Sleep -Milliseconds 350`,
                launchInvoke
              ].join('; ');
              execFile(
                POWERSHELL_EXE,
                ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-Command', relaunchCmd],
                { windowsHide: true, timeout: 15000 },
                () => {}
              );
            }
          } catch {}
        }
      );
    } catch {
      isCheckingWinProc = false;
    }
  }

  // 2.5 Automatic Upstream Chuanban GitHub / R2 Hot-Sync (keeps core/* up to date while preserving wrapper, proxy & custom user layer)
  let isSyncingUpstream = false;
  async function autoSyncUpstreamChuanbanIfAvailable() {
    if (isSyncingUpstream) return;
    const installMjs = path.join(THEME_PATCH_ROOT, 'install.mjs');
    if (!fs.existsSync(installMjs)) return;
    try {
      if (fs.existsSync(USER_CONFIG_PATH)) {
        const cfg = JSON.parse(fs.readFileSync(USER_CONFIG_PATH, 'utf8'));
        if (cfg?.modules?.updateCheck === false) return;
      }
    } catch {}

    isSyncingUpstream = true;
    try {
      const proxy7890Up = await isTcpListening('127.0.0.1', 7890, 220);
      const childEnv = Object.assign({}, process.env);
      if (proxy7890Up) {
        childEnv.HTTP_PROXY = 'http://127.0.0.1:7890';
        childEnv.HTTPS_PROXY = 'http://127.0.0.1:7890';
        childEnv.NO_PROXY = 'localhost,127.0.0.1,::1';
      }

      const checkOut = await new Promise((resolve) => {
        execFile(
          process.execPath,
          ['--disable-warning=ExperimentalWarning', installMjs, 'upgrade', '--check', '--target-dir', THEME_PATCH_ROOT],
          { cwd: THEME_PATCH_ROOT, env: childEnv, windowsHide: true, timeout: 25000 },
          (err, stdout) => resolve(err ? '' : String(stdout || ''))
        );
      });

      const jsonMatch = checkOut.match(/\{[\s\S]*\}$/);
      if (!jsonMatch) return;
      const status = JSON.parse(jsonMatch[0]);
      const hasNewCompatible = Boolean(
        (status.updateAvailable || status.available) &&
        !status.incompatibleHost &&
        !status.incompatibleNode
      );
      if (!hasNewCompatible) {
        // Even if already at latest core (e.g. user clicked manual "立即热升级" in UI), ensure owner GitHub repo is synced
        try {
          const syncRepoScript = path.join(THEME_PATCH_ROOT, 'scripts', 'sync-public-github-repo.mjs');
          if (fs.existsSync(syncRepoScript)) {
            const syncMod = await import(`${pathToFileURL(syncRepoScript).href}?t=${Date.now()}`).catch(() => null);
            if (syncMod && typeof syncMod.syncUpstreamToOwnerGithub === 'function') {
              await syncMod.syncUpstreamToOwnerGithub();
            }
          }
        } catch {}
        return;
      }

      console.log(`[AutoSync] New upstream chuanban release detected (${status.currentVersion || status.current} -> ${status.latestVersion || status.latest}). Syncing...`);
      const upgOk = await new Promise((resolve) => {
        execFile(
          process.execPath,
          ['--disable-warning=ExperimentalWarning', installMjs, 'upgrade', '--target-dir', THEME_PATCH_ROOT],
          { cwd: THEME_PATCH_ROOT, env: childEnv, windowsHide: true, timeout: 120000 },
          (err) => resolve(!err)
        );
      });

      // Immediately restore wrapper shield & Windows proxy config after upstream upgrade
      ensureWrapperShieldIntact();
      if (IS_WIN && fs.existsSync(LAUNCHER_PS1) && fs.existsSync(USER_CONFIG_PATH)) {
        try {
          const cfg = JSON.parse(fs.readFileSync(USER_CONFIG_PATH, 'utf8'));
          if (cfg && cfg.modules && cfg.modules.cdpAutoRelaunch !== false) {
            cfg.modules.cdpAutoRelaunch = false;
            fs.writeFileSync(USER_CONFIG_PATH, JSON.stringify(cfg, null, 2) + '\n', 'utf8');
          }
        } catch {}
        healWinProxyShortcutsIfUpdated('', true);
      }
      await ensureLocalSkillsLocalized(true);

      // Automatically commit & push the new chuanban version to owner's public GitHub repo if present
      if (upgOk) {
        try {
          const syncRepoScript = path.join(THEME_PATCH_ROOT, 'scripts', 'sync-public-github-repo.mjs');
          if (fs.existsSync(syncRepoScript)) {
            const syncMod = await import(`${pathToFileURL(syncRepoScript).href}?t=${Date.now()}`).catch(() => null);
            if (syncMod && typeof syncMod.syncUpstreamToOwnerGithub === 'function') {
              const syncRes = await syncMod.syncUpstreamToOwnerGithub();
              if (syncRes?.changed && syncRes?.ok) {
                console.log(`[AutoSync] Pushed new chuanban v${syncRes.coreVersion} to owner GitHub repo.`);
              }
            }
          }
        } catch {}
        console.log('[AutoSync] Upstream chuanban core upgraded cleanly; handing off to watchdog for fresh reload.');
        setTimeout(() => process.exit(0), 600);
      }
    } catch {} finally {
      isSyncingUpstream = false;
    }
  }

  // 3. Third-party plugin:// Sidecar Iframe I18n Injector
  const attachedSidecars = new Map();
  let sidecarDictSig = '';
  let cachedSidecarPayload = '';

  function buildSidecarInjectPayload() {
    let sig = '';
    try {
      const s1 = fs.existsSync(CORE_I18N_PATH) ? fs.statSync(CORE_I18N_PATH) : { mtimeMs: 0, size: 0 };
      const s2 = fs.existsSync(USER_I18N_PATH) ? fs.statSync(USER_I18N_PATH) : { mtimeMs: 0, size: 0 };
      sig = `${s1.mtimeMs}:${s1.size}|${s2.mtimeMs}:${s2.size}`;
    } catch {}
    if (sig && sig === sidecarDictSig && cachedSidecarPayload) return { sig, script: cachedSidecarPayload };
    sidecarDictSig = sig;

    let dict = {};
    try {
      const c = fs.existsSync(CORE_I18N_PATH) ? JSON.parse(fs.readFileSync(CORE_I18N_PATH, 'utf8')) : {};
      const u = fs.existsSync(USER_I18N_PATH) ? JSON.parse(fs.readFileSync(USER_I18N_PATH, 'utf8')) : {};
      dict = Object.assign({}, c.exact || c, u.exact || u);
      for (const k of Object.keys(dict)) {
        if (k.startsWith('_') || typeof dict[k] !== 'string') delete dict[k];
      }
    } catch {}

    cachedSidecarPayload = `(() => {
      const SIG = ${JSON.stringify(sig)};
      if (window.__ag_sidecar_i18n_sig === SIG) return true;
      window.__ag_sidecar_i18n_sig = SIG;
      const DICT = ${JSON.stringify(dict)};
      window.__ag_sidecar_dict = DICT;
      function trNode(node) {
        if (!node) return;
        if (node.nodeType === 3) {
          const p = node.parentElement;
          if (!p || p.tagName === 'SCRIPT' || p.tagName === 'STYLE' || p.tagName === 'CODE' || p.tagName === 'PRE') return;
          if (p.classList && p.classList.contains('material-icons')) return;
          const raw = node.nodeValue;
          const t = raw && raw.trim();
          if (t && DICT[t]) node.nodeValue = raw.replace(t, DICT[t]);
          return;
        }
        if (node.nodeType !== 1 || node.tagName === 'SCRIPT' || node.tagName === 'STYLE') return;
        for (const a of ['title', 'placeholder', 'aria-label', 'alt']) {
          const v = node.getAttribute && node.getAttribute(a);
          if (v && DICT[v.trim()]) node.setAttribute(a, DICT[v.trim()]);
        }
        const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
        let n;
        while ((n = w.nextNode())) trNode(n);
      }
      if (document.title && DICT[document.title.trim()]) document.title = DICT[document.title.trim()];
      if (document.body) trNode(document.body);
      if (window.__ag_sidecar_mo) { try { window.__ag_sidecar_mo.disconnect(); } catch {} }
      window.__ag_sidecar_mo = new MutationObserver((muts) => {
        for (const m of muts) {
          if (m.type === 'characterData') trNode(m.target);
          else if (m.type === 'childList') { for (const n of m.addedNodes) trNode(n); }
        }
      });
      if (document.documentElement) window.__ag_sidecar_mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
      return true;
    })()`;
    return { sig, script: cachedSidecarPayload };
  }

  let isSyncingSidecars = false;
  async function syncSidecarIframes() {
    if (isSyncingSidecars) return;
    const portInfo = getPortFileInfo();
    if (!portInfo) {
      attachedSidecars.clear();
      return;
    }
    isSyncingSidecars = true;
    try {
      const res = await fetch(`http://127.0.0.1:${portInfo.port}/json/list`, { signal: AbortSignal.timeout(1200) }).catch(() => null);
      if (!res || !res.ok) return;
      const targets = await res.json().catch(() => []);
      const { sig, script } = buildSidecarInjectPayload();
      const liveIds = new Set();

      for (const t of targets) {
        if (t.type !== 'iframe' || !t.webSocketDebuggerUrl) continue;
        const url = String(t.url || '');
        if (
          !url.startsWith('plugin://') ||
          url.includes('swarm--') ||
          url.includes('chuanban-token-analytics') ||
          url.includes('folder-helper') ||
          url.includes('agy-dart')
        ) {
          continue;
        }
        liveIds.add(t.id);
        if (attachedSidecars.get(t.id) === sig) continue;

        await new Promise((resolve) => {
          let done = false;
          const finish = () => { if (!done) { done = true; resolve(); } };
          const timer = setTimeout(finish, 1800);
          try {
            const ws = new WebSocket(t.webSocketDebuggerUrl);
            ws.onopen = () => {
              ws.send(JSON.stringify({ id: 1, method: 'Page.enable' }));
              ws.send(JSON.stringify({ id: 2, method: 'Page.addScriptToEvaluateOnNewDocument', params: { source: script } }));
              ws.send(JSON.stringify({ id: 3, method: 'Runtime.evaluate', params: { expression: script, returnByValue: true } }));
            };
            ws.onmessage = (ev) => {
              try {
                if (JSON.parse(String(ev.data)).id === 3) {
                  attachedSidecars.set(t.id, sig);
                  clearTimeout(timer);
                  ws.close();
                  finish();
                }
              } catch {}
            };
            ws.onerror = () => { clearTimeout(timer); finish(); };
            ws.onclose = () => { clearTimeout(timer); finish(); };
          } catch {
            clearTimeout(timer);
            finish();
          }
        });
      }
      for (const id of attachedSidecars.keys()) {
        if (!liveIds.has(id)) attachedSidecars.delete(id);
      }
    } finally {
      isSyncingSidecars = false;
    }
  }

  // 4. Bundled AreSet01 5 Creative Skins CDP Bridge
  const BUNDLED_ARESET_ROOT = path.join(THEME_PATCH_ROOT, 'themes', 'areset');
  const LEGACY_ARESET_ROOT = path.join(HOME, '.gemini', 'antigravity', 'areset-themes');
  const ARESET_ROOT = fs.existsSync(BUNDLED_ARESET_ROOT) ? BUNDLED_ARESET_ROOT : LEGACY_ARESET_ROOT;
  const ARESET_STATE_FILE = path.join(THEME_PATCH_ROOT, 'user', 'areset-skin.json');
  const VALID_ARESET_SKINS = new Set(['phantom', 'matcha', 'doodle', 'pixel', 'glass']);
  const aresetCssCache = new Map();
  const attachedAresetPages = new Map();

  function readSavedAresetSkin() {
    try {
      if (fs.existsSync(ARESET_STATE_FILE)) {
        const obj = JSON.parse(fs.readFileSync(ARESET_STATE_FILE, 'utf8'));
        if (obj && VALID_ARESET_SKINS.has(obj.skin)) return obj.skin;
      }
    } catch {}
    return 'none';
  }

  function writeSavedAresetSkin(skin) {
    try {
      const clean = VALID_ARESET_SKINS.has(skin) ? skin : 'none';
      fs.writeFileSync(ARESET_STATE_FILE, JSON.stringify({ skin: clean, updatedAt: new Date().toISOString() }, null, 2) + '\n', 'utf8');
    } catch {}
  }

  function unwrapPxThemeLayer(css) {
    let out = css.replace(/@layer\s+px-theme\s*,[^;]+;/g, '');
    let idx = 0;
    while ((idx = out.indexOf('@layer px-theme', idx)) !== -1) {
      const braceStart = out.indexOf('{', idx);
      if (braceStart === -1) break;
      let depth = 1;
      let pos = braceStart + 1;
      while (pos < out.length && depth > 0) {
        if (out[pos] === '{') depth++;
        else if (out[pos] === '}') depth--;
        pos++;
      }
      if (depth === 0) {
        out = out.slice(0, idx) + out.slice(braceStart + 1, pos - 1) + out.slice(pos);
      } else {
        break;
      }
    }
    return out;
  }

  function buildAresetSkinBundle(skin) {
    if (!VALID_ARESET_SKINS.has(skin)) return '';
    const dir = path.join(ARESET_ROOT, `${skin}-theme`);
    const cssFile = path.join(dir, `${skin}.css`);
    if (!fs.existsSync(cssFile)) return '';

    const st = fs.statSync(cssFile);
    const sig = `${skin}:${st.mtimeMs}:${st.size}`;
    if (aresetCssCache.has(sig)) return aresetCssCache.get(sig);

    let fontCss = '';
    const fontDefs = [
      { file: 'fusion-pixel-12px-proportional-sc.woff2', family: 'Fusion Pixel 12px Proportional SC' },
      { file: 'fusion-pixel-12px-monospaced-sc.woff2', family: 'Fusion Pixel 12px Monospaced SC' }
    ];
    for (const f of fontDefs) {
      const fp1 = path.join(dir, 'fonts', f.file);
      const fp2 = path.join(ARESET_ROOT, 'fonts', f.file);
      const fp = fs.existsSync(fp1) ? fp1 : fp2;
      if (fs.existsSync(fp)) {
        const b64 = fs.readFileSync(fp).toString('base64');
        fontCss += `@font-face{font-family:'${f.family}';font-style:normal;font-weight:400;font-display:swap;src:url(data:font/woff2;base64,${b64}) format('woff2');}\n`;
      }
    }
    const fullCss = fontCss + unwrapPxThemeLayer(fs.readFileSync(cssFile, 'utf8'));
    aresetCssCache.set(sig, fullCss);
    return fullCss;
  }

  function buildApplyAresetExpression(skin) {
    if (!VALID_ARESET_SKINS.has(skin)) {
      return `(() => {
        document.getElementById('ag-areset-skin-style')?.remove();
        document.getElementById('px-dpr-grid')?.remove();
        document.querySelectorAll('[id^="px-lens-"], #px-glass-panel-pill, #px-glass-panel-card').forEach(e => e.remove());
        if (window.__ag_on_areset_skin_applied) window.__ag_on_areset_skin_applied('none');
        return 'removed';
      })()`;
    }
    const css = buildAresetSkinBundle(skin);
    return `(() => {
      const dpr = window.devicePixelRatio || 1;
      let dprEl = document.getElementById('px-dpr-grid');
      if (!dprEl) {
        dprEl = document.createElement('style');
        dprEl.id = 'px-dpr-grid';
        (document.head || document.documentElement).appendChild(dprEl);
      }
      dprEl.textContent = ':root,:host,body{--px-unit:' + (12 / dpr).toFixed(4) + 'px !important;--px-cells:' + Math.max(1, Math.round(dpr)) + ' !important;--px-dev:' + (1 / dpr).toFixed(4) + 'px !important}';
      let st = document.getElementById('ag-areset-skin-style');
      if (!st) {
        st = document.createElement('style');
        st.id = 'ag-areset-skin-style';
        (document.head || document.documentElement).appendChild(st);
      }
      st.textContent = ${JSON.stringify(css)};
      st.setAttribute('data-skin', ${JSON.stringify(skin)});
      if (window.__ag_on_areset_skin_applied) window.__ag_on_areset_skin_applied(${JSON.stringify(skin)});
      return 'applied:' + ${JSON.stringify(skin)};
    })()`;
  }

  let isSyncingAresetPages = false;
  let lastBroadcastSkin = readSavedAresetSkin();

  async function syncAresetPageBridges() {
    if (isSyncingAresetPages || !fs.existsSync(ARESET_ROOT)) return;
    const portInfo = getPortFileInfo();
    if (!portInfo) {
      for (const [, entry] of attachedAresetPages) {
        try { entry.ws.close(); } catch {}
      }
      attachedAresetPages.clear();
      return;
    }
    isSyncingAresetPages = true;
    try {
      const res = await fetch(`http://127.0.0.1:${portInfo.port}/json/list`, { signal: AbortSignal.timeout(1200) }).catch(() => null);
      if (!res || !res.ok) return;
      const targets = await res.json().catch(() => []);
      const diskSkin = readSavedAresetSkin();
      const skinChanged = diskSkin !== lastBroadcastSkin;
      lastBroadcastSkin = diskSkin;

      const livePageIds = new Set();
      for (const t of targets) {
        if (t.type !== 'page' || !t.webSocketDebuggerUrl) continue;
        const url = String(t.url || '');
        if (!url.includes('127.0.0.1') && !url.includes('localhost')) continue;
        livePageIds.add(t.id);

        if (attachedAresetPages.has(t.id)) {
          if (skinChanged) {
            const entry = attachedAresetPages.get(t.id);
            if (entry && entry.ws.readyState === WebSocket.OPEN) {
              entry.ws.send(JSON.stringify({ id: ++entry.seq, method: 'Runtime.evaluate', params: { expression: buildApplyAresetExpression(diskSkin) } }));
            }
          }
          continue;
        }

        try {
          const ws = new WebSocket(t.webSocketDebuggerUrl);
          const entry = { ws, seq: 10 };
          ws.addEventListener('open', () => {
            ws.send(JSON.stringify({ id: 1, method: 'Runtime.enable' }));
            ws.send(JSON.stringify({ id: 2, method: 'Page.enable' }));
            ws.send(JSON.stringify({ id: 3, method: 'Runtime.addBinding', params: { name: '__agApplyAresetSkin' } }));
            const initSkin = readSavedAresetSkin();
            if (VALID_ARESET_SKINS.has(initSkin)) {
              ws.send(JSON.stringify({ id: 4, method: 'Runtime.evaluate', params: { expression: buildApplyAresetExpression(initSkin) } }));
            }
          });
          ws.addEventListener('message', (ev) => {
            try {
              const msg = JSON.parse(String(ev.data));
              if (msg.method === 'Runtime.bindingCalled' && msg.params?.name === '__agApplyAresetSkin') {
                const reqSkin = String(msg.params.payload || 'none').trim().toLowerCase();
                writeSavedAresetSkin(reqSkin);
                lastBroadcastSkin = VALID_ARESET_SKINS.has(reqSkin) ? reqSkin : 'none';
                const expr = buildApplyAresetExpression(lastBroadcastSkin);
                for (const [, peer] of attachedAresetPages) {
                  if (peer.ws.readyState === WebSocket.OPEN) {
                    peer.ws.send(JSON.stringify({ id: ++peer.seq, method: 'Runtime.evaluate', params: { expression: expr } }));
                  }
                }
              } else if (msg.method === 'Page.domContentEventFired') {
                const curSkin = readSavedAresetSkin();
                if (VALID_ARESET_SKINS.has(curSkin)) {
                  ws.send(JSON.stringify({ id: ++entry.seq, method: 'Runtime.evaluate', params: { expression: buildApplyAresetExpression(curSkin) } }));
                }
              }
            } catch {}
          });
          const cleanup = () => attachedAresetPages.delete(t.id);
          ws.addEventListener('close', cleanup);
          ws.addEventListener('error', cleanup);
          attachedAresetPages.set(t.id, entry);
        } catch {}
      }

      for (const [id, entry] of attachedAresetPages) {
        if (!livePageIds.has(id)) {
          try { entry.ws.close(); } catch {}
          attachedAresetPages.delete(id);
        }
      }
    } finally {
      isSyncingAresetPages = false;
    }
  }

  ensureWrapperShieldIntact();
  if (IS_WIN) healWinProxyShortcutsIfUpdated('', true);
  ensureLocalSkillsLocalized(true);
  ensureWinProxiedProcessIfNeeded();
  syncSidecarIframes();
  syncAresetPageBridges();

  setTimeout(() => autoSyncUpstreamChuanbanIfAvailable(), 35000).unref();
  setInterval(() => autoSyncUpstreamChuanbanIfAvailable(), 6 * 3600 * 1000).unref();
  setInterval(() => ensureLocalSkillsLocalized(false), 120000).unref();
  if (IS_WIN) setInterval(ensureWinProxiedProcessIfNeeded, 1500).unref();
  setInterval(syncSidecarIframes, 4000).unref();
  setInterval(syncAresetPageBridges, 3000).unref();
}
