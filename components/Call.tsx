import { useState, useEffect, useRef } from "react";
import {
  Maximize,
  PictureInPicture2,
  VideoOff,
  LayoutGrid,
  Focus,
  PhoneOff,
  Activity,
} from "lucide-react";
import { Capture, modes, Quality, sides } from "@/lib/media";
import { Peer } from "@/lib/peer";
import { Session } from "@/lib/session";
import { Metrics } from "@/lib/quality";
import { Feed, Inputs } from "./Preview";

function Sound({ track }: { track: MediaStreamTrack }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [blocked, set] = useState(false);
  useEffect(() => {
    const el = audio.current!;
    el.srcObject = new MediaStream([track]);
    el.play().catch(() => set(true));
    return () => {
      el.srcObject = null;
    };
  }, [track]);
  return (
    <>
      <audio ref={audio} autoPlay />
      {blocked && (
        <button
          className="btn"
          onClick={() =>
            audio.current
              ?.play()
              .then(() => set(false))
              .catch(() => set(true))
          }
        >
          Enable sound
        </button>
      )}
    </>
  );
}
function Info({
  peer,
  media,
  start,
}: {
  peer: Peer;
  media: Capture;
  start: number;
}) {
  const [stats, set] = useState<Metrics>();
  const [time, tick] = useState(0);
  const [open, toggle] = useState(false);
  useEffect(() => {
    let busy = false,
      alive = true;
    const timer = setInterval(async () => {
      if (busy || peer.pc.connectionState !== "connected") return;
      busy = true;
      try {
        const data = await peer.monitor.sample(peer.pc, media.quality);
        if (alive) set(data);
      } catch {
      } finally {
        busy = false;
      }
    }, 2000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [peer, media]);
  useEffect(() => {
    if (!start) return;
    const timer = setInterval(
      () => tick(Math.floor((Date.now() - start) / 1000)),
      1000,
    );
    return () => clearInterval(timer);
  }, [start]);
  return (
    <div className="relative">
      <button
        className="chip tabular-nums"
        aria-label="Call statistics"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        <Activity size={17} />
        {String(Math.floor(time / 60)).padStart(2, "0")}:
        {String(time % 60).padStart(2, "0")}
      </button>
      {open && (
        <div className="absolute z-20 right-0 mt-2 text-sm bg-[#193c39] rounded-xl p-4 w-60 shadow-xl">
          {stats ? (
            <>
              <p>
                ↑ {stats.up} · ↓ {stats.down} kbps
              </p>
              <p>Available {stats.available ?? "–"} kbps</p>
              <p>
                Loss {stats.loss.toFixed(1)}% · RTT {stats.rtt} ms
              </p>
              <p>
                Jitter {stats.jitter} ms · {stats.dropped} dropped
              </p>
              {stats.video.map((v, i) => (
                <p key={i}>{v}</p>
              ))}
            </>
          ) : (
            "Collecting statistics…"
          )}
        </div>
      )}
    </div>
  );
}
function Tile({
  title,
  track,
  mirror,
  focus,
}: {
  title: string;
  track?: MediaStreamTrack;
  mirror: boolean;
  focus: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [error, set] = useState("");
  const [health, report] = useState("");
  async function display(pip = false) {
    const tile = ref.current!,
      video = tile.querySelector("video");
    try {
      set("");
      if (!video) return;
      if (pip) {
        if (document.pictureInPictureElement)
          await document.exitPictureInPicture();
        else await video.requestPictureInPicture();
      } else if (document.fullscreenElement) await document.exitFullscreen();
      else if (tile.requestFullscreen) await tile.requestFullscreen();
      else
        (
          video as HTMLVideoElement & { webkitEnterFullscreen: () => void }
        ).webkitEnterFullscreen();
    } catch {
      set("Display mode unavailable");
    }
  }
  return (
    <div ref={ref} className="tile">
      {track ? (
        <Feed key={track.id} track={track} mirror={mirror} report={report} />
      ) : (
        <VideoOff className="opacity-50" />
      )}
      <button
        className="chip absolute top-2 left-2 max-w-[90%]"
        aria-label={"Focus " + title}
        onClick={focus}
      >
        {track && health === "Live" && <i className="dot shrink-0" />}
        {track && health && health !== "Live" && (
          <span className="text-amber-200">{health}</span>
        )}
        <span className="truncate">{title}</span>
      </button>
      {track && (
        <div className="absolute right-2 bottom-2 flex gap-1">
          {document.pictureInPictureEnabled && (
            <button
              className="round"
              aria-label={"Picture in picture " + title}
              onClick={() => display(true)}
            >
              <PictureInPicture2 size={17} />
            </button>
          )}
          <button
            className="round"
            aria-label={"Fullscreen " + title}
            onClick={() => display()}
          >
            <Maximize size={17} />
          </button>
        </div>
      )}
      {error && (
        <button className="relative chip" onClick={() => set("")}>
          {error}
        </button>
      )}
    </div>
  );
}
export function Call({
  session: s,
  media,
  peer,
}: {
  session: Session;
  media: Capture;
  peer: Peer;
}) {
  const [focus, set] = useState<number>();
  return (
    <main className="call">
      <div className="toolbar">
        <span className="inline-flex items-center gap-2 font-semibold text-sm">
          {s.status === "Connected" && <i className="dot" />}
          {s.status}
        </span>
        <div className="flex gap-2 items-center">
          <select
            aria-label="Video quality"
            className="chip"
            value={media.quality}
            onChange={(e) => media.setQuality(e.target.value as Quality)}
          >
            {modes.map((m) => (
              <option key={m} value={m}>
                {m === "Auto" ? m : m + "p"}
              </option>
            ))}
          </select>
          <button
            className="round"
            aria-label={focus === undefined ? "Focus layout" : "Grid layout"}
            onClick={() => set(focus === undefined ? 0 : undefined)}
          >
            {focus === undefined ? (
              <Focus size={20} />
            ) : (
              <LayoutGrid size={20} />
            )}
          </button>
          <Info peer={peer} media={media} start={s.started} />
        </div>
      </div>
      <div className={"feeds " + (focus !== undefined ? "focused" : "")}>
        {[0, 1, 2, 3]
          .sort((a, b) => Number(b === focus) - Number(a === focus))
          .map((i) => {
            const side = sides[i % 2],
              local = i >= 2;
            return (
              <Tile
                key={i}
                title={(local ? "You" : s.other) + " · " + side}
                track={(local ? media.tracks : s.remote)[side]}
                mirror={local && side === "front"}
                focus={() => set(focus === i ? undefined : i)}
              />
            );
          })}
      </div>
      {media.message && (
        <p className="text-center text-sm mt-1">{media.message}</p>
      )}
      <div className="controls">
        {s.remote.mic && <Sound track={s.remote.mic} />}
        <Inputs media={media} />
        <button className="btn hang" onClick={() => s.end()}>
          <PhoneOff /> End call
        </button>
      </div>
    </main>
  );
}
