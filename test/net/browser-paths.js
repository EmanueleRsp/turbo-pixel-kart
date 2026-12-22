// I moduli del client importano '/shared/...': qui si insegna a Node a trovarli. Da importare prima di quelli.
import { register } from 'node:module';
const root = new URL('../../', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`
  export function resolve(spec, ctx, next) {
    return next(spec.startsWith('/shared/') ? ${JSON.stringify(root)} + spec.slice(1) : spec, ctx);
  }`));
