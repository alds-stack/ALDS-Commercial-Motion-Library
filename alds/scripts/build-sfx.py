#!/usr/bin/env python3
"""Synthesise the sound effects of the ALDS zero can spin and place them in its project.

Every sound is generated here from noise and sine waves with numpy. No recordings, samples or sound
libraries are used, so the WAV files are original to this repository and fall under its Apache-2.0
license like the rest of alds/.

The script reads the can clip of alds/projects/alds-zero-can-spin.json (rise, spin, zoom timing) and
the glint timing of its impact-FX clip, times every sound to that motion, and writes:

  alds/public/audio/alds-zero/<stem>.wav   48 kHz 16-bit stereo, one file per sound
  the project's "SFX · …" tracks           one audio-clip per stem; start frame and length match the file
  alds/out/alds-zero/sfx-mix.wav           the full mix, for listening and measuring (not committed)

The stems are balanced as one mix. The script measures the mix (ITU-R BS.1770 loudness, 4x oversampled
peaks), applies one gain to all stems to reach about -15 LUFS integrated, and bakes one linked peak
limiter into every stem: true peak at or below -2 dBTP, so the AAC encode of the export stays under
-1 dBTP. The Workbench export adds the clips together unchanged, so it plays that mix at clip volume 1.

If you change the spin or zoom timing in the project, run the script again to retime the sounds.
Clip volumes and hidden tracks you set on the SFX tracks are kept.

Scenes (alds/scenes/): a scene instance with other timing can have its sounds made again. The scene engine
hands this script the named times of that instance (--events) and a project, a folder and a public path of
the render's own (--project, --out, --public-prefix); see alds/scenes/lib/scene-files.mjs. With --events the
script refuses to write to the committed project or the committed sound files.

Run:   python3 alds/scripts/build-sfx.py
       python3 alds/scripts/build-sfx.py --print-events            # the times it works from, as JSON; writes nothing
Needs: numpy
"""
from __future__ import annotations

import argparse
import json
import wave
import zlib
from pathlib import Path

import numpy as np

SR = 48_000
ROOT = Path(__file__).resolve().parents[1]
PROJECT = ROOT / "projects" / "alds-zero-can-spin.json"
OUT_DIR = ROOT / "public" / "audio" / "alds-zero"
MIX_OUT = ROOT / "out" / "alds-zero" / "sfx-mix.wav"
PUBLIC_PREFIX = "alds/audio/alds-zero"  # how the Workbench reaches OUT_DIR (alds/public is served as alds/)
CAN_CARD = "alds-pack-label-wrap"
FX_CARD = "alds-fx-impact-splash"
SFX_TRACK = "trk-sfx-"

TARGET_LUFS = -15.0
CEILING_DBTP = -2.0  # leaves room for the AAC encode of the export (measured +0.9 dB on this mix)


# ---------------------------------------------------------------- easing (same curves as alds/src/motion.ts)
def bezier(x1: float, y1: float, x2: float, y2: float):
    """CSS cubic-bezier easing, vectorised: solves x(s) = p by bisection, returns y(s)."""

    def ease(p):
        p = np.clip(np.asarray(p, dtype=float), 0.0, 1.0)
        lo, hi = np.zeros_like(p), np.ones_like(p)
        for _ in range(42):
            s = (lo + hi) / 2
            xs = 3 * (1 - s) ** 2 * s * x1 + 3 * (1 - s) * s**2 * x2 + s**3
            lo, hi = np.where(xs < p, s, lo), np.where(xs < p, hi, s)
        s = (lo + hi) / 2
        return 3 * (1 - s) ** 2 * s * y1 + 3 * (1 - s) * s**2 * y2 + s**3

    return ease


EASE = {
    "arrive": bezier(0.16, 1, 0.3, 1),
    "move": bezier(0.65, 0, 0.35, 1),
    "land": bezier(0.55, 0, 0.2, 1.12),
    "lift": bezier(0.2, 1.25, 0.3, 1),
    "crane": bezier(0.2, 0, 0.25, 1),
    "linear": lambda p: np.clip(np.asarray(p, dtype=float), 0.0, 1.0),
}


def speed_of(curve: np.ndarray) -> np.ndarray:
    """Absolute rate of change per second of a curve sampled on the timeline, scaled to a peak of 1."""
    v = np.abs(np.gradient(curve) * SR)
    return v / max(v.max(), 1e-12)


# ---------------------------------------------------------------- the motion this score follows
def frame_time(frame: int, fps: int) -> float:
    """Where Remotion starts the audio of a clip that starts on `frame`: whole milliseconds."""
    return int(round(frame * 1000 / fps)) / 1000


# Slider ranges of the Label-Wrap Pack Shot fields the score reads (label-wrap.tsx, camera.ts zoomFields,
# schema.ts animationFields). The preset clamps its props to these, so the sounds are timed the same way.
CAN_RANGES = {
    "delay": (0, 3), "inDur": (0.15, 2.5), "spinDur": (0.5, 6), "turns": (-1.5, 1.5),
    "zoomAmount": (1, 2.5), "zoomPeak": (10, 90), "zoomHold": (0, 3),
}


def slider(props: dict, key: str, default: float, lo: float, hi: float) -> float:
    """A slider prop as the presets read it: a finite number clamped to its range, else the default."""
    v = props.get(key)
    ok = isinstance(v, (int, float)) and not isinstance(v, bool) and np.isfinite(v)
    return min(hi, max(lo, float(v))) if ok else default


class Motion:
    """Times (seconds) read from the project, with the Label-Wrap defaults where a prop is missing. The score
    is built for the "Zoom in, then out" move; with any other zoom setting the hit falls where the spin has
    nearly landed and there is no push-in riser curve or pull-back air."""

    def __init__(self, project: dict, events: dict | None = None):
        self.fps = int(project.get("fps", 30))
        clips = [c for tr in project["tracks"] for c in tr["clips"]]
        can = next((c for c in clips if c["cardId"] == CAN_CARD), None)
        if can is None:
            raise SystemExit(f"no {CAN_CARD} clip in the project")
        p = can.get("props", {})
        num = lambda k, d: slider(p, k, d, *CAN_RANGES[k])  # noqa: E731
        self.can_start = can["start"] / self.fps
        self.length_frames = max(c["start"] + c["duration"] for c in clips if c["cardId"] != "audio-clip")
        self.n = self.length_frames * SR // self.fps
        self.clip = can["duration"] / self.fps
        self.delay = num("delay", 0.0)
        self.in_dur = num("inDur", 1.0)
        self.spin_dur = num("spinDur", 2.8)
        self.turns = num("turns", 1.0)
        self.spin_ease = EASE.get(p.get("spinEase", "crane"), EASE["crane"])
        self.zoom_move = p.get("zoomMove", "none")
        self.zoom_amount = num("zoomAmount", 1.4)
        peak = num("zoomPeak", 50.0) / 100 * self.clip
        hold = min(self.clip, max(0.0, num("zoomHold", 0.4)))
        self.zooms = self.zoom_move == "in-out" and self.zoom_amount > 1
        if self.zooms:
            self.reach, self.leave = self.can_start + max(0.0, peak - hold / 2), self.can_start + min(self.clip, peak + hold / 2)
        else:  # no zoom: hit when the spin has nearly landed, no push-in or pull-back
            self.reach = self.leave = self.can_start + self.delay + 0.75 * self.spin_dur
        # the hit sound starts on the first frame at or after the zoom lands (the frame the flash first shows),
        # at that frame's start rounded to whole milliseconds, which is where Remotion places a clip's audio
        self.hit_frame = int(np.ceil(self.reach * self.fps - 1e-6))
        self.hit = frame_time(self.hit_frame, self.fps)
        # the can opens as the camera starts to pull back (or a beat after the hit when there is no pull-back)
        self.crack = self.leave + 0.05 if self.leave > self.hit else self.hit + 0.45
        # glints: the same rule and ranges as the Impact Splash FX clip (impact-fx.tsx, glintTimes)
        fx = next((c for c in clips if c["cardId"] == FX_CARD), None)
        if fx is None:
            self.glints = [self.reach + 1.05 + i * 0.27 for i in range(3)]
        else:
            fp = fx.get("props", {})
            hit_at = fx["start"] / self.fps + slider(fp, "hitAt", 0.3, 0, 10)
            delay, gap = slider(fp, "glintDelay", 1.05, 0, 5), slider(fp, "glintGap", 0.27, 0.05, 2)
            self.glints = [hit_at + delay + i * gap for i in range(int(round(slider(fp, "glints", 3, 0, 6))))]
        # A scene hands over its named events (alds/scenes/lib/scene-engine.mjs): the same moments, worked out
        # once for picture and sound. They replace this script's own reading of the project, value for value.
        self.source = "project"
        if events is not None:
            self.reach, self.leave = float(events["reach"]), float(events["leave"])
            self.hit_frame = int(events["hit_frame"])
            self.hit = frame_time(self.hit_frame, self.fps)
            self.crack = float(events["crack"])
            self.glints = [float(g) for g in events["glints"]]
            self.source = "events file"

        t = np.arange(self.n) / SR
        self.t = t
        tc = t - self.can_start
        # spin angle (degrees) and its speed; the rise entrance (arrive ease) and its fade-in
        spin = self.turns * 360 * self.spin_ease((tc - self.delay) / max(1e-6, self.spin_dur))
        self.spin_progress = np.clip((tc - self.delay) / max(1e-6, self.spin_dur), 0, 1)
        self.spin_speed = speed_of(spin)
        raw = np.clip((tc - self.delay) / max(1e-6, self.in_dur), 0, 1)
        self.rise_speed = speed_of(EASE["arrive"](raw)) * np.clip(raw * 2.2, 0, 1)
        # camera: push-in up to `reach`, pull-back from `leave` to the end of the clip
        end = self.can_start + self.clip
        k_in = EASE["move"](np.clip((t - self.can_start) / max(1e-6, self.reach - self.can_start), 0, 1))
        k_out = EASE["move"](np.clip((t - self.leave) / max(1e-6, end - self.leave), 0, 1))
        self.push = np.where(t < self.reach, k_in, 1.0) if self.zooms else np.clip(t / max(self.reach, 1e-6), 0, 1)
        self.pull_speed = speed_of(np.where(t >= self.leave, k_out, 0.0)) if self.zooms and end > self.leave + 0.1 else np.zeros_like(t)


# ---------------------------------------------------------------- DSP helpers
def rng_for(name: str) -> np.random.Generator:
    return np.random.default_rng(zlib.crc32(name.encode()))


def fft_size(n: int) -> int:
    return 1 << int(np.ceil(np.log2(max(n, 2))))


def filt(x: np.ndarray, mag) -> np.ndarray:
    """Zero-phase filter along the last axis by a magnitude response mag(f) (gentle slopes only)."""
    n = x.shape[-1]
    m = fft_size(n + 16384)
    f = np.fft.rfftfreq(m, 1 / SR)
    return np.fft.irfft(np.fft.rfft(x, m, axis=-1) * mag(f), m, axis=-1)[..., :n]


def lp(fc: float, order: int = 2):
    return lambda f: 1 / np.sqrt(1 + (f / fc) ** (2 * order))


def hp(fc: float, order: int = 2):
    return lambda f: 1 / np.sqrt(1 + (fc / np.maximum(f, 1e-3)) ** (2 * order))


def bp(fc, q: float):
    return lambda f: 1 / np.sqrt(1 + q * q * (f / fc - fc / np.maximum(f, 1e-3)) ** 2)


def chain(*parts):
    return lambda f: np.prod([g(f) for g in parts], axis=0)


def tv_filter(x: np.ndarray, gain, nfft: int = 1024, hop: int = 256) -> np.ndarray:
    """Time-varying filter (short-time Fourier transform, sqrt-Hann windows, 75 % overlap).
    gain(f[1, bins], t[frames, 1]) gives the gain of every bin at every frame centre (seconds from x[0])."""
    x = np.atleast_2d(x)
    ch, n = x.shape
    xp = np.pad(x, ((0, 0), (nfft, 2 * nfft)))
    starts = np.arange(0, xp.shape[1] - nfft + 1, hop)
    win = np.sqrt(0.5 - 0.5 * np.cos(2 * np.pi * np.arange(nfft) / nfft))
    f = np.fft.rfftfreq(nfft, 1 / SR)[None, :]
    tc = ((starts + nfft / 2 - nfft) / SR)[:, None]
    g = gain(f, tc)
    idx = starts[:, None] + np.arange(nfft)[None, :]
    out = np.zeros_like(xp)
    for c in range(ch):
        y = np.fft.irfft(np.fft.rfft(xp[c][idx] * win, axis=1) * g, nfft, axis=1) * win
        for k, s in enumerate(starts):
            out[c, s : s + nfft] += y[k]
    return out[:, nfft : nfft + n] / 2.0  # periodic Hann at a quarter-window hop sums to 2


def interp(tt: np.ndarray, t: np.ndarray, v: np.ndarray) -> np.ndarray:
    return np.interp(tt, t, v, left=v[0], right=v[-1])


def smooth_noise(rng, n: int, hz: float) -> np.ndarray:
    """Slow random movement, unit standard deviation."""
    s = filt(rng.standard_normal(n), lp(hz, 2))
    return s / max(s.std(), 1e-12)


def stereo_noise(rng, n: int, corr: float = 0.3) -> np.ndarray:
    """Two noise channels with a set correlation: a wide source that still sums to mono cleanly."""
    c, l, r = rng.standard_normal((3, n))
    a = np.sqrt(corr)
    return np.stack([a * c + np.sqrt(1 - corr) * l, a * c + np.sqrt(1 - corr) * r])


def pan2(x: np.ndarray, pan) -> np.ndarray:
    """Mono to stereo, constant power; pan -1 (left) .. 1 (right), scalar or per sample."""
    th = (np.clip(pan, -1, 1) + 1) * np.pi / 4
    return np.stack([x * np.cos(th), x * np.sin(th)])


def place(dst: np.ndarray, src: np.ndarray, t0: float) -> None:
    """Add a stereo sound into the timeline at t0 seconds (cut to the timeline)."""
    i0 = int(round(t0 * SR))
    n = src.shape[-1]
    a, b = max(0, i0), min(dst.shape[-1], i0 + n)
    if a < b:
        dst[:, a:b] += src[:, a - i0 : b - i0]


def env_ad(t: np.ndarray, attack: float, decay: float) -> np.ndarray:
    """Attack (1 - e^-t/a) then exponential decay; zero before t = 0."""
    tt = np.maximum(t, 0)
    return np.where(t >= 0, (1 - np.exp(-tt / attack)) * np.exp(-tt / decay), 0.0)


def bubble(f0: float, tau: float, rise: float, rng, click: float = 0.2) -> np.ndarray:
    """A water drop: a bubble ringing at f0 whose pitch rises as it shrinks (Minnaert resonance model),
    with the tiny tick of the drop hitting the surface."""
    n = int(min(7 * tau, 0.35) * SR)
    t = np.arange(n) / SR
    f = f0 * (1 + rise * t / tau)
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * env_ad(t, 0.0005, tau)
    if click > 0:
        k = int(0.002 * SR)
        y[:k] += click * filt(rng.standard_normal(k), hp(2500, 2)) * np.exp(-np.arange(k) / (0.0004 * SR))
    return y


def ring(t: np.ndarray, modes, rng, detune: float = 0.003, attack: float = 0.0008) -> np.ndarray:
    """Inharmonic struck-metal/glass ring: (freq, decay, amp) modes, each channel slightly detuned (shimmer)."""
    out = np.zeros((2, t.size))
    for f, tau, a in modes:
        for c in range(2):
            fc = f * (1 + rng.uniform(-detune, detune))
            out[c] += a * np.sin(2 * np.pi * fc * t + rng.uniform(0, 2 * np.pi)) * env_ad(t, attack, tau)
    return out


def tame(x: np.ndarray, below_peak_db: float) -> np.ndarray:
    """Round off the loudest peaks of a clicky layer with a tanh knee `below_peak_db` under its peak, so a
    few spikes do not make the mix limiter turn everything down."""
    c = np.abs(x).max() * 10 ** (-below_peak_db / 20)
    return c * np.tanh(x / c) if c > 0 else x


def fft_convolve(x: np.ndarray, ir: np.ndarray) -> np.ndarray:
    if x.ndim == 1:
        x = np.stack([x, x])
    n = x.shape[1] + ir.shape[1] - 1
    m = fft_size(n)
    return np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(ir, m), m)[:, :n]


def reverb_ir(rng, seconds: float, rt_low: float, rt_high: float, predelay: float = 0.012) -> np.ndarray:
    """Stereo room tail: decorrelated noise decaying faster in the treble, a few early reflections,
    normalised to unit energy per channel."""
    n = int(seconds * SR)
    t = np.arange(n) / SR

    def decay(f, tt):
        u = np.clip(np.log(np.maximum(f, 1) / 300) / np.log(9000 / 300), 0, 1)
        return np.exp(-6.91 * np.maximum(tt, 0) / (rt_low + (rt_high - rt_low) * u)) * lp(11000, 1)(f)

    tail = tv_filter(rng.standard_normal((2, n)), decay, nfft=512, hop=128) * (1 - np.exp(-t / 0.006))
    for c in range(2):
        for _ in range(7):
            d = rng.uniform(0.004, 0.04)
            tail[c, int(d * SR)] += rng.choice([-1, 1]) * 2.5 * np.exp(-d / 0.03)
    tail /= np.sqrt(np.mean(np.sum(tail**2, axis=1)))
    return np.pad(tail, ((0, 0), (int(predelay * SR), 0)))


def wet(x: np.ndarray, ir: np.ndarray, n: int) -> np.ndarray:
    return fft_convolve(filt(x, hp(180, 2)), ir)[:, :n]


# ---------------------------------------------------------------- loudness and peaks (ITU-R BS.1770-4)
def k_weight(x: np.ndarray) -> np.ndarray:
    """BS.1770 K-weighting (48 kHz coefficients), applied through the exact frequency response."""
    n = x.shape[-1]
    m = fft_size(n + SR)
    z1 = np.exp(-1j * 2 * np.pi * np.fft.rfftfreq(m, 1 / SR) / SR)
    h1 = (1.53512485958697 - 2.69169618940638 * z1 + 1.19839281085285 * z1**2) / (1 - 1.69065929318241 * z1 + 0.73248077421585 * z1**2)
    h2 = (1 - 2 * z1 + z1**2) / (1 - 1.99004745483398 * z1 + 0.99007225036621 * z1**2)
    return np.fft.irfft(np.fft.rfft(x, m, axis=-1) * h1 * h2, m, axis=-1)[..., :n]


def _blocks(x: np.ndarray) -> np.ndarray:
    """Mean square (channels summed) of 400 ms blocks every 100 ms."""
    y = k_weight(np.atleast_2d(x))
    c = np.concatenate([[0.0], np.cumsum(np.sum(y**2, axis=0))])
    w, hop = int(0.4 * SR), int(0.1 * SR)
    s = np.arange(0, max(1, y.shape[1] - w + 1), hop)
    return (c[np.minimum(s + w, len(c) - 1)] - c[s]) / w


def lufs_integrated(x: np.ndarray) -> float:
    z = _blocks(x)
    z = z[-0.691 + 10 * np.log10(np.maximum(z, 1e-20)) > -70]
    if not z.size:
        return -np.inf
    rel = -0.691 + 10 * np.log10(z.mean()) - 10
    z = z[-0.691 + 10 * np.log10(z) > rel]
    return float(-0.691 + 10 * np.log10(z.mean()))


def lufs_momentary_max(x: np.ndarray) -> float:
    return float(-0.691 + 10 * np.log10(max(_blocks(x).max(), 1e-20)))


def oversampled_peak(x: np.ndarray, factor: int = 4) -> np.ndarray:
    """Per-sample peak of the 4x oversampled signal (max over channels): a true-peak estimate."""
    n = x.shape[-1]
    m = fft_size(n + 4096)
    up = np.fft.irfft(np.fft.rfft(x, m, axis=-1), m * factor, axis=-1)[..., : n * factor] * factor
    return np.abs(up).max(axis=0).reshape(n, factor).max(axis=1)


def db(x: float) -> float:
    return 20 * np.log10(max(x, 1e-12))


def fit(x: np.ndarray, target_lufs_m: float) -> np.ndarray:
    """Scale a layer so its loudest 400 ms reads target_lufs_m (momentary LUFS): levels set by ear-weighted
    loudness rather than by the arbitrary scale each synthesis comes out at."""
    return x * 10 ** ((target_lufs_m - lufs_momentary_max(x)) / 20)


def limiter_gain(mix: np.ndarray, ceiling: float, look: float = 0.005, release: float = 0.09) -> np.ndarray:
    """Gain curve of a look-ahead peak limiter: reaches the needed reduction before each peak,
    ramps smoothly, recovers exponentially."""
    need = np.minimum(1.0, ceiling / np.maximum(oversampled_peak(mix), 1e-12))
    L = int(look * SR)
    held = need.copy()
    for k in range(1, L + 1):  # minimum over the next L samples
        held[:-k] = np.minimum(held[:-k], need[k:])
    c = np.concatenate([[0.0], np.cumsum(np.concatenate([np.ones(L), held]))])
    ramp = (c[L + 1 :] - c[1:-L]) / L  # mean over the previous L samples: ends at or below `need` at each peak
    out = np.empty_like(ramp)
    a = np.exp(-1 / (release * SR))
    g = 1.0
    for i, r in enumerate(ramp):
        g = r if r < g else r + (g - r) * a
        out[i] = g
    return out


# ---------------------------------------------------------------- the sounds
def water_bed(m: Motion) -> np.ndarray:
    """Wet glass and a pool off screen: a soft trickle, small bubbles, a few close drops in a room."""
    rng = rng_for("water-bed")
    t, n = m.t, m.n
    trickle = filt(stereo_noise(rng, n, 0.25), chain(bp(2300, 0.75), hp(420, 2), lp(9500, 2)))
    trickle *= 1 + 0.35 * np.tanh(smooth_noise(rng, n, 3.0))
    small = np.zeros((2, n))
    for _ in range(int(m.n / SR * 22)):
        b = bubble(rng.uniform(1700, 5200), rng.uniform(0.004, 0.012), rng.uniform(0.15, 0.6), rng, click=0.05)
        place(small, pan2(b * 10 ** rng.uniform(-1.2, 0), rng.uniform(-0.8, 0.8)), rng.uniform(0, m.n / SR))
    drops = np.zeros((2, n))
    # one drop opens the spot, two fall while the can turns, one closes it ("button")
    for at, pan, f0, tau, amp in [(0.05, -0.35, 1320, 0.034, 1.0), (0.86, 0.42, 1860, 0.024, 0.55),
                                  (1.38, -0.2, 1580, 0.028, 0.5), (m.n / SR - 0.3, 0.22, 1240, 0.036, 0.85)]:
        place(drops, pan2(amp * bubble(f0, tau, 0.55, rng, click=0.25), pan), at)
    ir = reverb_ir(rng, 1.6, 1.25, 0.45)
    drops = drops + 0.42 * wet(drops, ir, n)
    small = small + 0.3 * wet(small, ir, n)
    bed = fit(trickle, -37) + fit(small, -34) + fit(drops, -23)
    # duck under the hit and the can opening so they land clean
    duck = (1 - 0.55 * env_ad(t - (m.hit - 0.03), 0.03, 0.55)) * (1 - 0.3 * env_ad(t - m.crack, 0.02, 0.5))
    return bed * duck * np.clip(t / 0.12, 0, 1)


def spin_whoosh(m: Motion) -> np.ndarray:
    """Air moved by the can: a lift as it rises in, then a whoosh that follows the spin's speed."""
    rng = rng_for("spin-whoosh")
    t, n = m.t, m.n
    v = np.maximum(m.spin_speed, 0.8 * m.rise_speed)
    v = filt(v, lp(6, 1)).clip(0, None)
    v /= v.max()
    v *= 1 - np.exp(-t / 0.05)
    lift_w = m.rise_speed / max(m.rise_speed.max(), 1e-9)

    def shape(f, tt):
        vv = interp(tt, t, v)
        lw = interp(tt, t, lift_w)
        fc = 320 + 2100 * vv**1.3 + 500 * lw  # brighter as it speeds up; the lift starts brighter
        body = bp(fc, 1.35)(f) * vv**1.6
        weight = 0.55 * bp(fc * 0.38, 1.0)(f) * vv**1.4  # low air: the can has mass
        edge = 0.3 * bp(fc * 2.3, 3.2)(f) * vv**2.4  # a faint airy edge at speed
        return (body + weight + edge) * hp(110, 2)(f) * lp(10000, 2)(f)

    y = tv_filter(stereo_noise(rng, n, 0.55), shape)
    pan = -0.35 + 0.7 * m.spin_progress  # the label's face travels left to right as the can turns
    y = np.stack([y[0] * np.cos((pan + 1) * np.pi / 4) * np.sqrt(2), y[1] * np.sin((pan + 1) * np.pi / 4) * np.sqrt(2)])
    return fit(y, -18)


def zoom_riser(m: Motion) -> np.ndarray:
    """Tension into the hit: a reversed shimmer that swells and brightens, over a rising tone,
    cut just before the hit so the hit lands in a short breath of silence."""
    rng = rng_for("zoom-riser")
    t, n = m.t, m.n
    end = m.hit - 0.035
    start = max(0.0, m.hit - 1.55)
    if end - start < 0.3:
        return np.zeros((2, n))
    L = int((end - start) * SR)
    tl = np.arange(L) / SR

    def cymbal(f, tt):  # a bright decay; played backwards its treble arrives last
        u = np.clip(np.log(np.maximum(f, 1) / 500) / np.log(14000 / 500), 0, 1)
        return np.exp(-6.91 * np.maximum(tt, 0) / (1.1 - 0.62 * u)) * hp(900, 2)(f) * lp(13000, 2)(f)

    swell = tv_filter(stereo_noise(rng, L, 0.2), cymbal)[:, ::-1]
    u = tl / tl[-1]
    # rising tone: band-limited saw stack (root, fifth, octave) that climbs an octave as the camera pushes in
    k_push = interp(start + tl, t, m.push)
    curve = 0.55 * u**1.7 + 0.45 * (k_push - k_push[0]) / max(k_push[-1] - k_push[0], 1e-9)
    f_root = 98 * 2**curve
    cutoff = 380 * 16 ** (u**1.4)
    tone = np.zeros((2, L))
    for ratio, amp in [(1.0, 1.0), (1.5, 0.55), (2.0, 0.4)]:
        for c, cents in enumerate((-6, 7)):
            ph = 2 * np.pi * np.cumsum(f_root * ratio * 2 ** (cents / 1200)) / SR + rng.uniform(0, 6.3)
            for h in range(1, 40):
                fh = f_root * ratio * h
                w = np.where(fh < 16000, 1 / np.sqrt(1 + (fh / cutoff) ** 4), 0.0) / h
                tone[c] += amp * w * np.sin(h * ph)
    trem_rate = 5 + 13 * u**2
    trem = 1 - 0.22 * u * (0.5 + 0.5 * np.sin(2 * np.pi * np.cumsum(trem_rate) / SR))
    tone *= trem * u**2.4 * (1 - np.exp(-tl / 0.25))
    swell = tame(swell / max(np.abs(swell).max(), 1e-9), 4)
    tail_cut = np.clip((L - np.arange(L)) / (0.012 * SR), 0, 1)  # a 12 ms release at the very end
    body = fit(swell * tail_cut, -18) + fit(tone * tail_cut, -26)
    out = np.zeros((2, n))
    place(out, body, start)
    return out


def impact(m: Motion) -> np.ndarray:
    """The hit when the camera lands on the label: sub drop, body thump, snap, a short aluminium ring,
    a splash with scattered droplets, and a hall tail."""
    rng = rng_for("impact")
    n = m.n - int(round(m.hit * SR))
    if n <= 0:
        return np.zeros((2, m.n))
    t = np.arange(n) / SR
    f_sub = 41 + (95 - 41) * np.exp(-t / 0.09)
    sub = np.sin(2 * np.pi * np.cumsum(f_sub) / SR) * env_ad(t, 0.002, 0.3)
    sub = np.tanh(3.2 * sub) / np.tanh(3.2)  # harmonics so phones, which cannot play the sub, still feel it
    f_body = 72 + (165 - 72) * np.exp(-t / 0.028)
    body = np.sin(2 * np.pi * np.cumsum(f_body) / SR) * env_ad(t, 0.0007, 0.11)
    click = tame(filt(rng.standard_normal(n) * env_ad(t, 0.0002, 0.0025), chain(hp(1000, 2), lp(9000, 1))), 6)
    snap = tame(filt(rng.standard_normal(n) * env_ad(t, 0.0012, 0.04), chain(bp(1900, 0.8), hp(500, 2))), 4)
    metal = ring(t, [(1183, 0.19, 1.0), (1979, 0.15, 0.72), (2881, 0.12, 0.55), (3567, 0.1, 0.42),
                     (4466, 0.08, 0.3), (5812, 0.06, 0.22), (7290, 0.045, 0.16)], rng)
    splash = filt(stereo_noise(rng, n, 0.2), chain(bp(2500, 0.6), hp(650, 2), lp(11000, 2))) * env_ad(t, 0.005, 0.17)
    whump = filt(stereo_noise(rng, n, 0.6), bp(480, 1.1)) * env_ad(t, 0.004, 0.08)
    drops = np.zeros((2, n))
    for _ in range(46):
        at = 0.012 + rng.gamma(1.3, 0.15)
        if at > 1.1:
            continue
        b = bubble(rng.uniform(1300, 4300), rng.uniform(0.006, 0.02), rng.uniform(0.2, 0.7), rng, click=0.15)
        place(drops, pan2(b * np.exp(-at / 0.45) * 10 ** rng.uniform(-0.6, 0), rng.uniform(-0.9, 0.9)), at)
    dry_low = fit(pan2(sub, 0), -14) + fit(pan2(body, 0), -16.5)
    dry_top = (fit(pan2(click, 0.05), -23) + fit(pan2(snap, 0), -18) + fit(metal, -28)
               + fit(splash, -18.5) + fit(whump, -19.5) + fit(drops, -23))
    ir = reverb_ir(rng, 2.2, 1.7, 0.6, predelay=0.018)
    hall = wet(dry_top + 0.25 * dry_low, ir, n)
    # the layers peak together in the first milliseconds: round that stack off here, like a clipper on a
    # hit, so the mix limiter does not have to flatten it
    y = tame(dry_low + dry_top, 8) + fit(hall, -21)
    out = np.zeros((2, m.n))
    place(out, y, m.hit)
    return out


def can_open(m: Motion) -> np.ndarray:
    """The tab cracks, the gas releases, then the fizz: as the camera pulls back from the label."""
    rng = rng_for("can-open")
    at = m.crack
    n = m.n - int(round(at * SR))
    if n <= int(0.3 * SR):
        return np.zeros((2, m.n))
    t = np.arange(n) / SR
    crack = np.zeros(n)
    for dt, a in [(0.0, 1.0), (0.0085, 0.65), (0.0205, 0.4)]:  # the score line gives in a few small steps
        crack += a * rng.standard_normal(n) * env_ad(t - dt, 0.00015, 0.0011)
    crack = tame(filt(crack, chain(hp(1500, 2), lp(12000, 1))), 7)
    tab = ring(t, [(2140, 0.05, 1.0), (3420, 0.035, 0.7), (4985, 0.025, 0.5), (6230, 0.018, 0.35)], rng, attack=0.0003)
    gas_t = t - 0.016

    def hiss(f, tt):  # the release: a bright rush whose band slides down a little as the pressure drops
        fc = 4300 + 2300 * np.exp(-np.maximum(tt, 0) / 0.12)
        return bp(fc, 0.7)(f) * hp(1700, 2)(f) * lp(14000, 2)(f)

    gas = tv_filter(stereo_noise(rng, n, 0.5), hiss) * env_ad(gas_t, 0.004, 0.2)
    # fizz: thousands of tiny bubbles bursting at a rate that falls as the drink settles
    fizz = np.zeros((2, n))
    rate = 2600 * np.exp(-np.maximum(t - 0.06, 0) / 0.6) + 240
    for c in range(2):
        hits = rng.random(n) < rate / SR * (t > 0.05)
        amp = np.minimum(rng.lognormal(0, 0.6, n), 4.0) * hits
        fizz[c] = tame(filt(amp * rng.choice([-1, 1], n), chain(hp(3200, 2), lp(15000, 2))), 8)
    micro = np.zeros((2, n))
    for _ in range(140):
        a = 0.05 + rng.exponential(0.45)
        if a < (n / SR) - 0.05:
            b = bubble(rng.uniform(3200, 7600), rng.uniform(0.001, 0.003), rng.uniform(0.3, 0.9), rng, click=0.0)
            place(micro, pan2(b * np.exp(-a / 0.8) * 10 ** rng.uniform(-0.8, 0), rng.uniform(-0.85, 0.85)), a)
    fizz_env = np.clip((t - 0.05) / 0.08, 0, 1) * (0.35 + 0.65 * np.exp(-np.maximum(t - 0.1, 0) / 0.9))
    sizzle = filt(stereo_noise(rng, n, 0.1), chain(bp(7800, 0.9), hp(4000, 2))) * fizz_env * (0.5 + 0.5 * np.exp(-t / 0.5))
    dry = (fit(pan2(crack, 0.08), -27) + fit(tab, -31) + fit(gas, -21)
           + fit(fizz * fizz_env, -27) + fit(micro, -30) + fit(sizzle, -33))
    room = reverb_ir(rng, 0.9, 0.55, 0.3, predelay=0.006)
    y = dry + fit(wet(dry, room, n), -29)
    out = np.zeros((2, m.n))
    place(out, y, at)
    return out


def pull_back_air(m: Motion) -> np.ndarray:
    """A soft low whoosh that follows the camera pulling back out, sliding down in pitch."""
    rng = rng_for("pull-back")
    t, n = m.t, m.n
    v = m.pull_speed
    if v.max() <= 0:
        return np.zeros((2, n))
    end = m.can_start + m.clip
    prog = np.clip((t - m.leave) / max(1e-6, end - m.leave), 0, 1)

    def shape(f, tt):
        vv = interp(tt, t, v)
        fc = 1350 * (1 - 0.68 * interp(tt, t, prog))
        return (bp(fc, 0.6)(f) * vv**1.3 + 0.5 * bp(fc * 0.42, 1.2)(f) * vv**1.6) * hp(110, 2)(f) * lp(8000, 2)(f)

    return fit(tv_filter(stereo_noise(rng, n, 0.15), shape), -27)


def sparkle(m: Motion) -> np.ndarray:
    """Small glass-like tings on the glints that catch the light after the hit (Impact Splash FX glint times)."""
    rng = rng_for("sparkle")
    out = np.zeros((2, m.n))
    notes = [2637.0, 3136.0, 3520.0, 2960.0, 3951.0, 2349.0]  # E7 G7 A7 F#7 B7 D7: bright, consonant
    pans = [-0.4, 0.45, -0.1, 0.3, -0.25, 0.15]
    for i, at in enumerate(m.glints):
        if at >= m.n / SR - 0.05:
            continue
        f0 = notes[i % len(notes)]
        t = np.arange(int(0.9 * SR)) / SR
        ting = ring(t, [(f0, 0.42, 1.0), (f0 * 2.756, 0.17, 0.38), (f0 * 5.404, 0.07, 0.16)], rng, detune=0.0015, attack=0.0006)
        air = filt(rng.standard_normal(t.size), hp(7500, 2)) * env_ad(t, 0.0008, 0.035)
        s = ting * np.array([[np.cos((pans[i % 6] + 1) * np.pi / 4)], [np.sin((pans[i % 6] + 1) * np.pi / 4)]]) * np.sqrt(2)
        place(out, s + 0.12 * pan2(air, pans[i % 6]), at + 1 / m.fps)  # on the first frame the glint is fully lit
    if not out.any():
        return out
    ir = reverb_ir(rng, 2.0, 1.6, 1.1)
    return fit(out, -27) + fit(wet(out, ir, m.n), -30)


# ---------------------------------------------------------------- mix, write, wire into the project
STEMS = [
    # file name, track label, builder
    ("water-bed", "Water drops", water_bed),
    ("spin-whoosh", "Spin whoosh", spin_whoosh),
    ("zoom-riser", "Push-in riser", zoom_riser),
    ("impact", "Hit + splash", impact),
    ("can-open", "Can open + fizz", can_open),
    ("pull-back", "Pull-back air", pull_back_air),
    ("sparkle", "Glint tings", sparkle),
]


def write_wav(path: Path, x: np.ndarray, rng) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    dither = (rng.random(x.shape) - rng.random(x.shape)) / 32768  # TPDF, 1 LSB
    pcm = np.clip(np.round((x + dither) * 32767), -32768, 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.T.tobytes())


def span(x: np.ndarray, fps: int, length_frames: int, floor_db: float = -72) -> tuple[int, int]:
    """First and last frame (exclusive) that carry sound above floor_db. The first frame's audio start
    (whole milliseconds) is at or before the first sound, so nothing audible is cut."""
    level = np.abs(x).max(axis=0)
    loud = np.nonzero(level > 10 ** (floor_db / 20))[0]
    if not loud.size:
        return 0, 0
    first = int(np.floor(loud[0] / SR * fps + 1e-9))
    while first > 0 and round(frame_time(first, fps) * SR) > loud[0]:
        first -= 1
    last = min(length_frames, int(np.ceil((loud[-1] + 1) / SR * fps)))
    return first, last


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--project", type=Path, default=PROJECT)
    ap.add_argument("--out", type=Path, default=OUT_DIR)
    ap.add_argument("--mix", type=Path, default=MIX_OUT, help="where to write the full mix (WAV)")
    ap.add_argument("--verbose", action="store_true", help="also list where the limiter works")
    ap.add_argument("--events", type=Path, help="JSON with the times to work from (reach, leave, hit_frame, crack, glints) "
                    "in place of this script's own reading of the project; written by the scene engine")
    ap.add_argument("--public-prefix", default=PUBLIC_PREFIX, help="how the Workbench reaches --out (default: %(default)s)")
    ap.add_argument("--print-events", action="store_true", help="print the times this run works from as JSON and stop; writes nothing")
    args = ap.parse_args()

    project = json.loads(args.project.read_text(encoding="utf-8"))
    events = json.loads(args.events.read_text(encoding="utf-8")) if args.events else None
    m = Motion(project, events)
    if args.print_events:
        print(json.dumps({"reach": m.reach, "leave": m.leave, "hit_frame": m.hit_frame, "crack": m.crack, "glints": m.glints, "source": m.source}))
        return
    if events is not None and (args.project.resolve() == PROJECT.resolve() or args.out.resolve() == OUT_DIR.resolve()):
        raise SystemExit("--events is for a scene instance: give it a --project and an --out of its own. "
                         "The committed project and sound files are made without --events.")
    print(f"timeline {m.length_frames} frames; hit frame {m.hit_frame} ({m.hit:.3f} s); "
          f"pull-back {m.leave:.2f} s; can opens {m.crack:.2f} s; glints {', '.join(f'{g:.2f}' for g in m.glints) or 'none'}")

    stems = {name: build(m) for name, _, build in STEMS}
    # soften the very start and the end of the spot, the same way for every stem
    edge = np.clip(m.t / 0.006, 0, 1) * np.clip((m.n / SR - m.t) / 0.18, 0, 1)
    for k in stems:
        stems[k] *= edge

    # one gain for all stems to reach the loudness target, then one linked limiter for the peaks
    total = np.ones(m.n)
    for _ in range(4):
        mix = sum(stems.values())
        gain = 10 ** ((TARGET_LUFS - lufs_integrated(mix)) / 20)
        mix = mix * gain
        lim = limiter_gain(mix, 10 ** (CEILING_DBTP / 20) * 0.985)
        total *= lim
        for k in stems:
            stems[k] = stems[k] * gain * lim
    mix = sum(stems.values())
    worst = int(np.argmin(total))
    print(f"limiter: up to {-db(total[worst]):.1f} dB of gain reduction (at {worst / SR:.2f} s), "
          f"{np.mean(total < 10 ** (-1 / 20)) * 100:.1f} % of the spot reduced by more than 1 dB")
    if args.verbose:
        for at in np.arange(0, m.n / SR, 0.1):
            seg = total[int(at * SR) : int((at + 0.1) * SR)]
            if seg.size and seg.min() < 10 ** (-0.5 / 20):
                print(f"  {at:.1f}-{at + 0.1:.1f} s: {-db(seg.min()):.1f} dB")

    # cut every stem to the frames it sounds in; the clip starts where Remotion will place it (whole ms)
    rng = rng_for("dither")
    tracks_out = []
    old = {tr["id"]: tr for tr in project["tracks"] if tr["id"].startswith(SFX_TRACK)}
    print(f"{'stem':<12} {'frames':>9} {'peak dBFS':>10} {'LUFS-M max':>11}")
    for name, label, _ in STEMS:
        x = stems[name]
        first, last = span(x, m.fps, m.length_frames)
        if last <= first:
            continue
        s0 = int(round(frame_time(first, m.fps) * SR))  # Remotion delays audio by whole milliseconds
        seg = np.zeros((2, (last - first) * SR // m.fps))
        take = min(seg.shape[1], m.n - s0)
        seg[:, :take] = x[:, s0 : s0 + take]
        write_wav(args.out / f"{name}.wav", seg, rng)
        print(f"{name:<12} {first:>4}-{last:<4} {db(np.abs(seg).max()):>10.1f} {lufs_momentary_max(seg):>11.1f}")
        tid = f"{SFX_TRACK}{name}"
        prev = old.get(tid, {})
        prev_clip = (prev.get("clips") or [{}])[0]
        volume = prev_clip.get("props", {}).get("volume", 1)
        track = {"id": tid, "name": f"SFX · {label}"}
        if prev.get("hidden"):
            track["hidden"] = True
        track["clips"] = [{
            "id": f"sfx-{name}", "cardId": "audio-clip", "start": first, "duration": last - first,
            "inOffset": 0, "speed": 1, "opacity": 1, "scale": 1, "x": 0, "y": 0, "label": label,
            "props": {"file": f"{args.public_prefix}/{name}.wav", "volume": volume},
        }]
        tracks_out.append(track)

    project["tracks"] = [tr for tr in project["tracks"] if not tr["id"].startswith(SFX_TRACK)] + tracks_out
    args.project.write_text(json.dumps(project, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    write_wav(args.mix, mix, rng)
    tp = db(oversampled_peak(mix).max())
    print(f"mix: {lufs_integrated(mix):.1f} LUFS integrated, true peak {tp:.1f} dBTP (4x oversampled) -> {args.mix}")
    print(f"wrote {len(tracks_out)} stems to {args.out} and their SFX tracks to {args.project}")


if __name__ == "__main__":
    main()
