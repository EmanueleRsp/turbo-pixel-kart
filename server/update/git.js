// git su una cartella sola, senza hook, senza domande e senza lavori in sottofondo.
import { lstatSync, accessSync, constants } from 'node:fs';
import { join } from 'node:path';
import { run } from './run.js';
import { BRANCH, WORK, sameRepo } from './source.js';

const QUIET = ['-c', `core.hooksPath=${WORK}/niente`, '-c', 'core.fsmonitor=false', '-c', 'gc.auto=0', '-c', 'maintenance.auto=false', '-c', 'submodule.recurse=false', '-c', 'merge.autoStash=false', '-c', 'core.quotePath=false'];
const MUTE = { GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', LC_ALL: 'C' };

/** → git(args, opzioni di run) → {code, out, err, missing}. */
export const gitIn = (root, cmd = 'git') => (args, opts = {}) => run(cmd, [...QUIET, ...args], { cwd: root, ...opts, env: { ...MUTE, ...opts.env } });

/** Che cos'è un percorso, senza seguire i collegamenti: 'dir', 'link', 'file' o ''. */
export function kindOf(path) {
  try { const s = lstatSync(path); return s.isSymbolicLink() ? 'link' : s.isDirectory() ? 'dir' : 'file'; } catch { return ''; }
}

/** La cartella si può aggiornare da sola? → {code: ''} oppure il motivo, con `detail` per la frase. Non cambia nulla. */
export async function inspect(root, source, git = gitIn(root)) {
  const dot = kindOf(join(root, '.git'));
  if (!dot) return { code: 'no-git' };
  if (dot !== 'dir') return { code: 'worktree' };
  const line = async (...args) => { const r = await git(args); return { ...r, out: r.out.trim() }; };
  const inside = await line('rev-parse', '--is-inside-work-tree', '--show-prefix');
  if (inside.missing) return { code: 'git' };
  if (inside.code || inside.out !== 'true') return { code: 'git-error', detail: inside.err.trim() };
  const origin = await line('config', '--get', 'remote.origin.url');
  if (!sameRepo(origin.out, source.repo)) return { code: 'origin' };
  const branch = await line('symbolic-ref', '-q', '--short', 'HEAD');
  if (branch.code) return { code: 'detached' };
  if (branch.out !== BRANCH) return { code: 'branch', detail: branch.out };
  const status = await git(['status', '--porcelain', '--untracked-files=no']);
  if (status.code) return { code: 'git-error', detail: status.err.trim() };
  // npm install riscrive da sé package-lock.json, un po' diverso da una versione di npm all'altra: non è una modifica di chi gioca.
  const touched = status.out.split('\n').filter((l) => l && l !== ' M package-lock.json');
  if (touched.length) return { code: 'dirty', detail: touched[0].slice(3) };
  const ahead = await line('rev-list', '--count', `refs/remotes/origin/${BRANCH}..HEAD`);
  if (!ahead.code && ahead.out !== '0') return { code: 'ahead' };
  try { accessSync(root, constants.W_OK); accessSync(join(root, '.git'), constants.W_OK); } catch { return { code: 'readonly' }; }
  if (!['', 'dir'].includes(kindOf(join(root, WORK)))) return { code: 'readonly' };
  const head = await line('rev-parse', '--verify', 'HEAD^{commit}');
  return head.code ? { code: 'git-error', detail: head.err.trim() } : { code: '', head: head.out };
}
