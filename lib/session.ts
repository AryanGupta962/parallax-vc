import { Capture, Tracks } from "./media";
import type { ClientMessage, Credentials, ServerMessage } from "./protocol";
import { serverMessage } from "./protocol";
import { Peer } from "./peer";
export function parseInvite(value: string, manual = false) {
  try {
    const url = new URL(value);
    if (
      url.origin === location.origin &&
      url.pathname === "/call" &&
      (manual
        ? /^#p1\.[A-Za-z0-9_-]{20,24000}$/
        : /^#[0-9a-f]{48}\.[0-9a-f]{48}$/
      ).test(url.hash)
    )
      return url.hash.slice(1);
  } catch {}
}
export class Session {
  phase: "preview" | "connecting" | "waiting" | "call" | "done" = "preview";
  peer?: Peer;
  remote: Tracks = {};
  status = "";
  reason = "";
  invite = "";
  request?: string;
  other = "";
  started = 0;
  private socket?: WebSocket;
  private auth?: Extract<ClientMessage, { type: "auth" }>;
  private retry?: ReturnType<typeof setTimeout>;
  private deadline = 0;
  private failures = 0;
  private offline = false;
  private disposed = false;
  private controller?: AbortController;
  constructor(
    protected media: Capture,
    protected change: () => void,
  ) {}
  async enter(name: string, code?: string) {
    if (this.phase !== "preview") return;
    this.phase = "connecting";
    this.change();
    try {
      let room, token;
      this.disposed = false;
      if (code) [room, token] = code.split(".");
      else {
        this.controller = new AbortController();
        const res = await fetch("/api/rooms", {
          method: "POST",
          signal: this.controller.signal,
        });
        if (!res.ok) throw Error();
        const data: Credentials = await res.json();
        if (this.disposed) return;
        room = data.room;
        token = data.host;
        this.invite = location.origin + "/call#" + room + "." + data.invite;
      }
      const session = Array.from(
        crypto.getRandomValues(new Uint8Array(24)),
        (b) => b.toString(16).padStart(2, "0"),
      ).join("");
      this.auth = { type: "auth", name, session, room, token };
      this.connect();
    } catch {
      if (!this.disposed)
        this.end("Could not create the room. Please try again.");
    }
  }
  send(m: ClientMessage) {
    if (this.socket?.readyState === WebSocket.OPEN)
      this.socket.send(JSON.stringify(m));
  }
  private connect() {
    if (!this.auth || this.disposed) return;
    const ws = (this.socket = new WebSocket(
      location.origin.replace(/^http/, "ws") + "/signal",
    ));
    const timeout = setTimeout(() => ws.close(), 9000);
    ws.onopen = () => {
      if (this.auth) this.send(this.auth);
    };
    ws.onmessage = (e) => {
      clearTimeout(timeout);
      if (this.socket !== ws) return;
      this.deadline = 0;
      try {
        this.handle(serverMessage.parse(JSON.parse(e.data)));
      } catch {
        this.end("Could not connect the call.");
      }
    };
    ws.onclose = ({ code }) => {
      clearTimeout(timeout);
      if (this.socket !== ws) return;
      this.socket = undefined;
      if (code === 4001 || code === 1008) return this.end("Room unavailable.");
      if (!this.deadline) this.deadline = Date.now() + 26000;
      if (Date.now() > this.deadline) return this.end("Connection lost.");
      this.offline = true;
      this.status = "Reconnecting";
      this.request = undefined;
      this.change();
      this.retry = setTimeout(() => this.connect(), 1200);
    };
  }
  private handle(m: ServerMessage) {
    switch (m.type) {
      case "unavailable":
        return this.end(
          "Room unavailable. Check the invitation with your host.",
        );
      case "declined":
        return this.end("The host declined your request.");
      case "ended":
        return this.end("This room has closed.");
      case "waiting":
        this.phase = "waiting";
        this.request = m.request;
        this.other = m.name || "";
        this.status = "";
        break;
      case "offline":
        this.offline = true;
        this.status = "Reconnecting";
        break;
      case "start":
        this.offline = false;
        this.peer?.close();
        this.remote = {};
        this.phase = "call";
        this.other = m.name;
        this.status = "Connecting";
        this.peer = new Peer(
          !this.invite,
          m.epoch,
          m.iceServers,
          this.media,
          (s) => this.send(s),
          (t) => {
            this.remote = t;
            this.change();
          },
          (state) => {
            if (this.offline || this.socket?.readyState !== WebSocket.OPEN)
              return;
            if (state === "Connected" && !this.started)
              this.started = Date.now();
            this.status = state;
            this.change();
          },
          () => {
            if (++this.failures > 2)
              this.end("Media connection failed. Try a different network.");
            else this.socket?.close();
          },
        );
        break;
      default:
        this.peer?.signal(m);
        return;
    }
    this.change();
  }
  end(reason = "You left the room.") {
    if (this.disposed && this.phase === "done") return;
    this.dispose();
    this.media.stop();
    this.phase = "done";
    this.reason = reason;
    this.change();
  }
  dispose() {
    this.disposed = true;
    this.controller?.abort();
    clearTimeout(this.retry);
    if (this.auth && this.socket?.readyState !== WebSocket.OPEN) {
      const { room, token, session } = this.auth;
      void fetch("/api/leave", {
        method: "POST",
        keepalive: true,
        headers: {
          Authorization: "Bearer " + [room, token, session].join("."),
        },
      }).catch(() => {
        /* grace period covers total loss of connectivity */
      });
    } else this.send({ type: "leave" });
    this.socket?.close();
    this.socket = undefined;
    this.auth = undefined;
    this.invite = "";
    this.other = "";
    this.remote = {};
    this.peer?.close();
    this.peer = undefined;
  }
}
