// Da dove viene il gioco: lo dice package.json, e nessuna richiesta di rete può cambiarlo.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const BRANCH = 'main';
/** Cartella di servizio dentro quella del gioco, ignorata da git: scelte, diario, versione in prova. */
export const WORK = '.turbo';

/** Lo stesso repository scritto in modi diversi (https, ssh, con o senza .git) → una forma sola. */
export function repoKey(url) {
  const s = String(url ?? '').trim().replace(/^git\+/, '');
  const m = /^(?:https?|ssh|git):\/\/(?:[^@/]*@)?([^/:]+)(?::\d+)?\/(.+)$/i.exec(s) || /^(?:[\w.-]+@)([^/:]+):(?!\/\/)(.+)$/.exec(s);
  const tidy = (p) => p.replace(/[/\\]+$/, '').replace(/\.git$/i, '');
  return m ? `${m[1]}/${tidy(m[2]).replace(/^\/+/, '')}`.toLowerCase() : tidy(s);
}
export const sameRepo = (a, b) => !!repoKey(a) && repoKey(a) === repoKey(b);

/** Contenuto di package.json → {name, version, repo, page, raw, node}. */
export function sourceOf(pkg) {
  const repo = String(pkg.repository?.url ?? pkg.repository ?? '').replace(/^git\+/, '');
  const [host, ...path] = repoKey(repo).split('/');
  const github = host === 'github.com' && path.length === 2 ? /github\.com[/:](.+?)(?:\.git)?\/?$/i.exec(repo)[1] : '';
  return {
    name: pkg.name, version: pkg.version, repo, page: repo.replace(/\.git$/, ''),
    raw: pkg.updates?.raw ?? (github ? `https://raw.githubusercontent.com/${github}/${BRANCH}` : ''),
    node: nodeNeeded(pkg),
  };
}
export const readPackage = (root) => JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

/** La prima versione di Node che va bene, da "engines": ">=20" → 20; 0 se non lo dice. */
export const nodeNeeded = (pkg) => Number(/^\s*>=\s*(\d{1,3})/.exec(pkg?.engines?.node ?? '')?.[1] ?? 0);
export const nodeHere = () => Number(process.versions.node.split('.')[0]);

const sorted = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v ?? null);
/** Impronta delle dipendenze, senza il numero di versione del gioco che cambia a ogni uscita. */
export const depsKey = (pkg, lock) => JSON.stringify(sorted({
  deps: pkg?.dependencies ?? {}, dev: pkg?.devDependencies ?? {}, opt: pkg?.optionalDependencies ?? {},
  tree: Object.fromEntries(Object.entries(lock?.packages ?? {}).filter(([k]) => k !== '')),
}));
/** Solo ciò che si vede da package.json, per saperlo prima di scaricare. */
export const depsAsked = (pkg) => depsKey(pkg, null);
