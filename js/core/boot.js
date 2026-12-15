// One-time, non-blocking start-up work (imported lazily by main.js): carry the legacy progress over, once per profile.
// Never throws, never logs to the console, never deletes the legacy keys (store.migrateLegacy copies them to naqla.legacy-backup).
import { store, migrateLegacy } from './store.js'
import { manifest, course } from './data.js'
import { toast, num } from './ui.js'

let started = null

export function boot () {
  started ||= run().catch(() => null)
  return started
}

async function run () {
  await store.ready
  if (await store.get('meta', 'migration')) return null
  let ls = null
  try { ls = window.localStorage } catch { return null }
  if (!ls || (ls.getItem('naqla.v1') == null && ls.getItem('fried46-v1') == null)) return null
  const m = await manifest()
  if (!m) return null
  const r = await migrateLegacy({ localStorage: ls, courseLoader: course, manifest: m })
  if (r && r.lines > 0) {
    toast('نقلنا تقدّمك القديم: ' + num(r.lines) + ' مسار', 'ok', 4200)
  }
  try { window.dispatchEvent(new CustomEvent('naqla:migrated', { detail: r })) } catch { /* ignore */ }
  return r
}
