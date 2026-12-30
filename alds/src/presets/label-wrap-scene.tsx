// ALDS Phase 2C — Label-Wrap Pack Shot: the Three.js scene and its DOM overlay (background, type,
// editing guides). Loaded on demand by ./label-wrap.tsx; nothing else imports Three.js.
//
// WebGL safeguards (each one is marked "SAFEGUARD n" where it is implemented):
//  1. Pure function of the frame: every pose, light and camera value is computed from the frame number
//     and the props. No clock, no useFrame, no randomness; the canvas never runs its own loop
//     (frameloop "never") and is redrawn with advance() after every change.
//  2. The label artwork is loaded under delayRender. That hold is released only after a GL frame with
//     the label texture has been drawn, so no frame can be captured without its label.
//  3. Only an uploaded local label is accepted (isLocalAsset). An empty, remote or missing label stops a
//     render with a message naming the "Label artwork" field; the live preview shows the message instead.
//  4. WebGL unavailable (the context cannot be created, or the scene throws): the render is cancelled
//     with a message that names the --gl options; the preview shows it on the frame.
//  5. webglcontextlost: the render is cancelled with a message; the preview shows it on the frame.
//  6. Blank-canvas guard: after each frame is drawn, a few pixels at the projected centre of the package
//     body are read back (preserveDrawingBuffer). The body is always opaque (the label is printed on a
//     solid body colour), so alpha 0 there means the package was not drawn: the render is cancelled and
//     the preview shows a warning. The frame's own hold is released only after this check.
//  7. Textures, geometries and the environment map are disposed when they change and on unmount.
// The decisions and messages of 3–6 are pure functions in ./label-wrap-guards.ts (tested without a browser).
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AbsoluteFill, cancelRender, continueRender, delayRender, getRemotionEnvironment, staticFile, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { PropField } from "../types";
import { ALDS_FPS, EASE, clamp01, easeOf, exitOut, exitStyle, lerp, prog } from "../motion";
import { zoomAt } from "../camera";
import { textInsets, useFrameBox } from "../layout";
import { alpha, resolveColor, type BrandKit } from "../brand";
import { ASSET_TIMEOUT_MS, fontStack } from "../fonts";
import { Grain, Stage, field, fonts, str, num, useBrand } from "../ui";
import { LABEL_WRAP_DUR, LABEL_WRAP_SCHEMA } from "./label-wrap";
import { LABEL_HINT, blankFrameMessage, bodyMissingAt, contextLostMessage, labelLoadError, labelProblem, sceneMessage, webglMessage } from "./label-wrap-guards";

// ———————————————————————————————————————— props ————————————————————————————————————————

type Props = Record<string, unknown>;
const FIELDS = new Map<string, PropField>(LABEL_WRAP_SCHEMA.map((f) => [f.key, f]));
const HEX = /^#[0-9a-f]{6}$/i;

/** Slider value, clamped to the schema range (bad values fall back to the default). */
const slider = (p: Props, key: string) => {
  const f = FIELDS.get(key);
  if (f?.type !== "slider") return 0;
  return Math.min(f.max, Math.max(f.min, num(p[key], f.default)));
};
/** Select value that is one of the schema options, else the default. */
const choice = (p: Props, key: string) => {
  const f = FIELDS.get(key);
  if (f?.type !== "select") return "";
  return f.options.some((o) => o.value === p[key]) ? (p[key] as string) : f.default;
};
const flag = (p: Props, key: string) => {
  const f = FIELDS.get(key);
  return typeof p[key] === "boolean" ? (p[key] as boolean) : f?.type === "boolean" ? f.default : false;
};
const hexOf = (p: Props, key: string) => {
  const f = FIELDS.get(key);
  const d = f?.type === "color" ? f.default : "#808080";
  return typeof p[key] === "string" && HEX.test(p[key] as string) ? (p[key] as string) : d;
};
const brandHex = (p: Props, key: string, brand: BrandKit) => {
  const f = FIELDS.get(key);
  const d = f?.type === "brandColor" ? f.default : "text";
  return resolveColor(p[key] ?? d, brand, (["background", "surface", "text", "muted", "accent", "accentText"].includes(d) ? d : "text") as "text");
};

// ———————————————————————————————————————— packaging ————————————————————————————————————————

/** Real-world sizes in mm (scene units are mm). `body` is the straight, labelled part; the default can's
 *  label band is 2.05 : 1 (circumference : height), the aspect of the demo labels. */
const SHAPES = {
  can: { d: 66, body: 101, top: "can", topH: 12.5, neck: 0.83, botH: 6.5, over: 0 },
  slim: { d: 58, body: 124, top: "can", topH: 11, neck: 0.86, botH: 5.5, over: 0 },
  tin: { d: 84, body: 86, top: "lid", topH: 14, neck: 1, botH: 3, over: 1.6 },
  tub: { d: 76, body: 158, top: "lid", topH: 22, neck: 1, botH: 3, over: 1.8 },
} as const;
type ShapeKey = keyof typeof SHAPES;

interface Dims {
  R: number;
  body: number;
  top: "can" | "lid";
  topH: number;
  rn: number;
  botH: number;
  over: number;
  /** package extent along y, with the body from y = 0 to y = body */
  y0: number;
  y1: number;
}

const dimsOf = (shape: ShapeKey, dScale: number, hScale: number): Dims => {
  const s = SHAPES[shape];
  const R = (s.d / 2) * dScale;
  const body = s.body * hScale;
  const topH = s.topH * dScale; // necks, lids and rims follow the diameter
  const botH = s.botH * dScale;
  return { R, body, top: s.top, topH, rn: R * s.neck, botH, over: s.over * dScale, y0: -botH, y1: body + topH + (s.top === "lid" ? 0.4 * dScale : 0) };
};

const smooth = (s: number) => s * s * (3 - 2 * s);
type P2 = [number, number];
const lathe = (pts: P2[]) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)), 160);

/** Can top: shoulder, neck, seamed rim, countersink and lid panel. */
const canTop = ({ R, rn, topH: h, body }: Dims): P2[] => {
  const b = R / 33;
  const hs = h * 0.62;
  const pts: P2[] = [];
  for (let i = 0; i <= 14; i++) pts.push([R - (R - rn) * smooth(i / 14), (hs * i) / 14]);
  pts.push(
    [rn, h - 1.8 * b],
    [rn + 0.45 * b, h - 1.45 * b],
    [rn + 0.7 * b, h - 0.9 * b],
    [rn + 0.55 * b, h - 0.15 * b],
    [rn + 0.1 * b, h],
    [rn - 0.45 * b, h - 0.2 * b],
    [rn - 0.9 * b, h - 1.3 * b],
    [rn - 1.5 * b, h - 1.9 * b],
    [rn - 2.4 * b, h - 1.75 * b],
    [0, h - 1.45 * b],
  );
  return pts.map(([r, y]) => [r, body + y]);
};
/** Can bottom: taper to the stand ring and the dome. */
const canBottom = ({ R, botH: h }: Dims): P2[] => {
  const rb = R * 0.82;
  const pts: P2[] = [];
  for (let i = 0; i <= 10; i++) pts.push([R - (R - rb) * smooth(i / 10), -h * 0.85 * (i / 10)]);
  pts.push([rb - 0.5, -h], [rb - 1.4, -h + 0.5], [rb * 0.55, -h + 2.2], [0, -h + 2.8]);
  return pts;
};
/** Tin / tub lid: a skirt slightly wider than the body, rolled bead and a flat top. */
const lidTop = ({ R, topH: h, over, body }: Dims): P2[] => {
  const b = R / 42;
  const L = R + over;
  const pts: P2[] = [
    [R, 0],
    [L - 0.4 * b, 0],
    [L + 0.15 * b, 0.45 * b],
    [L + 0.3 * b, 1.2 * b],
    [L, 1.9 * b],
    [L, h - 1.8 * b],
    [L - 0.5 * b, h - 0.45 * b],
    [L - 1.6 * b, h],
    [L - 4 * b, h + 0.25 * b],
    [L - 6 * b, h + 0.1 * b],
    [L - 6.8 * b, h - 0.35 * b],
    [L - 7.6 * b, h + 0.1 * b],
    [0, h + 0.4 * b],
  ];
  return pts.map(([r, y]) => [r, body + y]);
};
/** Tin / tub base: rolled rim. */
const rimBottom = ({ R, botH: h }: Dims): P2[] => {
  const b = R / 42;
  return [
    [R, 0],
    [R + 0.5 * b, -0.5 * b],
    [R + 0.55 * b, -h + 0.7 * b],
    [R + 0.1 * b, -h],
    [R - 1.5 * b, -h + 0.25 * b],
    [0, -h + 0.6 * b],
  ];
};
const roundedRect = (path: THREE.Path, x: number, y: number, w: number, h: number, r: number) => {
  path.moveTo(x + r, y);
  path.lineTo(x + w - r, y);
  path.quadraticCurveTo(x + w, y, x + w, y + r);
  path.lineTo(x + w, y + h - r);
  path.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  path.lineTo(x + r, y + h);
  path.quadraticCurveTo(x, y + h, x, y + h - r);
  path.lineTo(x, y + r);
  path.quadraticCurveTo(x, y, x + r, y);
  return path;
};
/** Can pull tab lying on the lid panel. */
const canTab = ({ rn, topH: h, body, R }: Dims) => {
  const s = rn / 27;
  const shape = roundedRect(new THREE.Shape(), -5.6 * s, -6 * s, 11.2 * s, 19 * s, 4.5 * s) as THREE.Shape;
  shape.holes.push(roundedRect(new THREE.Path(), -3.4 * s, 4.8 * s, 6.8 * s, 5.6 * s, 2.4 * s));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.55 * s, bevelEnabled: false, curveSegments: 10 });
  geo.rotateX(-Math.PI / 2); // lies on the lid, thickness upwards
  geo.translate(0, body + h - 1.45 * (R / 33) + 0.05, 0);
  return geo;
};

interface PackGeo {
  body: THREE.CylinderGeometry;
  top: THREE.LatheGeometry;
  bottom: THREE.LatheGeometry;
  tab: THREE.ExtrudeGeometry | null;
}
const buildGeometry = (d: Dims): PackGeo => ({
  // open cylinder; thetaStart = π puts the middle of the label (u = 0.5) towards the camera at 0°
  body: new THREE.CylinderGeometry(d.R, d.R, d.body, 192, 1, true, Math.PI, Math.PI * 2),
  top: lathe(d.top === "can" ? canTop(d) : lidTop(d)),
  bottom: lathe(d.top === "can" ? canBottom(d) : rimBottom(d)),
  tab: d.top === "can" ? canTab(d) : null,
});
const disposeGeometry = (g: PackGeo) => {
  g.body.dispose();
  g.top.dispose();
  g.bottom.dispose();
  g.tab?.dispose();
};

const FINISH = {
  satin: { body: { metalness: 0.3, roughness: 0.3, clearcoat: 0.55, clearcoatRoughness: 0.14, envMapIntensity: 1 }, lid: { metalness: 1, roughness: 0.24 } },
  gloss: { body: { metalness: 0, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1 }, lid: { metalness: 1, roughness: 0.2 } },
  matte: { body: { metalness: 0, roughness: 0.88, clearcoat: 0, clearcoatRoughness: 0, envMapIntensity: 0.8 }, lid: { metalness: 0.9, roughness: 0.4 } },
} as const;
type FinishKey = keyof typeof FINISH;

// ———————————————————————————————————————— label artwork ————————————————————————————————————————

/** SAFEGUARD 2 + 3: the label loads under a hold; anything but an uploaded local file stops a render. */
const useLabelImage = (src: unknown, rendering: boolean) => {
  // a ref-like box so the scene can release the hold exactly once, after its first frame with the label
  const [hold] = useState<{ current: number | null }>(() => ({
    current: delayRender("ALDS Label-Wrap Pack Shot: loading the label artwork", { timeoutInMilliseconds: ASSET_TIMEOUT_MS }),
  }));
  const [loaded, setLoaded] = useState<{ src: string; img: HTMLImageElement } | null>(null);
  const [failed, setFailed] = useState<{ src: unknown; message: string } | null>(null);
  useEffect(() => {
    let live = true; // a late load of an earlier label must not replace the current one
    const fail = (message: string) => {
      if (rendering) {
        cancelRender(new Error(message)); // never export a package without its label
        return;
      }
      setFailed({ src, message });
      if (hold.current !== null) {
        continueRender(hold.current);
        hold.current = null;
      }
    };
    const problem = labelProblem(src);
    if (problem) {
      fail(problem);
      return;
    }
    const file = src as string; // labelProblem() passes uploaded local files only
    const img = new Image();
    img.onload = () => {
      if (!live) return;
      setFailed(null);
      setLoaded({ src: file, img });
    };
    img.onerror = () => {
      if (live) fail(labelLoadError(file));
    };
    img.src = staticFile(file);
    return () => {
      live = false;
      img.onload = img.onerror = null;
    };
  }, [src, rendering, hold]);
  const error = failed && failed.src === src ? failed.message : null;
  // while a newly chosen label loads in the preview, the previous one stays on the package
  return { img: error ? null : (loaded?.img ?? null), error, hold };
};

/** The body texture: solid body colour (so the body is always opaque, SAFEGUARD 6) with the label art
 *  printed on the label band. Canvas aspect = circumference : body height, so nothing is distorted. */
const composeLabel = (img: HTMLImageElement, d: Dims, coverage: number, fit: string, bodyColor: string) => {
  const circ = 2 * Math.PI * d.R;
  let W = 2048;
  let H = Math.round((W * d.body) / circ);
  if (H > 2048) {
    H = 2048;
    W = Math.round((H * circ) / d.body);
  }
  const c = document.createElement("canvas");
  c.width = W;
  c.height = Math.max(64, H);
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("ALDS: Label-Wrap Pack Shot could not create a 2D canvas for the label.");
  ctx.fillStyle = bodyColor;
  ctx.fillRect(0, 0, c.width, c.height);
  const bandH = c.height * coverage;
  const y0 = (c.height - bandH) / 2;
  const bandAspect = W / bandH;
  const artAspect = img.naturalWidth > 0 && img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : bandAspect;
  // auto: wrap when the art is within 12 % of the band's aspect, otherwise keep its proportions
  const mode = fit === "auto" ? (Math.abs(Math.log(artAspect / bandAspect)) <= Math.log(1.12) ? "stretch" : "contain") : fit;
  if (mode === "stretch") {
    ctx.drawImage(img, 0, y0, W, bandH);
  } else {
    const s = Math.min(W / artAspect, bandH);
    const w = s * artAspect;
    ctx.drawImage(img, (W - w) / 2, y0 + (bandH - s) / 2, w, s); // centred on the front of the package
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
};

// ———————————————————————————————————————— studio light ————————————————————————————————————————

/** A small procedural photo studio (dark room, key softbox, fill, an accent strip and a white strip
 *  behind, a top light) baked into a PMREM environment. Deterministic; rebuilt only when the light
 *  controls change. It gives the vertical highlight stripes of a beverage pack shot. */
const studioEnvironment = (gl: THREE.WebGLRenderer, side: number, rimHex: string, key: number, rim: number) => {
  const room = new THREE.Scene();
  room.background = new THREE.Color("#050506");
  const owned: { dispose: () => void }[] = [];
  const panel = (w: number, h: number, color: THREE.Color, x: number, y: number, z: number) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    owned.push(geo, mat);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  const white = (k: number) => new THREE.Color(1, 0.98, 0.95).multiplyScalar(k);
  panel(2.6, 8, white(10 * key), side * 5, 1.2, 3.8); // key softbox (a tall strip), front three-quarter
  panel(2.6, 6, white(0.7 * key), -side * 5.5, 0.4, 3.4); // fill
  panel(0.8, 9, new THREE.Color(rimHex).multiplyScalar(9 * rim), -side * 4.6, 0.6, -3.4); // accent strip (rim)
  panel(0.6, 9, white(2.4 * rim), side * 4.8, 0.6, -3.8); // white kicker strip
  panel(7, 7, white(0.9), 0, 7, 0.4); // overhead
  const pmrem = new THREE.PMREMGenerator(gl);
  const target = pmrem.fromScene(room, 0.03, 0.1, 50);
  pmrem.dispose();
  owned.forEach((o) => o.dispose());
  return target;
};

const shadowTexture = () => {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, "rgba(0,0,0,1)");
  grad.addColorStop(0.45, "rgba(0,0,0,0.45)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
};

// ———————————————————————————————————————— the 3D scene ————————————————————————————————————————

interface Pose {
  y: number;
  scale: number;
  spin: number;
  lean: number;
}
interface Cam {
  fov: number;
  dist: number;
  elev: number;
  W: number;
  H: number;
  cx: number;
  cy: number;
}
interface SceneProps {
  tex: THREE.Texture;
  dims: Dims;
  finish: FinishKey;
  lidColor: string;
  pose: Pose;
  cam: Cam;
  side: number;
  keyLight: number;
  rim: number;
  rimColor: string;
  shadow: number;
  frame: number;
  rendering: boolean;
  labelHold: { current: number | null };
  report: (event: { kind: "blank"; frame: number } | { kind: "drawn" } | { kind: "lost" } | { kind: "error"; error: unknown }) => void;
}

const px = new Uint8Array(4);

/** SAFEGUARD 6: true when nothing was drawn at the body centre and ±22 % of its height (null: all off-screen). */
const bodyMissing = (gl: THREE.WebGLRenderer, camera: THREE.Camera, body: THREE.Object3D | null, h: number): boolean | null => {
  if (!body) return true;
  const ctx = gl.getContext();
  gl.setRenderTarget(null);
  const points = [0, 0.22, -0.22].map((f) => body.localToWorld(new THREE.Vector3(0, f * h, 0)).project(camera));
  return bodyMissingAt(points, ctx.drawingBufferWidth, ctx.drawingBufferHeight, (x, y) => {
    ctx.readPixels(x, y, 1, 1, ctx.RGBA, ctx.UNSIGNED_BYTE, px);
    return px[3];
  });
};

const PackScene: React.FC<SceneProps> = (s) => {
  const gl = useThree((st) => st.gl);
  const camera = useThree((st) => st.camera) as THREE.PerspectiveCamera;
  const scene = useThree((st) => st.scene);
  const advance = useThree((st) => st.advance);
  const bodyRef = useRef<THREE.Mesh>(null);
  const report = useRef(s.report);
  const frameHold = useRef<number | null>(null);
  const { dims, pose, cam } = s;

  // SAFEGUARD 7: geometry, shadow texture and environment are disposed when replaced and on unmount
  const dimsKey = JSON.stringify(dims);
  const geo = useMemo(() => buildGeometry(JSON.parse(dimsKey) as Dims), [dimsKey]);
  useEffect(() => () => disposeGeometry(geo), [geo]);
  const shadowTex = useMemo(shadowTexture, []);
  useEffect(() => () => shadowTex.dispose(), [shadowTex]);
  const env = useMemo(() => studioEnvironment(gl, s.side, s.rimColor, s.keyLight, s.rim), [gl, s.side, s.rimColor, s.keyLight, s.rim]);
  useEffect(() => () => env.dispose(), [env]);

  // Renderer, environment and camera are set before the frame is drawn (layout effects run before
  // @remotion/three's draw and before ours below).
  useLayoutEffect(() => {
    report.current = s.report;
    gl.toneMapping = THREE.NeutralToneMapping; // keeps label colours close to the artwork
    gl.toneMappingExposure = 1;
    scene.environment = env.texture;
    const total = dims.y1 - dims.y0;
    camera.fov = cam.fov;
    camera.aspect = cam.W / cam.H;
    camera.near = Math.max(1, cam.dist - total * 4);
    camera.far = cam.dist + total * 4;
    camera.position.set(0, cam.dist * Math.sin(cam.elev), cam.dist * Math.cos(cam.elev));
    camera.up.set(0, 1, 0);
    camera.lookAt(0, 0, 0);
    // lens shift: put the package centre at (cx, cy) of the frame without turning the camera
    camera.setViewOffset(cam.W, cam.H, cam.W / 2 - cam.cx, cam.H / 2 - cam.cy, cam.W, cam.H);
    camera.updateProjectionMatrix();
  });
  useEffect(
    () => () => {
      scene.environment = null;
    },
    [scene],
  );

  // SAFEGUARD 5: a lost context stops a render (and is reported in the preview)
  useEffect(() => {
    const canvas = gl.domElement;
    const onLost = () => report.current({ kind: "lost" });
    canvas.addEventListener("webglcontextlost", onLost);
    return () => canvas.removeEventListener("webglcontextlost", onLost);
  }, [gl]);

  // SAFEGUARD 6: each rendered frame keeps its own hold until it is drawn and checked
  useLayoutEffect(() => {
    if (!s.rendering) return;
    const h = delayRender(`ALDS Label-Wrap Pack Shot: drawing frame ${s.frame}`);
    frameHold.current = h;
    return () => {
      if (frameHold.current === h) {
        continueRender(h);
        frameHold.current = null;
      }
    };
  }, [s.frame, s.rendering]);

  // SAFEGUARD 1 + 2 + 6: draw after every change, check the pixels, then release the holds
  useEffect(() => {
    let missing: boolean | null;
    try {
      advance(performance.now());
      missing = bodyMissing(gl, camera, bodyRef.current, dims.body);
    } catch (error) {
      // reported here so a render stops with an explanation (R3F would report the bare error)
      report.current({ kind: "error", error });
      return;
    }
    if (missing) {
      report.current({ kind: "blank", frame: s.frame });
      if (s.rendering) return; // the render is cancelled; this frame is never released
    } else report.current({ kind: "drawn" });
    if (s.labelHold.current !== null) {
      continueRender(s.labelHold.current);
      s.labelHold.current = null;
    }
    if (frameHold.current !== null) {
      continueRender(frameHold.current);
      frameHold.current = null;
    }
  });

  const total = dims.y1 - dims.y0;
  const mid = (dims.y1 + dims.y0) / 2;
  const f = FINISH[s.finish];
  const lift = clamp01(pose.y / (total * 0.08));
  const floor = -total / 2 - 0.4;
  return (
    <>
      <hemisphereLight args={["#ffffff", "#202022", 0.35]} />
      <directionalLight position={[s.side * 320, 260, 380]} intensity={1.3 * s.keyLight} />
      <directionalLight position={[-s.side * 300, 160, -260]} intensity={2.2 * s.rim} color={s.rimColor} />
      <group position={[0, pose.y, 0]} rotation={[0, 0, pose.lean]} scale={pose.scale}>
        <group position={[0, -mid, 0]} rotation={[0, pose.spin, 0]}>
          <mesh ref={bodyRef} geometry={geo.body} position={[0, dims.body / 2, 0]}>
            <meshPhysicalMaterial map={s.tex} {...f.body} />
          </mesh>
          <mesh geometry={geo.top}>
            <meshStandardMaterial color={s.lidColor} {...f.lid} side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={geo.bottom}>
            <meshStandardMaterial color={s.lidColor} {...f.lid} side={THREE.DoubleSide} />
          </mesh>
          {geo.tab && (
            <mesh geometry={geo.tab}>
              <meshStandardMaterial color={s.lidColor} metalness={1} roughness={0.22} />
            </mesh>
          )}
        </group>
      </group>
      {s.shadow > 0 && (
        <>
          <mesh position={[0, floor, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
            <planeGeometry args={[dims.R * 6.5, dims.R * 6.5]} />
            <meshBasicMaterial map={shadowTex} transparent opacity={0.42 * s.shadow * (1 - 0.4 * lift)} depthWrite={false} />
          </mesh>
          <mesh position={[0, floor + 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
            <planeGeometry args={[dims.R * 2.7, dims.R * 2.7]} />
            <meshBasicMaterial map={shadowTex} transparent opacity={0.7 * s.shadow * (1 - 0.75 * lift)} depthWrite={false} />
          </mesh>
        </>
      )}
    </>
  );
};

/** SAFEGUARD 4: errors thrown inside the WebGL canvas (R3F re-throws them here). In the live preview this
 *  shows the message on the frame. In a render the error has already stopped it: R3F reports errors it
 *  catches with reportError, which Remotion treats as a page error. */
class GLBoundary extends React.Component<{ onError: (e: unknown) => void; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    this.props.onError(error);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

// ———————————————————————————————————————— layout + motion ————————————————————————————————————————

const ELEVATION: Record<string, number> = { eye: 2, above: 9, high: 18, low: -6 };

/** Conservative glyph widths in em (the table Dual-Layer Reveal uses). The browser wraps the real text; these
 *  only choose a size and a line count, and err wide so the real text needs no more lines than planned (the CSS
 *  line clamp, which ends a cut line with "…", is the backstop). */
const charEm = (ch: string) => {
  if (/[A-Z]/.test(ch)) return /[MW]/.test(ch) ? 0.94 : /[IJ]/.test(ch) ? 0.36 : 0.72;
  if (/[a-z]/.test(ch)) return /[mw]/.test(ch) ? 0.86 : /[ijlt]/.test(ch) ? 0.32 : 0.58;
  if (/[0-9]/.test(ch)) return 0.64;
  if (/\s/.test(ch)) return 0.3;
  return 0.46;
};
/** Width of the bundled faces relative to that table (Montserrat runs wide, Anton narrow). */
const FONT_WIDTH: Record<string, number> = { Anton: 0.82, Montserrat: 1.12, "Playfair Display": 1.04 };
const emOf = (s: string, family: string) => [...s].reduce((w, ch) => w + charEm(ch), 0) * (FONT_WIDTH[family] ?? 1);
const wordsOf = (s: string) => s.split(/\s+/).filter(Boolean);
/** Lines `text` needs in a box `maxEm` wide: greedy word wrap; a word wider than the box breaks (overflow-wrap). */
const linesOf = (text: string, maxEm: number, family: string) => {
  const space = emOf(" ", family);
  let lines = 0;
  let cur = 0;
  for (const word of wordsOf(text)) {
    const w = emOf(word, family);
    if (lines > 0 && cur + space + w <= maxEm) cur += space + w;
    else {
      const n = Math.max(1, Math.ceil(w / maxEm));
      lines += n;
      cur = w - (n - 1) * maxEm;
    }
  }
  return lines;
};
const NAME_MAX_LINES = 2;
const SUB_MAX_LINES = 2;
/** Product name: one line when it fits at 58u or more, else the largest size from `base` down to 44u that needs
 *  at most two lines with every word whole; a name too long even then is cut by the clamp. */
const fitName = (name: string, boxW: number, base: number, u: number, family: string) => {
  if (!name) return { size: 0, lines: 0 };
  const one = boxW / emOf(name, family);
  if (one >= 58 * u) return { size: Math.min(base, one), lines: 1 };
  const longest = Math.max(...wordsOf(name).map((w) => emOf(w, family)));
  const fits = (size: number) => linesOf(name, boxW / size, family) <= NAME_MAX_LINES && longest <= boxW / size;
  let size = base;
  while (size > 44 * u && !fits(size)) size = Math.max(44 * u, size * 0.96);
  return { size, lines: Math.min(NAME_MAX_LINES, linesOf(name, boxW / size, family)) };
};
/** CSS for a block clamped to `n` lines, the last one ending in "…" when the text is longer. */
const clampLines = (n: number): React.CSSProperties => ({ display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: n, overflow: "hidden", overflowWrap: "break-word" });

/** The DOM component: background, the WebGL canvas, type and editing guides. */
export const LabelWrapScene: React.FC<Props> = (p) => {
  const brand = useBrand(p.brand);
  const box = useFrameBox();
  const frame = useCurrentFrame();
  const t = frame / ALDS_FPS;
  const rendering = getRemotionEnvironment().isRendering;
  const { u, width: W, height: H, safe, landscape } = box;
  const F = fonts(brand);

  // —— props (coerced and clamped against the schema) ——
  const shape = choice(p, "shape") as ShapeKey;
  const dims = dimsOf(shape, slider(p, "diameter"), slider(p, "bodyHeight"));
  const finish = choice(p, "finish") as FinishKey;
  const coverage = slider(p, "coverage") / 100;
  const fit = choice(p, "labelFit");
  const bodyColor = hexOf(p, "bodyColor");
  const lidColor = hexOf(p, "lidColor");
  const showBg = flag(p, "showBg");
  const showText = flag(p, "showText");
  const delay = slider(p, "delay");
  const inDur = slider(p, "inDur");
  const ease = easeOf(choice(p, "ease"));
  const endSec = Math.max(1, num(p.duration, LABEL_WRAP_DUR)) / ALDS_FPS;
  const exit = choice(p, "exit");
  const k = exitOut(t, endSec, slider(p, "exitDur"), exit);

  // —— label + texture ——
  const label = useLabelImage(p.label, rendering);
  const tex = useMemo(
    () => (label.img ? composeLabel(label.img, dims, coverage, fit, bodyColor) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dims is rebuilt every frame; its values are the key
    [label.img, dims.R, dims.body, coverage, fit, bodyColor],
  );
  useEffect(() => () => tex?.dispose(), [tex]);

  // —— preview-only problems (a render is cancelled instead) ——
  const [glError, setGlError] = useState<string | null>(null);
  const [blankAt, setBlankAt] = useState<number | null>(null);
  const fail = (msg: string) => {
    if (rendering) cancelRender(new Error(msg));
    else setGlError((old) => old ?? msg);
    if (label.hold.current !== null) {
      continueRender(label.hold.current);
      label.hold.current = null;
    }
  };
  const report: SceneProps["report"] = (ev) => {
    if (ev.kind === "error") fail(sceneMessage(ev.error));
    else if (ev.kind === "lost") fail(contextLostMessage(rendering));
    else if (ev.kind === "blank") {
      if (rendering) cancelRender(new Error(blankFrameMessage(ev.frame)));
      else setBlankAt((old) => (old === ev.frame ? old : ev.frame));
    } else if (!rendering) setBlankAt((old) => (old === null ? old : null));
  };

  // —— layout: a product box and a text block inside the safe zones ——
  const kicker = str(p.kicker, "").trim();
  const name = str(p.name, "").trim();
  const sub = str(p.sub, "").trim();
  const textAlign: "center" | "left" = landscape ? "left" : "center";
  const ins = landscape ? { left: W * 0.5, right: safe.right } : textInsets(safe, "center");
  const textW = W - ins.left - ins.right;
  const kickerSize = 26 * u;
  // the name: one line, auto-sized; a long name goes to two balanced lines (estimated with the brand's display
  // face) and is clamped there. The detail line keeps its size and is clamped to two lines.
  const { size: nameSize, lines: nameLines } = fitName(name, textW, (landscape ? 88 : 84) * u, u, brand.displayFont);
  const subSize = (landscape ? 32 : 34) * u;
  const subLines = sub ? Math.min(SUB_MAX_LINES, linesOf(sub, textW / subSize, brand.bodyFont)) : 0;
  // the block's full height (line heights as drawn below; name lines get a little extra), so a block placed at the
  // bottom or top of the safe area stays inside it
  const textH = showText ? (kicker ? kickerSize * 1.3 + 12 * u : 0) + (name ? nameSize * 1.08 * nameLines + 22 * u : 0) + subLines * subSize * 1.35 : 0;
  const gap = 40 * u;
  const textTop = choice(p, "textPos") === "top";
  const side0 = Math.max(safe.left, safe.right); // portrait / square: centred, clear of the right-hand rail
  let rx0 = side0;
  let rx1 = W - side0;
  let ry0 = safe.top;
  let ry1 = H - safe.bottom;
  let textY = 0;
  if (landscape) {
    rx0 = safe.left;
    rx1 = showText ? W * 0.5 : W - safe.right;
    textY = H / 2 - textH / 2;
  } else if (showText && textH > 0) {
    if (textTop) {
      textY = safe.top;
      ry0 = safe.top + textH + gap;
    } else {
      textY = H - safe.bottom - textH;
      ry1 = textY - gap;
    }
  }
  const elev = (ELEVATION[choice(p, "camAngle")] ?? 9) * (Math.PI / 180);
  const total = dims.y1 - dims.y0;
  const apparentH = total * Math.cos(elev) + 2 * dims.R * Math.abs(Math.sin(elev)); // lid ellipse adds height
  let prodH = (ry1 - ry0) * (landscape ? 0.84 : 0.92) * slider(p, "size");
  prodH = Math.min(prodH, ((rx1 - rx0) * 0.92 * apparentH) / (2 * dims.R)); // wide tins: keep the width inside
  const cx = landscape && showText ? W * 0.31 : (rx0 + rx1) / 2; // 16:9: product on the left third, type on the right
  const cy = (ry0 + ry1) / 2 + (slider(p, "posY") / 100) * H;

  // —— camera: product lens, dolly-in over the clip ——
  const fov = 20;
  const distEnd = (apparentH * H) / (2 * Math.tan(((fov / 2) * Math.PI) / 180) * prodH);
  const dolly = slider(p, "dolly");
  const dq = prog(t, delay, Math.max(0.5, endSec - delay), EASE.move);
  // zoom move: the camera comes closer round the package centre (the lens shift keeps it at cx, cy), so the
  // package is drawn again at full resolution rather than enlarged as a picture
  const zoom = zoomAt({ move: choice(p, "zoomMove"), amount: slider(p, "zoomAmount"), peak: slider(p, "zoomPeak"), hold: slider(p, "zoomHold") }, t, endSec);
  const dist = lerp(distEnd / (1 - dolly), distEnd, dq) / zoom;
  const scaleNow = distEnd / dist; // on-screen size relative to the end of the dolly

  // —— motion (all pure functions of t) ——
  const raw = clamp01((t - delay) / inDur);
  const pIn = ease(raw);
  const entrance = choice(p, "entrance");
  let opacity = 1;
  let y = 0;
  let scale = 1;
  if (entrance === "rise") {
    y = -(1 - pIn) * 0.22 * total;
    opacity = clamp01(raw * 2.2);
  } else if (entrance === "fade") {
    opacity = pIn;
    scale = lerp(0.95, 1, pIn);
  } else if (entrance === "scale") {
    scale = lerp(0.72, 1, pIn);
    opacity = clamp01(raw * 3);
  }
  const spinDur = slider(p, "spinDur");
  const landAt = delay + spinDur;
  const pSpin = prog(t, delay, spinDur, easeOf(choice(p, "spinEase")));
  const deg = slider(p, "restAngle") - slider(p, "turns") * 360 * (1 - pSpin) + slider(p, "drift") * (t - landAt);
  const settle = prog(t, delay + inDur * 0.8, 1, EASE.move);
  const fl = slider(p, "float");
  const bob = fl * 0.018 * total * Math.sin(((t - delay) / 3.4) * Math.PI * 2) * settle;
  const sway = fl * 1.1 * Math.sin(((t - delay) / 4.6) * Math.PI * 2 + 0.7) * settle;
  const pose: Pose = { y: y + bob + fl * 0.012 * total * settle, scale, spin: (deg * Math.PI) / 180, lean: ((slider(p, "tilt") + sway) * Math.PI) / 180 };
  const shadow = flag(p, "shadow") ? (entrance === "rise" ? pIn * pIn : entrance === "none" ? 1 : pIn) : 0;

  // —— light ——
  const side = choice(p, "lightSide") === "right" ? 1 : -1;
  const rimColor = brandHex(p, "rimColor", brand);
  const glowColor = brandHex(p, "glowColor", brand);

  // —— text timing: arrives while the spin settles ——
  const tText = delay + Math.max(inDur * 0.7 + 0.3, slider(p, "spinDur") * 0.5);
  const kq = prog(t, tText, 0.6, EASE.arrive);
  const nq = prog(t, tText + 0.12, 0.8, EASE.arrive);
  const sq = prog(t, tText + 0.3, 0.6, EASE.arrive);

  // on-screen package size now (for the floor pool and the click-to-edit handle)
  const nowH = prodH * scaleNow * scale;
  const nowW = (nowH * 2 * dims.R) / apparentH;
  const floorY = cy + nowH / 2;
  const message = label.error ?? glError;

  return (
    <AbsoluteFill style={{ overflow: "hidden", ...exitStyle(k, exit, u) }}>
      {showBg && (
        <>
          <Stage brand={brand} u={u} base={brandHex(p, "bgColor", brand)} glow={glowColor} glowStrength={slider(p, "glow")} glowY={(cy / H) * 100} grid={false} grain={0} />
          {/* lit floor under the package */}
          <div
            style={{
              position: "absolute",
              left: cx - nowW * 1.6,
              top: floorY - nowW * 0.32,
              width: nowW * 3.2,
              height: nowW * 0.64,
              borderRadius: "50%",
              background: `radial-gradient(closest-side, ${alpha(glowColor, 0.16 * slider(p, "glow") * 5)}, transparent)`,
              opacity,
            }}
          />
        </>
      )}

      {tex && !glError && (
        <AbsoluteFill style={{ opacity }}>
          <GLBoundary onError={(e) => fail(sceneMessage(e))}>
            <ThreeCanvas
              width={W}
              height={H}
              frameloop="never"
              dpr={1}
              style={{ pointerEvents: "none" }}
              camera={{ fov, near: 10, far: 10000, position: [0, 0, distEnd] }}
              gl={async (defaults) => {
                // SAFEGUARD 4: context creation failure (R3F would otherwise reject without a message)
                try {
                  return new THREE.WebGLRenderer({ ...defaults, antialias: true, alpha: true, preserveDrawingBuffer: true });
                } catch (e) {
                  fail(webglMessage(e));
                  return new Promise<THREE.WebGLRenderer>(() => undefined); // never settles: the canvas stays empty
                }
              }}
            >
              <PackScene
                tex={tex}
                dims={dims}
                finish={finish}
                lidColor={lidColor}
                pose={pose}
                cam={{ fov, dist, elev, W, H, cx, cy }}
                side={side}
                keyLight={slider(p, "keyLight")}
                rim={slider(p, "rimLight")}
                rimColor={rimColor}
                shadow={shadow}
                frame={frame}
                rendering={rendering}
                labelHold={label.hold}
                report={report}
              />
            </ThreeCanvas>
          </GLBoundary>
        </AbsoluteFill>
      )}

      {showBg && <Grain amount={brand.grain} />}

      {/* click-to-edit handle over the package (Workbench) */}
      {!message && <div {...field("label")} style={{ position: "absolute", left: cx - nowW / 2, top: cy - nowH / 2, width: nowW, height: nowH }} />}

      {showText && textH > 0 && (
        <div style={{ position: "absolute", left: ins.left, right: ins.right, top: textY, textAlign }}>
          {kicker && (
            <div
              {...field("kicker")}
              style={{
                font: `600 ${kickerSize}px/1.3 ${F.mono}`,
                letterSpacing: "0.26em",
                paddingLeft: textAlign === "center" ? "0.26em" : 0,
                textTransform: "uppercase",
                color: brandHex(p, "kickerColor", brand),
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                opacity: kq,
                transform: `translateY(${lerp(16 * u, 0, kq)}px)`,
              }}
            >
              {kicker}
            </div>
          )}
          {name && (
            <div style={{ overflow: "hidden", padding: `${10 * u}px 0 ${12 * u}px` }}>
              <div
                {...field("name")}
                style={{
                  font: `700 ${nameSize}px/1.05 ${F.display}`,
                  letterSpacing: "-0.03em",
                  textWrap: "balance",
                  ...clampLines(nameLines),
                  // the clamp clips to the box: 0.1em above and below keeps accents and descenders of the tight
                  // 1.05 leading visible without changing the layout
                  padding: "0.1em 0",
                  margin: "-0.1em 0",
                  color: brandHex(p, "textColor", brand),
                  transform: `translateY(${lerp(110, 0, nq)}%)`,
                }}
              >
                {name}
              </div>
            </div>
          )}
          {sub && (
            <div
              {...field("sub")}
              style={{
                font: `400 ${subSize}px/1.35 ${F.body}`,
                color: brand.muted,
                ...clampLines(subLines),
                opacity: sq,
                transform: `translateY(${lerp(16 * u, 0, sq)}px)`,
              }}
            >
              {sub}
            </div>
          )}
        </div>
      )}

      {/* preview-only guides (SAFEGUARD 3, 4, 5, 6): a render is cancelled instead */}
      {message && (
        <div
          {...(label.error ? field("label") : {})}
          style={{
            position: "absolute",
            left: Math.max(safe.left, cx - Math.max(nowW, 420 * u) / 2),
            width: Math.min(W - safe.left - safe.right, Math.max(nowW, 420 * u)),
            top: cy - (prodH * 0.8) / 2,
            height: prodH * 0.8,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
            padding: 28 * u,
            border: `${3 * u}px dashed rgba(255,255,255,0.28)`,
            borderRadius: 24 * u,
            color: label.error ? "rgba(255,255,255,0.7)" : "#ffb340",
            font: `600 ${30 * u}px/1.35 ${fontStack("Inter")}`,
          }}
        >
          {label.error ? `Add label artwork — ${LABEL_HINT}. ${label.error.replace(/^ALDS: /, "")}` : message.replace(/^ALDS: /, "")}
        </div>
      )}
      {blankAt !== null && !message && (
        <div style={{ position: "absolute", left: safe.left, right: safe.right, top: safe.top * 0.4, padding: 16 * u, borderRadius: 14 * u, background: "rgba(0,0,0,0.7)", color: "#ffb340", font: `600 ${24 * u}px/1.35 ${fontStack("Inter")}` }}>
          Warning: the 3D package was not drawn at frame {blankAt}. A render of this frame would stop. Check the camera and packaging settings.
        </div>
      )}
    </AbsoluteFill>
  );
};
