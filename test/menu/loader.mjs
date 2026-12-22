// In Node i moduli del client importano '/shared/...' come nel browser.
import { registerHooks } from 'node:module';
const root = new URL('../../', import.meta.url).href;
registerHooks({ resolve: (s, c, next) => next(s.startsWith('/shared/') ? root + s.slice(1) : s, c) });
