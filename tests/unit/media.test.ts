import { it, expect, vi } from "vitest";
import { Capture } from "../../lib/media";
it("stops a permission result that resolves after leaving", async () => {
  const stop = vi.fn();
  const pending = Promise.withResolvers<MediaStream>();
  vi.stubGlobal("navigator", {
    mediaDevices: { getUserMedia: () => pending.promise },
  });
  try {
    const media = new Capture(() => {});
    const starting = media.start();
    media.stop();
    pending.resolve({ getTracks: () => [{ stop }] } as unknown as MediaStream);
    await starting;
    expect(stop).toHaveBeenCalledOnce();
    expect(media.tracks).toEqual({});
  } finally {
    vi.unstubAllGlobals();
  }
});
