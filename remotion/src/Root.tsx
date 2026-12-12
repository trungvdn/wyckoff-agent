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
import { NhapMon11, nhapMon11DefaultProps } from "./compositions/NhapMon11";
import { NguoiMoiPreview, NguoiMoiPreviewProps, NguoiMoiVideo, NguoiMoiVideoProps, calculateNguoiMoiMetadata } from "./compositions/mxh/NguoiMoi";
import { CoBan11Mxh } from "./compositions/mxh/CoBan11Mxh";
import { LamPhatPreview, LamPhatPreviewProps, LamPhatVideo, LamPhatVideoProps, calculateLamPhatMetadata } from "./compositions/mxh/LamPhat";
import { DoLaMy1 } from "./compositions/mxh/DoLaMy1";
import { DoLaMy2 } from "./compositions/mxh/DoLaMy2";
import { DongEuro1 } from "./compositions/mxh/DongEuro1";
import { DongEuro2 } from "./compositions/mxh/DongEuro2";
import { DongYen } from "./compositions/mxh/DongYen";
import { WyckoffChuong1 } from "./compositions/mxh/WyckoffChuong1";
import type { SeriesPreviewProps, SeriesVideoProps } from "./compositions/mxh/dola/kit";
import { PAPER } from "./paper/look";
import { CARTOON_VIDEO, calculateCartoonMetadata } from "./cartoon/timeline";
import { CartoonVideo } from "./cartoon/CartoonVideo";
import { Bai12, Bai13, Bai14 } from "./compositions/nhap-mon/Chuong1";
import { Bai21, Bai22, Bai23, Bai24, Bai25 } from "./compositions/nhap-mon/Chuong2";
import { Bai31, Bai32, Bai33, Bai34 } from "./compositions/nhap-mon/Chuong3";
import { Bai41, Bai42, Bai43, Bai44 } from "./compositions/nhap-mon/Chuong4";
import { Bai51, Bai52, Bai53 } from "./compositions/nhap-mon/Chuong5";
import { Bai11 as CoBan11, Bai12 as CoBan12, Bai13 as CoBan13, Bai14 as CoBan14 } from "./compositions/co-ban/Chuong1";
import { Bai11 as Wyckoff11, Bai12 as Wyckoff12, Bai13 as Wyckoff13, Bai14 as Wyckoff14, Bai15 as Wyckoff15, Bai16 as Wyckoff16, Bai17 as Wyckoff17 } from "./compositions/wyckoff/Chuong1";
import { LESSON_VIDEO, LessonProps, calculateLessonMetadata } from "./lib/lesson";
import { VIDEO } from "./theme";

// Bài khóa Nhập môn từ 1.2: mã bài (thư mục public/nhap-mon/<mã>) và component.
const NHAP_MON: [string, React.FC<LessonProps>][] = [
  ["1-2", Bai12], ["1-3", Bai13], ["1-4", Bai14],
  ["2-1", Bai21], ["2-2", Bai22], ["2-3", Bai23], ["2-4", Bai24], ["2-5", Bai25],
  ["3-1", Bai31], ["3-2", Bai32], ["3-3", Bai33], ["3-4", Bai34],
  ["4-1", Bai41], ["4-2", Bai42], ["4-3", Bai43], ["4-4", Bai44],
  ["5-1", Bai51], ["5-2", Bai52], ["5-3", Bai53],
];

// Bài khóa Phân tích cơ bản doanh nghiệp: mã bài (thư mục public/co-ban/<mã>) và component.
const CO_BAN: [string, React.FC<LessonProps>][] = [
  ["1-1", CoBan11], ["1-2", CoBan12], ["1-3", CoBan13], ["1-4", CoBan14],
];

// Bài khóa Phương pháp Wyckoff dựng theo khung Remotion (thư mục public/wyckoff/<mã>); các bài khác dựng từ slide.
const WYCKOFF: [string, React.FC<LessonProps>][] = [
  ["1-1", Wyckoff11], ["1-2", Wyckoff12], ["1-3", Wyckoff13], ["1-4", Wyckoff14], ["1-5", Wyckoff15], ["1-6", Wyckoff16], ["1-7", Wyckoff17],
];

// Bài có thêm bản dọc 9:16 (thêm mã bài vào đây để dựng bản dọc).
const NHAP_MON_DOC = NHAP_MON.filter(([lesson]) => ["4-1"].includes(lesson));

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
  <Folder name="Khoa-hoc-Nhap-mon">
    {/* Video ngang 1920x1080 cho tab Video của khóa học, cùng khổ với video khóa Wyckoff */}
    <Composition
      id="NhapMon-1-1"
      component={NhapMon11}
      width={LESSON_VIDEO.width}
      height={LESSON_VIDEO.height}
      fps={LESSON_VIDEO.fps}
      durationInFrames={60 * LESSON_VIDEO.fps}
      defaultProps={nhapMon11DefaultProps}
      calculateMetadata={calculateLessonMetadata}
    />
    {NHAP_MON.map(([lesson, component]) => (
      <Composition
        key={lesson}
        id={`NhapMon-${lesson}`}
        component={component}
        width={LESSON_VIDEO.width}
        height={LESSON_VIDEO.height}
        fps={LESSON_VIDEO.fps}
        durationInFrames={60 * LESSON_VIDEO.fps}
        defaultProps={{ lessonDir: `nhap-mon/${lesson}`, spec: null, scenes: null }}
        calculateMetadata={calculateLessonMetadata}
      />
    ))}
  </Folder>
  <Folder name="Khoa-hoc-Co-ban">
    {/* Khóa Phân tích cơ bản doanh nghiệp, cùng khổ ngang và bộ khung với khóa Nhập môn */}
    {CO_BAN.map(([lesson, component]) => (
      <Composition
        key={lesson}
        id={`CoBan-${lesson}`}
        component={component}
        width={LESSON_VIDEO.width}
        height={LESSON_VIDEO.height}
        fps={LESSON_VIDEO.fps}
        durationInFrames={60 * LESSON_VIDEO.fps}
        defaultProps={{ lessonDir: `co-ban/${lesson}`, spec: null, scenes: null }}
        calculateMetadata={calculateLessonMetadata}
      />
    ))}
  </Folder>
  <Folder name="Khoa-hoc-Wyckoff">
    {/* Khóa Phương pháp Wyckoff theo phong cách khóa Phân tích cơ bản, có logo FinMầm */}
    {WYCKOFF.map(([lesson, component]) => (
      <Composition
        key={lesson}
        id={`Wyckoff-${lesson}`}
        component={component}
        width={LESSON_VIDEO.width}
        height={LESSON_VIDEO.height}
        fps={LESSON_VIDEO.fps}
        durationInFrames={60 * LESSON_VIDEO.fps}
        defaultProps={{ lessonDir: `wyckoff/${lesson}`, spec: null, scenes: null }}
        calculateMetadata={calculateLessonMetadata}
      />
    ))}
  </Folder>
  <Folder name="Khoa-hoc-Wyckoff-doc">
    {/* Khổ dọc 9:16 cho mạng xã hội: cùng audio, kịch bản và cảnh với bản ngang, chỉ đổi bố cục */}
    {WYCKOFF.map(([lesson, component]) => (
      <Composition
        key={lesson}
        id={`Wyckoff-${lesson}-doc`}
        component={component}
        width={VIDEO.width}
        height={VIDEO.height}
        fps={LESSON_VIDEO.fps}
        durationInFrames={60 * LESSON_VIDEO.fps}
        defaultProps={{ lessonDir: `wyckoff/${lesson}`, spec: null, scenes: null, vertical: true }}
        calculateMetadata={calculateLessonMetadata}
      />
    ))}
  </Folder>
  <Folder name="Khoa-hoc-Co-ban-doc">
    {/* Khổ dọc 9:16 cho mạng xã hội: cùng audio, kịch bản và cảnh với bản ngang, chỉ đổi bố cục */}
    {CO_BAN.map(([lesson, component]) => (
      <Composition
        key={lesson}
        id={`CoBan-${lesson}-doc`}
        component={component}
        width={VIDEO.width}
        height={VIDEO.height}
        fps={LESSON_VIDEO.fps}
        durationInFrames={60 * LESSON_VIDEO.fps}
        defaultProps={{ lessonDir: `co-ban/${lesson}`, spec: null, scenes: null, vertical: true }}
        calculateMetadata={calculateLessonMetadata}
      />
    ))}
  </Folder>
  <Folder name="Mang-xa-hoi">
    {/* Bản đăng mạng xã hội 9:16: kịch bản riêng, logo Paper2Pro, kết bằng lời gọi follow (docs/marketing.md) */}
    <Composition
      id="MXH-CoBan-1-1"
      component={CoBan11Mxh}
      width={VIDEO.width}
      height={VIDEO.height}
      fps={LESSON_VIDEO.fps}
      durationInFrames={60 * LESSON_VIDEO.fps}
      defaultProps={{ lessonDir: "co-ban/1-1-mxh", spec: null, scenes: null, vertical: true }}
      calculateMetadata={calculateLessonMetadata}
    />
    {/* Phong cách Sổ tay giấy (src/paper/): ảnh mẫu từng cảnh của video "Nhà đầu tư mới" */}
    <Composition
      id="MXH-NguoiMoi-Mau"
      component={NguoiMoiPreview}
      width={PAPER.width}
      height={PAPER.height}
      fps={PAPER.fps}
      durationInFrames={600}
      defaultProps={{ scene: "hook" } as NguoiMoiPreviewProps}
    />
    {/* Video đầy đủ "Nhà đầu tư mới": giọng Aoede, độ dài theo giọng đọc (scripts/mxh/nguoi-moi/) */}
    <Composition
      id="MXH-NguoiMoi"
      component={NguoiMoiVideo}
      width={PAPER.width}
      height={PAPER.height}
      fps={PAPER.fps}
      durationInFrames={90 * PAPER.fps}
      defaultProps={{ scenes: null } as NguoiMoiVideoProps}
      calculateMetadata={calculateNguoiMoiMetadata}
    />
    {/* "Lạm phát ăn mòn tiền của bạn": giọng Aoede, không nhạc nền (scripts/mxh/lam-phat/) */}
    <Composition
      id="MXH-LamPhat-Mau"
      component={LamPhatPreview}
      width={PAPER.width}
      height={PAPER.height}
      fps={PAPER.fps}
      durationInFrames={1000}
      defaultProps={{ scene: "hook" } as LamPhatPreviewProps}
    />
    <Composition
      id="MXH-LamPhat"
      component={LamPhatVideo}
      width={PAPER.width}
      height={PAPER.height}
      fps={PAPER.fps}
      durationInFrames={256 * PAPER.fps}
      defaultProps={{ scenes: null } as LamPhatVideoProps}
      calculateMetadata={calculateLamPhatMetadata}
    />
    {/* "Lịch sử đồng Đô la Mỹ" tập 1: giọng Aoede, không nhạc nền, ảnh thật Wikimedia Commons (scripts/mxh/do-la-my-1/) */}
    <Composition
      id="MXH-DoLaMy1-Mau"
      component={DoLaMy1.Preview}
      width={PAPER.width}
      height={PAPER.height}
      fps={PAPER.fps}
      durationInFrames={1000}
      defaultProps={{ scene: "hook" } as SeriesPreviewProps}
    />
    <Composition
      id="MXH-DoLaMy1"
      component={DoLaMy1.Video}
      width={PAPER.width}
      height={PAPER.height}
      fps={PAPER.fps}
      durationInFrames={240 * PAPER.fps}
      defaultProps={{ scenes: null } as SeriesVideoProps}
      calculateMetadata={DoLaMy1.calculate}
    />
    {/* "Lịch sử đồng Đô la Mỹ" tập 2: giọng Aoede, không nhạc nền, ảnh thật Wikimedia Commons (scripts/mxh/do-la-my-2/) */}
    <Composition
      id="MXH-DoLaMy2-Mau"
      component={DoLaMy2.Preview}
      width={PAPER.width}
      height={PAPER.height}
      fps={PAPER.fps}
      durationInFrames={1000}
      defaultProps={{ scene: "hook" } as SeriesPreviewProps}
    />
    <Composition
      id="MXH-DoLaMy2"
      component={DoLaMy2.Video}
      width={PAPER.width}
      height={PAPER.height}
      fps={PAPER.fps}
      durationInFrames={240 * PAPER.fps}
      defaultProps={{ scenes: null } as SeriesVideoProps}
      calculateMetadata={DoLaMy2.calculate}
    />
    {/* "Đồng euro" tập 1: giọng Aoede, không nhạc nền (scripts/mxh/dong-euro-1/) */}
    <Composition
      id="MXH-DongEuro1-Mau"
      component={DongEuro1.Preview}
      width={PAPER.width}
      height={PAPER.height}
      fps={PAPER.fps}
      durationInFrames={1000}
      defaultProps={{ scene: "hook" } as SeriesPreviewProps}
    />
    <Composition
      id="MXH-DongEuro1"
      component={DongEuro1.Video}
      width={PAPER.width}
      height={PAPER.height}
      fps={PAPER.fps}
      durationInFrames={300 * PAPER.fps}
      defaultProps={{ scenes: null } as SeriesVideoProps}
      calculateMetadata={DongEuro1.calculate}
    />
    {/* "Đồng euro" tập 2: giọng Aoede, không nhạc nền (scripts/mxh/dong-euro-2/) */}
    <Composition
      id="MXH-DongEuro2-Mau"
      component={DongEuro2.Preview}
      width={PAPER.width}
      height={PAPER.height}
      fps={PAPER.fps}
      durationInFrames={1000}
      defaultProps={{ scene: "hook" } as SeriesPreviewProps}
    />
    <Composition
      id="MXH-DongEuro2"
      component={DongEuro2.Video}
      width={PAPER.width}
      height={PAPER.height}
      fps={PAPER.fps}
      durationInFrames={300 * PAPER.fps}
      defaultProps={{ scenes: null } as SeriesVideoProps}
      calculateMetadata={DongEuro2.calculate}
    />
    <Composition
      id="MXH-DongYen-Mau"
      component={DongYen.Preview}
      width={PAPER.width}
      height={PAPER.height}
      fps={PAPER.fps}
      durationInFrames={1000}
      defaultProps={{ scene: "hook" } as SeriesPreviewProps}
    />
    <Composition
      id="MXH-DongYen"
      component={DongYen.Video}
      width={PAPER.width}
      height={PAPER.height}
      fps={PAPER.fps}
      durationInFrames={400 * PAPER.fps}
      defaultProps={{ scenes: null } as SeriesVideoProps}
      calculateMetadata={DongYen.calculate}
    />
    <Composition
      id="MXH-WyckoffChuong1-Mau"
      component={WyckoffChuong1.Preview}
      width={PAPER.width}
      height={PAPER.height}
      fps={PAPER.fps}
      durationInFrames={1000}
      defaultProps={{ scene: "hook" } as SeriesPreviewProps}
    />
    <Composition
      id="MXH-WyckoffChuong1"
      component={WyckoffChuong1.Video}
      width={PAPER.width}
      height={PAPER.height}
      fps={PAPER.fps}
      durationInFrames={400 * PAPER.fps}
      defaultProps={{ scenes: null } as SeriesVideoProps}
      calculateMetadata={WyckoffChuong1.calculate}
    />
  </Folder>
  <Folder name="Tranh-ke-chuyen">
    {/* Phong cách Tranh kể chuyện: tranh hoạt hình toàn khung, phụ đề từng cụm chữ (src/cartoon/, docs/marketing.md) */}
    <Composition
      id="Tranh-CoBan-1-1"
      component={CartoonVideo}
      width={CARTOON_VIDEO.width}
      height={CARTOON_VIDEO.height}
      fps={CARTOON_VIDEO.fps}
      durationInFrames={60 * CARTOON_VIDEO.fps}
      defaultProps={{ lessonDir: "cartoon/co-ban-1-1", timeline: null }}
      calculateMetadata={calculateCartoonMetadata}
    />
  </Folder>
  <Folder name="Khoa-hoc-Nhap-mon-doc">
    {/* Khổ dọc 9:16 cho mạng xã hội: cùng audio, kịch bản và cảnh với bản ngang, chỉ đổi bố cục */}
    {NHAP_MON_DOC.map(([lesson, component]) => (
      <Composition
        key={lesson}
        id={`NhapMon-${lesson}-doc`}
        component={component}
        width={VIDEO.width}
        height={VIDEO.height}
        fps={LESSON_VIDEO.fps}
        durationInFrames={60 * LESSON_VIDEO.fps}
        defaultProps={{ lessonDir: `nhap-mon/${lesson}`, spec: null, scenes: null, vertical: true }}
        calculateMetadata={calculateLessonMetadata}
      />
    ))}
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
