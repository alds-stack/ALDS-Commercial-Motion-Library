// ALDS Phase 2B — DISPOSABLE WebGL feasibility probe. Not a production preset.
//
// A can with user-supplied label artwork wrapped around a cylinder, drawn with the Workbench's existing
// Three.js stack (three + @react-three/fiber + @remotion/three, no new dependencies). Everything is a
// pure function of the Remotion frame (no clocks, no useFrame, no randomness), so the same frame must
// produce the same pixels. The label image is loaded once under delayRender, and the GL frame is redrawn
// after the texture is applied, so no frame is captured without its label.
//
// Remove the whole experiment: see README.md in this folder (this folder, the marked lines in
// workbench/src/cards/registry.ts and the "2B" tests in workbench/scripts/test-alds.mjs).
import React, { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { AbsoluteFill, Easing, cancelRender, continueRender, delayRender, getRemotionEnvironment, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { isLocalAsset } from "../../src/brand";

export type ProbeProps = { label?: string; turns?: number; capColor?: string; msaa?: boolean };

const R = 0.62; // can radius (scene units)
const H = 1.9; // label height; label art is 2050×1000 ≈ 2πR : H
const TEX_W = 2048;
const TEX_H = 1000;

/** Load the label into a fixed-size canvas texture. Rendering waits for it; a missing label stops the
 *  render with a message instead of exporting an unlabelled can. */
const useLabel = (src: unknown) => {
  const [tex, setTex] = useState<THREE.CanvasTexture | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [handle] = useState(() => delayRender(`ALDS WebGL probe: loading label ${JSON.stringify(src)}`, { timeoutInMilliseconds: 30_000 }));
  useEffect(() => {
    let live = true; // a late load of an earlier label must not replace the current one
    let made: THREE.CanvasTexture | null = null;
    const stop = (msg: string) => {
      if (getRemotionEnvironment().isRendering) cancelRender(new Error(msg));
      setTex(null);
      setError(msg);
      continueRender(handle);
    };
    if (!isLocalAsset(src)) {
      // same rule as the ALDS presets: only uploaded files inside public/, never a remote URL
      stop(`ALDS: WebGL probe label must be an uploaded image inside public/, not ${JSON.stringify(src)}. Upload label artwork in the Inspector.`);
      return;
    }
    const img = new Image();
    img.onload = () => {
      if (!live) return;
      const c = document.createElement("canvas");
      c.width = TEX_W;
      c.height = TEX_H;
      c.getContext("2d")!.drawImage(img, 0, 0, TEX_W, TEX_H);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      made = t;
      setError(null);
      setTex(t); // the scene releases `handle` once a GL frame with this texture is drawn
    };
    img.onerror = () => {
      if (live) stop(`ALDS: WebGL probe label "${src}" could not be loaded. Upload label artwork in the Inspector.`);
    };
    img.src = staticFile(src);
    return () => {
      live = false;
      img.onload = img.onerror = null;
      made?.dispose();
    };
  }, [src, handle]);
  return { tex, error, handle };
};

/** Soft contact shadow, drawn once into a canvas (deterministic, no image loading). */
const useShadowTexture = () =>
  useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, "rgba(0,0,0,0.55)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  }, []);

const Can: React.FC<{ tex: THREE.Texture; handle: number; turns: number; capColor: string }> = ({ tex, handle, turns, capColor }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const { advance, gl, camera } = useThree();
  const shadow = useShadowTexture();
  useEffect(() => () => shadow.dispose(), [shadow]);
  // Camera dolly from the frame. A layout effect runs before @remotion/three redraws the frame.
  useLayoutEffect(() => {
    camera.position.set(0, 0.15, interpolate(frame, [0, durationInFrames - 1], [7.6, 6.9], { extrapolateRight: "clamp" }));
    camera.lookAt(0, 0, 0);
  }, [camera, frame, durationInFrames]);
  // Redraw once the texture is on the mesh, then let Remotion take the screenshot.
  useEffect(() => {
    advance(performance.now());
    continueRender(handle);
  }, [advance, handle]);
  useEffect(() => {
    const ctx = gl.getContext();
    const ext = ctx.getExtension("WEBGL_debug_renderer_info");
    console.log(`ALDS_PROBE renderer=${String(ctx.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : ctx.RENDERER))}`);
  }, [gl]);
  const t = Math.max(0, Math.min(1, frame / Math.max(1, durationInFrames - 1)));
  // the label's front artwork (u = 0.5) faces the camera at rotation π; start a little before it
  const spin = interpolate(t, [0, 1], [Math.PI - 0.9, Math.PI - 0.9 + turns * Math.PI * 2], { easing: Easing.inOut(Easing.cubic) });
  const bob = 0.04 * Math.sin(t * Math.PI * 2);
  const tilt = interpolate(t, [0, 1], [0.1, -0.06]);
  return (
    <>
      <ambientLight intensity={0.45} />
      <directionalLight position={[3, 4, 5]} intensity={2.4} />
      <directionalLight position={[-4, 2, -3]} intensity={1.6} color="#2BAEB0" />
      <pointLight position={[0, -1.5, 3]} intensity={6} distance={8} />
      <group position={[0, bob, 0]} rotation={[tilt, spin, 0]}>
        {/* label body: open cylinder, label wrapped once */}
        <mesh>
          <cylinderGeometry args={[R, R, H, 160, 1, true]} />
          <meshStandardMaterial map={tex} roughness={0.38} metalness={0.15} />
        </mesh>
        {/* metal shoulders, rims and lids */}
        {[1, -1].map((s) => (
          <group key={s} position={[0, (s * H) / 2, 0]}>
            <mesh position={[0, s * 0.06, 0]}>
              <cylinderGeometry args={[s > 0 ? R * 0.9 : R * 0.93, R, 0.12, 160, 1, true]} />
              <meshStandardMaterial color={capColor} roughness={0.25} metalness={0.9} side={THREE.DoubleSide} />
            </mesh>
            <mesh position={[0, s * 0.125, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[s > 0 ? R * 0.9 : R * 0.93, 0.022, 16, 160]} />
              <meshStandardMaterial color={capColor} roughness={0.2} metalness={0.95} />
            </mesh>
            <mesh position={[0, s * 0.12, 0]} rotation={[s > 0 ? -Math.PI / 2 : Math.PI / 2, 0, 0]}>
              <circleGeometry args={[s > 0 ? R * 0.9 : R * 0.93, 160]} />
              <meshStandardMaterial color={capColor} roughness={0.32} metalness={0.85} />
            </mesh>
          </group>
        ))}
      </group>
      <mesh position={[0, -H / 2 - 0.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.6, 2.6]} />
        <meshBasicMaterial map={shadow} transparent depthWrite={false} />
      </mesh>
    </>
  );
};

export const LabelWrapProbe: React.FC<ProbeProps> = ({ label = "experiments/label-probe.svg", turns = 0.75, capColor = "#C9CED3", msaa = true }) => {
  const { width, height } = useVideoConfig();
  const frame = useCurrentFrame();
  const { tex, error, handle } = useLabel(label);
  return (
    <AbsoluteFill>
      {tex && (
        <ThreeCanvas width={width} height={height} camera={{ fov: 30, position: [0, 0.15, 7.6] }} gl={{ antialias: msaa, alpha: true, preserveDrawingBuffer: true }}>
          <Can tex={tex} handle={handle} turns={turns} capColor={capColor} />
        </ThreeCanvas>
      )}
      {error && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", color: "#ffb340", font: "600 34px sans-serif", padding: 80, textAlign: "center" }}>{error}</AbsoluteFill>
      )}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: height * 0.06, textAlign: "center", color: "rgba(255,255,255,0.7)", font: `600 ${Math.round(width * 0.022)}px sans-serif`, letterSpacing: 2 }}>
        WEBGL FEASIBILITY PROBE · NOT A PRESET · F{frame}
      </div>
    </AbsoluteFill>
  );
};
