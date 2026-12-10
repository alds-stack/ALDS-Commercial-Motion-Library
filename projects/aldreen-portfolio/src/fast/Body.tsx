// Beats 11 to 34: the work, in the site's six categories. Hard cuts on the beat inside a
// category; between categories the picture whips (blurred along the move, with a light
// leak), and the fifth category lands through a zoom. Each group gets its category name
// once. The one landscape film plays wide, on black.
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { AS, FONT, SAFE, W } from '../brand';
import { EASE, mix, ramp } from '../lib/Polish';
import { AT, fb } from './beats';
import { Clip, type ClipSpec } from './Clip';
import edit from './edit.json';
import { type Dir, Leak, RgbSplit, Smear, Streak, punch, whip } from './fx';

type Group = { index: string; label: string[]; clips: (ClipSpec & { beats: number })[] };
const GROUPS = edit.groups as Group[];

type Placed = { spec: ClipSpec; from: number; len: number; group: number; first: boolean };
const PLACED: Placed[] = [];
const GROUP_FROM: number[] = [];
{
  let beat: number = AT.body;
  GROUPS.forEach((g, gi) => {
    GROUP_FROM.push(fb(beat));
    g.clips.forEach((c, ci) => {
      PLACED.push({ spec: c, from: fb(beat), len: fb(beat + c.beats) - fb(beat), group: gi, first: ci === 0 });
      beat += c.beats;
    });
  });
  if (Math.abs(beat - AT.site) > 1e-6) throw new Error(`body is ${beat - AT.body} beats, expected ${AT.site - AT.body}`);
}

export const BODY_CUTS = PLACED.map((p) => p.from);
export const BODY_GROUP_FROM = GROUP_FROM;
// the second full-frame hit: the first shot of this group lands through a zoom
export const LAND_GROUP = 4;
// which way the picture is thrown going into each category
const WHIP: Dir[] = ['up', 'left', 'up', 'right', 'up', 'left'];

export const Body: React.FC<{ f: number }> = ({ f }) => {
  let k = 0;
  while (k < PLACED.length - 1 && f >= PLACED[k + 1].from) k++;
  const p = PLACED[k];
  const local = f - p.from;
  const g = GROUPS[p.group];
  const gl = f - GROUP_FROM[p.group];
  const landing = p.group === LAND_GROUP && p.first ? mix(1.42, 1, ramp(local, 0, 6, EASE.snappy)) : 1;

  // the move across a category change: out over the last two frames, in over three
  const next = p.group + 1 < GROUPS.length ? GROUP_FROM[p.group + 1] : null;
  const toCut = next !== null && next - f <= 2 ? next - f : null;
  const sinceCut = gl <= 2 ? gl : null;
  const move =
    toCut !== null
      ? p.group + 1 === LAND_GROUP
        ? punch(toCut, null)
        : whip(WHIP[p.group + 1], toCut, null)
      : sinceCut !== null
        ? p.group === LAND_GROUP
          ? punch(null, sinceCut)
          : whip(WHIP[p.group], null, sinceCut)
        : null;
  const landed = p.group === LAND_GROUP ? gl : -1;
  const fringe = landed >= 0 && landed < 4 ? [18, 11, 6, 3][landed] : 0;
  // the leak belongs to whichever change is nearest
  const leakAt = toCut !== null && next !== null ? next : GROUP_FROM[p.group];
  const leakGroup = toCut !== null ? p.group + 1 : p.group;
  const leakT = (f - leakAt + 3) / 9;
  const labelOut = toCut !== null ? (toCut === 2 ? 0.55 : 0.15) : 1;
  const labelFringe = gl < 4 ? [12, 8, 4, 2][gl] : 0;

  const shot = p.spec.wide ? (
    <div style={{ position: 'absolute', left: 0, top: SAFE.cy - 400, width: W, height: 800, overflow: 'hidden' }}>
      <Clip key={k} spec={p.spec} local={local} len={p.len} push={0.04} />
    </div>
  ) : (
    <Clip key={k} spec={p.spec} local={local} len={p.len} push={p.len > 14 ? 0.06 : 0.03} scale={landing} />
  );

  return (
    <AbsoluteFill style={{ background: '#000', overflow: 'hidden' }}>
      <RgbSplit d={fringe}>{move ? <Smear move={move}>{shot}</Smear> : shot}</RgbSplit>
      {leakGroup !== LAND_GROUP && <Leak t={leakT} dir={WHIP[leakGroup]} strength={1} />}
      {landed >= 0 && landed < 5 && <AbsoluteFill style={{ background: '#fff', opacity: (1 - ramp(landed, 0, 5, EASE.out)) * 0.55 }} />}
      {landed >= 0 && <Streak y={SAFE.cy - 60} t={(landed + 1) / 15} width={W * 1.7} strength={0.9} />}
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0.34) 0%, rgba(0,0,0,0) 16%, rgba(0,0,0,0) 46%, rgba(0,0,0,0.56) 64%, rgba(0,0,0,0.74) 100%)' }} />

      {/* the category, once per group: number, rule, name */}
      <RgbSplit d={labelFringe} style={{ opacity: labelOut }}>
      <div style={{ position: 'absolute', left: SAFE.left, right: W - SAFE.right, bottom: 1920 - 1322 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, opacity: ramp(gl, 0, 4, EASE.out) }}>
          <span style={{ font: `800 34px ${FONT.display}`, color: AS.accent, fontVariantNumeric: 'tabular-nums' }}>{g.index}</span>
          <span style={{ width: 96 * ramp(gl, 0, 7, EASE.snappy), height: 3, background: AS.accent }} />
          <span style={{ font: `600 24px ${FONT.sans}`, letterSpacing: '0.2em', color: 'rgba(255,255,255,0.72)' }}>/ 06</span>
        </div>
        <div style={{ marginTop: 16, font: `800 78px/1 ${FONT.display}`, letterSpacing: '-0.02em', color: AS.text, textShadow: '0 2px 24px rgba(0,0,0,0.55)' }}>
          {g.label.map((line, i) => {
            const q = ramp(gl, 1 + i * 2, 6, EASE.snappy);
            return (
              <div key={i} style={{ overflow: 'hidden', padding: '2px 0 6px' }}>
                <div style={{ transform: `translateY(${mix(104, 0, q).toFixed(2)}%)` }}>{line}</div>
              </div>
            );
          })}
        </div>
      </div>
      </RgbSplit>
    </AbsoluteFill>
  );
};
