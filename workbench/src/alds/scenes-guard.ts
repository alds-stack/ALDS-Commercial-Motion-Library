// ALDS Phase 3B.1A: the last check before a render draws a project.
//
// The Main composition draws `project.tracks` and nothing else. A project that still holds scene references
// has its picture and sound in those references, so drawing it would produce its own tracks alone (for a
// project made only of scenes: an empty film of the right size) and look like a finished export. Every caller
// that renders resolves the references first (the Workbench export: scripts/scene-export.mjs; a render from a
// terminal: alds/scripts/render-project.mjs; the preview: alds/scenes.ts). This is for a caller that did not.
//
// No imports on purpose: it is part of the render bundle and must not pull the scene engine into it.
export const assertPlainProject = (project: { scenes?: unknown }): void => {
  if (Array.isArray(project?.scenes) && project.scenes.length > 0)
    throw new Error(
      "This project holds scene instances that have not been resolved into tracks and clips, so rendering it would leave them out. " +
        "Export it from the Workbench, or render it with: node alds/scripts/render-project.mjs <project file>.",
    );
};
