import { Config } from '@remotion/cli/config';
import { renderConcurrency } from './render-concurrency';

Config.setVideoImageFormat('jpeg');
Config.setOverwriteOutput(true);
Config.setChromiumOpenGlRenderer('angle');
// Up to 4 parallel frames, never more than this machine's CPUs (Remotion rejects that).
// Override: REMOTION_CONCURRENCY=<n>, or `--concurrency <n>` on the CLI. See render-concurrency.ts.
Config.setConcurrency(renderConcurrency());
