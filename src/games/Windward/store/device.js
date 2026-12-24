// The device adapter: one entry in localStorage for each fact.
//
// One entry each, so two tabs never write over each other and one damaged entry harms
// only itself. localStorage and not IndexedDB, because a write is finished when the
// call returns: a tab closed in the middle of a round has already saved its kites.
//
// What any adapter must supply:
//   place                 'device', or 'account'
//   device()              an id for this device, the same each time
//   epoch()               changes when the records are cleared; null if they never were
//   read()                every record held, as [{ id, raw }]
//   write(id, raw, how)   null when it is saved. Otherwise { why: 'full' | 'blocked' },
//                         or { held } when that id already holds something else.
//                         how.brought: it comes from another adapter
//   setAside(id)          moves what an id holds out of the way, without deleting it
//   clear(epoch)          removes every record
//   release(id, raw)      lets go of one record, if it is still exactly that one. Only for
//                         moving a guest's kites into an account, once they are safe there
//   watch({ record, look }) tells of a record from another tab, or that all should be
//                         read again. Returns a function that stops it.
//   check()               null, or why nothing can be written just now
// and, if it has them: now() for a better clock than the device's, and waiting() for
// how many facts are safe here but have not reached the account yet.

const isFull = (e) => e?.name === 'QuotaExceededError' || e?.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e?.code === 22

function browserStorage() {
  try { return globalThis.localStorage ?? null } catch { return null }     // blocked: reading it throws
}

export function deviceAdapter({ storage = browserStorage(), win = globalThis.window, newId, scope = 'guest' }) {
  const base = `windward/${scope}/`
  const facts = `${base}f/`
  let device = null

  const attempt = (work, otherwise) => { try { return storage ? work() : otherwise } catch { return otherwise } }
  function put(key, raw) {
    if (!storage) return { why: 'blocked' }
    try {
      storage.setItem(key, raw)
      return storage.getItem(key) === raw ? null : { why: 'blocked' }
    } catch (e) { return { why: isFull(e) ? 'full' : 'blocked' } }
  }
  const keys = () => attempt(() => Array.from({ length: storage.length }, (_, i) => storage.key(i)), [])
    .filter((k) => k?.startsWith(base))

  return {
    place: 'device',
    device() {
      device ??= attempt(() => storage.getItem('windward/device'), null)
      if (!device) { device = newId(); put('windward/device', device) }
      return device
    },
    epoch: () => attempt(() => storage.getItem(`${base}epoch`), null),
    read: () => keys().filter((k) => k.startsWith(facts))
      .map((k) => ({ id: k.slice(facts.length), raw: attempt(() => storage.getItem(k), null) }))
      .filter(({ raw }) => raw !== null),
    write(id, raw) {
      const held = attempt(() => storage.getItem(facts + id), null)
      if (held === raw) return null
      return held === null ? put(facts + id, raw) : { held }
    },
    setAside(id) {
      const held = attempt(() => storage.getItem(facts + id), null)
      if (held === null) return null
      const failed = put(`${base}aside/${id}/${newId()}`, held)
      if (!failed) attempt(() => storage.removeItem(facts + id))
      return failed
    },
    clear(epoch) {
      keys().forEach((k) => attempt(() => storage.removeItem(k)))
      return put(`${base}epoch`, epoch)
    },
    release(id, raw) {
      if (attempt(() => storage.getItem(facts + id), null) === raw) attempt(() => storage.removeItem(facts + id))
    },
    check() {
      const failed = put(`${base}check`, 'x'.repeat(64))
      attempt(() => storage.removeItem(`${base}check`))
      return failed?.why ?? null
    },
    watch({ record, look }) {
      if (!win?.addEventListener) return () => {}
      const onStorage = ({ key, newValue }) => {
        if (key === null || key === `${base}epoch`) look()
        else if (key.startsWith(facts) && newValue !== null) record(key.slice(facts.length), newValue)
      }
      // A page that was frozen or in the back list has missed what other tabs did.
      const onReturn = () => { if (win.document?.visibilityState !== 'hidden') look() }
      const on = [[win, 'storage', onStorage], [win, 'pageshow', onReturn], [win.document, 'visibilitychange', onReturn]]
      on.forEach(([at, type, fn]) => at?.addEventListener(type, fn))
      return () => on.forEach(([at, type, fn]) => at?.removeEventListener(type, fn))
    },
  }
}
