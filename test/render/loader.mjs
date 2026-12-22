// Loader di prova: nel browser `/shared/...` è servito dal server, in Node va risolto a mano.
import { register } from 'node:module';
const root = new URL('../../', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`
  export function resolve(s, c, n) {
    if (s.startsWith('/shared/')) return n(${JSON.stringify(root)} + s.slice(1), c);
    if (s.startsWith('/render/') || s.startsWith('/art/')) return n(${JSON.stringify(root)} + 'client' + s, c);
    return n(s, c);
  }`), import.meta.url);
