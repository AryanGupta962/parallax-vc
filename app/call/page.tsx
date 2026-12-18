import Room from "@/components/Room";

export default function CallPage() {
  const stun = process.env.STUN_URLS ?? "stun:stun.l.google.com:19302";
  return <Room manual={process.env.PARALLAX_WS !== "1"} stun={stun} />;
}
