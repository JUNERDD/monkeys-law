import type { IncomingMessage } from 'node:http';
import { DECK_ID_RE } from '../../api/deck/deckValidation.js';
import { extractClientNetworkContext } from '../../config.js';

export function desktopInvitation(
  req: IncomingMessage,
  url: URL,
  trustProxyHops: number,
): string | null {
  const invitation = new URL('monkeyslaw://game/');
  if (/^\/room\/[A-Za-z0-9_-]{1,16}\/?$/.test(url.pathname)) {
    invitation.pathname = url.pathname;
    if (url.searchParams.get('spectate') === '1') {
      invitation.searchParams.set('spectate', '1');
    }
  } else {
    const deck = url.searchParams.get('deck');
    if (url.pathname !== '/' || !deck || !DECK_ID_RE.test(deck)) return null;
    invitation.searchParams.set('deck', deck);
  }
  const host = req.headers.host;
  if (
    !host ||
    !/^(?:\[[0-9a-f:]+\]|[a-z0-9.-]+)(?::[0-9]{1,5})?$/i.test(host) ||
    !URL.canParse('https://' + host)
  )
    return null;
  let service = new URL('https://' + host);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(service.hostname);
  if (local) {
    const tls = 'encrypted' in req.socket && req.socket.encrypted === true;
    const proxyTls =
      trustProxyHops > 0 && extractClientNetworkContext(req, trustProxyHops).isSecureTransport;
    if (!tls && !proxyTls) service = new URL('http://' + host);
  }
  invitation.searchParams.set('server', service.origin);
  return invitation.href;
}
