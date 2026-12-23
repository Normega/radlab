// The caller's address, for rate limits and repeat-visit records.
//
// Only cf-connecting-ip and x-real-ip are set by the network in front of the
// function. x-forwarded-for is a list the CALLER can start: each proxy appends to
// whatever arrived, so its first entry is anything the caller typed, and a limit
// keyed on it is no limit at all. It is used last, and then its final entry, the
// one the nearest proxy wrote. (2026-12-23)

export function clientIp(req: Request): string | null {
  const direct = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-real-ip')
  if (direct?.trim()) return direct.trim()
  const chain = req.headers.get('x-forwarded-for')?.split(',').map((s) => s.trim()).filter(Boolean)
  return chain?.length ? chain[chain.length - 1] : null
}

/** SHA-256 of salt + address: enough to recognise a repeat visitor without
 *  storing anyone's address. Salted because the IPv4 space is small enough to
 *  brute force an unsalted hash. Set ENROLL_IP_SALT to pin it; otherwise the
 *  service key stands in, and rotating that just resets the counting window. */
export async function hashClientIp(req: Request): Promise<string | null> {
  const ip = clientIp(req)
  if (!ip) return null
  const salt = Deno.env.get('ENROLL_IP_SALT') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${ip}`))
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
