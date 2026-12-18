# Architecture

## Default Vercel mode

Next.js renders the UI and sets per-request CSP nonces through proxy.ts. The browsers handle session setup. There is no shared function memory dependency. ManualSession reserves three empty media sections and a negotiated WebRTC data channel. The host gathers ICE candidates, compresses the offer and a random session ID, and encodes them as a URL-safe fragment. The guest creates an answer carrying the same ID and deadline. The host reviews the reply and explicitly accepts before applying it.

The two browsers attach local tracks only after the data channel opens. The channel carries validated activity and hangup messages. Direct ICE can recover transient interruptions. If connectivity cannot recover, participants must exchange a new link and code. Closing or refreshing the tab discards the local session. The ten-minute exchange deadline does not limit an established call.

## Optional single-process WebSocket mode

For automatic invitations on a persistent Node host, [the Next.js custom server](https://nextjs.org/docs/app/guides/custom-server) owns the HTTP listener and upgrades /signal for calls. See [deployment](DEPLOYMENT.md) for the production options.

Next renders the home page on the server. Interactive pages own media and call state in stable controller objects. Only the video elements and the statistics panel update at sample frequency. Each response receives a fresh script nonce, so the root layout uses dynamic rendering.

### WebSocket lifecycle

1. A user gesture requests local media. The camera test and pre-call preview share the same capture class. A generation counter invalidates pending permission results on teardown.
2. POST /api/rooms has an empty body. The Node Route Handler calls the process registry initialized in server.ts. The response contains independent random room, host and invitation values. Only the room ID and invitation token appear in the private link fragment.
3. The first WSS message authenticates the role and binds a random client session to its socket. A guest fills one pending slot. Only the host can approve the current request ID. Declining frees the slot. Anyone with the invitation can request entry again.
4. Both clients receive an epoch and ICE configuration on approval. Only approved sockets can relay descriptions, candidates and activity flags. Reconnection requires the same session. Rebinding replaces a stale socket, increments the epoch when both are present and reconstructs both peers. Late signaling for earlier epochs is discarded.
5. A one-second sweep expires unclaimed rooms after 30 seconds, disconnected members after 30 seconds and all rooms at their configured lifetime from creation. Ping/pong detects dead sockets. An explicit host exit or approved participant exit deletes the room immediately on delivery. If the socket is down, the browser tries an authenticated POST to /api/leave. A crash or restart clears all state.

### WebSocket negotiation and media

The host offers three ordered send/receive transceivers for front, rear and microphone, including empty video slots. The guest fills the matching senders after applying the offer. Both clients serialize SDP operations. The polite guest accepts a colliding offer via browser rollback. The host ignores a colliding offer and its candidates. Early candidates queue until a remote description exists. See [perfect negotiation](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Perfect_negotiation).

Camera changes use replaceTrack. The browser sends encrypted RTP directly or through ICE-selected TURN infrastructure. Only a single remote audio element plays microphone audio. The signaling server has no media pipeline. Connection failure triggers bounded ICE restarts and then a signaling reconnect.

## Quality

Auto targets 1280 × 720 at up to 30 fps per camera. Manual modes request 360p, 480p, 720p or 1080p. Constraints are preferences. Every two seconds the monitor samples RTP and selected candidate-pair statistics. Where available it takes 85% of estimated outgoing capacity, reserves another 100 kbps for audio and overhead, then divides the video budget across active senders. High loss or RTT reduces the cap. Sender encodings can lower resolution, bitrate and frame rate without SDP changes.

After initialization the controller waits eight seconds and requires a 15% change before changing the cap, except after user changes. The browser also runs native congestion control. Unsupported sender parameters leave native adaptation in place. Some browsers omit statistics. Missing capacity displays a dash and some unavailable counters display zero. Dropped frames are cumulative, bitrates use successive samples and the preview measures presented frames.
