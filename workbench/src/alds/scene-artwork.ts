// ALDS Phase 3B.1B: replacing the artwork of a scene instance (the can's label, the product image).
//
// A picture is looked at before it becomes the project's: it has to be on this Workbench's server and the
// browser has to be able to show it. One that fails leaves the artwork as it was and says why.
//
// An upload takes time, and the person does not wait for it. So every request remembers the instance and the
// setting it was made for and is given a number:
//   · it is applied to that instance, whichever scene is selected when it finishes;
//   · it is dropped if a newer request for the same artwork was made in the meantime (the later choice holds);
//   · it is dropped if its instance is no longer in the project.
// The change is one undo step. Another instance and the scene's own default are never touched: the instance
// gets an override (alds/scenes/lib/scene-edit.mjs), or loses it when the picture is the scene's default.
import { judgeProjectInstance, sceneInstance, withParameters } from "@alds/scenes/lib/scene-edit.mjs";
import { useStore } from "../store";
import { sceneDefinition, type FetchFile } from "./scenes";

export interface ArtworkSteps {
  /** sends a file to the Workbench; resolves to its path under public/ (controls.tsx, uploadImage) */
  upload: (file: File) => Promise<string>;
  /** null when the picture at this path can be used, else the reason in words (checkPicture) */
  check: (path: string) => Promise<string | null>;
}
export type ArtworkResult = { applied: true; path: string } | { applied: false; /** true: nothing is wrong, a later choice or a removal overtook this one */ superseded: boolean; reason: string };

const latest = new Map<string, number>();
let requests = 0;

/**
 * @param instance the scene instance the artwork belongs to (not "the selected scene": it may have changed by the time this ends)
 * @param parameter the image setting of its scene
 * @param source a file to upload, or the path of a picture already in the Workbench
 */
export const replaceArtwork = async (instance: string, parameter: string, source: File | string, steps: ArtworkSteps): Promise<ArtworkResult> => {
  const key = `${instance}\u0000${parameter}`;
  const request = ++requests;
  latest.set(key, request);
  const overtaken = (): ArtworkResult | null => (latest.get(key) === request ? null : { applied: false, superseded: true, reason: "A newer choice replaced this one." });

  let path: string;
  if (typeof source === "string") path = source;
  else {
    try {
      path = await steps.upload(source);
    } catch (e) {
      return overtaken() ?? { applied: false, superseded: false, reason: `“${source.name}” could not be uploaded: ${e instanceof Error ? e.message : String(e)}. The artwork was not changed.` };
    }
  }
  // the scene engine's own rule for a picture (a path inside public/) before anything is fetched
  const store = useStore.getState;
  if (!sceneInstance(store().project, instance)) return { applied: false, superseded: true, reason: "The scene is no longer in the project." };
  const tried = judgeProjectInstance(withParameters(store().project, instance, { [parameter]: path }, sceneDefinition), instance, sceneDefinition);
  if (tried.kind === "invalid") return overtaken() ?? { applied: false, superseded: false, reason: tried.reasons[0] ?? "This picture cannot be used." };

  const problem = await steps.check(path);
  const late = overtaken();
  if (late) return late;
  if (problem) return { applied: false, superseded: false, reason: problem };
  // the project as it is now: it may have changed while the picture was on its way
  const project = store().project;
  if (!sceneInstance(project, instance)) return { applied: false, superseded: true, reason: "The scene is no longer in the project." };
  const next = withParameters(project, instance, { [parameter]: path }, sceneDefinition);
  if (next !== project && !store().commitScene(next)) return { applied: false, superseded: false, reason: "This picture cannot be used in the scene as it is set now." };
  return { applied: true, path };
};

const decodeInBrowser = (url: string): Promise<boolean> =>
  new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.naturalWidth > 0 || /\.svg(\?|$)/i.test(url)); // an SVG without a size of its own still draws
    img.onerror = () => resolve(false);
    img.src = url;
  });

/**
 * Can the picture at this path under public/ be used? null, or why not. It has to be served (a development
 * server answers an unknown path with the page itself: that counts as not there) and the browser has to be
 * able to read it as an image, which a file that only has a picture's name cannot pass.
 */
export const checkPicture = async (
  path: string,
  { fetchFile = (url) => fetch(url, { cache: "no-store" }), decode = decodeInBrowser }: { fetchFile?: FetchFile; decode?: (url: string) => Promise<boolean> } = {},
): Promise<string | null> => {
  const url = `/${path.split("/").map(encodeURIComponent).join("/")}`;
  const name = path.split("/").pop() ?? path;
  try {
    const answer = await fetchFile(url);
    if (!answer.ok || /^text\/html\b/i.test(answer.headers.get("content-type") ?? "")) return `“${name}” could not be found in this Workbench. The artwork was not changed.`;
  } catch {
    return `“${name}” could not be found in this Workbench. The artwork was not changed.`;
  }
  if (!(await decode(url))) return `“${name}” is not a picture this browser can show. The artwork was not changed.`;
  return null;
};
