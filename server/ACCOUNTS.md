# Account backend

Set `DATABASE_URL` to a persistent PostgreSQL database before starting `npm start`.
The server creates its tables and fails startup if the database is unavailable; it
never substitutes memory or local files. Back up the database. Configure TLS in
the connection URL as required by the database provider. Origin checks require
an exact same-origin `Origin` on mutations and WebSocket upgrades. On Render,
the automatically provided `RENDER_EXTERNAL_URL` supplies the public origin for
HTTPS cookies and origin checks. Set `PUBLIC_ORIGIN` to your public HTTPS origin
if using a custom domain or if `RENDER_EXTERNAL_URL` is unavailable. Requests
must use that one origin; do not include a path in the setting.

## Render and trusted proxies

Forwarded headers are ignored by default; rate limits use the socket peer.
Behind Render this may group everyone behind a shared proxy. To rate-limit
individual clients, configure **both** environment variables only after
verifying the actual ingress topology:

- `TRUST_PROXY_CIDRS`: comma-separated IP addresses or CIDRs exclusively
  identifying the trusted proxy peers in the path (both IPv4 and IPv6 supported).
  For example, `192.0.2.10/32,2001:db8:1234::/48` is illustrative, **not**
  Render's address list. Do not trust a shared private subnet merely because
  it is private; another workload able to connect from it could forge headers.
- `TRUST_PROXY_HOPS`: exact number of trusted proxies between the client and
  this process, from 1 to 16. For a single verified proxy use `1`.

The immediate socket peer and each additional proxy in the selected
`X-Forwarded-For` chain must be in the configured ranges. The application reads
from the right, ignores earlier client-supplied entries, and falls back to the
socket peer when the chain is missing, malformed, too short, or untrusted. A
warning is logged once on fallback. Only a trusted socket peer may supply
`X-Forwarded-Proto`; its **rightmost** value must reflect the original browser
scheme. The final proxy must overwrite that header or append a verified value.
The same IP policy applies to HTTP mutations and WebSocket upgrades. Invalid or
partial settings fail startup rather than enabling permissive trust.

Render's ingress ranges, hop count, and header handling must be confirmed for
the actual service and kept current; do not infer trusted ranges from a
client-supplied header. In particular, verify that a spoofed left-hand XFF
value cannot become the selected client, and that direct connections to the
application cannot bypass the trusted ingress. If Render cannot provide a
verifiable exclusive proxy range and topology, leave these settings unset and
place a controlled, network-isolated ingress in front, or use a properly
configured distributed edge limiter; do not trust all private IPs or arbitrary
forwarded headers. Apply edge protection to every public hostname. Limits here
are per process, so multiple instances need a shared edge limiter as well.

**The seeded accounts `woah` and `isa` both use the publicly known password
`12345`. Anyone can log into and take over those accounts. They are not private
or privileged accounts; do not store sensitive data in them.** Seeding is
idempotent and never changes an existing account's password or privileges. Dev
accounts get all catalog cards and wizards, but have no administrator access and
must choose a starter before playing online. Regular registration requires a
password of 8–128 characters.

The session cookie is HTTP-only, SameSite=Lax, lasts 30 days, and is Secure
when the request is HTTPS. Logout revokes the token and closes its sockets.
Sessions and account data persist in PostgreSQL. WebSocket setup and reconnect
are authenticated against the current session; setup checks card quantities
and wizard ownership server-side. Each new session removes up to 100 expired
sessions, skipping rows locked by concurrent transactions. Unexpired sessions
are never removed by this cleanup.

The session response follows the requested `user`, `collection.cards`,
`collection.wizards`, and `deck` contract. Rarity is stored per card variant,
nullable when unspecified. If any owned variants have a known rarity,
`collection.variants` is additionally returned as `{id, rarity, count}` entries;
`collection.cards` remains the sum across variants. Dev quantities allow any
legal deck. Existing catalogs currently do not provide rarity.

The three starter decks are explicit, engine-validated 25-card lists; they
avoid evolutions, major stat outliers, and the extra-turn spell. Selecting one
is irreversible and serialized in the database.

Run `npm test` for unit tests. PostgreSQL integration tests run only when
`TEST_DATABASE_URL` points to a dedicated disposable PostgreSQL database. The
test creates account tables and the publicly known dev accounts, plus temporary
test users; never point it at production.
