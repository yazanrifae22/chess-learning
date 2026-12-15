// One-time, non-blocking start-up work (imported lazily by main.js): carry the legacy progress over, once per profile.
// Never throws, never logs to the console, never deletes the legacy keys (store.migrateLegacy copies them to naqla.legacy-backup).
import { store, migrateLegacy, backfillDoneLines } from './store.js'
import { manifest, course } from './data.js'
import { toast, num } from './ui.js'

let started = null

export function boot () {
  started ||= run().catch(() => null)
  return started
}

async function run () {
  await store.ready
  let ls = null
  try { ls = window.localStorage } catch { return null }
  if (!ls) return null
  const hasLegacy = ls.getItem('naqla.v1') != null || ls.getItem('fried46-v1') != null
  const hasBackup = ls.getItem('naqla.legacy-backup') != null
  const migrated = await store.get('meta', 'migration')
  const needBackfill = (hasLegacy || hasBackup) && !(await store.get('meta', 'doneBackfill'))
  if (migrated && !needBackfill) return null
  if (!migrated && !hasLegacy && !needBackfill) return null
  const m = await manifest()
  if (!m) return null
  let r = null
  if (!migrated && hasLegacy) {
    r = await migrateLegacy({ localStorage: ls, courseLoader: course, manifest: m })
    if (r && r.lines > 0) toast('نقلنا تقدّمك القديم: ' + num(r.lines) + ' مسار', 'ok', 4200)
  }
  let d = null
  try { d = await backfillDoneLines({ localStorage: ls, courseLoader: course, manifest: m }) } catch { d = null }
  try { window.dispatchEvent(new CustomEvent('naqla:migrated', { detail: r || { lines: 0, doneLines: d?.marked || 0 } })) } catch { /* ignore */ }
  return r
}
