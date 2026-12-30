#!/usr/bin/env python3
"""Measurements behind alds/docs/PHASE-3B-SCENE-PROOF.md. Reads rendered MP4 files; writes nothing but its report.

    python3 alds/docs/evidence/phase3b0/measure-proofs.py file    <video.mp4>
    python3 alds/docs/evidence/phase3b0/measure-proofs.py compare <a.mp4> <b.mp4>
    python3 alds/docs/evidence/phase3b0/measure-proofs.py stems   <video.mp4> <name>-scenes.json <public dir> [instance]
    python3 alds/docs/evidence/phase3b0/measure-proofs.py flash   <video.mp4> [first frame] [last frame]

  file     container facts (ffprobe), integrated loudness and true peak (ffmpeg ebur128), hashes of the decoded
           picture and sound
  compare  decoded picture frame by frame (MD5 of each frame; PSNR of the ones that differ) and decoded sound
           sample by sample
  stems    where each sound cue of a scene report is heard in the decoded sound of the video: the cue's file is
           found by cross-correlation, inside the span of its own scene instance, and its position compared
           with the frame the cue was placed on
  flash    the mean brightness of each frame, and the frame on which it jumps most: where the hit flash starts

Nobody listens to anything here. Needs ffmpeg, ffprobe and numpy.
"""
import hashlib
import json
import re
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

SR = 48_000


def run(cmd, binary=False):
    r = subprocess.run(cmd, capture_output=True)
    if r.returncode != 0:
        raise SystemExit(f"{' '.join(map(str, cmd[:3]))} … failed: {r.stderr.decode(errors='replace')[-400:]}")
    return r if binary else r.stdout.decode(errors="replace")


def decoded_sound(video) -> np.ndarray:
    """The sound a decoder that follows the file plays: stereo, 48 kHz, as floats; shape (2, n)."""
    raw = run(["ffmpeg", "-v", "error", "-i", str(video), "-map", "0:a:0", "-f", "s16le", "-acodec", "pcm_s16le", "-ar", str(SR), "-ac", "2", "-"], binary=True).stdout
    return np.frombuffer(raw, dtype="<i2").reshape(-1, 2).T.astype(np.float64) / 32768


def frame_md5s(video) -> list[str]:
    out = run(["ffmpeg", "-v", "error", "-i", str(video), "-map", "0:v:0", "-f", "framemd5", "-"])
    return [line.split(",")[-1].strip() for line in out.splitlines() if line and not line.startswith("#")]


def read_wav(path) -> np.ndarray:
    with wave.open(str(path), "rb") as w:
        assert w.getframerate() == SR and w.getsampwidth() == 2, f"{path}: expected 48 kHz 16-bit"
        x = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").reshape(-1, w.getnchannels()).T.astype(np.float64) / 32768
    return x if x.shape[0] == 2 else np.vstack([x[0], x[0]])


def facts(video) -> dict:
    probe = json.loads(run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,codec_name,profile,width,height,r_frame_rate,nb_frames,pix_fmt,sample_rate,channels,start_time,duration:format=duration,size", "-of", "json", str(video)]))
    v = next(s for s in probe["streams"] if s["codec_type"] == "video")
    a = next((s for s in probe["streams"] if s["codec_type"] == "audio"), None)
    loud = subprocess.run(["ffmpeg", "-nostats", "-i", str(video), "-map", "0:a:0", "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True).stderr.decode(errors="replace")
    summary = loud[loud.rfind("Summary:"):]
    grab = lambda pattern: (lambda m: float(m.group(1)) if m else None)(re.search(pattern, summary))  # noqa: E731
    sound = decoded_sound(video)
    md5s = frame_md5s(video)
    return {
        "file": Path(video).name,
        "bytes": int(probe["format"]["size"]),
        "sha256": hashlib.sha256(Path(video).read_bytes()).hexdigest(),
        "video": f'{v["codec_name"]} {v.get("profile", "")} {v["width"]}x{v["height"]} {v["r_frame_rate"]} {v["pix_fmt"]}',
        "frames": int(v["nb_frames"]),
        "decoded_frames": len(md5s),
        "container_seconds": float(probe["format"]["duration"]),
        "audio": f'{a["codec_name"]} {a["sample_rate"]} Hz {a["channels"]} ch' if a else None,
        "audio_start_time": float(a["start_time"]) if a else None,
        "decoded_sound_samples": int(sound.shape[1]),
        "decoded_sound_seconds": round(sound.shape[1] / SR, 6),
        "integrated_lufs": grab(r"I:\s+(-?[\d.]+) LUFS"),
        "true_peak_dbtp": grab(r"Peak:\s+(-?[\d.]+) dBFS"),
        "sample_peak_dbfs": round(20 * np.log10(max(np.abs(sound).max(), 1e-12)), 2),
        "picture_md5": hashlib.md5("".join(md5s).encode()).hexdigest(),
        "sound_md5": hashlib.md5((sound * 32768).astype("<i2").tobytes()).hexdigest(),
    }


def compare(a, b) -> dict:
    ma, mb = frame_md5s(a), frame_md5s(b)
    differing = [i for i, (x, y) in enumerate(zip(ma, mb)) if x != y]
    out = {"a": Path(a).name, "b": Path(b).name, "frames": [len(ma), len(mb)], "identical_frames": len(ma) - len(differing) if len(ma) == len(mb) else None, "differing_frames": differing[:12], "differing_count": len(differing)}
    if differing or len(ma) != len(mb):
        psnr = subprocess.run(["ffmpeg", "-nostats", "-i", str(a), "-i", str(b), "-lavfi", "psnr", "-f", "null", "-"], capture_output=True).stderr.decode(errors="replace")
        m = re.search(r"average:([\d.inf]+) min:([\d.inf]+)", psnr)
        out["psnr_db"] = {"average": m.group(1), "min": m.group(2)} if m else None
    sa, sb = decoded_sound(a), decoded_sound(b)
    out["sound_samples"] = [int(sa.shape[1]), int(sb.shape[1])]
    n = min(sa.shape[1], sb.shape[1])
    diff = np.abs(sa[:, :n] - sb[:, :n])
    out["sound_identical"] = bool(sa.shape == sb.shape and not diff.any())
    out["sound_max_difference_dbfs"] = None if not diff.any() else round(20 * np.log10(diff.max()), 1)
    out["file_identical"] = Path(a).read_bytes() == Path(b).read_bytes()
    return out


def find(mix: np.ndarray, stem: np.ndarray) -> tuple[int, float]:
    """Where `stem` starts in `mix` (samples) and how clearly (peak of the normalised cross-correlation, 0..1)."""
    m, s = mix.sum(axis=0), stem.sum(axis=0)
    n = 1 << int(np.ceil(np.log2(m.size + s.size)))
    corr = np.fft.irfft(np.fft.rfft(m, n) * np.conj(np.fft.rfft(s, n)), n)
    lags = np.concatenate([np.arange(0, m.size), np.arange(-s.size + 1, 0)])
    corr = np.concatenate([corr[: m.size], corr[n - s.size + 1 :]])
    k = int(np.argmax(corr))
    lag = int(lags[k])
    seg = m[max(0, lag) : max(0, lag) + s.size]
    return lag, float(corr[k] / max(1e-12, np.linalg.norm(seg) * np.linalg.norm(s[: seg.size])))


def stems(video, report, public, only=None) -> list[dict]:
    mix = decoded_sound(video)
    data = json.loads(Path(report).read_text(encoding="utf-8"))
    fps = 30
    rows = []
    for inst in data["instances"]:
        if only and inst["id"] != only:
            continue
        # two instances of one scene play the same files: each one's sounds are looked for inside its own span
        own = np.zeros_like(mix)
        a, b = int(inst.get("start", 0) * SR // fps), int(inst.get("end", mix.shape[1] * fps // SR) * SR // fps)
        own[:, a:b] = mix[:, a:b]
        for cue in inst["cues"]:
            path = Path(public) / cue["file"]
            if not path.exists():
                rows.append({"instance": inst["id"], "cue": cue["id"], "error": f"{cue['file']} is not in {public}"})
                continue
            stem = read_wav(path)
            skip = int(round(cue["inOffset"] * SR / fps))
            stem = stem[:, skip : skip + cue["duration"] * SR // fps] * cue["volume"]
            placed = int(round(round(cue["timelineStart"] * 1000 / fps) / 1000 * SR))  # Remotion starts a clip's sound on a whole millisecond
            lag, clear = find(own, stem)
            rows.append({"instance": inst["id"], "cue": cue["id"], "sync": cue["sync"], "placed_frame": cue["timelineStart"], "placed_sample": placed, "heard_sample": lag,
                         "offset_samples": lag - placed, "offset_ms": round((lag - placed) / SR * 1000, 3), "heard_frame": round(lag / SR * fps, 3), "clarity": round(clear, 3)})
    return rows


def flash(video, first=0, last=None) -> dict:
    out = run(["ffmpeg", "-v", "error", "-i", str(video), "-map", "0:v:0", "-vf", "signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-", "-f", "null", "-"])
    luma = [float(x) for x in re.findall(r"YAVG=([\d.]+)", out)]
    last = len(luma) - 1 if last is None else last
    jumps = [(luma[i] - luma[i - 1], i) for i in range(max(1, first), last + 1)]
    rise, frame = max(jumps)
    return {"file": Path(video).name, "frames": len(luma), "largest_rise_at_frame": frame, "rise": round(rise, 2),
            "around": {i: round(luma[i], 2) for i in range(max(0, frame - 3), min(len(luma), frame + 4))}}


def main():
    if len(sys.argv) < 3:
        raise SystemExit(__doc__)
    what, args = sys.argv[1], sys.argv[2:]
    if what == "file":
        result = facts(args[0])
    elif what == "compare":
        result = compare(args[0], args[1])
    elif what == "stems":
        result = stems(args[0], args[1], args[2], args[3] if len(args) > 3 else None)
    elif what == "flash":
        result = flash(args[0], *(int(x) for x in args[1:3]))
    else:
        raise SystemExit(__doc__)
    print(json.dumps(result, indent=1))


if __name__ == "__main__":
    main()
