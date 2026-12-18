# Deployment

## Direct deployment to Vercel

1. Push the project including package-lock.json to your own Git repository. Keep .env files private.
2. In Vercel select **Add New → Project** and import the repository. For eligible personal use select [Hobby](https://vercel.com/docs/plans/hobby).
3. Select **Next.js**, the project root and Node.js 24.x. Use `npm ci` for installation and `npm run build` for the build. Keep the framework output directory default. No environment variables or other accounts are required for calling.
4. Deploy. Open the public production HTTPS URL and test /test. Share production links with your guest. Access protection on preview deployments can block guests.
5. Use the [link and reply steps](README.md#make-a-call). Confirm that each browser receives live media, that mute works and that both sides release devices on hangup.

The default app uses the standard Next.js runtime. The offer travels in the URL fragment and the answer travels in the reply code. Guests can paste the complete URL in **Join room** if a messaging app truncates the clickable link. Use a private channel that preserves long text. No request must stay open during the call. Direct WebRTC uses a public STUN service by default. This mode has no TURN relay, so some network combinations will fail. A failed connection needs a fresh exchange.

Vercel runs route handlers independently of the local custom server. A [Vercel WebSocket](https://vercel.com/docs/functions/websockets) stays on one instance, but a second caller or reconnect can reach another instance. [Hobby functions have a five-minute maximum](https://vercel.com/docs/functions/limitations#max-duration). A process-local Map cannot coordinate Vercel callers.

## Running the original in-memory server locally

```sh
npm ci
npm run build
npm run start:ws
```

Visit http://localhost:3000. The npm scripts start a single Node process that handles both Next.js and signaling. For a private persistent Node host, set APP_ORIGIN to its exact HTTPS origin and keep the listener behind a trusted TLS proxy. Pass Host and Origin through, overwrite the forwarded scheme and client address, and support WebSocket upgrades to /signal. Run one replica. Restarting it clears rooms.

## Optional WebSocket mode settings

| Setting      | Meaning                                                                                   |
| ------------ | ----------------------------------------------------------------------------------------- |
| ROOM_MINUTES | Integer 1–1440, default 60. Includes waiting and active time.                             |
| STUN_URLS    | Public, used in both modes. Separate URLs with commas. Empty disables STUN.               |
| TURN_URLS    | Comma-separated TURN URLs. Example below.                                                 |
| TURN_SECRET  | High-entropy shared key configured on the TURN service for time-limited REST credentials. |

Example TURN URLs are `turn:relay.example.com:3478?transport=udp,turn:relay.example.com:3478?transport=tcp,turns:relay.example.com:5349?transport=tcp`. Configure the relay's listening ports, public address, TLS certificate, allocation port range and firewall accordingly. Use a TURN provider supporting shared-secret authentication or configure coturn with use-auth-secret, static-auth-secret and a realm. Synchronize clocks. Apply allocation quotas and disallow relay traffic to internal and reserved networks.

The app issues an expiry timestamp plus a random username suffix and an HMAC-SHA1 credential after approval. The key stays on the server. Credentials expire at room expiry and can remain valid after early hangup. Without TURN, direct connectivity can fail behind some firewalls.
