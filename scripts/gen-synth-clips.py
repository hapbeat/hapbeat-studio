#!/usr/bin/env python3
"""gen-synth-clips.py

Synthesise the template clips described by numeric recipes in
scripts/synth-clips.json.

Output: public/library/clips/<category>/<name>.wav
        16000 Hz, 16-bit PCM, 1 or 2 channels (the same signal on each).

Recipe fields (one entry of "clips"):
  category, name  output folder and file name
  duration_ms     length; the clip has duration_ms * 16 samples
  channels        1 (mono) or 2 (the same signal left and right)
  peak            largest |sample| after scaling (fraction of full scale)
  bursts          [{at_ms, level, attack_ms, decay_ms}]: when each burst
                  starts, its level, a linear rise over attack_ms, then an
                  exponential decay with time constant decay_ms
  partials        [{hz, weight}]: the sine components every burst plays

Each sample i is the sum, over every burst b and partial p, of
  level_b * env_b(u) * weight_p * sin(2*pi*hz_p*u),  u = i/SR - at_ms_b/1000
(0 while u < 0), where env_b(u) = u/attack while u < attack, then
exp(-(u - attack)/decay). The sum is scaled so its largest |sample| is
peak, and the last 32 samples are faded to 0.

Re-run after editing scripts/synth-clips.json, then `npm run gen:library`
to refresh public/library/index.json.
"""

import json
import math
import os
import struct
import wave

HERE = os.path.dirname(__file__)
RECIPES = os.path.join(HERE, "synth-clips.json")
CLIPS_DIR = os.path.join(HERE, "..", "public", "library", "clips")
FADE = 32  # samples faded to 0 at the end


def gen_samples(clip, sr):
    n = clip["duration_ms"] * sr // 1000
    out = [0.0] * n
    for b in clip["bursts"]:
        start = b["at_ms"] / 1000
        attack = b["attack_ms"] / 1000
        decay = b["decay_ms"] / 1000
        for i in range(n):
            u = i / sr - start
            if u < 0:
                continue
            env = u / attack if u < attack else math.exp(-(u - attack) / decay)
            for p in clip["partials"]:
                out[i] += b["level"] * env * p["weight"] * math.sin(2.0 * math.pi * p["hz"] * u)
    top = max(abs(x) for x in out)
    scale = clip["peak"] / top if top > 0 else 0.0
    out = [x * scale for x in out]
    for k in range(FADE):
        out[n - FADE + k] *= 1 - k / (FADE - 1)
    return [max(-32767, min(32767, round(x * 32767))) for x in out]


def write_wav(path, samples, channels, sr):
    with wave.open(path, "wb") as w:
        w.setnchannels(channels)
        w.setsampwidth(2)      # 16-bit PCM
        w.setframerate(sr)
        frames = bytearray()
        for v in samples:
            frames += struct.pack("<h", v) * channels
        w.writeframes(bytes(frames))


def main():
    with open(RECIPES, encoding="utf-8") as f:
        recipes = json.load(f)
    sr = recipes["sample_rate"]
    for clip in recipes["clips"]:
        out_dir = os.path.join(CLIPS_DIR, clip["category"])
        os.makedirs(out_dir, exist_ok=True)
        write_wav(os.path.join(out_dir, f"{clip['name']}.wav"), gen_samples(clip, sr), clip["channels"], sr)
        print(f"  wrote {clip['category']}/{clip['name']}.wav")
    print(f"Done: {len(recipes['clips'])} clips -> {os.path.relpath(CLIPS_DIR)}")


if __name__ == "__main__":
    main()
