import { Composition } from "remotion";
import { AuthLoop, LOOP_FRAMES } from "./AuthLoop";
import { TOUR_FRAMES, TOUR_HEIGHT, TOUR_WIDTH } from "./tour/kit";
import { TourAccount } from "./tour/TourAccount";
import { TourCalendar } from "./tour/TourCalendar";
import { CREATE_FRAMES, TourCreate } from "./tour/TourCreate";
import { TourNotif } from "./tour/TourNotif";
import { TourStatus } from "./tour/TourStatus";
import { TourWelcome } from "./tour/TourWelcome";

const TOUR = [
  { id: "TourWelcome", component: TourWelcome, frames: TOUR_FRAMES },
  { id: "TourCreate", component: TourCreate, frames: CREATE_FRAMES },
  { id: "TourStatus", component: TourStatus, frames: TOUR_FRAMES },
  { id: "TourCalendar", component: TourCalendar, frames: TOUR_FRAMES },
  { id: "TourNotif", component: TourNotif, frames: TOUR_FRAMES },
  { id: "TourAccount", component: TourAccount, frames: TOUR_FRAMES },
];

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition id="AuthLoop" component={AuthLoop} durationInFrames={LOOP_FRAMES} fps={30} width={720} height={720} />
      {TOUR.map((t) => (
        <Composition key={t.id} id={t.id} component={t.component} durationInFrames={t.frames} fps={30} width={TOUR_WIDTH} height={TOUR_HEIGHT} />
      ))}
    </>
  );
};
