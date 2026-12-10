// Shot 6: the Process page. The header is a real capture; the seven step tabs and the
// step panel are real captures of each piece, placed where the page has them, so the
// rail can travel and each step can light up the way it does on the site.
import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import { AS } from '../brand';
import layout from '../layout.json';
import { type View, viewAt, zoomView } from '../lib/cam';
import { Plate, c } from '../lib/Plate';
import { EASE, ramp } from '../lib/Polish';

const L = layout.process;
const STEP_AT = [0, 30, 45, 60, 75, 90, 105] as const; // when each step is selected; the first holds for the heading
const railWidth = L.tab[6].x + L.tab[6].w + L.tab[0].x;
const maxScroll = railWidth - L.tabs.w;
const scrollFor = (n: number) => Math.max(0, Math.min(maxScroll, L.tab[n].x + L.tab[n].w / 2 - L.tabs.w / 2));

const scrollAt = (f: number) => {
  let x = 0;
  for (let n = 1; n < 7; n++) x += (scrollFor(n) - scrollFor(n - 1)) * ramp(f, STEP_AT[n], 13, EASE.swift);
  return x;
};
/** 0–1: how far step n is selected. */
const onAt = (f: number, n: number) => ramp(f, STEP_AT[n], 4, EASE.linear) * (n < 6 ? 1 - ramp(f, STEP_AT[n + 1], 4, EASE.linear) : 1);

const HOME: View = { x: 0, y: 0, w: 430 };
const CLOSE = zoomView(HOME, viewAt(215, L.tabs.y + L.tabs.h / 2, 60), 0.012);

export const PROCESS_LEN = 150;

export const Process: React.FC<{ f: number }> = ({ f }) => {
  const view = zoomView(HOME, CLOSE, Math.min(1, Math.max(0, f / PROCESS_LEN)));
  const sx = scrollAt(f);
  return (
    <AbsoluteFill style={{ background: AS.bg, overflow: 'hidden' }}>
      <Plate src="textures/process-empty.jpg" cssHeight={L.h} view={view}>
        {/* the rail */}
        <div style={{ position: 'absolute', left: c(L.tabs.x), top: c(L.tabs.y), width: c(L.tabs.w), height: c(L.tabs.h), overflow: 'hidden' }}>
          {L.tab.map((t, n) => {
            const on = onAt(f, n);
            const box: React.CSSProperties = { position: 'absolute', left: c(t.x - sx), top: c(t.y), width: c(t.w), height: c(t.h) };
            return (
              <React.Fragment key={n}>
                <Img src={staticFile(`textures/tab-${n + 1}-idle.jpg`)} style={box} />
                {on > 0 && <Img src={staticFile(`textures/tab-${n + 1}-on.jpg`)} style={{ ...box, opacity: on }} />}
              </React.Fragment>
            );
          })}
        </div>
        {/* the panel of the selected step */}
        {L.tab.map((_, n) => {
          const on = onAt(f, n);
          if (on <= 0) return null;
          return <Img key={n} src={staticFile(`textures/panel-${n + 1}.jpg`)} style={{ position: 'absolute', left: c(L.panels.x), top: c(L.panels.y), width: c(L.panels.w), height: c(L.panels.h), opacity: on }} />;
        })}
      </Plate>
    </AbsoluteFill>
  );
};
