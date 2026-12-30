// Test helper: the bytes of an MP4 / MOV file with the header layout of a Remotion export, built from numbers.
// Used by the audio-start tests (test-alds.mjs) and the render output tests (test-render-output.mjs).
export const mp4 = (() => {
  const u32 = (...v) => {
    const b = Buffer.alloc(4 * v.length);
    v.forEach((x, i) => b.writeUInt32BE(x >>> 0, i * 4));
    return b;
  };
  const u64 = (...v) => {
    const b = Buffer.alloc(8 * v.length);
    v.forEach((x, i) => b.writeBigInt64BE(BigInt(x), i * 8));
    return b;
  };
  const box = (type, ...parts) => {
    const body = Buffer.concat(parts);
    return Buffer.concat([u32(body.length + 8), Buffer.from(type, "latin1"), body]);
  };
  const z = (n) => Buffer.alloc(n);
  const mvhd = (dur, v1) => (v1 ? box("mvhd", u32(0x01000000), u64(0, 0), u32(1000), u64(dur), z(80)) : box("mvhd", u32(0, 0, 0, 1000, dur), z(80)));
  const tkhd = (id, dur, v1) => (v1 ? box("tkhd", u32(0x01000003), u64(0, 0), u32(id, 0), u64(dur), z(60)) : box("tkhd", u32(3, 0, 0, id, 0, dur), z(60)));
  const mdhd = (ts, dur, v1) => (v1 ? box("mdhd", u32(0x01000000), u64(0, 0), u32(ts), u64(dur), z(4)) : box("mdhd", u32(0, 0, 0, ts, dur), z(4)));
  const elst = (seg, time, v1) => (v1 ? box("elst", u32(0x01000000, 1), u64(seg, time), u32(0x00010000)) : box("elst", u32(0, 1, seg, time, 0x00010000)));
  const hdlr = (type) => box("hdlr", u32(0, 0), Buffer.from(type, "latin1"), z(12), Buffer.from("Handler\0", "latin1"));
  // the sample description ffmpeg writes: mp4a + esds, object type 0x40 = AAC, 0x6B = MP3
  const esds = (objectType) => box("esds", u32(0), Buffer.from([0x03, 0x80, 0x80, 0x80, 0x22, 0x00, 0x02, 0x00, 0x04, 0x80, 0x80, 0x80, 0x14, objectType, 0x15]), z(12));
  const audioEntry = (format, objectType) => box(format, z(6), Buffer.from([0, 1]), z(8), Buffer.from([0, 2, 0, 16, 0, 0, 0, 0, 0xbb, 0x80, 0, 0]), ...(objectType ? [esds(objectType)] : []));
  const stsd = (t) => box("stsd", u32(0, 1), t.handler === "soun" ? audioEntry(t.format, t.objectType) : box(t.format, z(70)));
  const trak = (t, i, v1) =>
    box(
      "trak",
      tkhd(i + 1, t.trackDuration, v1),
      ...(t.edit ? [box("edts", elst(t.edit[0], t.edit[1], v1))] : []),
      box("mdia", mdhd(t.timescale, t.count * t.delta, v1), hdlr(t.handler), box("minf", box("stbl", stsd(t), box("stts", u32(0, 1, t.count, t.delta))))),
    );
  const MEDIA = Buffer.from("MEDIA BYTES THAT MUST NOT CHANGE ".repeat(8), "latin1");
  /** A file with the header layout of a Remotion export (moov before mdat). */
  const file = ({ tracks, movieDuration, v1 = false, fragmented = false }) =>
    Buffer.concat([box("ftyp", Buffer.from("isom\0\0\x02\0isomiso2avc1mp41", "latin1")), box("moov", mvhd(movieDuration, v1), ...tracks.map((t, i) => trak(t, i, v1))), ...(fragmented ? [box("moof", z(16))] : []), box("mdat", MEDIA)]);
  // The header numbers of a real 5 s, 30 fps export (150 frames; 237 AAC frames = 240 000 samples of sound + 2048 start-up + padding).
  const video = { handler: "vide", format: "avc1", timescale: 90000, count: 150, delta: 3000, trackDuration: 5000, edit: [5000, 6000] };
  const aac = { handler: "soun", format: "mp4a", objectType: 0x40, timescale: 48000, count: 237, delta: 1024, trackDuration: 5056, edit: [5056, 0] };
  return { file, video, aac, MEDIA };
})();
