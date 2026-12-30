// ALDS Phase 3B.1B: which keys act on a scene, and where they must not.
//
// Delete and Backspace remove the selected scene, but only when the keyboard is not in a field, a list or on a
// button: in a text field they delete a character, and a scene must never disappear because someone corrected
// a headline or pressed a key with a slider still focused. Removal is one Undo away, and it is still not
// something to trigger by accident.
//
// The targets are read by their tag and type alone (no DOM classes), so the same code is tested outside a browser.

interface KeyTarget {
  tagName?: string;
  type?: string;
  isContentEditable?: boolean;
}
const asTarget = (target: unknown): KeyTarget | null => (typeof target === "object" && target !== null ? (target as KeyTarget) : null);

/** Something that takes the keyboard for itself: a field, a list, a button, editable text. */
export const isControl = (target: unknown): boolean => {
  const el = asTarget(target);
  return !!el && (["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(String(el.tagName).toUpperCase()) || el.isContentEditable === true);
};

const NOT_TEXT = new Set(["range", "color", "checkbox", "radio", "button", "submit", "reset", "file", "image"]);
/** A place where text is typed: there Undo belongs to the text. A slider or a color field holds no text of its own. */
export const holdsText = (target: unknown): boolean => {
  const el = asTarget(target);
  if (!el) return false;
  const tag = String(el.tagName).toUpperCase();
  if (tag === "TEXTAREA" || el.isContentEditable === true) return true;
  return tag === "INPUT" && !NOT_TEXT.has(String(el.type ?? "").toLowerCase());
};

/** What a key press means for the selected scene: remove it, or nothing. */
export const sceneKeyAction = (e: { key: string; target: unknown }, state: { selectedSceneId: string | null }): "remove-scene" | null => {
  if (e.key !== "Delete" && e.key !== "Backspace") return null;
  if (state.selectedSceneId === null || isControl(e.target)) return null;
  return "remove-scene";
};

/**
 * Phase 3B.1C: what Ctrl+D / Command+D means. The selected scene is duplicated; a selected clip is duplicated
 * as it always was; with neither, nothing happens ("nothing": the key is still kept from the browser, whose
 * own Ctrl+D adds a bookmark). null: not this key, or the keyboard is in a field where words are typed.
 */
export const duplicateKeyAction = (
  e: { key: string; metaKey?: boolean; ctrlKey?: boolean; target: unknown },
  state: { selectedSceneId: string | null; selectedClipId: string | null },
): "duplicate-scene" | "duplicate-clip" | "nothing" | null => {
  if (String(e.key).toLowerCase() !== "d" || !(e.metaKey || e.ctrlKey)) return null;
  // Where words are typed the key stays with the field. A number field is not such a place: the key edits
  // nothing in it, and the keyboard is still there after a value was typed and kept with Enter.
  if (holdsText(e.target) && String(asTarget(e.target)?.type ?? "").toLowerCase() !== "number") return null;
  if (state.selectedSceneId !== null) return "duplicate-scene";
  return state.selectedClipId !== null ? "duplicate-clip" : "nothing";
};
