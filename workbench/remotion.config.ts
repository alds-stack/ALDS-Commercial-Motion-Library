// Remotion CLI（Studio / 渲染导出）打包配置：与 vite.config.ts 的 @proj/@demos 策略保持一致。
// 未链接成片工程时自动落到 proj-stub 降级实现；symlinks:false 让符号链接按
// 虚拟路径解析，裸导入落回本工程 node_modules（避免 react/remotion 双实例）。
import { existsSync } from "node:fs";
import path from "node:path";
import { Config } from "@remotion/cli/config";
// Same concurrency rule as the template (one shared file: template/render-concurrency.ts)
import { renderConcurrency } from "../template/render-concurrency";

const proj = path.resolve(
  process.cwd(),
  existsSync(path.resolve(process.cwd(), "proj", "workbench.ts")) ? "proj" : "proj-stub",
);

Config.overrideWebpackConfig((c) => ({
  ...c,
  resolve: {
    ...c.resolve,
    symlinks: false,
    alias: {
      ...(c.resolve?.alias ?? {}),
      "@proj": proj,
      "@demos": path.resolve(process.cwd(), "demosrc"),
      // ALDS: commercial preset library
      "@alds": path.resolve(process.cwd(), "alds-lib"),
    },
  },
}));

// 与 template/remotion.config.ts 同口径：jpeg 帧、ANGLE GL（three/WebGL 镜头要它）、
// 并发 = 可用 CPU 数，上限 4（低核机器不再被 Remotion 拒绝；REMOTION_CONCURRENCY=<n> 可覆盖）
Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
Config.setChromiumOpenGlRenderer("angle");
Config.setConcurrency(renderConcurrency());

// ALDS: machines without Remotion's downloadable headless shell (offline / sandboxed CI) can point
// the CLI, Studio and Workbench export at a local chrome-headless-shell.
if (process.env.REMOTION_BROWSER_EXECUTABLE) {
  Config.setBrowserExecutable(process.env.REMOTION_BROWSER_EXECUTABLE);
}
