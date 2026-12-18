import { randomBytes, createHmac } from "node:crypto";
import type { ClientMessage, Credentials, ServerMessage } from "./protocol";
const key = () => randomBytes(24).toString("hex");
export interface Channel {
  send: (msg: ServerMessage) => void;
  close: () => void;
}
type Member = {
  name: string;
  session: string;
  channel?: Channel;
  until: number;
};
type Room = {
  hostToken: string;
  invite: string;
  expires: number;
  deadline: number;
  host?: Member;
  guest?: Member;
  request?: string;
  approved: boolean;
  epoch: number;
};
function ice(expires: number) {
  const list: Extract<ServerMessage, { type: "start" }>["iceServers"] = [];
  const stun = process.env.STUN_URLS ?? "stun:stun.l.google.com:19302";
  if (stun) list.push({ urls: stun.split(",") });
  const secret = process.env.TURN_SECRET;
  if (secret && process.env.TURN_URLS) {
    const username = Math.ceil(expires / 1000) + ":" + key();
    list.push({
      urls: process.env.TURN_URLS.split(","),
      username,
      credential: createHmac("sha1", secret).update(username).digest("base64"),
    });
  }
  return list;
}
export class Rooms {
  rooms = new Map<string, Room>();
  members = new Map<Channel, { id: string; member: Member }>();
  constructor(
    private ttl = 3600000,
    private grace = 30000,
  ) {}
  create(): Credentials | null {
    if (this.rooms.size >= 2000) return null;
    const room = key(),
      host = key(),
      invite = key();
    this.rooms.set(room, {
      hostToken: host,
      invite,
      expires: Date.now() + this.ttl,
      deadline: Date.now() + 30000,
      approved: false,
      epoch: 0,
    });
    return { room, host, invite };
  }
  private drop(member: Member | undefined, type: "declined" | "ended") {
    const ch = member?.channel;
    if (!ch) return;
    this.members.delete(ch);
    ch.send({ type });
    ch.close();
  }
  private finish(id: string, r: Room) {
    this.rooms.delete(id);
    this.drop(r.host, "ended");
    this.drop(r.guest, "ended");
  }
  private removeGuest(r: Room) {
    this.drop(r.guest, "declined");
    r.guest = undefined;
    r.request = undefined;
    r.host?.channel?.send({ type: "waiting" });
  }
  private refresh(r: Room) {
    const a = r.host,
      b = r.guest;
    if (!r.approved) {
      a?.channel?.send({
        type: "waiting",
        request: b?.channel ? r.request : undefined,
        name: b?.channel ? b.name : undefined,
      });
      b?.channel?.send({ type: "waiting" });
    } else if (a?.channel && b?.channel) {
      const epoch = ++r.epoch;
      a.channel.send({
        type: "start",
        name: b.name,
        epoch,
        iceServers: ice(r.expires),
      });
      b.channel.send({
        type: "start",
        name: a.name,
        epoch,
        iceServers: ice(r.expires),
      });
    } else (a?.channel ?? b?.channel)?.send({ type: "offline" });
  }
  private expired(id: string, r: Room, now: number) {
    if (
      now >= r.expires ||
      now >= (r.host?.until ?? r.deadline) ||
      (r.approved && r.guest && now >= r.guest.until)
    ) {
      this.finish(id, r);
      return true;
    }
    if (r.guest && now >= r.guest.until) this.removeGuest(r);
    return false;
  }
  sweep(now = Date.now()) {
    for (const [id, r] of this.rooms) this.expired(id, r, now);
  }
  disconnect(ch: Channel) {
    const m = this.members.get(ch);
    if (!m) return;
    this.members.delete(ch);
    m.member.channel = undefined;
    m.member.until = Date.now() + this.grace;
    const r = this.rooms.get(m.id);
    if (r) this.refresh(r);
  }
  leave(id: string, token: string, session: string) {
    const r = this.rooms.get(id);
    if (!r) return;
    if (token === r.hostToken && session === r.host?.session)
      this.finish(id, r);
    else if (token === r.invite && session === r.guest?.session) {
      if (r.approved) this.finish(id, r);
      else this.removeGuest(r);
    }
  }
  handle(ch: Channel, msg: ClientMessage) {
    const deny = () => {
      ch.send({ type: "unavailable" });
      ch.close();
    };
    const current = this.members.get(ch);
    if (msg.type === "auth" && !current) {
      const r = this.rooms.get(msg.room);
      if (!r || this.expired(msg.room, r, Date.now())) return deny();
      const host = msg.token === r.hostToken;
      if (!host && (msg.token !== r.invite || !r.host)) return deny();
      const role = host ? "host" : "guest";
      const old = r[role];
      if (old && old.session !== msg.session) return deny();
      if (old?.channel) {
        this.members.delete(old.channel);
        old.channel.close();
      }
      if (!old && !host) r.request = key();
      const member = {
        name: old?.name ?? msg.name,
        channel: ch,
        session: msg.session,
        until: Infinity,
      };
      r[role] = member;
      this.members.set(ch, { id: msg.room, member });
      this.refresh(r);
      return;
    }
    if (!current || msg.type === "auth") return deny();
    const { id, member } = current,
      r = this.rooms.get(id);
    if (!r || this.expired(id, r, Date.now())) return;
    const host = r.host === member;
    if (msg.type === "leave") {
      if (host || r.approved) this.finish(id, r);
      else this.removeGuest(r);
    } else if (msg.type === "decision") {
      if (!host) return deny();
      if (r.approved || !r.guest?.channel || msg.request !== r.request) return;
      if (!msg.allow) return this.removeGuest(r);
      r.approved = true;
      this.refresh(r);
    } else {
      if (!r.approved) return deny();
      if (msg.epoch === r.epoch) (host ? r.guest : r.host)?.channel?.send(msg);
    }
  }
}
declare global {
  var callRooms: Rooms | undefined;
}
