// Saving on the device. Import from here only.
//
//   const store = openStore()                 // one for the whole page
//   store.add(fact)                           // { ok, why }: saved when it returns
//   useSyncExternalStore(store.subscribe, store.facts)
//   useSyncExternalStore(store.subscribe, store.status)   // .safe, or what to tell the player
//   derive(store.facts(), { now: store.now(), tz, unread: store.unread() })
//   store.retry()                             // the player read the warning and closed it
//   store.setAir(note)   store.air()          // the kite in the air, for a page that dies
//   store.exportAll()   store.importAll(text)   store.clear()

import { createStore } from './store.js'

export { createStore, newId } from './store.js'
export { deviceAdapter } from './device.js'

// Two stores in one page would not hear each other, because the browser tells only
// other tabs about a change.
let shared = null
export const openStore = (options) => (options ? createStore(options) : (shared ??= createStore()))
