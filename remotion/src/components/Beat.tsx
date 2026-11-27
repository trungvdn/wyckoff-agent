import React from "react";
import { AbsoluteFill, Sequence, interpolate, useCurrentFrame } from "remotion";
import { LAYOUT } from "../theme";

type Props = {
  from: number;
  durationInFrames: number;
  /** Trạng thái cuối cảnh thì giữ nguyên, không mờ dần trước khi cắt cảnh. */
  holdEnd?: boolean;
  children: React.ReactNode;
};

/**
 * Một nhịp hình ảnh 3–4 giây trong vùng giữa màn hình. Nội dung tự mờ và
 * trượt lên ở 8 frame cuối để nhường chỗ cho nhịp sau.
 */
export const Beat: React.FC<Props> = ({ from, durationInFrames, holdEnd = false, children }) => (
  <Sequence from={from} durationInFrames={durationInFrames} layout="none">
    <BeatBody duration={durationInFrames} holdEnd={holdEnd}>
      {children}
    </BeatBody>
  </Sequence>
);

const BeatBody: React.FC<{ duration: number; holdEnd: boolean; children: React.ReactNode }> = ({
  duration,
  holdEnd,
  children,
}) => {
  const frame = useCurrentFrame();
  const exit = holdEnd
    ? 0
    : interpolate(frame, [duration - 8, duration], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill>
      <div
        style={{
          position: "absolute",
          top: LAYOUT.stageTop,
          left: LAYOUT.sideGutter,
          right: LAYOUT.sideGutter,
          height: LAYOUT.stageHeight,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          gap: 24,
          opacity: 1 - exit,
          transform: `translateY(${-60 * exit}px)`,
        }}
      >
        {children}
      </div>
    </AbsoluteFill>
  );
};
