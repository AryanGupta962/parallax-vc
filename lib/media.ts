export const sides = ["front", "rear"] as const;
export type Side = (typeof sides)[number];
export type Slot = Side | "mic";
export type Tracks = Partial<Record<Slot, MediaStreamTrack>>;
export const modes = ["Auto", "360", "480", "720", "1080"] as const;
export type Quality = (typeof modes)[number];
const facing = { front: "user", rear: "environment" };
const constraints = (height: number) => ({
  height: { ideal: height },
  width: { ideal: Math.round((height * 16) / 9) },
  frameRate: { ideal: 30, max: 30 },
});
export const opposite = (s: Side) => (s === "front" ? "rear" : "front");
export class Capture {
  tracks: Tracks = {};
  devices: MediaDeviceInfo[] = [];
  ids: Partial<Record<Side, string>> = {};
  busy = false;
  single = false;
  private muteTimer?: ReturnType<typeof setTimeout>;
  private fallback() {
    this.single = true;
    this.message =
      "Single camera mode is active. Use Switch to change views when available.";
  }
  private checkCameras() {
    clearTimeout(this.muteTimer);
    const { front, rear } = this.tracks;
    if (!front || !rear || front.muted === rear.muted) return;
    // Brief mutes are normal while a camera warms up or the tab resumes.
    this.muteTimer = setTimeout(() => {
      if (
        this.tracks.front !== front ||
        this.tracks.rear !== rear ||
        front.muted === rear.muted ||
        document.hidden
      )
        return;
      this.release(front.muted ? "front" : "rear");
      this.fallback();
      this.change();
    }, 3000);
  }
  message = "";
  quality: Quality = "Auto";
  private generation = 0;
  constructor(public change: () => void) {}
  private release(slot: Slot) {
    const track = this.tracks[slot];
    if (track) {
      if (slot !== "mic") {
        clearTimeout(this.muteTimer);
        track.onmute = track.onunmute = null;
      }
      track.onended = null;
      track.stop();
    }
    delete this.tracks[slot];
  }
  stop() {
    this.generation++;
    for (const s of [...sides, "mic"] as const) this.release(s);
    this.single = false;
    this.devices = [];
    this.ids = {};
    this.message = "";
    this.busy = false;
    this.change();
  }
  private async get(options: MediaStreamConstraints, g: number) {
    const stream = await navigator.mediaDevices.getUserMedia(options);
    if (this.generation !== g) {
      stream.getTracks().forEach((t) => t.stop());
      throw Error("Cancelled");
    }
    return stream;
  }
  private attach(slot: Slot, track: MediaStreamTrack) {
    this.tracks[slot] = track;
    if (slot !== "mic") {
      track.onmute = track.onunmute = () => this.checkCameras();
      this.checkCameras();
    }
    track.onended = () => {
      if (this.tracks[slot] !== track) return;
      this.release(slot);
      if (slot !== "mic" && this.tracks[opposite(slot)]) {
        this.fallback();
        this.message = "Camera interrupted. " + this.message;
      } else
        this.message =
          slot === "mic"
            ? "Microphone disconnected. Reconnect the microphone."
            : "Camera interrupted. Try another camera or continue with one.";
      this.change();
    };
    this.change();
  }
  private async camera(side: Side, g: number) {
    const id = this.ids[side];
    const stream = await this.get(
      {
        video: {
          ...constraints(Number(this.quality) || 720),
          ...(id
            ? { deviceId: { exact: id } }
            : { facingMode: { exact: facing[side] } }),
        },
      },
      g,
    );
    const track = stream.getVideoTracks()[0];
    const actual = track.getSettings().deviceId;
    if (
      actual &&
      actual === this.tracks[opposite(side)]?.getSettings().deviceId
    ) {
      track.stop();
      throw Error("Duplicate camera");
    }
    this.attach(side, track);
  }
  async start(single = false) {
    if (this.busy) return;
    this.stop();
    this.single = single;
    const g = this.generation;
    this.busy = true;
    this.change();
    try {
      const stream = await this.get(
        {
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: {
            ...constraints(Number(this.quality) || 720),
            facingMode: { ideal: "user" },
          },
        },
        g,
      );
      this.attach("mic", stream.getAudioTracks()[0]);
      const first = stream.getVideoTracks()[0];
      const { deviceId, facingMode } = first.getSettings();
      const side: Side =
        facingMode === "environment" ||
        (!facingMode && /back|rear|environment/i.test(first.label))
          ? "rear"
          : "front";
      this.attach(side, first);
      this.ids[side] = deviceId;
      const inputs = await navigator.mediaDevices
        .enumerateDevices()
        .catch(() => []);
      if (g !== this.generation) return;
      this.devices = inputs.filter((d) => d.kind === "videoinput");
      const rest = this.devices.filter((d) => d.deviceId !== deviceId);
      const other = opposite(side);
      const match = rest.find((d) =>
        (side === "front" ? /back|rear|environment/i : /user|front/i).test(
          d.label,
        ),
      );
      this.ids[other] =
        match?.deviceId ?? (!facingMode ? rest[0]?.deviceId : undefined);
      if (this.devices.length === 1 && !this.ids[side])
        this.ids[side] = this.devices[0].deviceId;
      if (single) return;
      try {
        await this.camera(other, g);
        if (g !== this.generation) return;
        if (first.readyState === "ended") {
          this.release(side);
          this.fallback();
        }
      } catch {
        if (g !== this.generation) return;
        this.fallback();
        if (first.readyState === "ended" || first.muted) {
          this.release(side);
          await this.camera(side, g);
        }
      }
    } catch {
      if (g !== this.generation) return;
      this.stop();
      this.message = window.isSecureContext
        ? "Could not start capture. Check microphone and camera permissions and close other camera apps."
        : "Camera access requires HTTPS.";
      this.change();
    } finally {
      if (g === this.generation) {
        this.busy = false;
        this.change();
      }
    }
  }
  async toggle(slot: Slot, swap = false) {
    if (this.busy) return;
    const g = this.generation;
    this.message = "";
    this.busy = true;
    this.change();
    try {
      const track = this.tracks[slot];
      if (slot === "mic") {
        if (track) track.enabled = !track.enabled;
        else
          this.attach(
            slot,
            (await this.get({ audio: true }, g)).getAudioTracks()[0],
          );
      } else if (track && !swap) this.release(slot);
      else {
        const previous = opposite(slot);
        const switching = !!this.tracks[previous] && (swap || this.single);
        if (switching) this.release(previous);
        try {
          await this.camera(slot, g);
        } catch {
          if (g !== this.generation) return;
          this.message =
            "Camera unavailable. This device may only support one camera at a time.";
          if (switching) await this.camera(previous, g);
          else if (this.tracks[previous]) this.fallback();
        }
      }
    } catch {
      if (g === this.generation)
        this.message = "Could not reconnect. Check your device permissions.";
    } finally {
      if (g === this.generation) {
        this.busy = false;
        this.change();
      }
    }
  }
  async setQuality(value: Quality) {
    this.quality = value;
    this.change();
    const g = this.generation;
    for (const s of sides) {
      if (g !== this.generation || value !== this.quality) return;
      try {
        await this.tracks[s]?.applyConstraints(
          constraints(Number(value) || 720),
        );
      } catch {
        if (g === this.generation) {
          this.message = "Camera kept its current resolution.";
          this.change();
        }
      }
    }
  }
}
