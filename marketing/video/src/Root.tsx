import React from 'react';
import { Composition, Still } from 'remotion';
import timing09 from './data/d01-09-timing.json';
import timing14 from './data/d01-14-timing.json';
import { LessonD0109 } from './compositions/LessonD0109';
import { SkitD0114 } from './compositions/SkitD0114';
import { CoverD0109, CoverD0114 } from './compositions/CoverCard';

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="d01-09"
        component={LessonD0109}
        durationInFrames={timing09.totalFrames}
        fps={timing09.fps}
        width={timing09.width}
        height={timing09.height}
      />
      <Still
        id="d01-09-cover"
        component={CoverD0109}
        width={timing09.width}
        height={timing09.height}
      />
      <Composition
        id="d01-14"
        component={SkitD0114}
        durationInFrames={timing14.totalFrames}
        fps={timing14.fps}
        width={timing14.width}
        height={timing14.height}
      />
      <Still
        id="d01-14-cover"
        component={CoverD0114}
        width={timing14.width}
        height={timing14.height}
      />
    </>
  );
};
