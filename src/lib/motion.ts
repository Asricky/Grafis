declare const __MOTION_REVS__: Record<string, string> | undefined;

const REVS: Record<string, string> = typeof __MOTION_REVS__ === "object" && __MOTION_REVS__ ? __MOTION_REVS__ : {};

/**
 * The URL of a rendered clip or still in public/motion. The files keep fixed names and are cached
 * for a week, so the URL carries a hash of the file's bytes: a new render gets a new URL and every
 * browser loads it, instead of replaying the copy it cached.
 */
export function motionSrc(file: string): string {
  const rev = REVS[file];
  return rev ? `/motion/${file}?v=${rev}` : `/motion/${file}`;
}
