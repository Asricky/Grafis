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

# Onboarding tour clips

The PJ onboarding tour (`src/components/Tour.tsx` in the app) shows one short clip per step. They live in `src/tour/`: `TourWelcome`, `TourCreate`, `TourStatus`, `TourCalendar`, `TourNotif` and `TourAccount`, with the shared colours, fonts, pointer and timing in `src/tour/kit.tsx`. Each is 720 x 360 at 30 fps, 150 frames long (`TourCreate`, which walks through the four-step form, runs 210), and resets to its first frame by the end, so it loops without a seam. They copy the app's night theme: Home's colour field behind them, raised cards, and the same controls as the screens they stand for, so redo them when those screens change. The card shows them about 330px wide, so text in them stays at 18px or more.

To change one, edit it, check it in the studio, then render all six and copy them into the app:

```powershell
./render-tour.ps1
```

For each clip the script writes `../public/motion/tour-<name>.mp4`, `tour-<name>-start.jpg` (frame 0, the poster) and `tour-<name>-ready.jpg` (the finished state, shown instead of the video when the system asks for reduced motion). The seconds it grabs the ready still at are listed in the script; move them if you change a clip's timing.

The app's service worker only precaches scripts, styles and fonts, so these files download when someone opens the tour, not on every install.

Remotion is free for individuals, non-profits and companies of up to three people. Anyone else needs a company license: see https://remotion.dev/license.
