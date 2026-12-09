# Sign-in animation

The loop on the sign-in page (`src/components/AuthMotion.tsx`) is a Remotion composition, `AuthLoop` in `src/AuthLoop.tsx`: 720 x 720, 30 fps, 180 frames. Frame 180 matches frame 0, so the video loops without a seam. The copy in it is made up.

This folder is its own npm project with its own `node_modules`. The app's build and tests don't include it.

```powershell
npm install
npx remotion studio
```

To change the loop, edit `src/AuthLoop.tsx`, then render it and copy the video and two stills into the app:

```powershell
npx remotion render AuthLoop out/auth-loop.mp4 --codec=h264 --crf=26 --pixel-format=yuv420p
Copy-Item out/auth-loop.mp4 ../public/motion/auth-loop.mp4
npx remotion ffmpeg -y -i out/auth-loop.mp4 -frames:v 1 -q:v 5 ../public/motion/auth-loop-start.jpg
npx remotion ffmpeg -y -ss 5.0 -i out/auth-loop.mp4 -frames:v 1 -q:v 5 ../public/motion/auth-loop-ready.jpg
```

`auth-loop-start.jpg` is the poster shown before the video plays. `auth-loop-ready.jpg` is the finished card, shown instead of the video when the system asks for reduced motion.

Remotion is free for individuals, non-profits and companies of up to three people. Anyone else needs a company license: see https://remotion.dev/license.
