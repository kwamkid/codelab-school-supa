import { existsSync } from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import path from 'path';
const ROOT = '/Users/ampstark/Projects/aoo/aoocommerce';
const tryFile = (p) => { for (const s of ['', '.ts', '.tsx', '/index.ts']) if (existsSync(p + s) && !(s === '' && !/\.\w+$/.test(p))) return p + s; return null; };
export async function resolve(spec, ctx, next) {
  let base = null;
  if (spec.startsWith('@/')) base = path.join(ROOT, spec.slice(2));
  else if ((spec.startsWith('./') || spec.startsWith('../') || spec.startsWith('/')) && ctx.parentURL?.startsWith('file:')) base = spec.startsWith('/') ? spec : path.resolve(path.dirname(fileURLToPath(ctx.parentURL)), spec);
  if (base) { const f = tryFile(base); if (f) return next(pathToFileURL(f).href, ctx); }
  try { return await next(spec, ctx); } catch (e) { if (!spec.startsWith('.') && !spec.endsWith('.js')) return next(spec + '.js', ctx); throw e; }
}
