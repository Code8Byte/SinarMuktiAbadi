// Resolver '@/...' -> ./src/... + tambah ekstensi .js, supaya selfcheck.mjs jalan di Node.
import { pathToFileURL } from 'node:url'
const root = pathToFileURL(process.cwd() + '/src/').href
export function resolve(specifier, context, next) {
  let s = specifier
  if (s.startsWith('@/')) s = root + s.slice(2)
  if ((s.startsWith('file:') || s.startsWith('.')) && !/\.[a-z]+$/.test(s)) s += '.js'
  return next(s, context)
}
