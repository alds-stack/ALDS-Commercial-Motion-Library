import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync, createReadStream, statSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
// ALDS: each export renders from its own copy of public/ (shared with alds/scripts render tools)
import { prepareRenderPublic } from "./scripts/render-public.mjs";
// ALDS: WebGL render policy (one browser tab, no render jobs overlapping a WebGL render), shared with the alds/scripts render tools
import { acquireRenderSlot, explainWebglFailure, projectUsesWebgl, webglConcurrency } from "./scripts/render-slots.mjs";
// ALDS: export formats and their CLI arguments (shared with alds/scripts/render-project.mjs); a request without `format` is H.264 MP4
import { exportPlan } from "./scripts/export-plan.mjs";
// ALDS: an H.264 MP4's AAC sound is played late by the encoder's start-up samples; the finished file's header is corrected
import { correctExportAudioStart } from "./scripts/audio-sync.mjs";
// ALDS: a media clip whose file is not in public/ is reported by name before anything renders
import { describeMissingMedia, missingMediaFiles } from "./scripts/project-check.mjs";
// ALDS Phase 3B.1A: a project that holds scene instances is resolved by this server, from the scene files on disk
import { prepareSceneExport } from "./scripts/scene-export.mjs";
// ALDS Phase 3A.1: an export works in a folder of its own and its output name appears only when it is complete
import { claimOutput } from "./scripts/render-output.mjs";

// @proj = 外部成片工程源码（本机经 workbench/proj 符号链接接入，不进库；scripts/open.mjs 负责链接）。
// 未链接时自动落到 proj-stub 降级实现：工程可构建可运行，素材 tab 显示接入提示。
// @demos = 仓库 demos/（相对符号链接 demosrc，进库）——158 张镜头卡的 demo 源码直接当动效库。
// preserveSymlinks 让两者按虚拟路径解析，其 'react'/'remotion' 裸导入
// 落到本工程 node_modules（避免双实例）；src/proj.d.ts 让 tsc 不检查外部源码。
const root = fileURLToPath(new URL(".", import.meta.url));
// 工程链接了但没写 src/workbench.ts 清单时也回退到 stub（工作台只 import @proj/workbench 这一个模块）
const proj = existsSync(path.join(root, "proj", "workbench.ts")) ? "proj" : "proj-stub";

/** 导出成片：dev server 内起 Remotion CLI 渲染，
 *  前端 POST /api/export 提交工程 JSON，轮询 GET /api/export/:id 取进度。 */
type ExportJob = {
  status: "running" | "done" | "error";
  progress: number; // 0..1
  output: string; // 相对 workbench 的输出路径
  lastLine: string;
  logTail: string[];
  /** ALDS: export format and, for alpha formats, the post-render alpha inspection result */
  format?: string;
  alpha?: string;
  /** ALDS: what the audio-start correction did to a finished MP4 (absent when there was nothing to correct) */
  audio?: string;
  /** ALDS Phase 3B.1A: what there is to say about the sound of the project's scenes (absent when nothing) */
  scenes?: string;
  /**
   * ALDS Phase 3B.1C: the most recent error message of the whole log, and its lines that tell of a WebGL
   * failure. logTail holds 40 lines; the stack React prints after a message is longer than that.
   */
  errorLine?: string;
  glLines?: string[];
};

// ALDS Phase 3B.1C: a line of the render log that is an error message. Not a line of Remotion's code frame
// ("103 │ … new Error(…)"), and not a stack frame, whatever its function is called ("at defaultOnUncaughtError").
const isErrorMessage = (line: string) => line.includes("Error") && !/^>?\s*\d+\s*[│|]/.test(line) && !/^at\s/.test(line);

/** ALDS: inspect the alpha channel of a finished transparent export with ffmpeg (if installed). */
const inspectAlpha = (abs: string, isDir: boolean): string => {
  try {
    let target = abs;
    if (isDir) {
      const pngs = readdirSync(abs).filter((f) => f.endsWith(".png")).sort();
      if (!pngs.length) return "no PNG frames found";
      target = path.join(abs, pngs[Math.floor(pngs.length / 2)]);
    }
    // R6: both probes have timeouts, so a large or damaged file cannot freeze the dev server
    const probe = spawnSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=pix_fmt:format=duration", "-of", "default=nw=1", target], { encoding: "utf8", timeout: 30_000 });
    if (probe.status !== 0) return probe.error ? `ffprobe not available: alpha not inspected` : "ffprobe failed: alpha not inspected";
    const pix = /pix_fmt=(\S+)/.exec(probe.stdout)?.[1] ?? "?";
    // sample the middle of a video file (PNG: the middle frame chosen above); convert to RGBA first so
    // alphaextract sees 8-bit alpha whatever the source depth (ProRes 4444 decodes as 12-bit)
    const mid = isDir ? 0 : Number(/duration=([\d.]+)/.exec(probe.stdout)?.[1] ?? 0) / 2;
    const stats = spawnSync("ffmpeg", ["-v", "error", ...(mid > 0 ? ["-ss", mid.toFixed(2)] : []), "-i", target, "-frames:v", "1", "-vf", "format=rgba,alphaextract,signalstats,metadata=print:file=-", "-f", "null", "-"], { encoding: "utf8", timeout: 60_000 });
    // R6: a failed, missing or timed-out ffmpeg says nothing about the file's alpha channel
    if (stats.status !== 0) return `${pix}: alpha not inspected (ffmpeg ${stats.error ? "could not run" : "failed"})`;
    const min = /YMIN=(\d+)/.exec(stats.stdout)?.[1];
    const max = /YMAX=(\d+)/.exec(stats.stdout)?.[1];
    if (min === undefined) return `${pix}: no alpha channel`;
    return Number(min) < Number(max) ? `${pix}: alpha ${min}–${max} (transparent pixels present)` : `${pix}: alpha constant ${min} (no transparency in sampled frame)`;
  } catch (e) {
    return `alpha not inspected: ${e instanceof Error ? e.message : String(e)}`;
  }
};

const renderExportPlugin = (): Plugin => {
  const jobs = new Map<string, ExportJob>();
  const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;]*[A-Za-z]/g, "");

  return {
    name: "wb-render-export",
    configureServer(server) {
      // 每个任务结束（成功/失败/同步失败）都即时删除 props 文件；启动时清掉历史残留
      // ALDS Phase 3A.1: an export's settings file now lives in the export's own working folder, so this sweep
      // only removes what a version before that left; nothing writes exports/.props-*.json any more.
      const exportsDir = path.join(root, "exports");
      if (existsSync(exportsDir)) {
        for (const f of readdirSync(exportsDir)) {
          if (/^\.props-[a-z0-9]+\.json$/.test(f)) rmSync(path.join(exportsDir, f), { force: true });
        }
      }
      server.middlewares.use("/api/export", (req, res) => {
        const send = (code: number, body: unknown) => {
          res.statusCode = code;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify(body));
        };
        const sub = (req.url ?? "/").split("?")[0];

        // POST /api/export —— 提交渲染
        if (req.method === "POST" && (sub === "/" || sub === "")) {
          if ([...jobs.values()].some((j) => j.status === "running")) {
            send(409, { error: "已有渲染在进行中" });
            return;
          }
          let raw = "";
          req.on("data", (c) => (raw += c));
          req.on("end", () => {
            let project: { name?: string };
            let body: { format?: unknown; frame?: unknown; scale?: unknown } = {};
            try {
              body = JSON.parse(raw);
              project = (body as { project?: { name?: string } }).project!;
              if (!project) throw new Error("no project");
            } catch {
              send(400, { error: "缺少工程 JSON" });
              return;
            }
            // ALDS Phase 3B.1A: the editor sends the source project. Its scene references are resolved here, from the
            // scene files and with the checks of alds/scripts/render-project.mjs (scripts/scene-export.mjs); clips a
            // browser may have worked out are not used. From here on `project` is an ordinary project. A project
            // whose scenes cannot be used, or whose sound has not been made, is refused before anything starts.
            let sceneNote = "";
            try {
              const prepared = prepareSceneExport(project, { publicDir: path.join(root, "public"), format: body.format });
              if (!prepared.ok) {
                send(prepared.status, { error: prepared.error });
                return;
              }
              project = prepared.project;
              if (prepared.scenes) sceneNote = [prepared.scenes.note, prepared.scenes.warning].filter(Boolean).join(" ");
            } catch (e) {
              send(500, { error: `The scenes of this project could not be read: ${e instanceof Error ? e.message : String(e)} Nothing was rendered.` });
              return;
            }
            // ALDS: sound / video / image clips whose file is missing would fail the render part-way with a download error
            const missing = missingMediaFiles(project, path.join(root, "public"));
            if (missing.length) {
              send(400, { error: describeMissingMedia(missing) });
              return;
            }
            // ALDS: render slot (scripts/render-slots.mjs): a WebGL project renders alone, nothing starts beside a
            // WebGL render, across the Workbench and the alds/scripts render tools of every checkout on this machine.
            const webgl = projectUsesWebgl(project);
            let slot;
            try {
              slot = acquireRenderSlot({ webgl, label: `Workbench export "${String(project.name ?? "project")}"` });
            } catch (e) {
              send(500, { error: `Could not check for other running renders: ${e instanceof Error ? e.message : String(e)}` });
              return;
            }
            if (!slot.ok) {
              send(409, { error: slot.message });
              return;
            }
            const releaseSlot: () => void = slot.release;
            const id = Date.now().toString(36);
            // ALDS Phase 3A.1: removes this export's working folder (settings file, unpublished output); set once it is claimed
            let dropJob = () => {};
            let dropRenderPublic = () => {};
            // ALDS: once the renderer process has started, its error / close handlers release the slot. Until then every
            // way out releases it (finally below): an early answer, or an unexpected throw such as a synchronous spawn error.
            let rendererStarted = false;
            try {
              const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
              const safeName =
                String(project.name ?? "工程").replace(/[^\w一-龥·-]+/g, "_").slice(0, 40) || "工程"; // ALDS: String(): the name comes from JSON
              const plan = exportPlan(body.format, `exports/${safeName}-${stamp}`, body);
              // ALDS: WebGL videos render in one browser tab (two with ALDS_WEBGL_CONCURRENCY=2); DOM projects unchanged
              const glTabs = webgl && plan.cmd === "render" ? webglConcurrency(process.env) : null;
              if (glTabs?.warning) console.warn(`[render-slots] ${glTabs.warning}`);
              const output = plan.output;
              // ALDS Phase 3A.1 (scripts/render-output.mjs): the export renders into its own folder,
              // exports/<output>-rendering/, which also holds its settings file. The output name appears only
              // once the render and its audio correction are complete, so a failed or stopped export leaves no
              // file that looks finished, and no other process can write this output meanwhile.
              const claim = claimOutput(path.join(root, output), { label: `Workbench export "${String(project.name ?? "project")}"` });
              if (!claim.ok) {
                send(claim.busy ? 409 : 500, { error: claim.message });
                return;
              }
              dropJob = claim.release;
              // A sequence goes to a folder without a dot in its name: Remotion's CLI takes a dot for a file extension.
              const stagedAbs = body.format === "png-seq" ? claim.file("frames") : claim.staged;
              // relative to the Workbench folder and with forward slashes on every system, like `output`
              const staged = path.relative(root, stagedAbs).split(path.sep).join("/");
              const propsFile = claim.file("props.json");
              try {
                writeFileSync(propsFile, JSON.stringify({ project, renderExact: true, transparent: plan.transparent }));
              } catch (e) {
                // ALDS: a failed settings write must not keep the render slot (released below) or the working folder
                dropJob();
                send(500, { error: `Could not write the render settings to exports/: ${e instanceof Error ? e.message : String(e)}` });
                return;
              }

              const job: ExportJob = {
                status: "running",
                progress: 0,
                output,
                format: typeof body.format === "string" ? body.format : "mp4",
                lastLine: "同步素材…",
                logTail: [],
                ...(sceneNote ? { scenes: sceneNote } : {}), // ALDS Phase 3B.1A
              };
              jobs.set(id, job);

              const onChunk = (buf: Buffer) => {
                const lines = stripAnsi(buf.toString()).split(/[\r\n]+/).filter((l) => l.trim());
                for (const line of lines) {
                  job.lastLine = line.trim();
                  job.logTail = [...job.logTail, line.trim()].slice(-40);
                  // ALDS Phase 3B.1C: kept for a failed render, whose message is followed by more stack lines than the tail holds
                  if (isErrorMessage(line.trim())) job.errorLine = line.trim();
                  if ((job.glLines?.length ?? 0) < 4 && explainWebglFailure([line])) job.glLines = [...(job.glLines ?? []), line.trim()];
                  // Remotion CLI 进度形如 "Rendered 123/5544"，取最后一处 a/b
                  const m = [...line.matchAll(/(\d+)\/(\d+)/g)].pop();
                  if (m && Number(m[2]) > 0) job.progress = Number(m[1]) / Number(m[2]);
                }
              };

              // Remotion 静态服务器默认拒绝服务符号链接（lstat 到 symlink 一律 404），
              // 而 public/ 下全是指向成片工程 / 仓库素材库的符号链接——渲染前先解引用同步成
              // 真实文件目录，再用 --public-dir 指过去。cardpreviews 仅 UI 用，排除。
              // ALDS: the copy is private to this export (workbench/.render-tmp/export-*), so a render
              // started from a terminal cannot delete it mid-export; it is removed when the job ends.
              // Windows 无 rsync：改用 fs.cpSync 做同等的「解引用同步」（dereference 展开符号链接）
              let renderPublic = "";
              const syncErr = (() => {
                try {
                  const prepared = prepareRenderPublic(root, "export");
                  renderPublic = prepared.dir;
                  dropRenderPublic = () => {
                    try {
                      prepared.cleanup();
                    } catch {
                      // a locked file on Windows: the next start's 24 h sweep removes it
                    }
                  };
                  return null;
                } catch (e) {
                  return e instanceof Error ? e.message : String(e);
                }
              })();
              if (syncErr) {
                dropJob();
                job.status = "error";
                job.lastLine = `素材同步失败（无法解引用 public/）：${syncErr}`;
                send(500, { error: job.lastLine });
                return;
              }
              {
                // Windows 上 .bin/remotion 是 shell 脚本，直接 spawn 会 ENOENT；
                // 统一走 node + CLI 的 JS 入口，跨平台可靠。
                const cliEntry = path.join(root, "node_modules", "@remotion", "cli", "remotion-cli.js");
                const child = spawn(
                  process.execPath,
                  [
                    cliEntry,
                    plan.cmd,
                    "src/remotion/index.ts",
                    "Main",
                    staged, // ALDS Phase 3A.1: published as `output` when the export is complete
                    `--props=${propsFile}`,
                    `--public-dir=${renderPublic}`,
                    ...plan.args,
                    ...(glTabs ? [`--concurrency=${glTabs.concurrency}`] : []), // ALDS
                  ],
                  { cwd: root },
                );
                rendererStarted = true; // ALDS
                child.on("error", (e: Error) => {
                  dropJob();
                  dropRenderPublic();
                  releaseSlot(); // ALDS
                  job.status = "error";
                  job.lastLine = `渲染进程启动失败：${e.message}`;
                });
                child.stdout.on("data", onChunk);
                child.stderr.on("data", onChunk);
                child.on("close", (code) => {
                  dropRenderPublic();
                  releaseSlot(); // ALDS
                  // R6: inspect alpha only after a successful transparent export, and promote an error line
                  // only on failure (a successful export used to be reported with any log line containing "Error")
                  if (code === 0) {
                    // ALDS Phase 3A.1: everything is done to the export's own copy, and only then does the
                    // output get its name; an export whose renderer left nothing is an error, not "done"
                    const alpha = plan.transparent && existsSync(stagedAbs) ? inspectAlpha(stagedAbs, body.format === "png-seq") : undefined;
                    // ALDS: MP4 only (ProRes carries PCM and is exact); it changes header fields, never the media
                    const audio = correctExportAudioStart(stagedAbs);
                    const published = claim.publish(stagedAbs);
                    if (published.ok) {
                      job.status = "done";
                      job.progress = 1;
                      if (alpha !== undefined) job.alpha = alpha;
                      if (audio.status !== "not-needed") job.audio = audio.message;
                    } else {
                      job.status = "error";
                      job.lastLine = published.message;
                    }
                  } else {
                    job.status = "error";
                    // 把最有信息量的错误行顶到 UI（否则 lastLine 常是堆栈尾行）
                    // ALDS: skip Remotion's code-frame lines ("103 │ … new Error(…)"), which precede the message
                    // ALDS Phase 3B.1C: or, when a long stack has pushed the message out of the tail, the message as it was kept
                    const err = job.logTail.find(isErrorMessage) ?? job.errorLine;
                    if (err) job.lastLine = err;
                    // ALDS: a WebGL project that failed in the graphics environment says so in plain words
                    // (an ALDS stop message, e.g. a missing image, keeps priority)
                    const glError = webgl && !job.lastLine.includes("ALDS: ") ? explainWebglFailure([...(job.glLines ?? []), ...job.logTail]) : null;
                    if (glError) job.lastLine = glError;
                  }
                  dropJob(); // the settings file, and whatever was not published (Remotion CLI 启动时已读完 props，成功失败都不再需要)
                });
              }
              send(200, { id });
            } catch (e) {
              if (rendererStarted) throw e;
              // ALDS: an unexpected error before the renderer started: answer 500, leave no running job and no files behind
              const message = `Could not start the export: ${e instanceof Error ? e.message : String(e)}`;
              const job = jobs.get(id);
              if (job) {
                job.status = "error";
                job.lastLine = message;
              }
              dropJob(); // never throws; what it cannot delete now is removed by the next export
              dropRenderPublic();
              send(500, { error: message });
            } finally {
              if (!rendererStarted) releaseSlot(); // ALDS
            }
          });
          return;
        }

        // GET /api/export/:id —— 查进度
        const m = sub.match(/^\/([a-z0-9]+)(\/reveal|\/file)?$/);
        const job = m ? jobs.get(m[1]) : undefined;
        if (!job) {
          send(404, { error: "任务不存在" });
          return;
        }
        // ALDS: GET /api/export/:id/file —— download a finished single-file export (any OS / remote browser)
        if (req.method === "GET" && m![2] === "/file") {
          const abs = path.join(root, job.output);
          if (job.status !== "done" || !existsSync(abs) || !statSync(abs).isFile()) {
            send(404, { error: "file not available" });
            return;
          }
          res.statusCode = 200;
          res.setHeader("Content-Type", job.output.endsWith(".png") ? "image/png" : job.output.endsWith(".mov") ? "video/quicktime" : "video/mp4");
          res.setHeader("Content-Disposition", `attachment; filename="${path.basename(job.output).replace(/[^\w.-]/g, "_")}"`);
          // R6: a read error must not become an unhandled stream error, which stops the dev server
          const stream = createReadStream(abs);
          stream.on("error", (e: Error) => {
            if (!res.headersSent) {
              res.removeHeader("Content-Disposition");
              send(500, { error: `download failed: ${e.message}` });
            } else res.destroy(e);
          });
          stream.pipe(res);
          return;
        }
        // POST /api/export/:id/reveal —— Finder 里显示成片
        if (req.method === "POST" && m![2] === "/reveal") {
          if (process.platform === "darwin") spawn("open", ["-R", path.join(root, job.output)]);
          send(200, { ok: true });
          return;
        }
        send(200, job);
      });
    },
  };
};

/** ALDS: local image uploads for product shots / logos / cutouts. Files are written to
 *  workbench/public/uploads/ on this machine only (never sent anywhere else) and picked up by
 *  exports, which copy public/. A custom header blocks cross-site form posts. */
const aldsLocalAssetsPlugin = (): Plugin => ({
  name: "alds-local-assets",
  configureServer(server) {
    const dir = path.join(root, "public", "uploads");
    const IMAGE = /\.(png|jpe?g|webp|svg|gif)$/i;
    const MAX = 25 * 1024 * 1024;
    const json = (res: import("node:http").ServerResponse, code: number, body: unknown) => {
      res.statusCode = code;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(body));
    };
    server.middlewares.use("/api/alds/uploads", (_req, res) => {
      const files = existsSync(dir) ? readdirSync(dir).filter((f) => IMAGE.test(f)).sort() : [];
      json(res, 200, { files: files.map((f) => `uploads/${f}`) });
    });
    server.middlewares.use("/api/alds/upload", (req, res) => {
      if (req.method !== "POST" || req.headers["x-alds-upload"] !== "1") return json(res, 400, { error: "POST with X-ALDS-Upload: 1" });
      const name = new URL(req.url ?? "/", "http://x").searchParams.get("name") ?? "";
      const ext = (/\.(png|jpe?g|webp|svg|gif)$/i.exec(name)?.[0] ?? "").toLowerCase();
      if (!ext) return json(res, 415, { error: "images only: png, jpg, webp, svg, gif" });
      const chunks: Buffer[] = [];
      let size = 0;
      let aborted = false;
      req.on("data", (c: Buffer) => {
        size += c.length;
        if (size > MAX && !aborted) {
          aborted = true;
          json(res, 413, { error: "file larger than 25 MB" });
          req.destroy();
        } else if (!aborted) chunks.push(c);
      });
      req.on("end", () => {
        if (aborted) return;
        const data = Buffer.concat(chunks);
        if (!data.length) return json(res, 400, { error: "empty file" });
        const stem = name.replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "image";
        const file = `${stem}-${createHash("sha1").update(data).digest("hex").slice(0, 8)}${ext}`;
        mkdirSync(dir, { recursive: true });
        writeFileSync(path.join(dir, file), data);
        json(res, 200, { path: `uploads/${file}` });
      });
    });
  },
});

export default defineConfig({
  plugins: [react(), renderExportPlugin(), aldsLocalAssetsPlugin()],
  // 5198：与 video-talkcraft 的工作台（5199）错开，两边可同时开
  server: { port: 5198, strictPort: true },
  resolve: {
    preserveSymlinks: true,
    alias: {
      "@proj": path.join(root, proj),
      "@demos": path.join(root, "demosrc"),
      // ALDS: commercial preset library (alds-lib -> ../alds, committed relative symlink like demosrc)
      "@alds": path.join(root, "alds-lib"),
    },
  },
  // 外部工程 / demo 源码经符号链接进来，依赖预构建要认得它们的裸导入
  optimizeDeps: { include: ["react", "react-dom", "remotion", "@remotion/motion-blur"] },
});
