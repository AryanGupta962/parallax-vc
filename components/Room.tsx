"use client";
import { ManualSession } from "@/lib/manual";
import { Exchange } from "./Exchange";
import Link from "next/link";
import { useState, useEffect, useRef } from "react";
import { Header } from "@/components/Header";
import { Inputs, Samples, useCapture } from "@/components/Preview";
import { Call } from "@/components/Call";
import { Session, parseInvite } from "@/lib/session";
import { Video, ArrowRight } from "lucide-react";

import { Invite } from "./Invite";
export default function Room({
  manual,
  stun,
}: {
  manual: boolean;
  stun: string;
}) {
  const media = useCapture();
  const [, update] = useState(0);
  const [s] = useState(() => {
    const change = () => update((n) => n + 1);
    return manual
      ? new ManualSession(media, change, stun)
      : new Session(media, change);
  });
  const [mode, setMode] = useState<"create" | "join">();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const initial = useRef(false);
  const { mic, front, rear } = media.tracks;
  const peer = s.peer;
  useEffect(() => {
    for (const [, caller] of s.callers) caller.peer.sync();
  }, [s, peer, front, rear, mic, mic?.enabled, media.quality]);
  useEffect(() => {
    if (!initial.current) {
      initial.current = true;
      const invite = parseInvite(location.href, manual);
      const host = location.hash === "#create";
      history.replaceState(null, "", "/call");
      queueMicrotask(() => {
        setMode(host ? "create" : "join");
        setCode(host ? "" : invite || "");
      });
    }
    const leave = () => s.end();
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      s.dispose();
    };
  }, [s, manual]);
  const host = mode === "create";
  if (s.phase === "call" && peer)
    return <Call session={s} media={media} peer={peer} />;
  return (
    <>
      <Header back />
      <main className="shell text-center max-w-[920px] pt-6 pb-16">
        {!mode ? null : s.phase === "done" ? (
          <>
            <h1>Call ended</h1>
            <p className="sub my-6">{s.reason}</p>
            <Link href="/" className="btn">
              Back home
            </Link>
          </>
        ) : mode === "join" && !code ? (
          <form
            className="panel"
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = parseInvite(
                String(new FormData(e.currentTarget).get("url")),
                manual,
              );
              if (!parsed)
                return setError("Paste a valid invitation from this site.");
              setCode(parsed);
              setError("");
            }}
          >
            <h1>Join a room</h1>
            <p className="sub my-4">
              {manual
                ? "Paste the private link from your host."
                : "Enter your six-character code or paste a room link."}
            </p>
            <input
              className="field"
              required
              name="url"
              aria-label="Invitation link"
              placeholder={
                manual ? "Invitation link" : "Room code or invitation link"
              }
              autoComplete="off"
            />
            <p className="text-red-700 my-4" role="alert">
              {error}
            </p>
            <button className="btn">
              Continue <ArrowRight size={18} />
            </button>
          </form>
        ) : (
          <>
            <h1>
              {s.phase === "preview"
                ? host
                  ? "Create a room"
                  : "Join a room"
                : s.status ||
                  (s.phase === "connecting"
                    ? "Connecting…"
                    : host
                      ? "Your room is ready"
                      : "Waiting for host approval")}
            </h1>
            {s.phase === "waiting" &&
              (s instanceof ManualSession ? (
                <Exchange session={s} />
              ) : (
                host && <Invite session={s} />
              ))}
            {s.phase === "preview" ? (
              <p className="sub my-4">
                {!manual && !host && (
                  <>
                    Room <strong>{code}</strong> ·{" "}
                  </>
                )}
                Preview your cameras and microphone. Only you can see this
                preview.{" "}
                {manual &&
                  (host
                    ? "Create a link, then paste your guest’s reply code."
                    : "You’ll send a reply code to your host.")}
              </p>
            ) : (
              <p className="sub my-4">Your preview is still private.</p>
            )}
            <Samples media={media} />
            <p className="sub my-4" role="status">
              {media.message}
            </p>
            {mic || front || rear ? <Inputs media={media} /> : null}
            {s.phase === "preview" ? (
              <>
                {!(mic || front || rear) ? (
                  <button
                    className="btn"
                    disabled={media.busy}
                    onClick={() => media.start()}
                  >
                    <Video />
                    Enable cameras and mic
                  </button>
                ) : (
                  <form
                    className="flex flex-wrap gap-3 justify-center mt-7"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!/^[\p{L}\p{M}\p{N} ._'-]{1,40}$/u.test(name.trim()))
                        return setError(
                          "Enter your name using letters, numbers, spaces or simple punctuation.",
                        );
                      void s.enter(name.trim(), code);
                    }}
                  >
                    <input
                      required
                      maxLength={40}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      autoComplete="off"
                      className="field max-w-xs"
                      placeholder="Your display name"
                      aria-label="Your display name"
                    />
                    <button
                      className="btn"
                      disabled={media.busy || !mic || (!front && !rear)}
                    >
                      {host
                        ? "Create private room"
                        : manual
                          ? "Create reply code"
                          : "Request to join"}
                      <ArrowRight size={19} />
                    </button>
                  </form>
                )}
                <p role="alert" className="text-red-700 my-4">
                  {error}
                </p>
              </>
            ) : (
              <button
                className="font-bold text-red-700 mt-4"
                onClick={() => s.end()}
              >
                {host ? "Close room" : "Cancel request"}
              </button>
            )}
          </>
        )}
      </main>
    </>
  );
}
