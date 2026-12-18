# Parallax

Private one-to-one video calls with front and rear cameras, a single microphone per participant and single-camera fallback. The default Next.js app works with a link and a reply code. It requires no additional account, database or signaling server.

## Run locally

Use Node.js 24 LTS or a compatible newer version with npm.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). For direct deployment follow [the Vercel guide](DEPLOYMENT.md).

## Make a call

1. Open [Camera test](http://localhost:3000/test), grant access and check both previews. Stop the test. See [compatibility](COMPATIBILITY.md) for phone testing.
2. The host selects **Create room**, enables preview, enters a name and creates a private room. Copy the link and send it privately to the guest.
3. The guest opens the full link, enables preview, enters a name and selects **Create reply code**. Copy the entire code and send it back to the host.
4. The host pastes the code into **Guest reply code**, selects **Review**, confirms the sender and selects **Accept call**. Keep both tabs open. The invitation expires after ten minutes. Exchange the messages promptly because network routes can expire sooner.
5. Tap a feed label to focus it or the timer for statistics. End the call to release both cameras and the microphone.

Use a trusted private conversation for both messages. They contain connection details. A direct connection can fail on restrictive networks. Try another network and create a fresh link if needed.

The original automatic invitations are optional for a single persistent Node server via `npm run dev:ws` or `npm run start:ws`. Both participants must use the same mode.

## Formatting

Run `npm run format` to format source, styles, tests and documentation with the locally installed Prettier version. Run `npm run format:check` to check formatting without changing files.

## Guides

- [Architecture and signaling](ARCHITECTURE.md)
- [Deployment and configuration](DEPLOYMENT.md)
- [Testing and verification](TESTING.md)
- [Privacy and security](SECURITY.md)
- [Development conventions](AGENTS.md)

The homepage illustrates the two views with locally served Unsplash images of a [lake](https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1) and a [traveler](https://images.unsplash.com/photo-1524250502761-1ac6f2e30d43). The Manrope font is bundled locally.

# parallax-vc
