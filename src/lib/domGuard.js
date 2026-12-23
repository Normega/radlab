import { useEffect } from 'react'

// Keeps a participant's page alive when something outside React has changed it.
//
// Page translators (and some extensions) replace text nodes with their own. When
// React later removes or inserts beside the node it remembers, the browser throws
// "Failed to execute 'removeChild' on 'Node'" and the whole step is lost.
// noTranslate.js asks browsers not to translate, but Firefox's translator and
// extensions do not have to listen: eight people hit the crash after that shipped
// (2026-10-30 to 2026-11-15, five of them on Firefox).
//
// While a session is open, the two DOM calls React uses to change a list of nodes
// tolerate a node that has been moved. Ordinary calls go straight to the browser's
// own method, so nothing changes on a page nobody has altered. The most that can
// go wrong is a line of translated text staying on screen after it should have
// gone, on a page that would otherwise have crashed.

/** The child of `parent` that contains `node`, or null. */
function childHolding(parent, node) {
  let at = node
  while (at && at.parentNode !== parent) at = at.parentNode
  return at ?? null
}

export function installDomGuard(NodeClass, onRescue) {
  const proto = NodeClass?.prototype
  if (!proto || proto.__radlabGuard) return () => {}
  const { removeChild, insertBefore } = proto
  let reported = false
  const rescue = (what) => {
    if (reported) return
    reported = true
    try { onRescue?.(what) } catch { /* reporting must never break the page */ }
  }

  proto.removeChild = function (child) {
    if (child?.parentNode === this || !(child instanceof NodeClass)) return removeChild.call(this, child)
    rescue('removeChild')
    // Moved, usually into the translator's <font>: take it out of there. Already
    // gone from the page: there is nothing left to do.
    if (child.parentNode) removeChild.call(child.parentNode, child)
    return child
  }

  proto.insertBefore = function (node, ref) {
    if (ref == null || ref.parentNode === this || !(ref instanceof NodeClass)) return insertBefore.call(this, node, ref ?? null)
    rescue('insertBefore')
    return insertBefore.call(this, node, childHolding(this, ref))
  }

  proto.__radlabGuard = true
  return () => {
    proto.removeChild = removeChild
    proto.insertBefore = insertBefore
    delete proto.__radlabGuard
  }
}

export function useDomGuard() {
  useEffect(() => installDomGuard(
    typeof Node === 'undefined' ? null : Node,
    (what) => console.warn(`session page was altered from outside (${what}); carried on`),
  ), [])
}
