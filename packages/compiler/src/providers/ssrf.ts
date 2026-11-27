import dns from 'node:dns';
import net from 'node:net';
import { ProviderRequestError, type DnsLookupCallback, type DnsLookupFn } from './types.js';

// Matches raw hex/octal/decimal IPv4 shorthand forms like 0x7f000001, 2130706433, 0177.0.0.1
export const NON_CANONICAL_IPV4_RE =
  /^(?:0x[0-9a-f]+|0[0-7]+|\d+)(?:\.(?:0x[0-9a-f]+|0[0-7]+|\d+)){0,3}$/i;

// ---------------------------------------------------------------------------
// Strict Global-Unicast IP Policy (IPv4 + IPv6)
// ---------------------------------------------------------------------------

function parseIpv4Octets(ip: string): [number, number, number, number] | null {
  const parts = ip.split('.');
  if (parts.length !== 4) {
    return null;
  }
  const octets: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) {
      return null;
    }
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) {
      return null;
    }
    octets.push(n);
  }
  return [octets[0]!, octets[1]!, octets[2]!, octets[3]!];
}

function isGlobalUnicastIpv4(ip: string): boolean {
  const octets = parseIpv4Octets(ip);
  if (!octets) {
    return false;
  }
  const [a, b, c] = octets;

  // 0.0.0.0/8 ("this network")
  if (a === 0) return false;
  // 10.0.0.0/8 (RFC 1918 private)
  if (a === 10) return false;
  // 100.64.0.0/10 (RFC 6598 CGNAT & Alibaba Cloud IMDS 100.100.100.200)
  if (a === 100 && b >= 64 && b <= 127) return false;
  // 127.0.0.0/8 (loopback)
  if (a === 127) return false;
  // 169.254.0.0/16 (link-local & cloud IMDS 169.254.169.254)
  if (a === 169 && b === 254) return false;
  // 172.16.0.0/12 (RFC 1918 private)
  if (a === 172 && b >= 16 && b <= 31) return false;
  // 192.0.0.0/24 (IETF protocol assignments)
  if (a === 192 && b === 0 && c === 0) return false;
  // 192.168.0.0/16 (RFC 1918 private)
  if (a === 192 && b === 168) return false;
  // 198.18.0.0/15 (benchmarking)
  if (a === 198 && (b === 18 || b === 19)) return false;
  // 224.0.0.0/3 (multicast 224.0.0.0/4 + reserved 240.0.0.0/4 incl. 255.255.255.255)
  if (a >= 224) return false;

  return true;
}

function parseIpv6Groups(rawIp: string): number[] | null {
  // Reject zone indexes like fe80::1%eth0
  if (rawIp.includes('%')) {
    return null;
  }
  let ip = rawIp.toLowerCase();

  // Convert trailing embedded dotted-quad IPv4 (e.g. ::ffff:127.0.0.1 or 64:ff9b::10.0.0.1)
  const lastColon = ip.lastIndexOf(':');
  if (lastColon !== -1 && ip.slice(lastColon + 1).includes('.')) {
    const v4Part = ip.slice(lastColon + 1);
    const octets = parseIpv4Octets(v4Part);
    if (!octets) {
      return null;
    }
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    ip = `${ip.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const doubleColonSplit = ip.split('::');
  if (doubleColonSplit.length > 2) {
    return null;
  }

  const parseSegmentList = (seg: string): number[] | null => {
    if (seg.length === 0) {
      return [];
    }
    const parts = seg.split(':');
    const out: number[] = [];
    for (const part of parts) {
      if (!/^[0-9a-f]{1,4}$/.test(part)) {
        return null;
      }
      out.push(Number.parseInt(part, 16));
    }
    return out;
  };

  if (doubleColonSplit.length === 1) {
    const groups = parseSegmentList(doubleColonSplit[0]!);
    return groups && groups.length === 8 ? groups : null;
  }

  const left = parseSegmentList(doubleColonSplit[0]!);
  const right = parseSegmentList(doubleColonSplit[1]!);
  if (!left || !right) {
    return null;
  }
  const missing = 8 - (left.length + right.length);
  if (missing < 1) {
    return null;
  }

  return [...left, ...Array.from({ length: missing }, () => 0), ...right];
}

function isGlobalUnicastIpv6(ip: string): boolean {
  const g = parseIpv6Groups(ip);
  if (!g || g.length !== 8) {
    return false;
  }
  const g0 = g[0]!;
  const g1 = g[1]!;
  const g2 = g[2]!;
  const g3 = g[3]!;
  const g4 = g[4]!;
  const g5 = g[5]!;

  // ::/96 (covers ::/128, ::1/128, and deprecated IPv4-compatible addresses)
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) {
    return false;
  }
  // ::ffff:0:0/96 (IPv4-mapped IPv6)
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0xffff) {
    return false;
  }
  // ::ffff:0:0:0/96 (IPv4-translated RFC 2765)
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0xffff && g5 === 0) {
    return false;
  }
  // 64:ff9b::/96 (NAT64 well-known) and 64:ff9b:1::/48 (NAT64 local)
  if (g0 === 0x0064 && g1 === 0xff9b) {
    if (g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) return false;
    if (g2 === 0x0001) return false;
  }
  // 100::/64 (discard-only)
  if (g0 === 0x0100 && g1 === 0 && g2 === 0 && g3 === 0) {
    return false;
  }
  // 2002::/16 (6to4 relay - can embed private IPv4)
  if (g0 === 0x2002) {
    return false;
  }
  // fc00::/7 (Unique Local Addresses)
  if ((g0 & 0xfe00) === 0xfc00) {
    return false;
  }
  // fe80::/10 (link-local) and fec0::/10 (deprecated site-local)
  if ((g0 & 0xffc0) === 0xfe80 || (g0 & 0xffc0) === 0xfec0) {
    return false;
  }
  // ff00::/8 (multicast)
  if ((g0 & 0xff00) === 0xff00) {
    return false;
  }

  // Enforce strict IANA IPv6 Global Unicast prefix 2000::/3
  return (g0 & 0xe000) === 0x2000;
}

/**
 * Strict Global-Unicast Policy check for both IPv4 and IPv6 addresses.
 * Returns `true` ONLY for globally routable unicast public IP addresses.
 */
export function isGlobalUnicastIp(ip: string): boolean {
  if (typeof ip !== 'string' || ip.length === 0) {
    return false;
  }
  const stripped = ip.trim().replace(/^\[|\]$/g, '');
  const family = net.isIP(stripped);
  if (family === 4) {
    return isGlobalUnicastIpv4(stripped);
  }
  if (family === 6) {
    return isGlobalUnicastIpv6(stripped);
  }
  return false;
}

// ---------------------------------------------------------------------------
// Connection-Time SSRF-Safe DNS Lookup (Supports Happy Eyeballs `opts.all`)
// ---------------------------------------------------------------------------

function makeSsrfBlockedDnsError(message: string): NodeJS.ErrnoException {
  const err = new ProviderRequestError({
    kind: 'SSRF_BLOCKED',
    message,
  }) as unknown as NodeJS.ErrnoException;
  err.code = 'ERR_SSRF_BLOCKED';
  return err;
}

export const DEFAULT_DNS_LOOKUP: DnsLookupFn = (hostname, optionsOrCallback, maybeCallback) => {
  if (typeof optionsOrCallback === 'function') {
    dns.lookup(hostname, optionsOrCallback as never);
    return;
  }
  if (typeof maybeCallback !== 'function') {
    return;
  }
  if (typeof optionsOrCallback === 'number') {
    dns.lookup(hostname, optionsOrCallback, maybeCallback as never);
    return;
  }
  dns.lookup(hostname, optionsOrCallback, maybeCallback as never);
};

/**
 * Wraps a Node `dns.lookup` function so every resolved address (both single-address
 * mode and Node 24 Happy Eyeballs `opts.all === true` mode) is verified against
 * `isGlobalUnicastIp` right at TCP/TLS socket connection time.
 *
 * In `opts.all === true` mode, if ANY returned A/AAAA record is non-global-unicast,
 * the entire lookup fails with `ProviderRequestError('SSRF_BLOCKED')` to defeat
 * mixed-record DNS rebinding and Happy Eyeballs fallback attacks.
 */
export function createSsrfSafeLookup(baseLookup: DnsLookupFn = DEFAULT_DNS_LOOKUP): DnsLookupFn {
  return (
    hostname: string,
    optionsOrCallback: dns.LookupOptions | number | DnsLookupCallback,
    maybeCallback?: DnsLookupCallback,
  ): void => {
    const hasOptions = typeof optionsOrCallback !== 'function';
    const cb: DnsLookupCallback | undefined = hasOptions ? maybeCallback : optionsOrCallback;
    if (typeof cb !== 'function') {
      return;
    }

    const rawOptions = hasOptions ? optionsOrCallback : {};
    const normalizedOptions: dns.LookupOptions =
      typeof rawOptions === 'number' ? { family: rawOptions } : { ...rawOptions };

    // Defense in depth: reject direct IP literals even if somehow passed straight to lookup
    const strippedHost = hostname
      .trim()
      .replace(/^\[|\]$/g, '')
      .replace(/\.+$/, '');
    if (net.isIP(strippedHost) !== 0 || NON_CANONICAL_IPV4_RE.test(strippedHost)) {
      cb(makeSsrfBlockedDnsError('Direct IP literal connection blocked by SSRF policy'), '');
      return;
    }

    const wantsAll = normalizedOptions.all === true;

    baseLookup(hostname, normalizedOptions, (err, addressOrList, family) => {
      if (err) {
        cb(err, wantsAll ? [] : '');
        return;
      }

      if (wantsAll || Array.isArray(addressOrList)) {
        const list = Array.isArray(addressOrList)
          ? addressOrList
          : typeof addressOrList === 'string'
            ? [{ address: addressOrList, family: family ?? net.isIP(addressOrList) }]
            : [];

        if (list.length === 0) {
          cb(makeSsrfBlockedDnsError('DNS resolution returned no addresses'), []);
          return;
        }

        for (const entry of list) {
          if (!entry || typeof entry.address !== 'string' || !isGlobalUnicastIp(entry.address)) {
            cb(
              makeSsrfBlockedDnsError(
                'Resolved host includes a non-global-unicast IP address (SSRF blocked)',
              ),
              [],
            );
            return;
          }
        }

        cb(null, list);
        return;
      }

      if (typeof addressOrList !== 'string' || !isGlobalUnicastIp(addressOrList)) {
        cb(
          makeSsrfBlockedDnsError(
            'Resolved host points to a non-global-unicast IP address (SSRF blocked)',
          ),
          '',
        );
        return;
      }

      cb(null, addressOrList, family);
    });
  };
}
