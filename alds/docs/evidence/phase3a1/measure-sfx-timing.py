#!/usr/bin/env python3
"""Where is the "loudest moment" of each sound in a kit? Measured from the WAV files, four ways.

    python3 alds/docs/evidence/phase3a1/measure-sfx-timing.py alds/public/sfx/film

Evidence for Phase 3A.1 (alds/docs/evidence/sfx-earshot.md, section 6). It reads the files and the kit's
manifest.json and writes nothing unless a second argument names a JSON file for the result. Needs numpy.
Nobody listens to anything here: these are measurements, not approved cue points.

  sample_peak   the single largest sample (either channel). One sample long, so a short spike decides it.
  loudest_5ms   centre of the 5 ms window with the most energy (mono mix, 1 ms steps). This is the definition
                earshot itself uses for its `peak_s` (forge/bank.py at the pinned commit).
  loudest_50ms  the same with a 50 ms window after K-weighting (ITU-R BS.1770, the filter loudness meters use).
  onset         start of the first 1 ms window within 30 dB of the loudest one (earshot's `onset_s`).

`lufs_max` is recomputed the way earshot defines it (K-weighted, 400 ms windows, zero-padded for shorter sounds)
to show what the manifest's only loudness field is: a level. It carries no position in time.
"""
import hashlib
import json
import math
import os
import sys
import wave

import numpy as np

# ITU-R BS.1770 K-weighting at 48 kHz: (b0, b1, b2, a1, a2) for the shelf and the high-pass
K_WEIGHTING = ((1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585),
               (1.0, -2.0, 1.0, -1.99004745483398, 0.99007225036621))


def biquad(x, b0, b1, b2, a1, a2):
    y = [0.0] * len(x)
    x1 = x2 = y1 = y2 = 0.0
    for i, v in enumerate(x.tolist()):
        out = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        x2, x1, y2, y1 = x1, v, y1, out
        y[i] = out
    return np.array(y)


def k_weighted_power(x):
    """Sum over the channels of the squared K-weighted signal."""
    total = np.zeros(len(x))
    for c in range(x.shape[1]):
        y = x[:, c]
        for coefficients in K_WEIGHTING:
            y = biquad(y, *coefficients)
        total += y * y
    return total


def window_sums(power, window, hop=1):
    c = np.concatenate([[0.0], np.cumsum(power)])
    starts = np.arange(0, max(1, len(power) - window + 1), hop)
    return c[np.minimum(starts + window, len(power))] - c[starts], starts


def measure(path):
    with wave.open(path, "rb") as w:
        rate, channels, frames, width = w.getframerate(), w.getnchannels(), w.getnframes(), w.getsampwidth()
        raw = w.readframes(frames)
    if width != 2:
        raise SystemExit(f"{path}: {width * 8}-bit samples; this script reads 16-bit PCM")
    x = np.frombuffer(raw, dtype="<i2").reshape(-1, channels).astype(np.float64) / 32768.0
    mono_power = x.mean(axis=1) ** 2
    peak = int(np.argmax(np.abs(x).max(axis=1)))
    e5, s5 = window_sums(mono_power, rate // 200, rate // 1000)
    loudest5 = int(s5[int(np.argmax(e5))]) + rate // 400
    e1, s1 = window_sums(mono_power, rate // 1000, rate // 4000)
    onset = int(s1[int(np.argmax(e1 >= e1.max() * 10 ** (-30 / 10)))])
    weighted = k_weighted_power(x)
    e50, s50 = window_sums(weighted, rate // 20)
    loudest50 = int(s50[int(np.argmax(e50))]) + rate // 40
    block = int(0.4 * rate)
    padded = np.concatenate([weighted, np.zeros(max(0, block - len(weighted)))])
    e400, _ = window_sums(padded, block, rate // 100)
    lufs = -0.691 + 10 * math.log10(float(e400.max()) / block)
    at = lambda sample: {"sample": sample, "seconds": round(sample / rate, 4), "frames_at_30fps": round(sample / rate * 30, 2)}
    return {
        "sample_rate": rate, "channels": channels, "samples": frames, "seconds": round(frames / rate, 4),
        "sha256": hashlib.sha256(open(path, "rb").read()).hexdigest(),
        "sample_peak": at(peak), "loudest_5ms": at(loudest5), "loudest_50ms_k_weighted": at(loudest50), "onset": at(onset),
        "lufs_max_recomputed": round(lufs, 1),
    }


def main():
    kit = sys.argv[1]
    manifest = json.load(open(os.path.join(kit, "manifest.json")))
    fields = sorted({key for sound in manifest["sounds"] for key in sound})
    result = {
        "$comment": "Measured from the files by alds/docs/evidence/phase3a1/measure-sfx-timing.py. Measurements, not approved cue points: nobody listened.",
        "kit": kit.replace(os.sep, "/"), "manifest_fields_per_sound": fields, "sounds": {},
    }
    print(f"manifest fields per sound: {', '.join(fields)}")
    print(f"{'sound':12}{'length':>8}{'sample peak':>13}{'loudest 5 ms':>14}{'K 50 ms':>9}{'onset':>8}   LUFS manifest / recomputed")
    for sound in manifest["sounds"]:
        m = measure(os.path.join(kit, sound["file"]))
        m["manifest"] = {"dur_s": sound.get("dur_s"), "lufs_max": sound.get("lufs_max")}
        result["sounds"][sound["name"]] = m
        f = lambda key: f"{m[key]['frames_at_30fps']:.2f} f"
        print(f"{sound['name']:12}{m['seconds'] * 30:6.1f} f{f('sample_peak'):>13}{f('loudest_5ms'):>14}{f('loudest_50ms_k_weighted'):>9}{f('onset'):>8}   {sound.get('lufs_max')} / {m['lufs_max_recomputed']}")
    if len(sys.argv) > 2:
        with open(sys.argv[2], "w") as out:
            json.dump(result, out, indent=1)
            out.write("\n")


if __name__ == "__main__":
    main()
