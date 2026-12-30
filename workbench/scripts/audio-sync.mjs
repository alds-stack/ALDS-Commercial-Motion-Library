// ALDS: audio start of H.264 MP4 exports.
//
// What was measured (alds/scripts/verify-audio-sync.mjs, real renders): Remotion encodes the mixed sound to a
// raw .aac file and then copies it into the MP4. The encoder puts 2048 start-up ("priming") samples in front
// of the sound, a raw .aac file cannot say so, and the MP4 therefore plays them: every sound is heard
// 2048 samples (42.7 ms at 48 kHz, 1.28 frames at 30 fps) after its picture. ProRes exports carry PCM and
// are exact, so they are never touched.
//
// The correction is the one ffmpeg's own muxer makes when it knows the delay: the sound track's edit list
// starts after the start-up samples. Four numbers in three header boxes change (the edit's start and length,
// the sound track's length, the movie's length); the file keeps its size and no media byte changes. Nothing
// is re-encoded or re-muxed.
//
// Nothing is assumed: the number of samples comes from alds/catalog/audio-sync.json, which the measuring
// script writes, and it is applied only while the installed Remotion is the measured one and the file has
// the measured layout. Anything else is left alone, with a message saying why.
//
// The correction is a transaction (Phase 3A.1). The four numbers used to be written into the export itself,
// one after the other; a failure after the first write left the file half corrected while the result said
// "not corrected", and a second attempt then took the file for a corrected one. Now the export is never
// opened for writing: a copy beside it is corrected, checked against the export byte for byte (it must differ
// in the four numbers and nowhere else, and read as a file that needs no further correction), and only then
// renamed over the export, which replaces it in one step. Any failure removes the copy and leaves the export
// exactly as rendered.
import { closeSync, constants, copyFileSync, existsSync, fstatSync, fsyncSync, openSync, readFileSync, readSync, rmSync, writeSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LOCKED, renameWithRetry } from "./replace-file.mjs";

/** Set to "off" to leave exports exactly as Remotion writes them. */
export const AUDIO_SYNC_ENV = "ALDS_AUDIO_SYNC";
export const VERIFY_COMMAND = "node alds/scripts/verify-audio-sync.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const RECORD_FILE = path.join(here, "..", "..", "alds", "catalog", "audio-sync.json");
const MAX_MOOV_BYTES = 256 * 1024 * 1024;
const CONTAINERS = new Set(["moov", "trak", "edts", "mdia", "minf", "stbl"]);
const AAC_OBJECT_TYPES = new Set([0x40, 0x66, 0x67, 0x68]);

/** The measurement written by alds/scripts/verify-audio-sync.mjs, or null. Never throws. */
export function loadAudioSyncRecord(file = RECORD_FILE) {
  try {
    const record = JSON.parse(readFileSync(file, "utf8"));
    return record && typeof record === "object" ? record : null;
  } catch {
    return null;
  }
}

/** Version of the Remotion that renders (workbench/node_modules), or null. */
export function installedRemotionVersion(workbenchRoot = path.join(here, "..")) {
  try {
    return JSON.parse(readFileSync(path.join(workbenchRoot, "node_modules", "remotion", "package.json"), "utf8")).version ?? null;
  } catch {
    return null;
  }
}

const readAt = (fd, offset, length) => {
  const buf = Buffer.alloc(length);
  const n = readSync(fd, buf, 0, length, offset);
  return n === length ? buf : buf.subarray(0, n);
};

/** A box header at `at`: { type, start, body, end } in the units of `buf`, or null when it does not fit. */
const boxAt = (buf, at, end) => {
  if (at + 8 > end) return null;
  let size = buf.readUInt32BE(at);
  const type = buf.toString("latin1", at + 4, at + 8);
  let header = 8;
  if (size === 1) {
    if (at + 16 > end) return null;
    const big = buf.readBigUInt64BE(at + 8);
    if (big > BigInt(Number.MAX_SAFE_INTEGER)) return null;
    size = Number(big);
    header = 16;
  } else if (size === 0) size = end - at;
  if (size < header || at + size > end) return null;
  return { type, start: at, body: at + header, end: at + size };
};

/** A 32- or 64-bit unsigned field: its value and where it is in the file. */
const field = (buf, at, bytes, base) => {
  const value = bytes === 8 ? buf.readBigUInt64BE(at) : BigInt(buf.readUInt32BE(at));
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("a duration is too large");
  return { value: Number(value), at: { offset: base + at, bytes } };
};

const descriptorLength = (buf, at) => {
  let length = 0;
  for (let i = 0; i < 4; i++) {
    const b = buf[at++];
    length = (length << 7) | (b & 0x7f);
    if (!(b & 0x80)) break;
  }
  return { length, next: at };
};

/** objectTypeIndication of an esds box (0x40 = AAC, 0x6B = MP3), or null. */
const esdsObjectType = (buf, body, end) => {
  let at = body + 4; // version + flags
  if (buf[at] !== 0x03) return null;
  at = descriptorLength(buf, at + 1).next;
  const flags = buf[at + 2];
  at += 3;
  if (flags & 0x80) at += 2;
  if (flags & 0x40) at += 1 + buf[at];
  if (flags & 0x20) at += 2;
  if (at >= end || buf[at] !== 0x04) return null;
  at = descriptorLength(buf, at + 1).next;
  return at < end ? buf[at] : null;
};

const parseTrack = (buf, from, to, base) => {
  const track = { handler: null, format: null, objectType: null, trackDuration: null, mediaTimescale: null, mediaDuration: null, edits: null, sampleRuns: null, at: {} };
  const walk = (start, end, parent) => {
    for (let at = start; at < end; ) {
      const b = boxAt(buf, at, end);
      if (!b) throw new Error("a box inside the header is cut off");
      const v1 = buf[b.body] === 1;
      if (CONTAINERS.has(b.type)) walk(b.body, b.end, b.type);
      else if (b.type === "tkhd") {
        const f = field(buf, b.body + (v1 ? 28 : 20), v1 ? 8 : 4, base);
        track.trackDuration = f.value;
        track.at.trackDuration = f.at;
      } else if (b.type === "mdhd") {
        track.mediaTimescale = buf.readUInt32BE(b.body + (v1 ? 20 : 12));
        track.mediaDuration = field(buf, b.body + (v1 ? 24 : 16), v1 ? 8 : 4, base).value;
      } else if (b.type === "hdlr") {
        // the media handler only; a QuickTime file has a second, data handler inside minf
        if (parent === "mdia") track.handler = buf.toString("latin1", b.body + 8, b.body + 12);
      }
      else if (b.type === "elst") {
        const count = buf.readUInt32BE(b.body + 4);
        const step = v1 ? 20 : 12;
        if (b.body + 8 + count * step > b.end) throw new Error("the edit list is cut off");
        track.edits = [];
        for (let i = 0; i < count; i++) {
          const e = b.body + 8 + i * step;
          const seg = field(buf, e, v1 ? 8 : 4, base);
          const mediaTime = v1 ? Number(buf.readBigInt64BE(e + 8)) : buf.readInt32BE(e + 4);
          const rateAt = e + (v1 ? 16 : 8);
          track.edits.push({ segmentDuration: seg.value, mediaTime, rate: buf.readInt16BE(rateAt) + buf.readUInt16BE(rateAt + 2) / 65536, at: { segmentDuration: seg.at, mediaTime: { offset: base + e + (v1 ? 8 : 4), bytes: v1 ? 8 : 4 } } });
        }
      } else if (b.type === "stsd") {
        const entry = boxAt(buf, b.body + 8, b.end);
        if (entry) {
          track.format = entry.type;
          // an MPEG-4 sound entry: 28 bytes of fixed fields, then child boxes (esds)
          if (entry.type === "mp4a")
            for (let c = entry.body + 28; c < entry.end; ) {
              const child = boxAt(buf, c, entry.end);
              if (!child) break;
              if (child.type === "esds") track.objectType = esdsObjectType(buf, child.body, child.end);
              c = child.end;
            }
        }
      } else if (b.type === "stts") {
        const count = buf.readUInt32BE(b.body + 4);
        if (b.body + 8 + count * 8 > b.end) throw new Error("the sample table is cut off");
        track.sampleRuns = [];
        for (let i = 0; i < Math.min(count, 8); i++) track.sampleRuns.push({ count: buf.readUInt32BE(b.body + 8 + i * 8), delta: buf.readUInt32BE(b.body + 12 + i * 8) });
        track.sampleRunCount = count;
      }
      at = b.end;
    }
  };
  walk(from, to, "trak");
  return track;
};

/**
 * Read the timing fields of an MP4 / MOV file. Only the header boxes are read, never the media.
 * @returns {{ ok: true, fragmented: boolean, movie: object, tracks: object[] } | { ok: false, reason: string }}
 */
export function readMp4Timing(file) {
  let fd;
  try {
    fd = openSync(file, "r");
  } catch (e) {
    return { ok: false, reason: `could not open the file (${e?.code ?? e?.message ?? e})` };
  }
  try {
    const size = fstatSync(fd).size;
    let moov = null;
    let fragmented = false;
    let boxes = 0;
    for (let at = 0; at < size; ) {
      const head = readAt(fd, at, 16);
      const cut = { ok: false, reason: boxes ? "not a complete MP4 file (a top-level box is cut off)" : "not an MP4 file" };
      if (head.length < 8) return cut;
      let boxSize = head.readUInt32BE(0);
      const type = head.toString("latin1", 4, 8);
      if (boxSize === 1) {
        if (head.length < 16) return cut;
        const big = head.readBigUInt64BE(8);
        if (big > BigInt(Number.MAX_SAFE_INTEGER)) return cut;
        boxSize = Number(big);
      } else if (boxSize === 0) boxSize = size - at;
      if (boxSize < 8 || at + boxSize > size || !/^[\x20-\x7e]{4}$/.test(type)) return cut;
      if (type === "moov") {
        if (boxSize > MAX_MOOV_BYTES) return { ok: false, reason: "the MP4 header is unexpectedly large" };
        moov = { offset: at, bytes: readAt(fd, at, boxSize) };
        if (moov.bytes.length !== boxSize) return { ok: false, reason: "not a complete MP4 file (the header is cut off)" };
      }
      if (type === "moof") fragmented = true;
      boxes++;
      at += boxSize;
    }
    if (!moov) return { ok: false, reason: boxes ? "the MP4 file has no header (moov)" : "not an MP4 file" };
    const buf = moov.bytes;
    const root = boxAt(buf, 0, buf.length);
    const out = { ok: true, fragmented, movie: null, tracks: [] };
    for (let at = root.body; at < root.end; ) {
      const b = boxAt(buf, at, root.end);
      if (!b) return { ok: false, reason: "the MP4 header is damaged" };
      if (b.type === "mvhd") {
        const v1 = buf[b.body] === 1;
        const duration = field(buf, b.body + (v1 ? 24 : 16), v1 ? 8 : 4, moov.offset);
        out.movie = { timescale: buf.readUInt32BE(b.body + (v1 ? 20 : 12)), duration: duration.value, at: { duration: duration.at } };
      } else if (b.type === "trak") out.tracks.push(parseTrack(buf, b.body, b.end, moov.offset));
      at = b.end;
    }
    if (!out.movie || !out.movie.timescale) return { ok: false, reason: "the MP4 header has no movie timing (mvhd)" };
    return out;
  } catch (e) {
    return { ok: false, reason: `the MP4 header could not be read (${e?.message ?? e})` };
  } finally {
    closeSync(fd);
  }
}

const ms = (samples, rate) => `${((samples / rate) * 1000).toFixed(1)} ms`;
const not = (status, code, message) => ({ status, code, message });

/**
 * Decide what the correction would write. Pure: reads nothing, writes nothing.
 * @returns {{ status: "corrected", writes: { offset: number, bytes: number, value: number }[], message: string }
 *   | { status: "not-needed" | "skipped", code: string, message: string }}
 */
export function planAacStartFix(timing, primingSamples) {
  if (!Number.isInteger(primingSamples) || primingSamples <= 0 || primingSamples >= 48000)
    return not("skipped", "bad-measurement", `Audio start not corrected: ${String(primingSamples)} is not a usable number of start-up samples.`);
  if (!timing?.ok) return not("skipped", "unreadable", `Audio start not corrected: ${timing?.reason ?? "the file could not be read"}.`);
  if (timing.fragmented) return not("skipped", "fragmented", "Audio start not corrected: this is a fragmented MP4, not the layout that was measured.");
  const sound = timing.tracks.filter((t) => t.handler === "soun");
  if (sound.length === 0) return not("not-needed", "no-audio", "No sound track: nothing to correct.");
  if (sound.length > 1) return not("skipped", "layout", "Audio start not corrected: the file has more than one sound track, not the layout that was measured.");
  const [a] = sound;
  if (a.format !== "mp4a" || !AAC_OBJECT_TYPES.has(a.objectType)) return not("not-needed", "not-aac", "The sound is not AAC: its start is already exact.");
  if (!a.edits || a.edits.length === 0) return not("skipped", "layout", "Audio start not corrected: the sound track has no edit list to adjust.");
  if (a.edits.length !== 1 || a.edits[0].rate !== 1) return not("skipped", "layout", "Audio start not corrected: the sound track has an edit list this correction does not understand.");
  const [edit] = a.edits;
  if (edit.mediaTime > 0) return not("not-needed", "already-signalled", `The file already skips ${edit.mediaTime} start-up samples: nothing to correct.`);
  if (edit.mediaTime < 0) return not("skipped", "layout", "Audio start not corrected: the sound track starts with an empty edit, not the layout that was measured.");
  const picture = timing.tracks.find((t) => t.handler === "vide");
  const run = a.sampleRuns?.[0];
  if (!picture || !picture.mediaTimescale || !a.mediaTimescale || a.sampleRunCount !== 1 || !run || run.delta <= 0 || run.count * run.delta !== a.mediaDuration)
    return not("skipped", "layout", "Audio start not corrected: the tracks are not laid out like the export that was measured.");
  // The start-up samples must really be in the file: the sound track is longer than the picture by the
  // start-up plus less than two frames of encoder padding. An encoder that trims them itself fails this.
  const pictureSamples = (picture.mediaDuration * a.mediaTimescale) / picture.mediaTimescale;
  const spare = a.mediaDuration - primingSamples - pictureSamples;
  if (spare < -1 || spare >= 2 * run.delta)
    return not("skipped", "length", `Audio start not corrected: the sound track is ${Math.round(a.mediaDuration - pictureSamples)} samples longer than the picture, which does not match a start-up of ${primingSamples} samples. Measure again: ${VERIFY_COMMAND}`);
  const scale = timing.movie.timescale / a.mediaTimescale;
  // the same rounding as ffmpeg's MP4 muxer, so the result equals its own remux of the file
  const segmentDuration = Math.ceil(a.mediaDuration * scale) - Math.ceil(primingSamples * scale);
  const trackDuration = Math.ceil((a.mediaDuration - primingSamples) * scale);
  const movieDuration = Math.max(trackDuration, ...timing.tracks.filter((t) => t !== a).map((t) => t.trackDuration ?? 0));
  if (!(segmentDuration > 0) || !a.at.trackDuration) return not("skipped", "layout", "Audio start not corrected: the sound track is shorter than its start-up.");
  return {
    status: "corrected",
    code: "corrected",
    writes: [
      { ...edit.at.mediaTime, value: primingSamples },
      { ...edit.at.segmentDuration, value: segmentDuration },
      { ...a.at.trackDuration, value: trackDuration },
      { ...timing.movie.at.duration, value: movieDuration },
    ],
    message: `Audio start aligned: the ${ms(primingSamples, a.mediaTimescale)} AAC start-up (${primingSamples} samples) is now skipped on playback.`,
  };
}

const fieldBytes = (w) => {
  const b = Buffer.alloc(w.bytes);
  if (w.bytes === 8) b.writeBigUInt64BE(BigInt(w.value));
  else b.writeUInt32BE(w.value);
  return b;
};

/** Write all of `buf` at `position`. A write that stores only a part is continued; one that stores nothing throws. */
const writeAll = (fd, buf, position) => {
  for (let done = 0; done < buf.length; ) {
    const n = writeSync(fd, buf, done, buf.length - done, position + done);
    if (!(n > 0)) throw Object.assign(new Error("the disk stored nothing more (is it full?)"), { code: "ENOSPC" });
    done += n;
  }
};

/** Read up to `length` bytes at `position`, continuing after a short read. Returns how many arrived. */
const readFull = (fd, buf, length, position) => {
  let done = 0;
  while (done < length) {
    const n = readSync(fd, buf, done, length - done, position + done);
    if (!(n > 0)) break;
    done += n;
  }
  return done;
};

/**
 * Is `copy` the same file as `original` except for the planned numbers in the planned places?
 * Both files are read once, a megabyte at a time. Throws what the file system throws.
 */
const differsOnlyAsPlanned = (original, copy, writes) => {
  const CHUNK = 1 << 20;
  const a = openSync(original, "r");
  let b;
  try {
    b = openSync(copy, "r");
    const size = fstatSync(a).size;
    if (fstatSync(b).size !== size) return false;
    const expected = Buffer.alloc(CHUNK);
    const actual = Buffer.alloc(CHUNK);
    const planned = writes.map((w) => ({ at: w.offset, bytes: fieldBytes(w) }));
    for (let at = 0; at < size; at += CHUNK) {
      const n = readFull(a, expected, Math.min(CHUNK, size - at), at);
      if (n <= 0 || readFull(b, actual, n, at) !== n) return false;
      for (const w of planned) {
        // the part of this field that lies in this chunk, if any
        const from = Math.max(w.at, at);
        const to = Math.min(w.at + w.bytes.length, at + n);
        if (from < to) w.bytes.copy(expected, from - at, from - w.at, to - w.at);
      }
      if (expected.compare(actual, 0, n, 0, n) !== 0) return false;
    }
    return true;
  } finally {
    closeSync(a);
    if (b !== undefined) closeSync(b);
  }
};

/**
 * Correct one file. Never throws. The file is replaced by its corrected copy in one step, or it is left
 * exactly as it is: it is never written to, so a failure at any point cannot leave it half corrected.
 * @param {string} file an .mp4 written by the Remotion CLI
 * @param {number} primingSamples the measured start-up, in samples of the sound track
 * @param {{ retryDelayMs?: number }} [options] how long to wait between tries when the file is locked (Windows)
 */
export function applyAacStartFix(file, primingSamples, { retryDelayMs } = {}) {
  const plan = planAacStartFix(readMp4Timing(file), primingSamples);
  if (plan.status !== "corrected") return plan;
  // Beside the export, so that taking its place is a rename within one folder.
  const copy = `${file}.audio-start-${process.pid}.tmp`;
  const unchanged = (code, what, e) => {
    try {
      rmSync(copy, { force: true, maxRetries: 5, retryDelay: 100 });
    } catch {
      // locked (Windows): a stray copy is left; the export itself is still as rendered
    }
    return not("skipped", code, `Audio start not corrected: ${what}${e ? ` (${e?.code ?? e?.message ?? e})` : ""}. The export is unchanged.`);
  };

  // 1. The working copy. Where the file system can share data between files (APFS, Btrfs, XFS, ReFS) this
  //    takes no time and no room; elsewhere it is an ordinary copy and needs room for the file once more.
  try {
    copyFileSync(file, copy, constants.COPYFILE_FICLONE);
  } catch (e) {
    return unchanged("copy-failed", "a working copy of the export could not be made", e);
  }

  // 2. The four numbers go into the copy, and the copy to disk.
  let fd;
  let writeError = null;
  try {
    fd = openSync(copy, "r+");
    for (const w of plan.writes) writeAll(fd, fieldBytes(w), w.offset);
    fsyncSync(fd);
  } catch (e) {
    writeError = e;
  }
  if (fd !== undefined)
    try {
      closeSync(fd); // some file systems report a failed write only here
    } catch (e) {
      writeError ??= e;
    }
  if (writeError) return unchanged("write-failed", "the corrected copy could not be written", writeError);

  // 3. The copy is checked before it replaces anything: the export's bytes with the four planned numbers and
  //    nothing else, and a header that reads as already corrected (so it can never be corrected twice).
  try {
    const again = planAacStartFix(readMp4Timing(copy), primingSamples);
    if (!differsOnlyAsPlanned(file, copy, plan.writes) || again.code !== "already-signalled")
      return unchanged("check-failed", "the corrected copy did not pass its check (it must differ from the export in the four timing numbers only)");
  } catch (e) {
    return unchanged("check-failed", "the corrected copy could not be checked", e);
  }

  // 4. One rename replaces the export. On Windows a file that is open elsewhere cannot be replaced: a short
  //    lock (virus scanner, indexer) is waited out, a lasting one (a player) leaves the export as rendered.
  const stuck = renameWithRetry(copy, file, { delayMs: retryDelayMs });
  if (stuck) return unchanged("replace-failed", LOCKED.has(stuck.code) ? "the export is open in another program and could not be replaced" : "the export could not be replaced", stuck);
  return { status: plan.status, code: plan.code, message: plan.message };
}

/**
 * The export policy: correct a finished H.264 MP4 only with the delay measured for the installed Remotion.
 * @param {string} file the finished export
 * @param {{ env?: object, record?: object | null, remotionVersion?: string | null }} [options] for tests; defaults read the real ones
 * @returns {{ status: "corrected" | "not-needed" | "skipped", code: string, message: string }}
 */
export function correctExportAudioStart(file, options = {}) {
  if (!/\.mp4$/i.test(String(file))) return not("not-needed", "not-mp4", "Not an MP4 file: nothing to correct.");
  const env = options.env ?? process.env;
  if (String(env[AUDIO_SYNC_ENV] ?? "").toLowerCase() === "off") return not("skipped", "off", `Audio start not corrected: switched off with ${AUDIO_SYNC_ENV}=off.`);
  const record = options.record === undefined ? loadAudioSyncRecord() : options.record;
  const version = options.remotionVersion === undefined ? installedRemotionVersion() : options.remotionVersion;
  if (!record || typeof record.remotion !== "string" || record.remotion !== version)
    return not("skipped", "unmeasured", `Audio start not corrected: it has not been measured for Remotion ${version ?? "(not installed)"}${record?.remotion ? ` (measured: ${record.remotion})` : ""}. Run: ${VERIFY_COMMAND}`);
  if (record.aacPrimingSamples === 0) return not("not-needed", "measured-exact", "Measured: this Remotion's MP4 sound already starts on time.");
  if (!existsSync(file)) return not("skipped", "missing", "Audio start not corrected: the export file was not found.");
  const timing = readMp4Timing(file);
  const aac = timing.ok ? timing.tracks.find((t) => t.handler === "soun" && t.format === "mp4a" && AAC_OBJECT_TYPES.has(t.objectType)) : null;
  if (aac && Number.isFinite(record.sampleRate) && aac.mediaTimescale !== record.sampleRate)
    return not("skipped", "sample-rate", `Audio start not corrected: the sound is ${aac.mediaTimescale} Hz but the delay was measured at ${record.sampleRate} Hz. Run: ${VERIFY_COMMAND}`);
  return applyAacStartFix(file, record.aacPrimingSamples);
}
