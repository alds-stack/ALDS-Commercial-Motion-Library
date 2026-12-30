import { create } from "zustand";
import type { ClipData, ProjectData, TrackData } from "./types";
import { uid } from "./types";
import { CARDS } from "./cards/registry";
import { clipDefaultsFor } from "./cards/types";
import { demoProject } from "./demoProject";
import { MANIFEST } from "./cards/projectCards";
import { manifestKey } from "./cards/manifest";
import { buildProjectFromManifest } from "./projectImport";
import { upgradeLegacyTheme } from './theme';
// ALDS: `?alds=<commercial id>` opens a demo commercial; with a saved project it asks first (resolveAldsLink)
import { ALDS_COMMERCIALS, ALDS_PROJECTS } from "@alds/src/index";
// ALDS: a saved project the preview cannot draw must not load (see alds/project-file.ts)
import { readProjectFile, type IdRepair, type ProjectProblem, type ProjectReading } from "./alds/project-file";
// ALDS Phase 3B.1A: reusable scenes. `project` below is always the source project (the references); what they
// resolve to is worked out for the preview in alds/scenes.ts and is never put into this store or saved.
import { sceneOfClip, sceneView } from "./alds/scenes";
// ALDS Phase 3B.1B: a scene instance is changed by making a new source project (alds/scenes/lib/scene-edit.mjs)
import { withoutInstance } from "@alds/scenes/lib/scene-edit.mjs";
import { t } from "./i18n";

export { projectDuration } from "./types";

const STORAGE_KEY = "shotcraft-workbench-project-v1";

// ALDS: clips and tracks of the saved project that shared an id and got a new one at start. App shows them once.
let startupRepairs: IdRepair[] = [];
export const takeStartupRepairs = (): IdRepair[] => {
  const repairs = startupRepairs;
  startupRepairs = [];
  return repairs;
};

// ALDS Phase 3B.1A: a saved project that could not be opened at start. Its exact text is kept under a second key
// and handed to App, which says why and offers it as a download. The cases: text that is not a project, a project
// the preview cannot draw, and a project whose scenes cannot be used with this library (a scene that is gone, a
// scene of another version, a setting outside its range). The project that opens in its place (the demo) must
// never be saved over the only copy: if the second copy could not be written, saving is held until the person
// has the text (resumeSaving).
export interface StartupFailure {
  problem: ProjectProblem;
  /** what is wrong, in words (for scenes: one line per problem, naming the scene or the instance) */
  detail: string;
  /** the saved text, exactly as it was */
  raw: string;
  /** whether it is also under `<key>-unreadable` in this browser */
  copyKept: boolean;
}
let startupFailure: StartupFailure | null = null;
export const takeStartupFailure = (): StartupFailure | null => {
  const failure = startupFailure;
  startupFailure = null;
  return failure;
};
let saveHeld = false;
/** True while nothing is saved automatically, because that would overwrite the only copy of a project that did not open. */
export const savingHeld = (): boolean => saveHeld;
/** Called once the person has the text of the project that did not open: the current project is saved from now on. */
export const resumeSaving = (): void => {
  saveHeld = false;
};

const loadSaved = (): ProjectData | null => {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return null; // no storage at all (private mode): nothing was saved, nothing can be lost
  }
  if (!raw) return null;
  // ALDS: the same check as Import. A project without a frame size or with a clip the timeline cannot
  // place would blank the editor on every start; its text is kept under a second key, not thrown away.
  let read: ProjectReading;
  try {
    // the project's own clips may use cards of another library, as before; a card a scene uses must be here
    read = readProjectFile(JSON.parse(raw), (id) => id in CARDS);
  } catch {
    read = { ok: false, problem: "not-a-project", detail: "" }; // 损坏的存档
  }
  if (read.ok) {
    if (read.repairedIds.length) {
      // The corrected project is saved at once (below), so the text as it was saved is kept first. A full
      // store must not stop the project from opening: the correction itself drops nothing.
      try {
        localStorage.setItem(`${STORAGE_KEY}-before-id-repair`, raw);
      } catch {
        /* storage full */
      }
      startupRepairs = read.repairedIds;
    }
    return read.project;
  }
  let copyKept = true;
  try {
    localStorage.setItem(`${STORAGE_KEY}-unreadable`, raw);
  } catch {
    copyKept = false;
    saveHeld = true;
  }
  startupFailure = { problem: read.problem, detail: read.detail, raw, copyKept };
  return null;
};

/** 初始工程：
 *  - URL 带 `?import=project`（scripts/open.mjs 交付后打开时加）且已链接成片：
 *    存档不是这一版成片（清单内容哈希不同，见 manifestKey）就按清单重新导入，
 *    旧存档压进撤销栈（⌘Z 可找回改动）；是这一版的保留用户改动
 *  - 否则读存档；没有存档时用演示工程 */
/** ALDS R2: work a demo link must not replace without asking: clips, the project's brand settings, or scenes
 *  (Phase 3B.1A: a project made only of scene references has no clip of its own and is still a whole commercial). */
export const hasWork = (p: ProjectData | null) =>
  !!p && (p.tracks.some((t) => t.clips.length > 0) || (!!p.brand && Object.keys(p.brand).length > 0) || (Array.isArray(p.scenes) && p.scenes.length > 0));
let pendingAldsLink: string | null = null;

const loadInitial = (): { project: ProjectData; past: ProjectData[]; imported: boolean } => {
  const raw = loadSaved();
  const saved = raw ? upgradeLegacyTheme(raw, MANIFEST, CARDS) : null;
  const params = new URLSearchParams(window.location.search);
  const alds = ALDS_COMMERCIALS.find((c) => c.id === params.get("alds"));
  // R2: a demo link opens directly only when there is no saved work; otherwise the saved project
  // loads and App asks once (resolveAldsLink). Nothing is saved before that answer.
  if (alds && !hasWork(saved)) {
    window.history.replaceState(null, "", window.location.pathname);
    return { project: alds.build() as ProjectData, past: saved ? [saved] : [], imported: true };
  }
  if (alds) pendingAldsLink = alds.id;
  if (params.get("import") === "project" && MANIFEST) {
    window.history.replaceState(null, "", window.location.pathname);
    if (saved?.source !== manifestKey(MANIFEST))
      return { project: buildProjectFromManifest(MANIFEST), past: saved ? [saved] : [], imported: true };
  }
  return { project: saved ?? demoProject(), past: [], imported: false };
};
const initial = loadInitial();

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

export const findClip = (
  project: ProjectData,
  clipId: string,
): { track: TrackData; clip: ClipData } | null => {
  for (const track of project.tracks) {
    const clip = track.clips.find((c) => c.id === clipId);
    if (clip) return { track, clip };
  }
  return null;
};

/** 素材库点击预览：卡片走 Player 实时预览，文件走原生 video/img/audio */
export type PreviewItem =
  | { kind: "card"; cardId: string }
  | { kind: "video" | "image" | "audio"; file: string; label: string }
  // ALDS Phase 3B.1C: a scene of the library, watched on its own before it is added (alds/ScenePreview.tsx)
  | { kind: "scene"; sceneId: string }
  | null;

interface WorkbenchState {
  /** ALDS: the source project. With scenes it holds references; their clips are never in it (alds/scenes.ts). */
  project: ProjectData;
  selectedClipId: string | null;
  /** ALDS: the scene instance picked on the timeline or the canvas. Never set together with selectedClipId. */
  selectedSceneId: string | null;
  playhead: number;
  playing: boolean;
  pxPerFrame: number;
  previewItem: PreviewItem;
  past: ProjectData[];
  future: ProjectData[];
  /**
   * ALDS Phase 3B.1B: a change to a scene instance that is being tried and is not the project yet: a slider in
   * mid-drag, a block being moved, a text half typed. The preview, the timeline and the inspector show it in
   * place of `project` (shownProject). It is never saved and never in the undo history; any other change to the
   * project drops it.
   */
  sceneDraft: ProjectData | null;
  /** ALDS: show `next`, a project made from `project` by a scene edit. Refused (what was shown stays) if it would leave nothing to draw. */
  previewScene: (next: ProjectData) => boolean;
  /** ALDS: make `next` (default: what is being tried) the project, as one undo step. No step when nothing changed; refused like previewScene. */
  commitScene: (next?: ProjectData) => boolean;
  /** ALDS: stop trying; the project is shown as it is */
  cancelScenePreview: () => void;
  /** ALDS: take one scene instance out of the project, as one undo step. The scene itself and its files are not touched. */
  removeScene: (id: string) => void;

  /** 一次编辑手势开始前调用：压入撤销快照 */
  commit: () => void;
  undo: () => void;
  redo: () => void;

  setProject: (p: ProjectData) => void;
  /** Live palette edit; the caller commits once at the start of a gesture. */
  setThemeColors: (colors: ProjectData["themeColors"]) => void;
  select: (id: string | null) => void;
  /** ALDS: pick a scene instance (shown read-only in the inspector); an id the project has no instance for clears it */
  selectScene: (id: string | null) => void;
  /** ALDS: live brand edit (caller commits once per gesture); undefined = ALDS default profile */
  setBrand: (brand: ProjectData["brand"], profile?: string) => void;
  /** ALDS: change the frame (e.g. 1080×1920); undoable */
  setFormat: (width: number, height: number) => void;
  /** ALDS: field picked on the canvas; the inspector scrolls to and highlights it */
  focusField: { clipId: string; key: string; at: number } | null;
  setFocusField: (f: { clipId: string; key: string } | null) => void;
  setPlayhead: (f: number) => void;
  setPlaying: (b: boolean) => void;
  setZoom: (pxPerFrame: number) => void;
  setPreview: (p: PreviewItem) => void;

  addTrack: () => void;
  removeTrack: (trackId: string) => void;
  toggleTrackHidden: (trackId: string) => void;
  /** 拖拽排序：把轨道移到插入位 toIndex（按原数组下标：0 = 最上层，tracks.length = 最下层） */
  moveTrack: (trackId: string, toIndex: number) => void;

  addClip: (
    cardId: string,
    trackId?: string,
    at?: number,
    extra?: { props?: Record<string, unknown>; label?: string; duration?: number },
  ) => void;
  updateClip: (clipId: string, patch: Partial<ClipData>) => void;
  updateClipProps: (clipId: string, propPatch: Record<string, unknown>) => void;
  removeClip: (clipId: string) => void;
  splitClip: (clipId: string, atFrame: number) => void;
  duplicateClip: (clipId: string) => void;
  moveClipToTrack: (clipId: string, trackId: string) => void;
}

/** ALDS Phase 3B.1B: what is on screen: the scene edit being tried, else the project. */
export const shownProject = (s: Pick<WorkbenchState, "project" | "sceneDraft">): ProjectData => s.sceneDraft ?? s.project;

/**
 * ALDS Phase 3B.1B: a scene edit may not turn a project the preview draws into one it cannot (a moment outside
 * the scene, a timing the shipped sound cannot follow). A project that already cannot be drawn may be edited:
 * that is how it is put right.
 */
const sceneEditAllowed = (next: ProjectData, current: ProjectData): boolean => sceneView(next).ok || !sceneView(current).ok;
const stillThere = (project: ProjectData, sceneId: string | null): string | null => (sceneId !== null && project.scenes?.some((i) => i.id === sceneId) ? sceneId : null);

const mutateProject = (
  project: ProjectData,
  fn: (draft: ProjectData) => void,
): ProjectData => {
  const draft = clone(project);
  fn(draft);
  return draft;
};

export const useStore = create<WorkbenchState>((set, get) => ({
  project: initial.project,
  selectedClipId: null,
  selectedSceneId: null,
  playhead: 0,
  playing: false,
  pxPerFrame: 2,
  previewItem: null,
  past: initial.past,
  future: [],
  sceneDraft: null,

  previewScene: (next) => {
    const { project, sceneDraft } = get();
    if (next === project) {
      if (sceneDraft) set({ sceneDraft: null });
      return true;
    }
    if (!sceneEditAllowed(next, project)) return false;
    set({ sceneDraft: next });
    return true;
  },
  commitScene: (given) => {
    const { project, sceneDraft } = get();
    const next = given ?? sceneDraft;
    const changed = !!next && next !== project && JSON.stringify(next) !== JSON.stringify(project);
    if (!next || !changed || !sceneEditAllowed(next, project)) {
      if (sceneDraft) set({ sceneDraft: null });
      return false;
    }
    // the old project itself is the undo step: scene edits never change a project in place
    set((s) => ({ project: next, past: [...s.past.slice(-49), s.project], future: [], sceneDraft: null, selectedSceneId: stillThere(next, s.selectedSceneId) }));
    return true;
  },
  cancelScenePreview: () => {
    if (get().sceneDraft) set({ sceneDraft: null });
  },
  removeScene: (id) => {
    const next = withoutInstance(get().project, id);
    if (next === get().project) return;
    set((s) => ({ project: next, past: [...s.past.slice(-49), s.project], future: [], sceneDraft: null, selectedSceneId: s.selectedSceneId === id ? null : s.selectedSceneId }));
  },

  commit: () =>
    set((s) => ({ past: [...s.past.slice(-49), clone(s.project)], future: [] })),

  undo: () =>
    set((s) => {
      if (!s.past.length) return s;
      const prev = s.past[s.past.length - 1];
      return {
        project: prev,
        past: s.past.slice(0, -1),
        future: [clone(s.project), ...s.future.slice(0, 49)],
        selectedClipId: null,
        // ALDS Phase 3B.1B: the scene whose setting went back stays in the inspector, if it is still in the project
        selectedSceneId: stillThere(prev, s.selectedSceneId),
        sceneDraft: null,
      };
    }),

  redo: () =>
    set((s) => {
      if (!s.future.length) return s;
      const next = s.future[0];
      return {
        project: next,
        past: [...s.past.slice(-49), clone(s.project)],
        future: s.future.slice(1),
        selectedClipId: null,
        selectedSceneId: stillThere(next, s.selectedSceneId), // ALDS: as undo
        sceneDraft: null,
      };
    }),

  setProject: (p) => {
    get().commit();
    set({ project: upgradeLegacyTheme(p, MANIFEST, CARDS), selectedClipId: null, selectedSceneId: null });
  },
  setThemeColors: (themeColors) =>
    set((s) => ({ project: { ...s.project, themeColors }, previewItem: null })),
  // ALDS: only a clip of the project itself can be the selected clip. A click on the canvas sends the id of the
  // layer under the pointer, which may be a clip a scene resolves to: that picks the scene, which is locked, so
  // Delete, Split, Duplicate and the inspector's controls have no clip to act on.
  select: (id) => {
    const project = get().project;
    if (id === null || !project.scenes?.length || findClip(project, id)) set({ selectedClipId: id, selectedSceneId: null });
    else set({ selectedClipId: null, selectedSceneId: sceneOfClip(project, id) });
  },
  selectScene: (id) => set((s) => ({ selectedClipId: null, selectedSceneId: id !== null && s.project.scenes?.some((i) => i.id === id) ? id : null })),
  setBrand: (brand, profile) =>
    set((s) => ({
      project: { ...s.project, brand: brand && Object.keys(brand).length ? brand : undefined, brandProfile: profile },
    })),
  setFormat: (width, height) => {
    const p = get().project;
    if (p.width === width && p.height === height) return;
    // ALDS: a scene is used at the frame it was made for; another frame would leave the project unable to resolve
    if (p.scenes?.length) return;
    get().commit();
    set((s) => ({ project: { ...s.project, width, height } }));
  },
  focusField: null,
  setFocusField: (f) => set({ focusField: f ? { ...f, at: Date.now() } : null }),
  setPlayhead: (f) => set({ playhead: Math.max(0, Math.round(f)) }),
  setPlaying: (b) => set({ playing: b }),
  setZoom: (pxPerFrame) =>
    set({ pxPerFrame: Math.min(10, Math.max(0.3, pxPerFrame)) }),
  setPreview: (p) => set({ previewItem: p }),

  addTrack: () => {
    get().commit();
    set((s) => ({
      project: mutateProject(s.project, (d) => {
        d.tracks.unshift({ id: uid("track"), name: t("track.new", { n: d.tracks.length + 1 }), clips: [] });
      }),
    }));
  },

  removeTrack: (trackId) => {
    // ALDS: an id that is not a track of this project (a track a scene resolves to) changes nothing: no undo step
    if (!get().project.tracks.some((t) => t.id === trackId)) return;
    get().commit();
    set((s) => ({
      project: mutateProject(s.project, (d) => {
        d.tracks = d.tracks.filter((t) => t.id !== trackId);
      }),
      selectedClipId: null,
    }));
  },

  toggleTrackHidden: (trackId) => {
    if (!get().project.tracks.some((t) => t.id === trackId)) return; // ALDS: as removeTrack
    get().commit();
    set((s) => ({
      project: mutateProject(s.project, (d) => {
        const t = d.tracks.find((t) => t.id === trackId);
        if (t) t.hidden = !t.hidden;
      }),
    }));
  },

  moveTrack: (trackId, toIndex) => {
    const tracks = get().project.tracks;
    const from = tracks.findIndex((t) => t.id === trackId);
    const to = Math.max(0, Math.min(tracks.length, Math.round(toIndex)));
    // 插到自己前面或紧跟自己后面 = 原位，不记撤销
    if (from < 0 || to === from || to === from + 1) return;
    get().commit();
    set((s) => ({
      project: mutateProject(s.project, (d) => {
        const [t] = d.tracks.splice(from, 1);
        d.tracks.splice(to > from ? to - 1 : to, 0, t);
      }),
    }));
  },

  addClip: (cardId, trackId, at, extra) => {
    const card = CARDS[cardId];
    if (!card) return;
    get().commit();
    const newId = uid("clip");
    set((s) => ({
      project: mutateProject(s.project, (d) => {
        const track =
          d.tracks.find((t) => t.id === trackId) ?? d.tracks[d.tracks.length - 1];
        if (!track) return;
        // 卡片按自己的 sourceFps 编排（卡片库 30、成片单元 = 清单 fps）；工程 fps 不同时换算时长 +
        // 反向变速，播放速度不变；媒体卡（realtime）只换算时长、不变速。
        // 拖拽负载里的 duration（素材库给视频 / 音频的默认长度）与 durationInFrames 同口径，一并换算
        const { duration, speed } = clipDefaultsFor(card, d.fps, extra?.duration);
        track.clips.push({
          id: newId,
          cardId,
          start: Math.max(0, Math.round(at ?? s.playhead)),
          duration,
          inOffset: 0,
          speed,
          opacity: 1,
          scale: 1,
          x: 0,
          y: 0,
          props: extra?.props ?? {},
          label: extra?.label,
        });
      }),
      selectedClipId: newId,
      selectedSceneId: null,
    }));
  },

  updateClip: (clipId, patch) =>
    set((s) => ({
      project: mutateProject(s.project, (d) => {
        const hit = findClip(d, clipId);
        if (hit) Object.assign(hit.clip, patch);
      }),
    })),

  updateClipProps: (clipId, propPatch) =>
    set((s) => ({
      project: mutateProject(s.project, (d) => {
        const hit = findClip(d, clipId);
        if (hit) hit.clip.props = { ...hit.clip.props, ...propPatch };
      }),
    })),

  removeClip: (clipId) => {
    if (!findClip(get().project, clipId)) return; // ALDS: not a clip of this project (e.g. one a scene resolves to): no undo step
    get().commit();
    set((s) => ({
      project: mutateProject(s.project, (d) => {
        for (const t of d.tracks) t.clips = t.clips.filter((c) => c.id !== clipId);
      }),
      selectedClipId:
        s.selectedClipId === clipId ? null : s.selectedClipId,
    }));
  },

  splitClip: (clipId, atFrame) => {
    const hit = findClip(get().project, clipId);
    if (!hit) return;
    const { clip } = hit;
    const local = Math.round(atFrame - clip.start);
    if (local <= 0 || local >= clip.duration) return;
    get().commit();
    const rightId = uid("clip");
    set((s) => ({
      project: mutateProject(s.project, (d) => {
        const h = findClip(d, clipId);
        if (!h) return;
        const left = h.clip;
        const right: ClipData = {
          ...clone(left),
          id: rightId,
          start: left.start + local,
          duration: left.duration - local,
          inOffset: left.inOffset + local * left.speed,
        };
        left.duration = local;
        h.track.clips.push(right);
      }),
      selectedClipId: rightId,
      selectedSceneId: null,
    }));
  },

  duplicateClip: (clipId) => {
    const hit = findClip(get().project, clipId);
    if (!hit) return;
    get().commit();
    const newId = uid("clip");
    set((s) => ({
      project: mutateProject(s.project, (d) => {
        const h = findClip(d, clipId);
        if (!h) return;
        const copy: ClipData = {
          ...clone(h.clip),
          id: newId,
          start: h.clip.start + h.clip.duration,
        };
        h.track.clips.push(copy);
      }),
      selectedClipId: newId,
      selectedSceneId: null,
    }));
  },

  moveClipToTrack: (clipId, trackId) =>
    set((s) => ({
      project: mutateProject(s.project, (d) => {
        const hit = findClip(d, clipId);
        const target = d.tracks.find((t) => t.id === trackId);
        if (!hit || !target || hit.track.id === trackId) return;
        hit.track.clips = hit.track.clips.filter((c) => c.id !== clipId);
        target.clips.push(hit.clip);
      }),
    })),
}));

/** ALDS: open a demo commercial. With clips or brand settings in the current project it asks first (recommending
 *  Export JSON); the previous project stays one Undo away. Shared by the ALDS panel and `?alds=`. */
export const openAldsCommercial = (id: string, ask: (message: string) => boolean = (m) => window.confirm(m)): boolean => {
  const c = ALDS_COMMERCIALS.find((x) => x.id === id);
  if (!c) return false;
  const { project, setProject } = useStore.getState();
  if (hasWork(project) && !ask(t("alds.commercials.confirm", { name: c.name }))) return false;
  setProject(c.build() as ProjectData);
  return true;
};

/** ALDS: open a project file that ships with the library (alds/projects/), with the same question first. */
export const openAldsProject = (id: string, ask: (message: string) => boolean = (m) => window.confirm(m)): boolean => {
  const p = ALDS_PROJECTS.find((x) => x.id === id);
  if (!p) return false;
  const { project, setProject } = useStore.getState();
  if (hasWork(project) && !ask(t("alds.commercials.confirm", { name: p.name }))) return false;
  setProject(JSON.parse(JSON.stringify(p.project)) as ProjectData);
  return true;
};

/** ALDS R2: answer a pending `?alds=<id>` link once, after the saved project has loaded. Cancel keeps
 *  the project; either way the parameter is removed from the address. */
export const resolveAldsLink = (): boolean => {
  const id = pendingAldsLink;
  if (!id) return false;
  pendingAldsLink = null;
  window.history.replaceState(null, "", window.location.pathname);
  return openAldsCommercial(id);
};

// ALDS Phase 3B.1B: a scene edit being tried was made from the project as it was. Once the project changes in
// any other way (an ordinary edit, a theme, an import) it is dropped, so it can never be committed over that change.
useStore.subscribe((s, prev) => {
  if (s.project !== prev.project && s.sceneDraft) useStore.setState({ sceneDraft: null });
});

// —— 自动保存：每次改动 800ms 防抖落 localStorage；关页/切后台时立即落盘 ——
// ALDS: only `project` is saved. A scene edit being tried (sceneDraft) is not the project and is never written.
let saveTimer: ReturnType<typeof setTimeout> | undefined;
const flushSave = () => {
  clearTimeout(saveTimer);
  if (saveHeld) return; // ALDS: the saved text is the only copy of a project that did not open (see loadSaved)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(useStore.getState().project));
  } catch {
    /* 存储满/隐私模式：忽略 */
  }
};
useStore.subscribe((s, prev) => {
  if (s.project === prev.project) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, 800);
});
window.addEventListener("beforeunload", flushSave);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") flushSave();
});
// 按清单重新导入的工程立即落盘：否则不改任何东西就刷新会退回旧存档
// ALDS: so is a saved project whose shared ids were corrected at start, or every reload would correct it again
if (initial.imported || startupRepairs.length) flushSave();

export const resetProject = () => {
  useStore.getState().setProject(demoProject());
};

/** 按已链接成片工程的清单重新导入（一步撤销） */
export const importProject = () => {
  if (!MANIFEST) return;
  useStore.getState().setProject(buildProjectFromManifest(MANIFEST));
};
