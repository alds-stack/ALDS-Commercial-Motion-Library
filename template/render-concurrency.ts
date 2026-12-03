// Render concurrency that fits the machine, shared by template/remotion.config.ts and
// workbench/remotion.config.ts (both bundle this file through Remotion's esbuild config loader).
//
// Remotion rejects a concurrency above the CPUs it may use ("Maximum for --concurrency is N"), so the
// former fixed setConcurrency(4) failed every render, still and export on 1–3 CPU machines (small
// laptops, 2-vCPU CI runners, containers limited with --cpuset-cpus).
//
// Default: one parallel frame per available CPU, capped at 4 (the former fixed value, so machines with
// 4 or more CPUs render exactly as before), never below 1.
// Overrides: REMOTION_CONCURRENCY=<n> in the environment (also reaches renders started by the
// Workbench Export button); `--concurrency <n>` on the Remotion CLI takes precedence over this config.
import { execSync } from "node:child_process";
import os from "node:os";

export const DEFAULT_CONCURRENCY_CAP = 4;
export const CONCURRENCY_ENV = "REMOTION_CONCURRENCY";

const nodeCpus = (): number =>
  typeof os.availableParallelism === "function" ? os.availableParallelism() : os.cpus().length;

/** `nproc` honours CPU affinity, cgroup limits and OMP_NUM_THREADS. Linux only in practice: Windows has
 *  no such command and stock macOS lacks it, so it is skipped or fails there and Node's count is used. */
const nprocCpus = (): number | null => {
  if (process.platform === "win32") return null;
  try {
    const n = parseInt(execSync("nproc", { stdio: ["ignore", "pipe", "ignore"], timeout: 3000 }).toString().trim(), 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
};

/** CPUs Remotion will accept: the smaller of Node's count and `nproc` when available. This is the same
 *  rule as Remotion's own getCpuCount(), which validates the configured concurrency. */
export const availableCpus = (nodeCount: number = nodeCpus(), nprocCount: number | null = nprocCpus()): number =>
  Math.max(1, Math.floor(nprocCount === null ? nodeCount : Math.min(nodeCount, nprocCount)));

export interface ConcurrencyChoice {
  concurrency: number;
  cpus: number;
  source: "default" | "env";
  warning?: string;
}

/** Pure selection rule (tested): override if it is a whole number ≥ 1 (clamped to the CPU count, since
 *  Remotion would reject more), else min(cap, cpus). */
export const chooseConcurrency = ({
  cpus,
  override,
  cap = DEFAULT_CONCURRENCY_CAP,
}: {
  cpus: number;
  override?: string;
  cap?: number;
}): ConcurrencyChoice => {
  const max = Math.max(1, Math.floor(cpus));
  const fallback = Math.max(1, Math.min(cap, max));
  const raw = override?.trim();
  if (!raw) return { concurrency: fallback, cpus: max, source: "default" };
  if (!/^\d+$/.test(raw) || Number(raw) < 1) {
    return { concurrency: fallback, cpus: max, source: "default", warning: `ignoring ${CONCURRENCY_ENV}="${override}" (expected a whole number ≥ 1); using ${fallback}` };
  }
  const n = Number(raw);
  if (n > max) {
    return { concurrency: max, cpus: max, source: "env", warning: `${CONCURRENCY_ENV}=${n} exceeds the ${max} available CPU(s); using ${max}` };
  }
  return { concurrency: n, cpus: max, source: "env" };
};

/** Concurrency for Config.setConcurrency(): reads the environment and this machine's CPUs. */
export const renderConcurrency = (env: Record<string, string | undefined> = process.env, cpus: number = availableCpus()): number => {
  const choice = chooseConcurrency({ cpus, override: env[CONCURRENCY_ENV] });
  if (choice.warning) console.warn(`[render-concurrency] ${choice.warning}`);
  return choice.concurrency;
};
