import { Composition } from "remotion";
import { AuthLoop, LOOP_FRAMES } from "./AuthLoop";

export const RemotionRoot: React.FC = () => {
  return <Composition id="AuthLoop" component={AuthLoop} durationInFrames={LOOP_FRAMES} fps={30} width={720} height={720} />;
};
