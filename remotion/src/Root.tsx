import React from "react";
import { Composition, Folder } from "remotion";
import { TAP1_FALLBACK_SECONDS, Tap1CoPhieuLaGi, calculateTap1Metadata, tap1DefaultProps } from "./compositions/Tap1";
import { TAP2_FALLBACK_SECONDS, Tap2CoTucLaGi, calculateTap2Metadata, tap2DefaultProps } from "./compositions/Tap2";
import { TAP3_FALLBACK_SECONDS, Tap3QuyTacLo100, calculateTap3Metadata, tap3DefaultProps } from "./compositions/Tap3";
import { TAP4_FALLBACK_SECONDS, Tap4DocBangGia, calculateTap4Metadata, tap4DefaultProps } from "./compositions/Tap4";
import { TAP5_FALLBACK_SECONDS, Tap5CacLoaiLenh, calculateTap5Metadata, tap5DefaultProps } from "./compositions/Tap5";
import { TAP6_FALLBACK_SECONDS, Tap6QuyTacGiaoDich, calculateTap6Metadata, tap6DefaultProps } from "./compositions/Tap6";
import { TAP8_FALLBACK_SECONDS, Tap8PhiVaThue, calculateTap8Metadata, tap8DefaultProps } from "./compositions/Tap8";
import { TAP9_FALLBACK_SECONDS, Tap9LaiKep, calculateTap9Metadata, tap9DefaultProps } from "./compositions/Tap9";
import {
  PaperTradingTutorial,
  TUTORIAL,
  TUTORIAL_FALLBACK_SECONDS,
  calculatePaperTradingTutorialMetadata,
  paperTradingTutorialDefaultProps,
} from "./compositions/PaperTradingTutorial";
import { VIDEO } from "./theme";

// ID composition của Remotion chỉ nhận chữ, số và dấu "-", nên dùng Tap1-CoPhieuLaGi.
export const RemotionRoot: React.FC = () => (
  <>
  <Folder name="Huong-dan-tinh-nang">
    {/* Video ngang hướng dẫn trang Đầu tư giả lập: quay bằng scripts/record_paper_demo.py */}
    <Composition
      id="PaperTradingTutorial"
      component={PaperTradingTutorial}
      width={TUTORIAL.width}
      height={TUTORIAL.height}
      fps={TUTORIAL.fps}
      durationInFrames={TUTORIAL_FALLBACK_SECONDS * TUTORIAL.fps}
      defaultProps={paperTradingTutorialDefaultProps}
      calculateMetadata={calculatePaperTradingTutorialMetadata}
    />
  </Folder>
  <Folder name="Nhap-mon-chung-khoan">
    <Composition
      id="Tap1-CoPhieuLaGi"
      component={Tap1CoPhieuLaGi}
      width={VIDEO.width}
      height={VIDEO.height}
      fps={VIDEO.fps}
      durationInFrames={TAP1_FALLBACK_SECONDS * VIDEO.fps}
      defaultProps={tap1DefaultProps}
      calculateMetadata={calculateTap1Metadata}
    />
    <Composition
      id="Tap2-CoTucLaGi"
      component={Tap2CoTucLaGi}
      width={VIDEO.width}
      height={VIDEO.height}
      fps={VIDEO.fps}
      durationInFrames={TAP2_FALLBACK_SECONDS * VIDEO.fps}
      defaultProps={tap2DefaultProps}
      calculateMetadata={calculateTap2Metadata}
    />
    <Composition
      id="Tap3-QuyTacLo100"
      component={Tap3QuyTacLo100}
      width={VIDEO.width}
      height={VIDEO.height}
      fps={VIDEO.fps}
      durationInFrames={TAP3_FALLBACK_SECONDS * VIDEO.fps}
      defaultProps={tap3DefaultProps}
      calculateMetadata={calculateTap3Metadata}
    />
    <Composition
      id="Tap4-DocBangGia"
      component={Tap4DocBangGia}
      width={VIDEO.width}
      height={VIDEO.height}
      fps={VIDEO.fps}
      durationInFrames={TAP4_FALLBACK_SECONDS * VIDEO.fps}
      defaultProps={tap4DefaultProps}
      calculateMetadata={calculateTap4Metadata}
    />
    <Composition
      id="Tap5-CacLoaiLenh"
      component={Tap5CacLoaiLenh}
      width={VIDEO.width}
      height={VIDEO.height}
      fps={VIDEO.fps}
      durationInFrames={TAP5_FALLBACK_SECONDS * VIDEO.fps}
      defaultProps={tap5DefaultProps}
      calculateMetadata={calculateTap5Metadata}
    />
    <Composition
      id="Tap6-QuyTacGiaoDich"
      component={Tap6QuyTacGiaoDich}
      width={VIDEO.width}
      height={VIDEO.height}
      fps={VIDEO.fps}
      durationInFrames={TAP6_FALLBACK_SECONDS * VIDEO.fps}
      defaultProps={tap6DefaultProps}
      calculateMetadata={calculateTap6Metadata}
    />
    <Composition
      id="Tap8-PhiVaThue"
      component={Tap8PhiVaThue}
      width={VIDEO.width}
      height={VIDEO.height}
      fps={VIDEO.fps}
      durationInFrames={TAP8_FALLBACK_SECONDS * VIDEO.fps}
      defaultProps={tap8DefaultProps}
      calculateMetadata={calculateTap8Metadata}
    />
    <Composition
      id="Tap9-LaiKep"
      component={Tap9LaiKep}
      width={VIDEO.width}
      height={VIDEO.height}
      fps={VIDEO.fps}
      durationInFrames={TAP9_FALLBACK_SECONDS * VIDEO.fps}
      defaultProps={tap9DefaultProps}
      calculateMetadata={calculateTap9Metadata}
    />
  </Folder>
  </>
);
