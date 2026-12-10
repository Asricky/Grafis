import { useMediaQuery } from "../lib/media";
import { motionSrc } from "../lib/motion";
import { cx } from "./ui";

const LABEL = "Animasi alur request: status berganti dari Baru, Didesain, Review, sampai Siap tayang sementara posternya jadi.";

/**
 * The sign-in loop, rendered with Remotion from `motion/` (see motion/README.md). The video is
 * the request card itself, so this frame only rounds it and draws its ring. It plays on its own
 * and has no pause control, at the user's request. People who ask the system for reduced motion
 * get the finished frame as a still instead.
 */
export function AuthMotion({ className }: { className?: string }) {
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  return (
    <div className={cx("relative isolate block aspect-square overflow-hidden rounded-[24px] bg-raised shadow-raised ring-1 ring-line", className)}>
      {reduced ? (
        <img src={motionSrc("auth-loop-ready.jpg")} alt={LABEL} width={720} height={720} className="size-full object-cover" />
      ) : (
        <video
          src={motionSrc("auth-loop.mp4")}
          poster={motionSrc("auth-loop-start.jpg")}
          role="img"
          aria-label={LABEL}
          autoPlay
          muted
          loop
          playsInline
          disablePictureInPicture
          disableRemotePlayback
          preload="auto"
          width={720}
          height={720}
          // Some phone browsers pause a muted video when the page comes back into view; start it again.
          onPause={(e) => {
            if (!document.hidden) void e.currentTarget.play().catch(() => undefined);
          }}
          className="pointer-events-none size-full object-cover select-none"
        />
      )}
    </div>
  );
}
