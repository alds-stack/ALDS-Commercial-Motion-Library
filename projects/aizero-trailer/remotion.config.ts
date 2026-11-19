import { Config } from '@remotion/cli/config';

Config.setVideoImageFormat('jpeg');
Config.setOverwriteOutput(true);
Config.setChromiumOpenGlRenderer('angle');
// Two tabs, not four: the dive shot with twelve motion-blur samples ran a 16 GB cloud
// machine out of memory at four.
Config.setConcurrency(2);
