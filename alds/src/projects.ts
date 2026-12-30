import type { CommercialProject } from "./commercials/index";
import zeroCanSpin from "../projects/alds-zero-can-spin.json";

/**
 * Saved Workbench projects that ship with the library, next to the demo commercials. A demo commercial is
 * built in code and carries no sound; a project here is a file in `alds/projects/` (the same JSON that
 * Export JSON writes) and may place sound effects on the timeline. The ALDS tab opens the file's own data,
 * and `node alds/scripts/render-project.mjs <file>` renders that file from a terminal.
 */
export interface AldsProjectFile {
  id: string;
  name: string;
  summary: string;
  /** Path from the repository root, as passed to alds/scripts/render-project.mjs. */
  file: string;
  project: CommercialProject;
}

export const ALDS_PROJECTS: AldsProjectFile[] = [
  {
    id: "alds-zero-can-spin",
    name: "ALDS zero can spin",
    summary:
      "3D can spin over the Water Drip background: push-in, hit flash with splash droplets, pull-back and rim glints, with seven sound effects placed on the picture.",
    file: "alds/projects/alds-zero-can-spin.json",
    project: zeroCanSpin as CommercialProject,
  },
];
