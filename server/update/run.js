// Comandi esterni (git, npm, node): senza shell, con un tempo massimo, senza domande a chi gioca.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

const KEEP = 64 * 1024; // caratteri di risposta tenuti in memoria, se chi chiama non ne chiede di più

/** L'ambiente per i figli: via ciò che `npm start` o un hook di git lasciano e che sposterebbe il lavoro su un'altra cartella. */
export function cleanEnv(env = process.env) {
  const out = {};
  for (const [k, v] of Object.entries(env)) {
    if (/^GIT_(DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES|COMMON_DIR|NAMESPACE|PREFIX|CEILING_DIRECTORIES)$/i.test(k)) continue;
    if (/^(npm_(package|lifecycle)_.*|npm_command|npm_config_(local|global)_prefix|INIT_CWD)$/i.test(k)) continue;
    out[k] = v;
  }
  return out;
}

/**
 * → {code, out, err}; `code` è -1 se il comando non c'è (`missing`), è scaduto o è stato interrotto. Non lancia mai.
 * `signal` interrompe; `alone` lo mette al riparo dal Ctrl+C del terminale (non su Windows, dove aprirebbe finestre).
 */
export function run(cmd, args, { cwd, env = {}, ms = 30000, input = '', keep = KEEP, signal, alone = false, shell = false } = {}) {
  return new Promise((ok) => {
    let out = '', err = '', done = false, timer = null, child;
    const end = (r) => { if (done) return; done = true; clearTimeout(timer); signal?.removeEventListener('abort', stop); ok({ out, err, missing: false, ...r }); };
    const stop = () => { child?.kill(); setTimeout(() => child?.kill('SIGKILL'), 2000).unref(); };
    if (signal?.aborted) { end({ code: -1 }); return; }
    try {
      child = spawn(cmd, args, { cwd, env: { ...cleanEnv(), ...env }, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, shell, detached: alone && process.platform !== 'win32' });
    } catch (e) { end({ code: -1, missing: e.code === 'ENOENT', err: e.message }); return; }
    child.stdin.on('error', () => {});
    child.stdin.end(input);
    child.stdout.setEncoding('utf8').on('data', (d) => { if (out.length < keep) out += d; });
    child.stderr.setEncoding('utf8').on('data', (d) => { if (err.length < KEEP) err += d; });
    child.on('error', (e) => end({ code: -1, missing: e.code === 'ENOENT', err: e.message }));
    child.on('close', (code) => end({ code: code ?? -1 }));
    timer = setTimeout(stop, ms);
    signal?.addEventListener('abort', stop, { once: true });
  });
}

/** Come si chiama npm senza passare da una shell: → [comando, ...argomenti]. */
export function npmCommand(env = process.env) {
  const near = dirname(process.execPath), own = env.npm_execpath;
  const file = [own && /^npm-cli\.c?js$/.test(basename(own)) ? own : '', join(near, 'node_modules/npm/bin/npm-cli.js'), join(near, '../lib/node_modules/npm/bin/npm-cli.js')].find((f) => f && existsSync(f));
  return file ? [process.execPath, file] : ['npm'];
}
export const runNpm = (npm, args, opts) => run(npm[0], [...npm.slice(1), ...args], { ...opts, shell: process.platform === 'win32' && npm[0] === 'npm' });
