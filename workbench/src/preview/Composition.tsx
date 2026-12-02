import React from "react";
import { AbsoluteFill, Freeze, Sequence, useCurrentFrame } from "remotion";
import type { ProjectData } from "../types";
import { CARDS } from "../cards/registry";
import { MANIFEST } from '../cards/projectCards';
import { themedBackground } from '../theme';
// ALDS: brand injection, fixed-size card fitting, on-canvas edit hooks
import { cardProps, clipFitBox } from "../alds/bridge";

/** 时间重映射：clip 本地帧 → 卡片源帧（inOffset + f × speed）。
 *  卡片全部是 frame 的纯函数（tween 均 clamp），因此变速/裁入/超时长定格都安全。
 *  不变速且不裁入时直通不包 Freeze——含 Audio/Video 的卡需要原生播放（Freeze 会掐掉声音）。 */
const TimeRemap: React.FC<{
  inOffset: number;
  speed: number;
  children: React.ReactNode;
}> = ({ inOffset, speed, children }) => {
  const frame = useCurrentFrame();
  if (speed === 1 && inOffset === 0) return <>{children}</>;
  return <Freeze frame={Math.max(0, inOffset + frame * speed)}>{children}</Freeze>;
};

export const MainComposition: React.FC<{ project: ProjectData; transparent?: boolean }> = ({ project, transparent }) => {
  // UI 中 tracks[0] 是最上层轨 → 最后渲染（覆盖在上）
  const ordered = [...project.tracks].reverse();
  return (
    // ALDS: `transparent` (alpha exports) drops the stage colour; only visible clips are drawn
    <AbsoluteFill data-wb-root style={{ background: transparent ? "transparent" : (themedBackground(project, MANIFEST) ?? "#0e0e10") }}>
      {ordered.map(
        (track) =>
          !track.hidden &&
          track.clips.map((clip) => {
            const card = CARDS[clip.cardId];
            if (!card) return null;
            const Comp = card.component;
            const duration = Math.max(1, Math.round(clip.duration));
            const props: Record<string, unknown> = cardProps(card, project, clip.props);
            // 成片组件按 `duration`/`dur` 算出场淡出：注入 clip 的源时长，拉长/裁短后淡出跟着挪
            if (card.durationProp)
              props[card.durationProp] = Math.max(1, Math.round(clip.inOffset + duration * clip.speed));
            // 音频卡：裁入/变速交给卡内 <Audio trimBefore playbackRate>，
            // 不能包 Freeze（会掐死原生播放），也无需图层包裹
            if (card.kind === "audio") {
              return (
                <Sequence key={clip.id} from={clip.start} durationInFrames={duration}>
                  <Comp {...props} inOffset={clip.inOffset} speed={clip.speed} />
                </Sequence>
              );
            }
            const body =
              card.kind === "video" ? (
                // 视频卡：同音频卡走原生播放通道，保留图层包裹
                <Comp {...props} inOffset={clip.inOffset} speed={clip.speed} />
              ) : (
                <TimeRemap inOffset={clip.inOffset} speed={clip.speed}>
                  <Comp {...props} />
                </TimeRemap>
              );
            // ALDS: a fixed-size card (e.g. a 1920×1080 demo in a 9:16 project) is scaled into the frame
            // only when a fit mode was picked in the inspector; otherwise it renders exactly as before
            const b = clipFitBox(card, project, clip.fit);
            const fitted = b ? (
              <div style={{ position: "absolute", left: b.left, top: b.top, width: b.cw, height: b.ch, transform: b.transform, transformOrigin: "0 0", overflow: "hidden" }}>
                {body}
              </div>
            ) : body;
            return (
              <Sequence key={clip.id} from={clip.start} durationInFrames={duration}>
                <AbsoluteFill
                  data-clip-id={clip.id}
                  style={{
                    opacity: clip.opacity,
                    transform: `translate(${clip.x}px, ${clip.y}px) scale(${clip.scale})`,
                  }}
                >
                  {fitted}
                </AbsoluteFill>
              </Sequence>
            );
          }),
      )}
    </AbsoluteFill>
  );
};
