"""Đánh giá lại nhãn bằng dữ liệu về sau: tiềm năng -> xác nhận -> bác bỏ.

Hai góc nhìn, không trộn lẫn:
- Nhật ký tại từng thời điểm: mỗi `Verdict.idx` là phiên thông tin đó đã biết, `status_at(t)` chỉ dùng dữ liệu <= t
  (trùng với trạng thái cuối khi chạy trên dữ liệu cắt tại t, xem tests/test_revision.py).
- Biểu đồ hồi cứu: dùng trạng thái cuối để sửa nhãn các phiên đã qua (`phase_segments`, `web.viewmodel.stage_segments`).

Lớp này CHỈ GHI NHẬN: `result.events`, `result.phases`, `result.stages`, điểm tin cậy và backtest không đọc từ đây.
Sự kiện theo định nghĩa mới (Spring kéo dài, SC, PS, LPS...) nằm riêng trong `RevisionResult.events`, không có điểm tin cậy.

Quy tắc (ngưỡng trong `RevisionConfig`, là khám phá trên mẫu H8, chưa phải kiểm định):
    Markdown (định nghĩa đầy đủ: docs/stage-definitions.md)
        tiềm năng tại phiên thoát xuống hoặc khi vào xu hướng giảm theo SMA50; xác nhận khi đủ cùng lúc 5 điều kiện:
        close dưới hỗ trợ, LH-LL sau khi thủng, nhịp hồi yếu, cung áp đảo cầu, không có cầu đủ mạnh.
        SOW, LPSY chỉ là sự kiện hỗ trợ; UT, UTAD thuộc Distribution, không phải điều kiện.
        Từ range: trước xác nhận close >= support -> bác bỏ; sau xác nhận close >= resistance hoặc SOS reclaim -> bác bỏ.
    Markup (định nghĩa đầy đủ: docs/stage-definitions.md) là trạng thái thị trường, không phải một sự kiện.
        Candidate: breakout khỏi range, cầu mở rộng, phá đỉnh cấu trúc. Developing: breakout duy trì, HH-HL, điều chỉnh yếu về cung.
        Confirmed: HH-HL qua nhiều nhịp, giữ hỗ trợ cấu trúc, cầu tiếp tục chiếm ưu thế. Sự kiện chỉ là bằng chứng.
        Từ range: close < support -> bác bỏ. Close quay lại dưới resistance chưa phải bác bỏ vì pullback sau breakout là bình thường.
    Markdown từ SMA50 (5 close liên tiếp)
        hỗ trợ là đáy swing gần nhất đã biết khi vào xu hướng; close qua lại SMA50 lúc vào xu hướng -> bác bỏ.
    Markup từ SMA50 (5 close liên tiếp)
        nền giá là range gần nhất đã kết thúc; không có nền thì chỉ là tiềm năng. Close dưới SMA50 lúc vào xu hướng -> bác bỏ.
    Xu hướng kết thúc mà chưa đủ điều kiện: giữ nguyên tiềm năng.
    Range sau Markdown: Accumulation và Re-distribution là hai giả thuyết đối trọng, mức cao hơn thắng, cùng mức thì chưa phân định.
        Support bị phá thì Accumulation, Re-accumulation chưa xác nhận bị bác bỏ, lấy lại support thì mở lại.
    Pha khớp giai đoạn ở bước cuối (`_align_phases`): docs/revision-rules.md#đồng-bộ-cấu-trúc-và-pha
    PSY đối xứng với PS, chỉ xác nhận cùng BC cao hơn: docs/event-definitions.md
    Spring (định nghĩa đầy đủ: docs/event-definitions.md)
        ứng viên: xuyên hỗ trợ của range, có dấu hiệu từ chối giá thấp. Volume cao không loại Spring.
        xác nhận: lấy lại hỗ trợ, và có phiên demand, hoặc phản ứng tăng đủ xa, hoặc Test thành công.
        bác bỏ (SPRING_FAILED): không lấy lại hỗ trợ kịp, đáy mới sau khi quay lại, không có phản ứng, Markdown xác nhận, có SC mới. Sau xác nhận: close < đáy - 0,5 ATR.
        hồi phục nhanh hay kéo dài chỉ là nhãn theo số phiên đến khi lấy lại hỗ trợ.
        `spring_strict` (#107): cú xuyên phải thủng đáy cũ của range; phiên lấy lại hỗ trợ chỉ là ứng viên, xác nhận từ phiên sau.
    ST (định nghĩa đầy đủ: docs/event-definitions.md)
        ứng viên: sau SC + AR hoặc BC + AR, giá quay lại vùng cao trào với volume hoặc biên độ yếu hơn tương đối.
        xác nhận: không có áp lực tương đương cao trào, và giá phản ứng khỏi vùng kiểm tra.
        bác bỏ: xuyên sâu khỏi vùng, có áp lực tương đương cao trào, hoặc không có phản ứng. Chỉ bác bỏ lần ST đó, không làm mất cấu trúc.
    AR (định nghĩa đầy đủ: docs/event-definitions.md)
        ứng viên: sau SC hoặc BC, phản ứng ngược chiều với biên độ lớn, rời vùng cao trào tối thiểu 2 ATR. Volume không bắt buộc.
        xác nhận: nhịp phản ứng hoàn tất, tạo swing high (Accumulation) hoặc swing low (Distribution). Không cần ST.
        bác bỏ: mất vùng cao trào, hết thời gian mà chưa tạo swing, hoặc SC / BC bị bác bỏ.
    LPS (định nghĩa đầy đủ: docs/event-definitions.md)
        ứng viên: sau SOS hoặc SOS nội bộ, điều chỉnh về hỗ trợ, volume và biên độ giảm, hỗ trợ giữ hoặc chỉ thủng nhẹ.
        xác nhận: giá đảo chiều tăng vượt đỉnh phiên ứng viên, volume cao hơn phiên ứng viên (hoặc khóa trần).
        bác bỏ: close sâu quá 3% dưới hỗ trợ, quá 4 close liên tiếp dưới hỗ trợ, phiên giảm cung mạnh, khóa sàn, hoặc không có phản ứng.
    SC (định nghĩa đầy đủ: docs/event-definitions.md)
        ứng viên: bối cảnh giảm + biên độ giảm lớn + volume đột biến; hấp thụ cung cùng phiên là bằng chứng, không bắt buộc.
        xác nhận: giá không giảm đáng kể rồi phản ứng tăng mạnh, có AR, hoặc ổn định với volume giảm (chỉ khi có hấp thụ cùng phiên).
        bác bỏ: close thủng đáy ứng viên quá 1 ATR, hoặc hết hạn không có phản ứng. AR, ST theo trạng thái của SC.
    PS (định nghĩa đầy đủ: docs/event-definitions.md)
        ứng viên: bối cảnh giảm, vùng đáy mới, volume và biên độ lớn, có dấu hiệu cầu, không khóa sàn; phải có phản ứng tăng trong 5 phiên.
        xác nhận: SC mới đã xác nhận, cách 3 đến 40 phiên, đáy thấp hơn low PS; mỗi SC một PS (ứng viên gần SC nhất).
        bác bỏ: không có phản ứng, thủng sâu trước phản ứng, có ứng viên gần SC hơn, không có SC trong cửa sổ, hoặc SC bị bác bỏ.
    BC (định nghĩa đầy đủ: docs/event-definitions.md), đối xứng với SC
        ứng viên: bối cảnh tăng + biên độ tăng lớn + volume đột biến; dấu hiệu cung cùng phiên là bằng chứng, không bắt buộc.
        xác nhận: giá không tăng đáng kể rồi phản ứng giảm mạnh, có AR, hoặc ngừng tăng với volume giảm (chỉ khi có dấu hiệu cung cùng phiên).
        bác bỏ: close vượt đỉnh ứng viên quá 0,5 ATR, hoặc hết hạn không có phản ứng. AR(d), ST(d) theo trạng thái của BC.
    Re-accumulation của range (định nghĩa đầy đủ: docs/stage-definitions.md)
        Candidate: có Markup trước đó (`_prior_markup`, dùng chung với Distribution), hình thành range, cấu trúc tăng chưa bị phá.
        Developing, Confirmed như Accumulation.
        Không mặc định Markup + range = Re-accumulation: `leaning` ghi nghiêng về Re-accumulation hay Distribution.
    Distribution của range (định nghĩa đầy đủ: docs/stage-definitions.md)
        Candidate: có Markup trước đó (`_prior_markup`), đà tăng yếu đi, cung xuất hiện. Developing: TR duy trì, nhịp tăng yếu, cung áp đảo, thất bại ở kháng cự.
        Confirmed: phá hỗ trợ có volume và spread xác nhận, LH-LL; không đồng nghĩa Markdown đã xác nhận. Sự kiện chỉ là bằng chứng.
    Accumulation của range (định nghĩa đầy đủ: docs/stage-definitions.md)
        Candidate: có Markdown trước đó, range hình thành, cung yếu đi. Developing: TR duy trì, hấp thụ cung, cầu tăng.
        Confirmed: SOS hoặc breakout, cầu chiếm ưu thế, giữ hỗ trợ hoặc có LPS, HH-HL. Sự kiện chỉ là bằng chứng.
    SOS (định nghĩa đầy đủ: docs/event-definitions.md)
        ứng viên: nến tăng mạnh, volume cao, vượt resistance (breakout, reclaim) hoặc vượt đỉnh swing trong range (nội bộ).
        xác nhận: follow-through trong 3 phiên. bác bỏ: quay lại dưới mức đã vượt trong 3 phiên; sau xác nhận, close dưới giữa range (SOS nội bộ: dưới support).
        phiên đạt ngưỡng trong cùng nhịp được gộp. SOS của nhật ký không đạt định nghĩa thì bác bỏ trong lớp này.
    SOW (định nghĩa đầy đủ: docs/event-definitions.md), đối xứng với SOS
        ứng viên: nến giảm mạnh, volume cao, thủng support (breakdown) hoặc đáy swing trong range (nội bộ); dạng chuỗi khóa sàn khi breakdown.
        xác nhận: follow-through 3 phiên. bác bỏ: lấy lại mức đã thủng trong 3 phiên; sau xác nhận, close trên giữa range (nội bộ: trên resistance).
    LPSY (định nghĩa đầy đủ: docs/event-definitions.md), đối xứng với LPS
        ứng viên: sau SOW, hồi về kháng cự, volume và biên độ giảm, kháng cự giữ hoặc chỉ bị vượt nhẹ.
        xác nhận: nến giảm dưới đáy phiên ứng viên, volume cao hơn (hoặc khóa sàn). bác bỏ: vượt quá 3% hoặc quá 4 close trên kháng cự,
        phiên tăng cầu mạnh, khóa trần, hoặc không có phản ứng.
    UT, UTAD (định nghĩa đầy đủ: docs/event-definitions.md), đối xứng với Spring
        ứng viên: vượt resistance, có dấu hiệu từ chối giá cao. xác nhận: quay lại dưới resistance trong 5 phiên, rồi có phiên cung,
        giảm 2 ATR từ đỉnh, hoặc close dưới giữa range. bác bỏ: breakout, đỉnh mới, không có yếu kém; sau xác nhận close vượt đỉnh.
        UTAD khi có Markup trước range và range đã qua pha B (đã có upthrust xác nhận, hoặc range xác nhận từ 30 phiên); còn lại là UT.
    Sự kiện khác: lấy từ lịch sử trạng thái sẵn có của `lifecycle`.
    Dải pha A đến E chỉ vẽ cho range đang là Accumulation; sự kiện chỉ định mốc khi có, xem `_accumulation_phases`.
"""
from __future__ import annotations

from bisect import bisect_right
from collections.abc import Callable
from dataclasses import dataclass, field, replace
from typing import Any

import numpy as np
import pandas as pd

from wyckoff.config import Config, RevisionConfig
from wyckoff.detectors.events import _candidate, _follow_through, _make_event, _rounded, floor_days
from wyckoff.detectors.lifecycle import base_event_id
from wyckoff.detectors.models import Event, EventStatus, EventType, StatusChange, Swing, TradingRange
from wyckoff.detectors.structure import _weakness
from wyckoff.detectors.swings import find_swings
from wyckoff.fmt import vn_g, vn_num, vn_ts
from wyckoff.indicators.ticks import tick_size
from wyckoff.phases import PhaseResult, PhaseSegment, _segments
from wyckoff.stages import MARKDOWN, MARKUP, StageResult

POTENTIAL = "potential"
CONFIRMED = "confirmed"
REJECTED = "rejected"
DEVELOPING = "developing"     # chỉ dùng cho Accumulation của range
PHASE_POTENTIAL = "potential"
PHASE_LETTERS = ("A", "B", "C", "D", "E")

STATUS_VN = {POTENTIAL: "tiềm năng", DEVELOPING: "đang hình thành", CONFIRMED: "xác nhận", REJECTED: "bác bỏ"}
_FROM_EVENT_STATUS = {
    EventStatus.DETECTED: POTENTIAL, EventStatus.CANDIDATE: POTENTIAL, EventStatus.CONFIRMED: CONFIRMED,
    EventStatus.INVALIDATED: REJECTED, EventStatus.REVISED: REJECTED,
}
_EPS = 1e-9


@dataclass(frozen=True)
class Verdict:
    status: str
    idx: int          # phiên trạng thái bắt đầu có hiệu lực (đã biết tại phiên này)
    date: pd.Timestamp
    reason: str = ""


REDISTRIBUTION = "Re-distribution"
DISTRIBUTION_TYPES = ("Distribution", REDISTRIBUTION)     # cấu trúc phía cung: sau Markup và sau Markdown


def structure_title(structure_type: str, level: str) -> str:
    """Tên hiển thị của cấu trúc còn hiệu lực, dùng chung cho dashboard và diễn giải. Chưa xác nhận đều gọi là đang hình thành;
    mức Candidate hay Developing vẫn xem được ở phần bằng chứng."""
    return structure_type if level == CONFIRMED else f"{structure_type.replace('Initial ', '')} đang hình thành"


def _final(history: tuple[Verdict, ...]) -> str:
    return history[-1].status


def _at(history: tuple[Verdict, ...], i: int) -> str | None:
    cur = None
    for v in history:
        if v.idx > i:
            break
        cur = v.status
    return cur


@dataclass(frozen=True)
class Condition:
    """Một điều kiện xác nhận Markdown, đánh giá tại một phiên bằng dữ liệu đến phiên đó."""
    key: str
    label: str
    met: bool
    detail: str


@dataclass(frozen=True)
class TrendHypothesis:
    """Một đoạn Markdown / Markup của `classify_stages`, kèm mức độ chắc chắn theo dữ liệu về sau."""
    stage: str
    source: str                   # range_exit | sma
    start_idx: int
    start_date: pd.Timestamp
    end_idx: int                  # phiên cuối của đoạn trong nhật ký
    end_date: pd.Timestamp
    range_id: int | None
    reference: float              # mốc đo khoảng cách xác nhận
    opposite: float | None        # biên đối diện của range
    history: tuple[Verdict, ...]
    conditions: tuple[Condition, ...] = ()   # điều kiện tại phiên xác nhận, hoặc phiên cuối đã xét
    supporting: tuple[str, ...] = ()         # Markdown: SOW, LPSY; Markup: SOS, LPS. Chỉ là sự kiện hỗ trợ
    state: str | None = None                 # Markup: Early, Established, Extended, Weakening; không phải pha Wyckoff

    @property
    def status(self) -> str:
        return _final(self.history)

    def status_at(self, i: int) -> str | None:
        return _at(self.history, i)

    @property
    def reason(self) -> str:
        return self.history[-1].reason

    def to_dict(self) -> dict[str, Any]:
        return {
            "stage": self.stage, "status": self.status, "source": self.source, "range_id": self.range_id,
            "since": f"{self.start_date:%Y-%m-%d}", "reason": self.reason, "reference": round(self.reference, 2),
            "conditions": [c.__dict__ for c in self.conditions], "supporting": list(self.supporting), "state": self.state,
            "history": [{"status": v.status, "date": f"{v.date:%Y-%m-%d}", "reason": v.reason} for v in self.history],
        }


@dataclass(frozen=True)
class RangeVerdict:
    """Mức Accumulation hoặc Re-accumulation của một range: tiềm năng (Candidate), developing, xác nhận, bác bỏ."""
    range_id: int
    structure_type: str           # Initial Accumulation | Accumulation | Re-accumulation | Distribution | Re-distribution
    start_idx: int
    end_idx: int                  # hồi cứu: phiên trước khi Markup bắt đầu, hoặc hết range / phiên xác nhận
    history: tuple[Verdict, ...]
    conditions: tuple[Condition, ...] = ()   # tại phiên xác nhận, hoặc phiên cuối đã xét
    supporting: tuple[str, ...] = ()         # sự kiện làm bằng chứng, không bắt buộc
    demand_idx: int | None = None            # phiên đầu tiên cầu bắt đầu kiểm soát, không cần SOS (mốc pha D)
    leaning: str | None = None               # chỉ với range sau Markup: Re-accumulation | Distribution | chưa rõ
    watch_end: pd.Timestamp | None = None    # phiên cuối còn đánh giá; sau đó `conditions` không còn cập nhật
    # Dải giai đoạn trên biểu đồ hồi cứu (docs/stage-definitions.md): Accumulation từ SC tới LPS đầu tiên, Distribution từ BC
    # tới LPSY đầu tiên; thiếu sự kiện thì về start_idx / end_idx. Chỉ để vẽ.
    band_start_idx: int | None = None
    band_end_idx: int | None = None

    @property
    def band(self) -> tuple[int, int]:
        """(đầu, cuối) của dải giai đoạn. LPS / LPSY nằm giữa range không cắt ngắn dải: cuối dải là mốc muộn hơn
        giữa LPS / LPSY đầu tiên và `end_idx` (trước Markup / Markdown)."""
        return (self.start_idx if self.band_start_idx is None else self.band_start_idx,
                self.end_idx if self.band_end_idx is None else max(self.band_end_idx, self.end_idx))

    def active_on(self, date: pd.Timestamp) -> bool:
        return self.watch_end is None or date <= self.watch_end

    def evidence(self, rc: RevisionConfig) -> dict[str, Any]:
        """Độ đầy đủ của bằng chứng, không phải xác suất: tỷ lệ xác nhận theo mức này gần bằng dữ liệu xáo trộn (docs/stage-definitions.md)."""
        met, total = sum(c.met for c in self.conditions), len(self.conditions)
        ratio = met / total if total else 0.0
        level = "cao" if ratio >= rc.evidence_high else "trung bình" if ratio >= rc.evidence_medium else "thấp"
        return {"met": met, "total": total, "level": level}

    @property
    def is_reaccumulation(self) -> bool:
        return self.structure_type == "Re-accumulation"

    @property
    def is_distribution(self) -> bool:
        """Cấu trúc phía cung: Distribution (sau Markup) hoặc Re-distribution (sau Markdown)."""
        return self.structure_type in DISTRIBUTION_TYPES

    @property
    def is_redistribution(self) -> bool:
        return self.structure_type == REDISTRIBUTION

    @property
    def status(self) -> str:
        return _final(self.history)

    def status_at(self, i: int) -> str | None:
        return _at(self.history, i)

    @property
    def label(self) -> str | None:
        """Tên hiển thị theo trạng thái; đã bác bỏ -> None."""
        return {CONFIRMED: self.structure_type, DEVELOPING: f"{self.structure_type} (đang hình thành)",
                POTENTIAL: f"{self.structure_type} (tiềm năng)"}.get(self.status)

    def to_dict(self) -> dict[str, Any]:
        return {"level": self.status, "structure_type": self.structure_type, "label": self.label, "since": f"{self.history[0].date:%Y-%m-%d}",
                "reason": self.history[-1].reason, "conditions": [c.__dict__ for c in self.conditions], "supporting": list(self.supporting),
                "leaning": self.leaning}


@dataclass
class RevisionResult:
    hypotheses: list[TrendHypothesis]
    events: list[Event]                       # Spring, Spring Test, LPS, SC, PS, AR, ST theo định nghĩa mới, đã từng xác nhận
    candidates: list[Event]                   # các trường hợp chưa / không xác nhận
    assessments: dict[str, tuple[Verdict, ...]]   # event_id -> lịch sử tiềm năng / xác nhận / bác bỏ
    phase_series: pd.DataFrame                # pha hồi cứu mỗi phiên
    phase_segments: list[PhaseSegment]
    labels: dict[str, str] = field(default_factory=dict)   # event_id -> tên hiển thị
    range_verdicts: dict[int, RangeVerdict] = field(default_factory=dict)
    distribution_verdicts: dict[int, RangeVerdict] = field(default_factory=dict)
    breaks: dict[int, int] = field(default_factory=dict)   # range_id -> phiên phá biên, sớm hơn phiên xác nhận thoát (`phase_e_first_break`)

    def primary_of(self, range_id: int | None) -> tuple[RangeVerdict | None, bool]:
        """Cấu trúc đại diện của range (Accumulation, Re-accumulation hoặc Distribution) và cờ đã phân định."""
        return _primary_verdict(self.range_verdicts.get(range_id), self.distribution_verdicts.get(range_id))

    def contested(self, range_id: int | None) -> bool:
        """Cả hai phía cùng còn hiệu lực, cùng mức và chưa phân định: không gọi tên phía nào."""
        return _contested(self.range_verdicts.get(range_id), self.distribution_verdicts.get(range_id))

    def live_structure(self, range_id: int | None, date: pd.Timestamp) -> RangeVerdict | None:
        """Cấu trúc đại diện đã phân định, từ mức tiềm năng trở lên, còn được đánh giá tại `date`."""
        v, decided = self.primary_of(range_id)
        return v if v is not None and decided and v.status in (POTENTIAL, DEVELOPING, CONFIRMED) and v.active_on(date) else None

    def market_view(self, range_id: int | None, in_range: bool, date: pd.Timestamp) -> dict[str, Any]:
        """Tách hai khái niệm: Market State (Accumulation, Markup, Distribution, Markdown) và Market Structure
        (Trading Range, Re-accumulation...). Re-accumulation là cấu trúc nằm trong trạng thái Markup."""
        live, decided = self.primary_of(range_id) if range_id is not None else (None, True)
        hyp = self.hypothesis_on(date)
        if in_range:
            if live is not None and not decided:
                sides = "Re-accumulation hay Distribution" if live.is_reaccumulation else f"Accumulation hay {REDISTRIBUTION}"
                return {"state": None, "structure": f"Trading Range, chưa phân định {sides}", "leaning": live.leaning}
            if live is not None and live.is_redistribution:
                return {"state": MARKDOWN, "structure": live.label, "leaning": live.leaning}
            if live is not None and live.is_distribution:
                return {"state": "Distribution", "structure": "Trading Range", "leaning": live.leaning}
            if live is not None and live.is_reaccumulation:
                return {"state": MARKUP, "structure": live.label, "leaning": live.leaning}
            if live is not None:
                return {"state": "Accumulation", "structure": "Trading Range", "leaning": None}
            return {"state": None, "structure": "Trading Range", "leaning": None}
        if hyp is not None and hyp.status != REJECTED:
            return {"state": hyp.stage, "structure": None, "leaning": None}
        return {"state": None, "structure": None, "leaning": None}

    def accumulation_of(self, range_id: int | None) -> RangeVerdict | None:
        """Range đang được xác nhận là Accumulation theo dữ liệu đến phiên cuối (đã bác bỏ -> None)."""
        v = self.range_verdicts.get(range_id)
        return v if v is not None and v.status == CONFIRMED else None

    def status_of(self, e: Event) -> str:
        hist = self.assessments.get(e.event_id)
        return _final(hist) if hist else event_status(e)

    def hypothesis_of_range(self, range_id: int) -> TrendHypothesis | None:
        return next((h for h in self.hypotheses if h.range_id == range_id and h.source == "range_exit"), None)

    def hypothesis_on(self, date: pd.Timestamp) -> TrendHypothesis | None:
        return next((h for h in self.hypotheses if h.start_date <= date <= h.end_date), None)

    def changes(self, limit: int = 8) -> list[dict[str, Any]]:
        """Các lần nhãn được xác nhận hoặc bác bỏ gần nhất: xu hướng, sự kiện mới, và mọi sự kiện đã xác nhận rồi bị bác bỏ."""
        rows: list[tuple[pd.Timestamp, int, str, str, str]] = []
        for h in self.hypotheses:
            rows += [(v.date, v.idx, f"{h.stage} từ {vn_ts(h.start_date)}", v.status, v.reason)
                     for v in h.history if v.status != POTENTIAL or v.idx > h.start_idx]   # tiềm năng sau mốc đầu: giả thuyết được mở lại
        for rv in list(self.range_verdicts.values()) + list(self.distribution_verdicts.values()):
            rows += [(v.date, v.idx, f"TR#{rv.range_id} là {rv.structure_type}", v.status, v.reason) for v in rv.history]
        for e in self.events:
            rows += [(v.date, v.idx, f"{_event_name(e)} {vn_ts(e.date)}", v.status, v.reason)
                     for v in self.assessments.get(e.event_id, ()) if v.status != POTENTIAL]
        own = {e.event_id for e in self.events}
        for eid, hist in self.assessments.items():
            if eid in own or len(hist) < 2 or hist[-1].status != REJECTED or not any(v.status == CONFIRMED for v in hist):
                continue
            if hist[-1].reason.startswith("không đạt định nghĩa"):
                continue       # sự kiện của nhật ký không đạt định nghĩa mới: chưa từng là sự kiện đó, không phải một lần bác bỏ
            rows.append((hist[-1].date, hist[-1].idx, self.labels.get(eid, eid), REJECTED, hist[-1].reason))
        rows.sort(key=lambda r: (r[1], r[3]), reverse=True)
        return [{"date": f"{d:%Y-%m-%d}", "subject": s, "status": st, "reason": why} for d, _, s, st, why in rows[:limit]]


def event_status(e: Event) -> str:
    return _FROM_EVENT_STATUS[e.status]


def _event_name(e: Event) -> str:
    if e.kind in (EventType.SOS, EventType.SOW) and e.details.get("scope") == "internal":
        return f"{e.kind.value} nội bộ"
    return {"extended": "Spring kéo dài", "quick": "Spring hồi phục nhanh"}.get(e.details.get("spring_type", ""), e.kind.value)


# ---------------------------------------------------------------- Markdown / Markup

class _MarkdownTest:
    """5 điều kiện xác nhận Markdown tại phiên t. `b`: phiên close đầu tiên dưới hỗ trợ. Chỉ dùng dữ liệu <= t."""

    def __init__(self, df: pd.DataFrame, swings: list[Swing], events: list[Event], cfg: Config) -> None:
        r = _rounded(df, cfg.indicators.ratio_decimals)
        self.rc = cfg.revision
        self.close = df["close"].to_numpy(dtype=float)
        self.open = df["open"].to_numpy(dtype=float)
        self.vr = r["vol_ratio"].to_numpy(dtype=float)
        self.spread = r["spread_atr"].to_numpy(dtype=float)
        self.cp = r["close_pos"].to_numpy(dtype=float)
        self.highs = sorted((s for s in swings if s.kind == "high"), key=lambda s: s.idx)
        self.lows = sorted((s for s in swings if s.kind == "low"), key=lambda s: s.idx)
        # confirmed_idx = idx + right nên cũng tăng dần: cắt bằng bisect thay vì lọc cả danh sách mỗi phiên
        self._high_conf = [s.confirmed_idx for s in self.highs]
        self._low_conf = [s.confirmed_idx for s in self.lows]
        self.sos_conf = sorted((e.confirmed_idx, e.date) for e in events if e.kind == EventType.SOS)
        self.cfg = cfg

    def _known_highs(self, t: int) -> list[Swing]:
        return self.highs[:bisect_right(self._high_conf, t)]

    def _known_lows(self, t: int) -> list[Swing]:
        return self.lows[:bisect_right(self._low_conf, t)]

    def last_low_before(self, t: int) -> float | None:
        known = self._known_lows(t)
        return known[-1].price if known else None

    def structure_ready(self, t: int, b: int | None, support: float) -> bool:
        """Lọc nhanh hai điều kiện đầu, tránh tính ba điều kiện còn lại ở mỗi phiên."""
        if b is None or self.close[t] >= support - _EPS:
            return False
        n_lh, seq_h = self._descending(self._known_highs(t), b)
        n_ll, _ = self._descending(self._known_lows(t), b)
        return n_lh >= self.rc.md_min_lower_highs and n_ll >= self.rc.md_min_lower_lows and self.close[t] <= seq_h[-1].price + _EPS

    def _descending(self, pivots: list[Swing], b: int) -> tuple[int, list[Swing]]:
        """Số pivot tạo từ phiên b trở đi, nếu cả chuỗi (kèm pivot ngay trước b) giảm dần; không giảm dần -> 0."""
        new = [s for s in pivots if s.idx >= b]
        before = [s for s in pivots if s.idx < b][-1:]
        seq = before + new
        ok = all(y.price < x.price - _EPS for x, y in zip(seq, seq[1:]))
        return (len(new) if ok else 0), seq

    def evaluate(self, t: int, b: int | None, support: float) -> tuple[Condition, ...]:
        c = self.close
        rc = self.rc
        if b is None:
            pending = "chưa có close dưới hỗ trợ"
            return (
                Condition("breakdown", "Phá vỡ hỗ trợ", False, f"chưa có close dưới {vn_num(support)}"),
                Condition("lh_ll", "Cấu trúc LH–LL", False, pending), Condition("weak_rally", "Nhịp hồi yếu", False, pending),
                Condition("supply", "Cung áp đảo cầu", False, pending), Condition("no_demand", "Không có cầu đủ mạnh", False, pending),
            )
        below = c[t] < support - _EPS
        breakdown = Condition("breakdown", "Phá vỡ hỗ trợ", bool(below),
                              f"close {vn_num(c[t])} so với hỗ trợ {vn_num(support)}, thủng từ {vn_num(c[b])}")
        highs = self._known_highs(t)
        lows = self._known_lows(t)
        n_lh, seq_h = self._descending(highs, b)
        n_ll, _ = self._descending(lows, b)
        last_high = seq_h[-1].price if n_lh else None
        intact = last_high is None or c[t] <= last_high + _EPS
        structure = Condition("lh_ll", "Cấu trúc LH–LL", n_lh >= rc.md_min_lower_highs and n_ll >= rc.md_min_lower_lows and intact,
                              f"{n_lh} đỉnh thấp hơn, {n_ll} đáy thấp hơn sau khi thủng" + ("" if intact else ", close đã vượt đỉnh gần nhất"))
        return breakdown, structure, self._weak_rally(highs, b, t), self._supply(b, t), self._no_demand(highs, b, t)

    def _weak_rally(self, highs: list[Swing], b: int, t: int) -> Condition:
        label = "Nhịp hồi yếu"
        new = [s for s in highs if s.idx >= b]
        prior = [s for s in highs if s.idx < new[0].idx][-1:] if new else []
        if not new or not prior:
            return Condition("weak_rally", label, False, "chưa có nhịp hồi hoàn tất sau khi thủng")
        peak = new[-1]
        top = ([s for s in highs if s.idx < peak.idx])[-1]
        c, vr = self.close, self.vr
        low_at = top.idx + 1 + int(np.argmin(c[top.idx + 1:peak.idx + 1]))
        if low_at >= peak.idx:
            return Condition("weak_rally", label, False, "chưa tách được nhịp giảm và nhịp hồi")
        drop = top.price - c[low_at]
        retrace = (peak.price - c[low_at]) / drop if drop > 0 else np.inf
        v_rally = float(np.nanmean(vr[low_at + 1:peak.idx + 1]))
        v_drop = float(np.nanmean(vr[top.idx + 1:low_at + 1]))
        met = retrace <= self.rc.md_max_retrace + _EPS and v_rally <= v_drop + _EPS and peak.price < top.price - _EPS
        return Condition("weak_rally", label, bool(met),
                         f"hồi {vn_g(round(retrace * 100, 1))}% nhịp giảm, volume nhịp hồi {vn_num(v_rally)}x so với nhịp giảm {vn_num(v_drop)}x")

    def _supply(self, b: int, t: int) -> Condition:
        label = "Cung áp đảo cầu"
        seg = np.arange(b, t + 1)
        down = seg[self.close[seg] < self.open[seg]]
        up = seg[self.close[seg] > self.open[seg]]
        if len(down) < self.rc.md_min_side_bars or len(up) < self.rc.md_min_side_bars:
            return Condition("supply", label, False, f"chưa đủ phiên để so sánh ({len(down)} giảm, {len(up)} tăng)")
        vd, vu = float(np.nanmean(self.vr[down])), float(np.nanmean(self.vr[up]))
        sd, su = float(np.nanmean(self.spread[down])), float(np.nanmean(self.spread[up]))
        return Condition("supply", label, bool(vd > vu + _EPS and sd > su + _EPS),
                         f"phiên giảm: volume {vn_num(vd)}x, biên độ {vn_num(sd)} ATR; phiên tăng: volume {vn_num(vu)}x, biên độ {vn_num(su)} ATR")

    def _no_demand(self, highs: list[Swing], b: int, t: int) -> Condition:
        label = "Không có cầu đủ mạnh"
        sos = next((d for i, d in self.sos_conf if b <= i <= t), None)
        if sos is not None:
            return Condition("no_demand", label, False, f"có SOS {vn_ts(sos)}")
        for i in range(b, t + 1):
            if not _is_demand(i, self.vr, self.cp, self.open, self.close, self.cfg):
                continue
            known = self._known_highs(i)
            if known and self.close[i] > known[-1].price + _EPS:
                return Condition("no_demand", label, False, f"phiên demand close {vn_num(self.close[i])} vượt đỉnh gần nhất")
        return Condition("no_demand", label, True, "không có SOS, không có phiên demand vượt đỉnh gần nhất")


class _SideStats:
    """Trung bình volume, biên độ của phiên tăng / phiên giảm trên đoạn [a, b], O(1) nhờ tổng tích lũy."""

    def __init__(self, df: pd.DataFrame, cfg: Config) -> None:
        r = _rounded(df, cfg.indicators.ratio_decimals)
        vr = np.nan_to_num(r["vol_ratio"].to_numpy(dtype=float))
        sa = np.nan_to_num(r["spread_atr"].to_numpy(dtype=float))
        o, c = df["open"].to_numpy(dtype=float), df["close"].to_numpy(dtype=float)
        self.min_bars = cfg.revision.md_min_side_bars
        self.tables: dict[tuple[str, str], np.ndarray] = {}
        for side, mask in (("up", c > o), ("down", c < o)):
            for what, values in (("n", np.ones(len(c))), ("vr", vr), ("sa", sa)):
                self.tables[(side, what)] = np.r_[0.0, np.cumsum(values * mask)]

    def mean(self, side: str, what: str, a: int, b: int) -> float | None:
        """Không đủ phiên -> None."""
        if a > b:
            return None
        n = self.tables[(side, "n")][b + 1] - self.tables[(side, "n")][a]
        return None if n < self.min_bars else float((self.tables[(side, what)][b + 1] - self.tables[(side, what)][a]) / n)


def _watch_stop(close: np.ndarray, x: int, support: float, resistance: float, window: int, limit: int) -> int:
    """Phiên cuối còn đánh giá range đã thoát xuống: `window` phiên kể từ phiên `x` hoặc phiên cuối close còn trong range.
    Giá còn trong range thì range còn được đánh giá. Chỉ dùng close đến phiên đang xét nên không nhìn trước."""
    deadline = x + window
    t = x
    while t <= min(deadline, limit):
        if support - _EPS <= close[t] <= resistance + _EPS:
            deadline = t + window
        t += 1
    return min(deadline, limit)


def _ascending_run(pivots: list[Swing], b: int) -> int:
    """Số pivot tăng dần liên tiếp tính từ pivot mới nhất, chỉ đếm pivot tạo từ phiên b trở đi, so với pivot ngay trước đó."""
    seq = [s for s in pivots if s.idx < b][-1:] + [s for s in pivots if s.idx >= b]
    run = 0
    for x, y in zip(reversed(seq[:-1]), reversed(seq[1:])):
        if y.price <= x.price + _EPS:
            break
        run += 1
    return run


class _MarkupTest:
    """Điều kiện Markup tại phiên t (docs/stage-definitions.md). `b`: phiên close đầu tiên trên kháng cự. Chỉ dùng dữ liệu <= t."""

    def __init__(self, df: pd.DataFrame, stats: _SideStats, cfg: Config) -> None:
        # Pivot ngắn hơn biên range: xu hướng tăng theo bậc thang có nhịp điều chỉnh ngắn, pivot dài bỏ sót các đỉnh, đáy đó
        k = cfg.revision.mk_pivot_bars
        swings = find_swings(df, replace(cfg.swings, left=k, right=k), source=cfg.ranges.pivot_source)
        self.c = df["close"].to_numpy(dtype=float)
        self.atr = df["atr"].to_numpy(dtype=float)
        self.dates = df.index
        self.stats = stats
        self.rc = cfg.revision
        self.window = cfg.revision.acc_window
        self.highs = sorted((s for s in swings if s.kind == "high"), key=lambda s: s.idx)
        self.lows = sorted((s for s in swings if s.kind == "low"), key=lambda s: s.idx)
        self._high_conf = [s.confirmed_idx for s in self.highs]
        self._low_conf = [s.confirmed_idx for s in self.lows]

    def known(self, t: int) -> tuple[list[Swing], list[Swing]]:
        return self.highs[:bisect_right(self._high_conf, t)], self.lows[:bisect_right(self._low_conf, t)]

    def evaluate(self, t: int, b: int | None, res: float | None, base: str | None) -> tuple[Condition, ...]:
        c, rc, st = self.c, self.rc, self.stats
        prior = Condition("prior_structure", "Có nền giá trước đó", base is not None, base or "chưa có Trading Range làm nền")
        if base is None or b is None or res is None:
            why = "chưa có nền giá" if base is None else f"chưa có close trên kháng cự {vn_num(res)}"
            return (prior, Condition("breakout", "Phá vỡ kháng cự", False, why))
        highs, lows = self.known(t)
        floor_b = res * (1 - rc.lps_max_depth)
        breakout = Condition("breakout", "Phá vỡ kháng cự", c[t] > floor_b - _EPS, f"từ close đầu tiên trên {vn_num(res)}, hiện {vn_num(c[t])}")
        a = max(b, t - self.window + 1)
        vu, vd, su, sd = st.mean("up", "vr", a, t), st.mean("down", "vr", a, t), st.mean("up", "sa", a, t), st.mean("down", "sa", a, t)
        text = "chưa đủ phiên tăng" if vu is None else (f"phiên tăng volume {vn_num(vu)}x, biên độ {vn_num(su)} ATR" + ("" if vd is None else f"; phiên giảm {vn_num(vd)}x, {vn_num(sd)} ATR"))
        expansion = Condition("demand", "Cầu mở rộng", bool(vu is not None and (vd is None or (vu >= vd - _EPS and su >= sd - _EPS))), text)
        before = [s.price for s in highs if s.idx < b]
        lh_ok = bool(before) and c[t] > before[-1] + _EPS
        breaks = Condition("breaks_lh", "Phá đỉnh cấu trúc trước đó", lh_ok, "chưa có đỉnh trước" if not before else f"đỉnh trước {vn_num(before[-1])}")
        low_b = c[b:t + 1].min()
        kept = Condition("maintained", "Breakout được duy trì", low_b >= floor_b - _EPS, f"close thấp nhất sau breakout {vn_num(low_b)}")
        if rc.mk_reclaim_resets and not kept.met:
            # Thủng quá ngưỡng rồi close lấy lại kháng cự: breakout được thiết lập lại, tính từ lần lấy lại gần nhất
            k = b + int(np.flatnonzero(c[b:t + 1] < floor_b - _EPS)[-1])
            back = np.flatnonzero(c[k + 1:t + 1] > res + _EPS)
            day = f"{self.dates[k]:%d/%m/%Y}"
            kept = (Condition("maintained", "Breakout được duy trì", True,
                              f"close {vn_num(c[k])} ngày {day} thủng quá {vn_g(rc.lps_max_depth * 100)}%, "
                              f"lấy lại kháng cự {vn_num(res)} ngày {self.dates[k + 1 + int(back[0])]:%d/%m/%Y}")
                    if back.size else
                    Condition("maintained", "Breakout được duy trì", False,
                              f"close {vn_num(c[k])} ngày {day} thủng quá {vn_g(rc.lps_max_depth * 100)}%, chưa lấy lại kháng cự {vn_num(res)}"))
        n_hh, n_hl = _ascending_run(highs, b), _ascending_run(lows, b)
        pair = Condition("hh_hl", "Hình thành HH–HL", n_hh >= 1 and n_hl >= 1, f"{n_hh} đỉnh cao hơn, {n_hl} đáy cao hơn liên tiếp")
        supply = Condition("supply_weak", "Điều chỉnh yếu về cung", bool(vd is None or (vu is not None and vd <= vu + _EPS and sd <= su + _EPS)),
                           "rất ít phiên giảm" if vd is None else f"phiên giảm volume {vn_num(vd)}x, biên độ {vn_num(sd)} ATR")
        multi = Condition("hh_hl_multi", "HH–HL qua nhiều nhịp", n_hh >= rc.mk_min_swings and n_hl >= rc.mk_min_swings, f"cần tối thiểu {rc.mk_min_swings} đỉnh và {rc.mk_min_swings} đáy")
        last_low = lows[-1].price if lows and lows[-1].idx >= b else None
        holds = c[t] >= floor_b - _EPS and (last_low is None or c[t] >= last_low - _EPS)
        support = Condition("support", "Giữ hỗ trợ cấu trúc", bool(holds), "hỗ trợ " + vn_num(res if last_low is None else last_low))
        dominance = Condition("dominance", "Cầu tiếp tục chiếm ưu thế", bool(vu is not None and (vd is None or vu > vd + _EPS)), text)
        return prior, breakout, expansion, breaks, kept, pair, supply, multi, support, dominance

    def state(self, t: int, b: int | None, status: str) -> str | None:
        """Trạng thái vận động để phân tích, không phải pha Wyckoff. Chỉ có khi đã có breakout."""
        if b is None:
            return None
        if status not in (DEVELOPING, CONFIRMED):
            return "Early Markup"
        c, st = self.c, self.stats
        highs, lows = self.known(t)
        new_highs = [s for s in highs if s.idx >= b]
        lower_high = len(new_highs) >= 2 and new_highs[-1].price < new_highs[-2].price - _EPS
        lost_low = bool(lows) and lows[-1].idx >= b and c[t] < lows[-1].price - _EPS
        a = max(b, t - self.window + 1)
        vu, vd, su, sd = st.mean("up", "vr", a, t), st.mean("down", "vr", a, t), st.mean("up", "sa", a, t), st.mean("down", "sa", a, t)
        supply_up = None not in (vu, vd, su, sd) and vd > vu + _EPS and sd > su + _EPS
        if lower_high or lost_low or supply_up:
            return "Markup Weakening"
        if status != CONFIRMED:
            return "Early Markup"
        grown = not np.isnan(self.atr[b]) and self.atr[t] >= self.rc.mk_extended_atr * self.atr[b]
        return "Extended Markup" if t - b >= self.rc.mk_extended_bars or grown else "Established Markup"


def _trend_hypotheses(
    df: pd.DataFrame, stages: StageResult, ranges: list[TradingRange], events: list[Event], swings: list[Swing],
    distribution: list[Event], cfg: Config, later: list[Event] = (),
) -> list[TrendHypothesis]:
    rc = cfg.revision
    close = df["close"].to_numpy(dtype=float)
    sma = df["sma"].to_numpy(dtype=float)
    atr = df["atr"].to_numpy(dtype=float)
    dates = df.index
    last = len(df) - 1
    exit_at = {r.end_confirmed_idx: r for r in ranges if r.end_confirmed_idx is not None}
    reclaim_conf = {(e.range_id, e.confirmed_idx) for e in events if e.kind == EventType.SOS and e.details.get("reclaim")}
    md_test = _MarkdownTest(df, swings, events, cfg)
    mk_test = _MarkupTest(df, _SideStats(df, cfg), cfg)
    up_events = sorted((e for e in list(events) + list(later) if e.kind in (EventType.SOS, EventType.LPS)
                        and (e.kind != EventType.LPS or e.details.get("lps_definition"))), key=lambda e: e.confirmed_idx)
    support_events = sorted((e for e in distribution if e.kind in (EventType.SOW, EventType.LPSY)), key=lambda e: e.confirmed_idx)
    out: list[TrendHypothesis] = []
    for g in stages.segments:
        if g.stage not in (MARKDOWN, MARKUP) or g.range_id is not None:
            continue
        down = g.stage == MARKDOWN
        a, b = g.start_idx, g.end_idx
        rng = exit_at.get(a)
        from_range = rng is not None and rng.exit_direction == ("down" if down else "up")
        if from_range:
            ref, opp, rid = (rng.support, rng.resistance, rng.range_id) if down else (rng.resistance, rng.support, rng.range_id)
            opening = f"TR#{rid} thoát {'xuống' if down else 'lên'} {vn_ts(dates[a])}, chờ xác nhận"
        else:
            ref, opp, rid = (close[a] if np.isnan(sma[a]) else float(sma[a])), None, None
            opening = f"{g.stage} theo SMA từ {vn_ts(dates[a])}, chờ xác nhận"

        def rejected_before(t: int) -> str | None:
            if down and close[t] >= ref - _EPS:
                return f"close {vn_num(close[t])} quay lại {'support' if from_range else 'mốc SMA'} {vn_num(ref)}"
            if not down and from_range and close[t] < opp - _EPS:
                return f"close {vn_num(close[t])} thủng support {vn_num(opp)}"
            if not down and not from_range and close[t] < ref - _EPS:
                return f"close {vn_num(close[t])} dưới mốc SMA {vn_num(ref)}"
            return None

        def rejected_after(t: int) -> str | None:
            if not from_range or not down:
                return rejected_before(t)
            if close[t] >= opp - _EPS:
                return f"close {vn_num(close[t])} vượt resistance {vn_num(opp)}"
            if (rid, t) in reclaim_conf:
                return f"SOS reclaim {vn_ts(dates[t])}"
            return None

        # Markdown: hỗ trợ là support của range, hoặc đáy swing gần nhất đã biết khi vào xu hướng theo SMA
        support = (ref if from_range else md_test.last_low_before(a)) if down else None
        first_below: int | None = None
        if down and from_range:
            first_below = a
            while first_below > 0 and close[first_below - 1] < support - _EPS:
                first_below -= 1
        conditions: tuple[Condition, ...] = ()
        last_eval: int | None = None
        # Markup: nền giá là range vừa thoát lên, hoặc range gần nhất đã kết thúc khi vào xu hướng theo SMA
        base_rng = rng if not down and from_range else None
        if not down and base_rng is None:
            base_rng = next((r for r in reversed(ranges) if r.confirmed_idx < a and 0 <= a - r.end_idx <= rc.mk_base_lookback), None)
        base = None if base_rng is None else f"TR#{base_rng.range_id}, kháng cự {vn_num(base_rng.resistance)}"
        res_up = None if base_rng is None else base_rng.resistance
        # Breakout là close đầu tiên trên kháng cự kể từ khi range kết thúc, kể cả khi xu hướng trong nhật ký bắt đầu muộn hơn
        above: int | None = None
        if res_up is not None:
            above = next((j for j in range(base_rng.end_idx, a + 1) if close[j] > res_up + _EPS), None)
        mk_level = POTENTIAL

        hist = [Verdict(POTENTIAL, a, dates[a], opening)]
        conf: int | None = None
        waiting_exit = False     # Markdown từ range đã bị bác bỏ: chờ lần thủng tiếp theo
        exit_run = 0
        for t in range(a, last + 1):
            if waiting_exit:
                if t > b:
                    break
                # Thủng lại theo cùng tiêu chí thoát range: mở lại giả thuyết, đo lại từ cú thủng này
                exit_run = exit_run + 1 if close[t] < ref - cfg.ranges.exit_atr * atr[t] else 0
                if exit_run >= cfg.ranges.exit_bars:
                    waiting_exit = False
                    first_below = t
                    while first_below > 0 and close[first_below - 1] < support - _EPS:
                        first_below -= 1
                    hist.append(Verdict(POTENTIAL, t, dates[t], f"close thủng lại support {vn_num(ref)} {cfg.ranges.exit_bars} phiên liên tiếp, chờ xác nhận"))
                continue
            if conf is None:
                if t > b:
                    break
                why = rejected_before(t) if t > a else None
                if why:
                    hist.append(Verdict(REJECTED, t, dates[t], why))
                    if down and from_range:
                        waiting_exit, exit_run = True, 0
                        continue
                    break
                if down:
                    if support is None:
                        continue
                    if first_below is None and close[t] < support - _EPS:
                        first_below = t
                    last_eval = t
                    if md_test.structure_ready(t, first_below, support):
                        conditions = md_test.evaluate(t, first_below, support)
                        if all(x.met for x in conditions):
                            conf = t
                            hist.append(Verdict(CONFIRMED, t, dates[t], "đủ 5 điều kiện: thủng hỗ trợ, LH–LL, hồi yếu, cung áp đảo, không có cầu đủ mạnh"))
                else:
                    if above is None and res_up is not None and close[t] > res_up + _EPS:
                        above = t
                    last_eval = t
                    conditions = mk_test.evaluate(t, above, res_up, base)
                    met = {x.key: x.met for x in conditions}
                    if len(conditions) > 2:
                        if met["prior_structure"] and met["maintained"] and met["hh_hl_multi"] and met["support"] and met["dominance"]:
                            conf = t
                            hist.append(Verdict(CONFIRMED, t, dates[t], "HH–HL qua nhiều nhịp, giữ hỗ trợ cấu trúc, cầu tiếp tục chiếm ưu thế"))
                        elif mk_level == POTENTIAL and met["breakout"] and met["maintained"] and met["hh_hl"] and met["supply_weak"]:
                            mk_level = DEVELOPING
                            hist.append(Verdict(DEVELOPING, t, dates[t], "breakout được duy trì, có HH–HL, điều chỉnh yếu về cung"))
            else:
                if t > conf + rc.trend_watch_bars:
                    break
                why = rejected_after(t) if t > conf else None
                if why:
                    hist.append(Verdict(REJECTED, t, dates[t], why))
                    break
        if down and conf is None and last_eval is not None:
            conditions = md_test.evaluate(last_eval, first_below, support)
        pool = support_events if down else up_events
        supporting = tuple(f"{e.kind.value} {vn_ts(e.date)}" for e in pool if a <= e.confirmed_idx <= b)
        state = None if down or hist[-1].status == REJECTED else mk_test.state(min(b, last), above, hist[-1].status)
        out.append(TrendHypothesis(g.stage, "range_exit" if from_range else "sma", a, dates[a], b, dates[b], rid,
                                   float(ref), None if opp is None else float(opp), tuple(hist), conditions, supporting, state))
    return out


# ----------------------------------------------------------------- Sự kiện mới

def _is_demand(i: int, vr: np.ndarray, cp: np.ndarray, o: np.ndarray, c: np.ndarray, cfg: Config) -> bool:
    rc = cfg.revision
    return bool(vr[i] >= rc.demand_min_vol_ratio and cp[i] >= rc.demand_min_close_pos and c[i] > o[i])


def _first_close_below(close: np.ndarray, start: int, watch: int, level_fn: Any) -> int | None:
    for t in range(start + 1, min(start + watch, len(close) - 1) + 1):
        lv = level_fn(t)
        if not np.isnan(lv) and close[t] < lv - _EPS:
            return t
    return None


def _lps_break(
    close: np.ndarray, res: float, start: int, watch: int, cfg: Config, rejection: np.ndarray | None = None
) -> tuple[int, str] | None:
    """LPS đã xác nhận bị bác bỏ khi close sâu quá `lps_max_depth` dưới resistance, hoặc quá `lps_max_bars` close liên tiếp dưới resistance.
    `rejection`: phiên từ chối giá thấp, không bị bác bỏ vì độ sâu (`lps_rejection_exempt`)."""
    rc = cfg.revision
    run = 0
    for t in range(start + 1, min(start + watch, len(close) - 1) + 1):
        if close[t] >= res - _EPS:
            run = 0
            continue
        run += 1
        if (res - close[t]) / res > rc.lps_max_depth + _EPS and not (rejection is not None and rejection[t]):
            return t, f"close {vn_num(close[t])} sâu hơn {vn_g(rc.lps_max_depth * 100)}% dưới resistance {vn_num(res)}"
        if run > rc.lps_max_bars:
            return t, f"quá {rc.lps_max_bars} close liên tiếp dưới resistance {vn_num(res)}"
    return None


def _early_start(b0: int, confirmed_idx: int, penetrating: Callable[[int], bool], enabled: bool, last: int) -> tuple[int, int | None]:
    """Phiên bắt đầu dò Spring, UT/UTAD. Mặc định là mốc b0 (đủ số phiên sau xác nhận range), và chỉ nhận cú xuyên "mới"
    (phiên trước chưa xuyên). Khi `enabled` và phiên ngay trước b0 đang xuyên, cú xuyên đó sẽ bị bỏ qua hoàn toàn;
    lùi về phiên bắt đầu thật của nó (sau phiên xác nhận range) để vẫn xét được. Trả về (phiên bắt đầu, phiên đó nếu là cú xuyên sớm).
    Chỉ đọc các phiên < b0, không nhìn trước. Dữ liệu chưa tới mốc (b0 > last) thì không lùi: trạng thái chỉ được biết từ b0."""
    if not enabled or b0 > last:
        return b0, None
    s = b0
    while s - 1 > confirmed_idx and penetrating(s - 1):
        s -= 1
    return (s, s) if s < b0 else (b0, None)


def _known_from(
    b0: int, cand: int | None, conf: int | None, fail: tuple[int, str] | None
) -> tuple[int | None, int | None, tuple[int, str] | None]:
    """Trạng thái của cú xuyên sớm chỉ được biết từ mốc b0; với cú xuyên bình thường (từ b0 trở đi) không đổi gì."""
    return (None if cand is None else max(cand, b0), None if conf is None else max(conf, b0),
            None if fail is None else (max(fail[0], b0), fail[1]))


def _shakeout_bar(bars: list[int], low: np.ndarray, volume: np.ndarray) -> int:
    """Phiên rũ bỏ của một cú xuyên: low thấp nhất; bằng nhau thì volume lớn hơn, rồi phiên sớm hơn."""
    return min(bars, key=lambda j: (low[j], -volume[j], j))


def _below_support_test(
    b: int, parent: Event, later_scs: list[Event], sup: float, tick: float, limit: int, next_range: int, conf_md: int | None,
    low: np.ndarray, c: np.ndarray, cp: np.ndarray, vr: np.ndarray, o: np.ndarray, atr_ref: np.ndarray, cfg: Config,
) -> dict[str, Any]:
    """Spring Test xuyên hỗ trợ (`spring_test_below_support`): cú xuyên bắt đầu ở b sau một Spring đã xác nhận, đáy giữ trên đáy Spring.
    Đáy sâu hơn mà vẫn trên đáy Spring không làm thất bại, chỉ cần lấy lại hỗ trợ lần nữa. Xác nhận như Spring (phiên demand trên
    hỗ trợ hoặc phản ứng tăng đủ xa sau khi lấy lại). `broke`: phiên thủng đáy Spring, không còn là Test. Chỉ dùng dữ liệu đến phiên đang xét."""
    rc, sp = cfg.revision, cfg.spring
    last = len(c) - 1
    floor = float(parent.details["lowest_low"])
    lowest = float(low[b])
    cand = reclaim = conf = broke = None
    how = ""
    fail: tuple[int, str] | None = None
    end = b
    for t in range(b, last + 1):
        end = t
        if t > limit and reclaim is None:
            fail = t, "hết thời hạn đánh giá range"
            break
        if t >= next_range:
            fail = t, "range mới đã xác nhận"
            break
        if conf_md is not None and t >= conf_md:
            fail = t, "Markdown đã xác nhận"
            break
        sc_new = next((s for s in later_scs if s.confirmed_idx <= t and (s.invalidated is None or s.invalidated.idx > t)), None)
        if sc_new is not None:
            fail = t, f"đã có SC mới {vn_ts(sc_new.date)}: cấu trúc mới"
            break
        if low[t] < floor - _EPS:
            broke = t
            fail = t, f"thủng đáy Spring {vn_num(floor)}: không còn là Test"
            break
        if reclaim is not None and t > reclaim and low[t] < lowest - _EPS:
            reclaim = None            # xuống sâu hơn nhưng giữ trên đáy Spring: lần Test còn tiếp diễn
        lowest = min(lowest, float(low[t]))
        if reclaim is None:
            if cand is None and (cp[t] >= sp.recovery_min_close_pos - _EPS or c[t] >= sup - _EPS):
                cand = t
            if c[t] >= sup + sp.recovery_min_ticks * tick - _EPS:
                reclaim = t
                cand = t if cand is None else cand
            elif t - b + 1 >= rc.spring_max_bars:
                fail = t, f"không lấy lại hỗ trợ trong {rc.spring_max_bars} phiên"
                break
        if reclaim is None:
            continue
        if _is_demand(t, vr, cp, o, c, cfg) and c[t] >= sup - _EPS:
            conf, how = t, "phiên demand trên hỗ trợ"
        elif c[t] >= lowest + rc.spring_reaction_atr * atr_ref[b] - _EPS:
            conf, how = t, f"phản ứng tăng tối thiểu {vn_g(rc.spring_reaction_atr)} ATR từ đáy"
        if conf is not None:
            break
        if t - reclaim >= sp.test_window:
            fail = t, f"không có phản ứng cầu trong {sp.test_window} phiên sau khi quay lại"
            break
    stop = conf if conf is not None else (broke - 1 if broke is not None else end)
    return {"cand": cand, "conf": conf, "how": how, "fail": fail, "broke": broke, "end": end, "lowest": lowest, "stop": max(stop, b)}


def _springs(
    df: pd.DataFrame, ranges: list[TradingRange], hyps: list[TrendHypothesis], scs: list[Event], cfg: Config
) -> tuple[list[Event], list[Event], list[Event]]:
    """Spring theo định nghĩa 06/11/2026 (docs/event-definitions.md): (đã từng xác nhận, ứng viên chưa / không xác nhận, Spring Test).
    Xuyên hỗ trợ của range còn hoạt động, hoặc range đã thoát xuống mà Markdown đang bị bác bỏ và còn trong thời hạn đánh giá.
    Candidate: có dấu hiệu từ chối giá thấp. Confirmed: đã lấy lại hỗ trợ, và có phiên demand, hoặc phản ứng tăng đủ xa, hoặc Test thành công.
    Failed: không lấy lại hỗ trợ kịp, tạo đáy mới sau khi quay lại, không có phản ứng, Markdown xác nhận, có SC mới hoặc range mới.
    Xuyên hỗ trợ mà chưa từng có dấu hiệu từ chối thì là breakdown thông thường, không ghi sự kiện. Chỉ dùng dữ liệu đến phiên đang xét.

    `spring_strict` (#107, docs/h10-preregistration.md): cú xuyên chưa thủng Low thấp nhất của range lúc hình thành thì không ghi sự kiện;
    xác nhận từ phiên sau phiên lấy lại hỗ trợ (phiên cầu, close vượt high phiên lấy lại, hoặc Test); có phiên cung mạnh trong cú xuyên thì
    chỉ Test xác nhận được; close lại dưới hỗ trợ trước khi xác nhận thì phải lấy lại lần nữa, vẫn trong `spring_max_bars` phiên.

    `spring_deeper_low_restart` (#107): Spring hoặc Spring Test xác nhận khi low còn dưới hỗ trợ, các phiên liền sau vẫn dưới hỗ trợ thì phiên
    đầu tiên thủng đáy Spring là một cú xuyên mới."""
    rc, sp = cfg.revision, cfg.spring
    strict = rc.spring_strict
    r_ = _rounded(df, cfg.indicators.ratio_decimals)
    vr, cp, sa = (r_[k].to_numpy(dtype=float) for k in ("vol_ratio", "close_pos", "spread_atr"))
    o, h_, c, low, volume = (df[k].to_numpy(dtype=float) for k in ("open", "high", "close", "low", "volume"))
    spread = h_ - low
    atr_ref = df["atr_ref"].to_numpy(dtype=float)
    last = len(df) - 1
    dates = df.index
    range_conf = sorted(r.confirmed_idx for r in ranges)
    md_by = {h.range_id: h for h in hyps if h.stage == MARKDOWN and h.source == "range_exit"}
    atr_k = cfg.phase.spring_invalid_atr
    confirmed: list[Event] = []
    others: list[Event] = []
    tests: list[Event] = []
    for rng in ranges:
        sup, res = rng.support, rng.resistance
        tick = tick_size(sup, cfg.data.exchange)
        x = rng.end_confirmed_idx
        next_range = next((q for q in range_conf if q > rng.confirmed_idx), last + 1)
        hyp = md_by.get(rng.range_id) if rng.exit_direction == "down" else None
        conf_md = None if hyp is None else next((v.idx for v in hyp.history if v.status == CONFIRMED), None)
        if x is None:
            limit = min(last, next_range - 1)
        elif rng.exit_direction == "down":
            limit = _watch_stop(c, x, sup, res, rc.spring_window, min(last, next_range - 1))
        else:
            limit = min(x, last, next_range - 1)

        def pen(j: int) -> float:
            return max(sp.min_penetration_atr * atr_ref[j], sp.min_penetration_ticks * tick)

        prior_low = float(low[rng.start_idx:rng.confirmed_idx + 1].min())   # đáy cũ của range lúc hình thành (`spring_strict`)
        kept: list[Event] = []
        b0 = max(rng.confirmed_idx + sp.min_bars_after_confirm, 1)
        b, early = _early_start(b0, rng.confirmed_idx, lambda j: low[j] < sup - pen(j) - _EPS, rc.early_penetration, last)
        restart = -1 if early is None else early   # phiên tạo đáy mới làm Spring trước thất bại (`spring_new_low_restart`): xét như cú xuyên mới
        spring_low: float | None = None            # đáy của Spring vừa xác nhận (hoặc vừa có Test) khi cú xuyên có thể còn dở (`spring_deeper_low_restart`)
        while b <= limit:
            eligible = x is None or b <= x or (hyp is not None and hyp.status_at(b - 1) == REJECTED)
            below_sup = low[b] < sup - pen(b) - _EPS
            fresh = b == restart or low[b - 1] >= sup - pen(b - 1) - _EPS
            deeper = rc.spring_deeper_low_restart and spring_low is not None and low[b] < spring_low - _EPS
            if not (eligible and below_sup and (fresh or deeper)):
                if not (eligible and below_sup):
                    spring_low = None      # cú xuyên của lần xác nhận đã xong, hoặc range hết hạn xét
                b += 1
                continue
            spring_low = None
            later_scs = [s for s in scs if s.idx >= b and s.details.get("in_range_id") != rng.range_id]
            # Spring đã xác nhận còn hiệu lực tại b và cú xuyên này chưa thủng đáy của nó: đây là Spring Test xuyên hỗ trợ
            parent = None if not rc.spring_test_below_support else next(
                (s for s in reversed(kept) if s.confirmed_idx <= b and (s.invalidated is None or s.invalidated.idx > b)
                 and b - s.confirmed_idx <= cfg.lifecycle.watch_bars and low[b] >= s.details["lowest_low"] - _EPS), None)
            if parent is not None:
                tb = _below_support_test(b, parent, later_scs, sup, tick, limit, next_range, conf_md, low, c, cp, vr, o, atr_ref, cfg)
                if tb["cand"] is not None:
                    seg = [j for j in range(b, (tb["stop"]) + 1) if low[j] < sup]
                    at = _shakeout_bar(seg, low, volume)
                    shake = parent.details.get("max_vol_ratio_below_support")
                    peak_vr = float(max(vr[j] for j in seg))
                    details = {
                        "test_definition": "spring_test", "test_form": "below_support", "spring_date": f"{parent.date:%Y-%m-%d}",
                        "spring_low": float(parent.details["lowest_low"]), "support": round(sup, 4), "lowest_low": tb["lowest"],
                        "penetration_date": f"{dates[b]:%Y-%m-%d}", "max_vol_ratio_below_support": peak_vr,
                        "vol_vs_spring": None if not shake else round(peak_vr / shake, 3),
                        "volume_profile": None if not shake else "thấp" if peak_vr < sp.test_vol_factor * shake else "cao",
                    }
                    pending = StatusChange(EventStatus.CANDIDATE, tb["cand"], dates[tb["cand"]],
                                           f"xuyên hỗ trợ, giữ trên đáy Spring {vn_num(parent.details['lowest_low'])} {vn_ts(parent.date)}")
                    if tb["conf"] is not None:
                        details["confirmation"] = tb["how"]
                        spring_low = float(parent.details["lowest_low"])
                        tests.append(replace(_make_event(df, EventType.TEST, at, tb["conf"], rng.range_id, details),
                                             history=(pending, StatusChange(EventStatus.CONFIRMED, tb["conf"], dates[tb["conf"]], tb["how"]))))
                    else:
                        fail = tb["fail"]
                        others.append(_candidate(df, EventType.TEST, at, rng.range_id, details,
                                                 [pending] + ([StatusChange(EventStatus.INVALIDATED, fail[0], dates[fail[0]], fail[1])] if fail else [])))
                if tb["broke"] is not None:
                    b = restart = tb["broke"]     # thủng đáy Spring: từ phiên đó xét như một cú xuyên mới (có thể là Spring mới)
                    continue
                if tb["fail"] is None and tb["conf"] is None:
                    break                          # dữ liệu hết khi lần Test còn mở
                b = tb["end"] + 1
                continue
            lowest = float(low[b])
            cand = reclaim = conf = None
            how = ""
            fail: tuple[int, str] | None = None
            new_low = False
            undercut = not strict     # đã thủng đáy cũ của range; không bật `spring_strict` thì không xét
            supply = lost = False     # có phiên cung mạnh trong cú xuyên; đã mất lại hỗ trợ sau khi lấy lại
            end = b
            for t in range(b, last + 1):
                end = t
                if t > limit and reclaim is None:
                    fail = t, "hết thời hạn đánh giá range"
                    break
                if t >= next_range:
                    fail = t, "range mới đã xác nhận"
                    break
                if conf_md is not None and t >= conf_md:
                    fail = t, "Markdown đã xác nhận"
                    break
                sc_new = next((s for s in later_scs if s.confirmed_idx <= t and (s.invalidated is None or s.invalidated.idx > t)), None)
                if sc_new is not None:
                    fail = t, f"đã có SC mới {vn_ts(sc_new.date)}: cấu trúc mới, không phải Spring của range cũ"
                    break
                if reclaim is not None and t > reclaim and low[t] < lowest - _EPS:
                    fail = t, f"tạo đáy mới {vn_num(low[t])} sau khi quay lại hỗ trợ"
                    new_low = True
                    break
                lowest = min(lowest, float(low[t]))
                if strict:
                    undercut = undercut or bool(low[t] < prior_low - pen(t) - _EPS)
                    supply = supply or bool(c[t] < sup - _EPS and vr[t] >= rc.spring_supply_vol_ratio and sa[t] >= rc.spring_supply_spread_atr
                                            and cp[t] <= rc.spring_supply_close_pos)
                    if reclaim is not None and c[t] < sup - _EPS:
                        reclaim, lost = None, True      # chưa xác nhận mà đóng cửa lại dưới hỗ trợ: phải lấy lại lần nữa
                if reclaim is None:
                    if cand is None and undercut and (cp[t] >= sp.recovery_min_close_pos - _EPS or c[t] >= sup - _EPS):
                        cand = t
                    if c[t] >= sup + sp.recovery_min_ticks * tick - _EPS:
                        if not undercut:
                            break            # lấy lại hỗ trợ mà chưa thủng đáy cũ của range: lần kiểm tra hỗ trợ, không phải Spring
                        reclaim = t
                        cand = t if cand is None else cand
                    elif t - b + 1 >= rc.spring_max_bars:
                        fail = t, (f"đóng cửa lại dưới hỗ trợ, không lấy lại được trong {rc.spring_max_bars} phiên" if lost
                                   else f"không lấy lại hỗ trợ trong {rc.spring_max_bars} phiên")
                        break
                if reclaim is None or (strict and t == reclaim):
                    continue                 # `spring_strict`: phiên lấy lại hỗ trợ chưa phải phản ứng, chờ phiên sau
                pen_bars = [j for j in range(b, reclaim + 1) if low[j] < sup]
                if not supply and _is_demand(t, vr, cp, o, c, cfg) and c[t] >= sup - _EPS:
                    conf, how = t, "phiên demand trên hỗ trợ"
                elif strict and not supply and c[t] > h_[reclaim] + _EPS:
                    conf, how = t, f"close vượt high {vn_num(h_[reclaim])} của phiên lấy lại hỗ trợ"
                elif not strict and c[t] >= lowest + rc.spring_reaction_atr * atr_ref[b] - _EPS:   # ATR tại phiên xuyên: giá đi ngang làm ATR giảm, không phải phản ứng
                    conf, how = t, f"phản ứng tăng tối thiểu {vn_g(rc.spring_reaction_atr)} ATR từ đáy"
                elif t > reclaim and low[t] <= sup + sp.test_proximity_atr * atr_ref[t] + _EPS and sup - _EPS <= c[t] <= res + _EPS \
                        and volume[t] < sp.test_vol_factor * max(volume[j] for j in pen_bars) and spread[t] < max(spread[j] for j in pen_bars):
                    conf, how = t, "Test thành công: volume thấp, biên độ hẹp, giữ hỗ trợ"
                if conf is not None:
                    break
                if t - reclaim >= sp.test_window:
                    fail = t, f"không có phản ứng cầu trong {sp.test_window} phiên sau khi quay lại"
                    break
            # Cú xuyên bắt đầu trước mốc: mọi trạng thái chỉ được biết từ khi cửa sổ mở (b0)
            cand, conf, fail = _known_from(b0, cand, conf, fail)
            next_b = end + 1
            if new_low and rc.spring_new_low_restart:
                next_b = restart = end   # end > b khi có đáy mới (sau phiên lấy lại), nên vòng lặp luôn tiến
            if cand is None:
                b = next_b           # breakdown thông thường, chưa từng từ chối giá thấp
                continue
            stop = reclaim if reclaim is not None else end
            seg = range(b, stop + 1)
            below = [j for j in seg if c[j] < sup]
            pen_all = [j for j in seg if low[j] < sup]
            # Xuyên nhiều phiên: Spring đặt tại phiên xa range nhất, tức phiên có high thấp nhất; `spring_at_lowest_low`: tại phiên rũ bỏ
            # (low thấp nhất, bằng nhau thì volume lớn hơn). Mốc này chốt tại phiên lấy lại hỗ trợ
            at = (_shakeout_bar(pen_all, low, volume) if rc.spring_at_lowest_low else min(pen_all, key=lambda j: (h_[j], j))) if pen_all else b
            max_vr = float(max(vr[j] for j in pen_all)) if pen_all else None
            details: dict[str, Any] = {
                "spring_definition": "candidate_confirmed",
                "spring_type": "quick" if reclaim is not None and reclaim - b + 1 <= rc.spring_quick_bars else "extended",
                "support": round(sup, 4), "lowest_low": lowest, "penetration_atr": round(float((sup - lowest) / atr_ref[b]), 3),
                "penetration_date": f"{dates[b]:%Y-%m-%d}", "bars_below_support": len(below), "max_vol_ratio_below_support": max_vr,
                "volume_profile": None if max_vr is None else "thấp" if max_vr < sp.max_vol_ratio else "cao",
            }
            if strict:
                details.update({"spring_rules": "strict", "prior_low": round(prior_low, 4), "undercut_atr": round(float((prior_low - lowest) / atr_ref[b]), 3),
                                "supply_bar": supply})
            if x is not None and b >= x - cfg.ranges.exit_bars + 1 or (x is not None and reclaim is not None and reclaim > x):
                details["exit_date"] = f"{dates[x]:%Y-%m-%d}"
            if reclaim is not None:
                details.update({"recovery_date": f"{dates[reclaim]:%Y-%m-%d}", "recovery_bars": reclaim - b + 1, "recovery_close": float(c[reclaim]),
                                "recovery_vol_ratio": float(vr[reclaim]), "recovery_close_pos": float(cp[reclaim])})
            pending = StatusChange(EventStatus.CANDIDATE, cand, dates[cand], "xuyên hỗ trợ, có dấu hiệu từ chối giá thấp")
            if conf is None:
                hist = [pending] + ([StatusChange(EventStatus.INVALIDATED, fail[0], dates[fail[0]], fail[1])] if fail else [])
                others.append(_candidate(df, EventType.SPRING, at, rng.range_id, details, hist))
                if fail is None:
                    break
                b = next_b
                continue
            near = [s for s in kept if (s.invalidated is None or s.invalidated.idx > conf) and b - s.idx < sp.merge_bars]
            if near and lowest >= min(s.details["lowest_low"] for s in near) - _EPS:
                into = min(near, key=lambda s: s.details["lowest_low"])
                others.append(_candidate(df, EventType.SPRING, at, rng.range_id, {**details, "merged_into_date": f"{into.date:%Y-%m-%d}"}, [
                    pending, StatusChange(EventStatus.REVISED, conf, dates[conf], f"gộp vào Spring {vn_ts(into.date)} (cách dưới {sp.merge_bars} phiên, đáy không thấp hơn)")]))
                spring_low = float(into.details["lowest_low"])
                b = next_b
                continue
            details["confirmation"] = how
            hist = [pending, StatusChange(EventStatus.CONFIRMED, conf, dates[conf], how)]
            gone = _first_close_below(c, conf, cfg.lifecycle.watch_bars, lambda j: lowest - atr_k * atr_ref[j])
            late_sc = next((s for s in later_scs if s.idx <= conf and s.confirmed_idx > conf), None)
            if late_sc is not None and (gone is None or late_sc.confirmed_idx < gone):
                hist.append(StatusChange(EventStatus.INVALIDATED, late_sc.confirmed_idx, dates[late_sc.confirmed_idx],
                                         f"SC mới {vn_ts(late_sc.date)} đã xác nhận: cấu trúc mới, không phải Spring của range cũ"))
            elif gone is not None:
                hist.append(StatusChange(EventStatus.INVALIDATED, gone, dates[gone], f"close {vn_num(c[gone])} < đáy Spring {vn_num(lowest)} - {vn_g(atr_k)} ATR"))
            # Đáy mới trong khoảng gộp: Spring mới thay Spring trước
            for s in near:
                i_s = next(i for i, y in enumerate(confirmed) if y is s)
                extra = StatusChange(EventStatus.INVALIDATED, conf, dates[conf], f"đã có Spring {vn_ts(dates[at])} với đáy thấp hơn")
                base = [z for z in s.history if z.status != EventStatus.INVALIDATED or z.idx < conf]
                if not any(z.status == EventStatus.INVALIDATED for z in base):
                    upd = replace(s, history=tuple(base) + (extra,))
                    confirmed[i_s] = upd
                    kept[kept.index(s)] = upd
            e = replace(_make_event(df, EventType.SPRING, at, conf, rng.range_id, details), history=tuple(hist))
            confirmed.append(e)
            kept.append(e)
            # Spring Test: lần kiểm tra đầu tiên sau xác nhận, hoặc chính phiên xác nhận bằng Test
            pen_bars = [j for j in range(b, reclaim + 1) if low[j] < sup]
            shake_vol, shake_spread = max(volume[j] for j in pen_bars), max(spread[j] for j in pen_bars)
            start = conf if how.startswith("Test") else conf + 1
            for t in range(start, min(reclaim + sp.test_window, last, next_range - 1) + 1):
                if low[t] < lowest - _EPS:
                    break
                if low[t] <= sup + sp.test_proximity_atr * atr_ref[t] + _EPS and sup - _EPS <= c[t] <= res + _EPS \
                        and volume[t] < sp.test_vol_factor * shake_vol and spread[t] < shake_spread:
                    tests.append(_make_event(df, EventType.TEST, t, t, rng.range_id, {
                        "test_definition": "spring_test", "spring_date": f"{dates[at]:%Y-%m-%d}", "spring_low": lowest,
                        "volume_vs_shakeout": round(float(volume[t] / shake_vol), 3), "support": round(sup, 4),
                        **({"test_form": "near_support"} if rc.spring_test_below_support else {})}))
                    break
            spring_low = lowest
            b = next_b
    # Spring bị bác bỏ thì Test của nó bị bác bỏ theo
    by_spring = {(e.range_id, f"{e.date:%Y-%m-%d}"): e for e in confirmed}
    linked: list[Event] = []
    for t in tests:
        hist = list(t.history) or [StatusChange(EventStatus.CONFIRMED, t.idx, t.date)]
        gone = by_spring[(t.range_id, t.details["spring_date"])].invalidated
        if gone is not None:
            at = max(gone.idx, t.confirmed_idx)
            hist.append(StatusChange(EventStatus.INVALIDATED, at, dates[at], f"Spring {vn_ts(pd.Timestamp(t.details['spring_date']))} bị bác bỏ"))
        linked.append(replace(t, history=tuple(hist)))
    return confirmed, others, linked


def _upthrusts(
    df: pd.DataFrame, ranges: list[TradingRange], hyps: list[TrendHypothesis], stages: StageResult, cfg: Config
) -> tuple[list[Event], list[Event]]:
    """UT, UTAD theo định nghĩa 11/11/2026 (docs/event-definitions.md), đối xứng với Spring: (đã từng xác nhận, ứng viên chưa / không xác nhận).
    Candidate: vượt resistance của range còn hoạt động, có dấu hiệu từ chối giá cao. Confirmed: quay lại dưới resistance trong
    `ut_max_return_bars` phiên rồi có yếu kém (phiên cung, giảm đủ xa khỏi đỉnh, hoặc close dưới giữa range).
    Failed: không quay lại (breakout), đỉnh mới sau khi quay lại, không có yếu kém, range kết thúc. Sau xác nhận: close vượt đỉnh -> bác bỏ.
    UT hay UTAD quyết định tại phiên vượt: UTAD khi có Markup trước range và range đã qua pha B. Chỉ dùng dữ liệu đến phiên đang xét."""
    rc, ut = cfg.revision, cfg.utad
    r_ = _rounded(df, cfg.indicators.ratio_decimals)
    vr, cp = r_["vol_ratio"].to_numpy(dtype=float), r_["close_pos"].to_numpy(dtype=float)
    o, h_, c = (df[k].to_numpy(dtype=float) for k in ("open", "high", "close"))
    atr_ref = df["atr_ref"].to_numpy(dtype=float)
    last = len(df) - 1
    dates = df.index
    range_conf = sorted(r.confirmed_idx for r in ranges)
    prior = {r.range_id: r.prior_stage for r in stages.ranges}
    confirmed: list[Event] = []
    others: list[Event] = []
    for rng in ranges:
        sup, res = rng.support, rng.resistance
        mid = (sup + res) / 2
        tick = tick_size(res, cfg.data.exchange)
        next_range = next((q for q in range_conf if q > rng.confirmed_idx), last + 1)
        limit = min(rng.end_confirmed_idx if rng.end_confirmed_idx is not None else last, last, next_range - 1)
        markup_before, markup_text = _prior_markup(rng, c, hyps, prior.get(rng.range_id), cfg)

        def pen(j: int) -> float:
            return max(ut.min_penetration_atr * atr_ref[j], ut.min_penetration_ticks * tick)

        kept: list[Event] = []
        b0 = max(rng.confirmed_idx + rc.ut_min_bars_after_confirm, 1)
        b, early = _early_start(b0, rng.confirmed_idx, lambda j: not np.isnan(atr_ref[j]) and h_[j] > res + pen(j) + _EPS, rc.early_penetration, last)
        restart = -1 if early is None else early   # phiên ngay sau một upthrust đã quay lại (đã xác nhận, hoặc thất bại vì đỉnh mới): xét như một cú vượt mới
        while b <= limit:
            fresh = b == restart or h_[b - 1] <= res + pen(b - 1) + _EPS
            if np.isnan(atr_ref[b]) or np.isnan(atr_ref[b - 1]) or not (h_[b] > res + pen(b) + _EPS and fresh):
                b += 1
                continue
            highest = float(h_[b])
            cand = ret = conf = None
            how = ""
            fail: tuple[int, str] | None = None
            new_high = False
            end = b
            for t in range(b, last + 1):
                end = t
                if t > limit and conf is None:
                    fail = t, "range đã kết thúc" if t < next_range else "range mới đã xác nhận"
                    break
                if ret is not None and t > ret and h_[t] > highest + _EPS:
                    fail = t, f"tạo đỉnh mới {vn_num(h_[t])} sau khi quay lại dưới resistance"
                    new_high = True
                    break
                highest = max(highest, float(h_[t]))
                if ret is None:
                    if cand is None and (cp[t] <= rc.ut_reject_close_pos + _EPS or c[t] <= res + _EPS):
                        cand = t
                    if c[t] <= res - ut.return_ticks * tick + _EPS:
                        ret = t
                        cand = t if cand is None else cand
                    elif t - b + 1 >= rc.ut_max_return_bars:
                        fail = t, f"không quay lại dưới resistance trong {rc.ut_max_return_bars} phiên: breakout"
                        break
                if ret is None:
                    continue
                if c[t] < o[t] and vr[t] >= rc.ut_supply_vol_ratio and cp[t] <= rc.ut_supply_close_pos + _EPS:
                    conf, how = t, "phiên cung: nến giảm, volume lớn, đóng cửa gần đáy"
                elif c[t] <= highest - rc.ut_reaction_atr * atr_ref[b] + _EPS:
                    conf, how = t, f"giảm tối thiểu {vn_g(rc.ut_reaction_atr)} ATR từ đỉnh upthrust"
                elif c[t] < mid - _EPS:
                    conf, how = t, f"close dưới giữa range {vn_num(mid)}"
                if conf is not None:
                    break
                if t - ret >= rc.ut_weakness_bars:
                    fail = t, f"không có yếu kém trong {rc.ut_weakness_bars} phiên sau khi quay lại"
                    break
            cand, conf, fail = _known_from(b0, cand, conf, fail)
            next_b = end if new_high else end + 1     # end > b khi có đỉnh mới, nên vòng lặp luôn tiến
            if new_high or conf is not None:
                restart = next_b
            if cand is None:
                b = next_b           # breakout thông thường, chưa từng từ chối giá cao
                continue
            stop = ret if ret is not None else end
            at = max(range(b, stop + 1), key=lambda j: (h_[j], -j))
            max_vr = float(max(vr[j] for j in range(b, stop + 1)))
            # UT hay UTAD: biết tại phiên vượt
            matured = any(s.confirmed_idx < b for s in kept) or b - rng.confirmed_idx >= rc.utad_min_range_bars
            kind = EventType.UTAD if markup_before and matured else EventType.UT
            why_kind = (f"có Markup trước range ({markup_text}), range đã qua pha B" if kind == EventType.UTAD
                        else "chưa có Markup trước range" if not markup_before else "range chưa qua pha B")
            details: dict[str, Any] = {
                "upthrust_definition": "candidate_confirmed", "kind_reason": why_kind,
                "resistance": round(res, 4), "range_mid": round(mid, 4), "highest_high": highest,
                "penetration_atr": round(float((highest - res) / atr_ref[b]), 3), "penetration_date": f"{dates[b]:%Y-%m-%d}",
                "max_vol_ratio": max_vr, "volume_profile": "cao" if max_vr >= 1.0 else "thấp", "context": rng.context,
            }
            if ret is not None:
                details.update({"return_date": f"{dates[ret]:%Y-%m-%d}", "return_bars": ret - b + 1})
            pending = StatusChange(EventStatus.CANDIDATE, cand, dates[cand], "vượt resistance, có dấu hiệu từ chối giá cao")
            if conf is None:
                hist = [pending] + ([StatusChange(EventStatus.INVALIDATED, fail[0], dates[fail[0]], fail[1])] if fail else [])
                others.append(_candidate(df, kind, at, rng.range_id, details, hist))
                if fail is None:
                    break
                b = next_b
                continue
            near = [s for s in kept if (s.invalidated is None or s.invalidated.idx > conf) and b - s.idx < rc.ut_merge_bars]
            if near and highest <= max(s.details["highest_high"] for s in near) + _EPS:
                into = max(near, key=lambda s: s.details["highest_high"])
                others.append(_candidate(df, kind, at, rng.range_id, {**details, "merged_into_date": f"{into.date:%Y-%m-%d}"}, [
                    pending, StatusChange(EventStatus.REVISED, conf, dates[conf], f"gộp vào {into.kind.value} {vn_ts(into.date)} (cách dưới {rc.ut_merge_bars} phiên, đỉnh không cao hơn)")]))
                b = next_b
                continue
            details["confirmation"] = how
            hist = [pending, StatusChange(EventStatus.CONFIRMED, conf, dates[conf], how)]
            gone = next((j for j in range(conf + 1, min(conf + rc.utad_watch_bars, last) + 1) if c[j] > highest + _EPS), None)
            if gone is not None:
                hist.append(StatusChange(EventStatus.INVALIDATED, gone, dates[gone], f"close {vn_num(c[gone])} vượt đỉnh upthrust {vn_num(highest)}"))
            # Đỉnh cao hơn trong khoảng gộp: upthrust mới thay upthrust trước
            for s in near:
                i_s = next(i for i, y in enumerate(confirmed) if y is s)
                extra = StatusChange(EventStatus.INVALIDATED, conf, dates[conf], f"đã có {kind.value} {vn_ts(dates[at])} với đỉnh cao hơn")
                base = [z for z in s.history if z.status != EventStatus.INVALIDATED or z.idx < conf]
                if not any(z.status == EventStatus.INVALIDATED for z in base):
                    upd = replace(s, history=tuple(base) + (extra,))
                    confirmed[i_s] = upd
                    kept[kept.index(s)] = upd
            e = replace(_make_event(df, kind, at, conf, rng.range_id, details), history=tuple(hist))
            confirmed.append(e)
            kept.append(e)
            b = next_b
    return confirmed, others


def _log_upthrust_assessments(
    df: pd.DataFrame, log_events: list[Event], new: list[Event], assessments: dict[str, tuple[Verdict, ...]]
) -> dict[str, tuple[Verdict, ...]]:
    """UT, UTAD của nhật ký đánh giá lại theo định nghĩa mới: cùng range và cùng phiên (UT hay UTAD đều được) -> lấy trạng thái mới;
    không đạt -> bác bỏ từ phiên nhật ký xác nhận. Nhật ký và pha của nhật ký không đổi."""
    out = dict(assessments)
    by_key = {(e.range_id, e.idx): e for e in new}
    dates = df.index
    for e in log_events:
        if e.kind not in (EventType.UT, EventType.UTAD):
            continue
        match = by_key.get((e.range_id, e.idx))
        at = e.confirmed_idx
        out[e.event_id] = _from_history(match) if match is not None else (
            Verdict(CONFIRMED, at, dates[at], "theo quy tắc nhật ký"),
            Verdict(REJECTED, at, dates[at], "không đạt định nghĩa UT/UTAD: không có dấu hiệu từ chối giá cao, không quay lại kịp hoặc không có yếu kém"))
    return out


def _signs_of_strength(df: pd.DataFrame, ranges: list[TradingRange], swings: list[Swing], cfg: Config) -> tuple[list[Event], list[Event]]:
    """SOS theo định nghĩa 10/11/2026 (docs/event-definitions.md): (đã từng xác nhận, ứng viên chưa / không xác nhận).
    Ba phạm vi (`details["scope"]`): breakout (vượt resistance của range đang hoạt động), reclaim (range đã thoát xuống, lấy lại resistance),
    internal (trong range, vượt đỉnh swing gần nhất nhưng chưa tới resistance). `details["level"]` là mức đã vượt.
    Ứng viên: nến đạt ngưỡng `sos`. Xác nhận: follow-through (`_follow_through`). Bác bỏ sau xác nhận: close dưới mức vô hiệu pha D
    (`phase.d_invalid_mode`, mặc định giữa range); SOS nội bộ: close dưới support.
    Phiên đạt ngưỡng khi SOS trước cùng loại của range còn hiệu lực và chưa quá `sos_merge_bars` phiên thì gộp. Chỉ dùng dữ liệu <= t."""
    rc, sc = cfg.revision, cfg.sos
    r_ = _rounded(df, cfg.indicators.ratio_decimals)
    vr, cp, sa = (r_[k].to_numpy(dtype=float) for k in ("vol_ratio", "close_pos", "spread_atr"))
    o, c = df["open"].to_numpy(dtype=float), df["close"].to_numpy(dtype=float)
    atr_ref = df["atr_ref"].to_numpy(dtype=float)
    locked = (df["ceiling_locked"] if "ceiling_locked" in df.columns else pd.Series(False, index=df.index)).to_numpy(dtype=bool)
    dates = df.index
    last = len(df) - 1
    highs = sorted((s for s in swings if s.kind == "high"), key=lambda s: s.idx)
    high_conf = [s.confirmed_idx for s in highs]
    range_conf = sorted(q.confirmed_idx for q in ranges)
    with np.errstate(invalid="ignore"):
        strong = (c > o) & (sa > sc.min_spread_atr) & (vr > sc.min_vol_ratio) & (cp >= sc.min_close_pos)
    strong = np.where(np.isnan(atr_ref), False, strong)

    confirmed: list[Event] = []
    others: list[Event] = []
    for rng in ranges:
        res = float(rng.resistance)
        x = rng.end_confirmed_idx
        end = x if x is not None else last
        # (phiên, mức đã vượt, phạm vi)
        found: list[tuple[int, float, str]] = []
        for i in range(rng.confirmed_idx + 1, end + 1):
            if not strong[i]:
                continue
            if c[i] > res + sc.min_breakout_atr * atr_ref[i]:
                found.append((i, res, "breakout"))
                continue
            known = highs[:bisect_right(high_conf, i)]
            if known and known[-1].price + _EPS < c[i] <= res + _EPS:
                found.append((i, float(known[-1].price), "internal"))
        if rng.exit_direction == "down" and x is not None and cfg.phase.reclaim_window > 0:
            next_range = next((q for q in range_conf if q > x), last + 1)
            for i in range(x + 1, min(x + cfg.phase.reclaim_window, last, next_range - 1) + 1):
                if strong[i] and c[i] > res + sc.min_breakout_atr * atr_ref[i]:
                    found.append((i, res, "reclaim"))
        mode = cfg.phase.d_invalid_mode
        if mode == "support":
            fail_level: tuple[float | None, str] = (float(rng.support), f"support {vn_num(rng.support)}")
        elif mode == "lps_or_res_atr":
            fail_level = (None, f"resistance {vn_num(res)} - {vn_g(cfg.phase.d_invalid_atr)} ATR")
        else:
            fail_level = ((float(rng.support) + res) / 2, f"giữa range {vn_num((rng.support + res) / 2)}")
        # Sự kiện trước cùng nhóm: (phiên, phiên kết thúc hiệu lực hoặc None, đã xác nhận, phạm vi)
        prev: dict[str, tuple[int, int | None, bool, str]] = {}
        for i, level, scope in sorted(found):
            group = "internal" if scope == "internal" else "outer"
            details: dict[str, Any] = {
                "sos_definition": "candidate_confirmed", "scope": scope, "level": round(level, 4), "resistance": round(res, 4),
                "breakout_atr": round(float((c[i] - level) / atr_ref[i]), 3), "ceiling_locked": bool(locked[i]),
            }
            if scope == "reclaim":
                details.update({"reclaim": True, "exit_date": f"{dates[x]:%Y-%m-%d}", "bars_after_exit": i - x})
            pending = StatusChange(EventStatus.CANDIDATE, i, dates[i], "nến tăng mạnh vượt " + ("đỉnh swing trong range" if scope == "internal" else "resistance") + ", chờ follow-through")
            p = prev.get(group)
            if p is not None and (p[1] is None or p[1] > i) and (i - p[0] < rc.sos_merge_bars or (p[2] and p[3] == "reclaim" and scope == "reclaim")):
                others.append(_candidate(df, EventType.SOS, i, rng.range_id, details, [
                    pending, StatusChange(EventStatus.REVISED, i, dates[i], f"gộp vào SOS {vn_ts(dates[p[0]])}")]))
                continue
            conf, ended, how = _follow_through(df, i, level, sc)
            if conf is None:
                hist = [pending] + ([replace(ended, reason=f"close quay lại dưới mức đã vượt {vn_num(level)} trong {sc.follow_through_bars} phiên")] if ended else [])
                others.append(_candidate(df, EventType.SOS, i, rng.range_id, details, hist))
                prev[group] = (i, ended.idx if ended else None, False, scope)
                continue
            # Sau xác nhận: breakout thất bại khi giá quay sâu vào range. Lùi nhẹ dưới resistance là backup bình thường (LPS),
            # nên giữ mức vô hiệu pha D của nhật ký; SOS nội bộ nằm trong range nên chỉ bị bác bỏ khi thủng support.
            fail_at, what = (float(rng.support), f"support {vn_num(rng.support)}") if scope == "internal" else fail_level
            gone: tuple[int, str] | None = None
            for t in range(conf + 1, min(conf + rc.sos_watch_bars, last) + 1):
                level_t = fail_at if fail_at is not None else res - cfg.phase.d_invalid_atr * atr_ref[t]
                if c[t] < level_t - _EPS:
                    gone = t, f"close {vn_num(c[t])} < {what}: " + ("mất cấu trúc" if scope == "internal" else "breakout thất bại")
                    break
            details.update({"follow_through": how, "follow_through_bars": conf - i})
            hist = [pending, StatusChange(EventStatus.CONFIRMED, conf, dates[conf], how)]
            if gone is not None:
                hist.append(StatusChange(EventStatus.INVALIDATED, gone[0], dates[gone[0]], gone[1]))
            confirmed.append(replace(_make_event(df, EventType.SOS, i, conf, rng.range_id, details), history=tuple(hist)))
            prev[group] = (i, gone[0] if gone else None, True, scope)
    return sorted(confirmed, key=lambda e: e.idx), sorted(others, key=lambda e: e.idx)


def _lps_strengths(sos: list[Event], cfg: Config) -> list[dict[str, Any]]:
    """Sức mạnh cầu làm nền cho LPS: SOS đã xác nhận theo định nghĩa mới (`_signs_of_strength`), gồm SOS nội bộ khi `lps_internal_strength` bật.
    Mức hỗ trợ là mức SOS đã vượt: resistance, hoặc đỉnh swing với SOS nội bộ.
    `conf` là phiên bắt đầu dò nhịp điều chỉnh (phiên SOS); `known` là phiên SOS được xác nhận: LPS không được biết sớm hơn phiên này."""
    out = []
    for e in sos:
        internal = e.details["scope"] == "internal"
        if internal and not cfg.revision.lps_internal_strength:
            continue
        day = f"{e.date:%Y-%m-%d}"
        out.append({"idx": e.idx, "conf": e.idx, "known": e.confirmed_idx, "support": float(e.details["level"]), "range_id": e.range_id,
                    "kind": "SOS nội bộ" if internal else "SOS", "details": {"strength_date" if internal else "sos_date": day}, "date": e.date})
    return sorted(out, key=lambda s: s["conf"])


def _lps_events(
    df: pd.DataFrame, ranges: list[TradingRange], sos: list[Event], cfg: Config
) -> tuple[list[Event], list[Event]]:
    """LPS theo định nghĩa 05/11/2026 (docs/event-definitions.md): (đã từng xác nhận, ứng viên chưa / không xác nhận).
    Mỗi nền sức mạnh tối đa một LPS. Mọi điều kiện tại t chỉ dùng dữ liệu <= t."""
    rc = cfg.revision
    r_ = _rounded(df, cfg.indicators.ratio_decimals)
    vr, cp, sa = (r_[k].to_numpy(dtype=float) for k in ("vol_ratio", "close_pos", "spread_atr"))
    o, h, c = (df[k].to_numpy(dtype=float) for k in ("open", "high", "close"))
    atr_ref = df["atr_ref"].to_numpy(dtype=float)
    floor_locked = df["floor_locked"].to_numpy(dtype=bool)
    ceiling_locked = df["ceiling_locked"].to_numpy(dtype=bool)
    value_bn = (df["vol_ma"] * df["close"] * 1000 / 1e9).to_numpy(dtype=float)    # giá trị giao dịch TB20, tỷ đồng
    dates = df.index
    last = len(df) - 1
    reclaim = rc.lps_reclaim_bars > 0
    # Phiên từ chối giá thấp: nến không giảm, close ở nửa trên. Close sâu quá lps_max_depth ở phiên này là cầu hấp thụ, không phải cung
    rejection = (c >= o - _EPS) & (cp >= rc.lps_reject_close_pos - _EPS) if rc.lps_rejection_exempt else None
    out: list[Event] = []
    cands: list[Event] = []
    seen: set[tuple[int, int]] = set()
    for st in _lps_strengths(sos, cfg):
        sup = float(st["support"])
        if sup <= 0:
            continue
        peak = st["idx"]
        pull: int | None = None
        cand: int | None = None
        first: int | None = None
        run = 0
        reclaim_at = -1    # phiên close lấy lại hỗ trợ gần nhất sau khi xuyên nhẹ (chỉ dùng khi lps_reclaim_bars > 0)
        conf: int | None = None
        fail: tuple[int, str] | None = None
        for t in range(st["conf"] + 1, last + 1):
            below = c[t] < sup - _EPS
            if reclaim:
                if run > 0 and not below:
                    reclaim_at = t
                run = run + 1 if below else 0
            if cand is not None:
                # Xuyên nhẹ: cầu phải đưa close về lại trên hỗ trợ; cửa sổ chờ cầu chỉ chạy khi close đang ở trên hỗ trợ
                if c[t] > h[cand] + _EPS and c[t] > o[t] and cp[t] >= rc.demand_min_close_pos and (ceiling_locked[t] or vr[t] > vr[cand] + _EPS) \
                        and not (reclaim and below):
                    conf = t
                    break
                if (t - max(cand, reclaim_at) > rc.lps_confirm_bars and not below) if reclaim else t - cand > rc.lps_confirm_bars:
                    fail = t, f"không có phản ứng tăng từ cầu trong {rc.lps_confirm_bars} phiên" + (" sau khi lấy lại hỗ trợ" if reclaim_at > cand else "")
                    break
            if c[t] >= c[peak] - _EPS:
                if cand is not None:
                    fail = t, "vượt đỉnh nhưng chưa thấy cầu quay lại"
                    break
                peak, pull = t, None
                if t > st["idx"] + rc.lps_window:
                    break
                continue
            if pull is None:
                if t > st["idx"] + rc.lps_window:
                    break
                pull = t
            if not reclaim:
                run = run + 1 if below else 0
            if (sup - c[t]) / sup > rc.lps_max_depth + _EPS and not (rejection is not None and rejection[t]):
                fail = t, f"close {vn_num(c[t])} sâu hơn {vn_g(rc.lps_max_depth * 100)}% dưới hỗ trợ {vn_num(sup)}"
                break
            if reclaim:
                if run > rc.lps_reclaim_bars:
                    fail = t, f"không lấy lại hỗ trợ {vn_num(sup)} trong {rc.lps_reclaim_bars} phiên"
                    break
            elif run > rc.lps_max_bars:
                fail = t, f"quá {rc.lps_max_bars} close liên tiếp dưới hỗ trợ {vn_num(sup)}"
                break
            if floor_locked[t]:
                fail = t, "phiên khóa sàn: volume thấp không phản ánh cung yếu"
                break
            if c[t] < o[t] and vr[t] >= rc.lps_supply_vol_ratio and sa[t] >= rc.lps_supply_spread_atr:
                fail = t, f"phiên giảm volume {vn_num(vr[t])}x, biên độ {vn_num(sa[t])} ATR: cung còn mạnh"
                break
            if t == pull or np.isnan(atr_ref[t]) or value_bn[t] < rc.lps_min_value_bn:
                continue
            near = c[t] <= sup + rc.lps_near_atr * atr_ref[t] + _EPS and c[peak] - c[t] >= cfg.lps.min_pullback_atr * atr_ref[t] - _EPS
            weaker = vr[t] < np.nanmean(vr[pull:t]) - _EPS and sa[t] < np.nanmean(sa[pull:t]) - _EPS
            below_rally = np.nanmean(vr[pull:t + 1]) < np.nanmean(vr[st["idx"]:peak + 1]) - _EPS
            # Đáy phiên đủ điều kiện được dời xuống phiên thấp hơn: LPS là điểm cung yếu nhất ở vùng hỗ trợ
            if near and weaker and below_rally and (cand is None or c[t] < c[cand] - _EPS):
                first = t if first is None else first
                cand = t
        if cand is None or (st["range_id"], cand) in seen:
            continue
        seen.add((st["range_id"], cand))
        # Nhịp điều chỉnh được dò ngay sau phiên SOS, nhưng mọi trạng thái của LPS chỉ được biết từ khi SOS đã xác nhận
        known = int(st["known"])
        first = max(first, known)
        fail = None if fail is None else (max(fail[0], known), fail[1])
        demand_at = conf
        conf = None if conf is None else max(conf, known)
        details = {
            "lps_definition": "candidate_confirmed", "strength": st["kind"], **st["details"], "support_level": round(sup, 4),
            "resistance": round(sup, 4), "pullback_mean_vol_ratio": round(float(np.nanmean(vr[pull:cand + 1])), 3),
            "depth_close_pct": round(max(float((sup - c[pull:cand + 1].min()) / sup * 100), 0.0), 2),
        }
        pending = StatusChange(EventStatus.CANDIDATE, first, dates[first], f"điều chỉnh về hỗ trợ {vn_num(sup)}, volume và biên độ giảm, chờ cầu quay lại")
        if conf is None:
            hist = [pending] + ([StatusChange(EventStatus.INVALIDATED, fail[0], dates[fail[0]], fail[1])] if fail else [])
            cands.append(_candidate(df, EventType.LPS, cand, st["range_id"], details, hist))
            continue
        details.update({"demand_date": f"{dates[demand_at]:%Y-%m-%d}", "demand_vol_ratio": float(vr[demand_at]), "demand_close_pos": float(cp[demand_at]),
                        "demand_ceiling_locked": bool(ceiling_locked[demand_at])})
        if reclaim_at > cand:
            # Xuyên nhẹ sau ứng viên rồi lấy lại hỗ trợ: độ sâu tính tới phiên cầu quay lại
            details.update({"reclaim_date": f"{dates[reclaim_at]:%Y-%m-%d}",
                            "depth_close_pct": round(max(float((sup - c[pull:demand_at + 1].min()) / sup * 100), 0.0), 2)})
        hist = [pending, StatusChange(EventStatus.CONFIRMED, conf, dates[conf], f"close {vn_num(c[demand_at])} đảo chiều tăng, volume cao hơn phiên LPS")]
        broke = _lps_break(c, sup, demand_at, cfg.lifecycle.watch_bars, cfg, rejection)
        if broke is not None:
            hist.append(StatusChange(EventStatus.INVALIDATED, max(broke[0], conf), dates[max(broke[0], conf)], broke[1]))
        out.append(replace(_make_event(df, EventType.LPS, cand, conf, st["range_id"], details), history=tuple(hist)))
    return out, cands


def _log_lps_assessments(
    df: pd.DataFrame, events: list[Event], lps: list[Event], lps_others: list[Event], assessments: dict[str, tuple[Verdict, ...]]
) -> dict[str, tuple[Verdict, ...]]:
    """LPS của nhật ký đánh giá lại theo định nghĩa mới: cùng phiên -> lấy trạng thái LPS mới; không đạt -> bác bỏ."""
    out = dict(assessments)
    by_idx = {(e.range_id, e.idx): e for e in lps_others + lps}
    dates = df.index
    for e in events:
        if e.kind != EventType.LPS:
            continue
        match = by_idx.get((e.range_id, e.idx))
        out[e.event_id] = _from_history(match) if match is not None else (
            Verdict(CONFIRMED, e.confirmed_idx, dates[e.confirmed_idx], "theo quy tắc nhật ký"),
            Verdict(REJECTED, e.confirmed_idx, dates[e.confirmed_idx], "không đạt định nghĩa LPS: thiếu vị trí, volume, biên độ hoặc phản ứng của cầu"))
    return out


def _signs_of_weakness(df: pd.DataFrame, ranges: list[TradingRange], swings: list[Swing], cfg: Config) -> tuple[list[Event], list[Event]]:
    """SOW theo định nghĩa 11/11/2026 (docs/event-definitions.md), đối xứng với `_signs_of_strength`: (đã từng xác nhận, ứng viên chưa / không xác nhận).
    Hai phạm vi (`details["scope"]`): breakdown (thủng support của range đang hoạt động), internal (trong range, thủng đáy swing gần nhất
    nhưng chưa thủng support). `details["level"]` là mức đã thủng.
    Ứng viên: nến đạt ngưỡng `distribution.sow_*`, hoặc chuỗi khóa sàn (chỉ breakdown). Xác nhận: trong `sow_follow_through_bars` phiên
    close dưới low phiên SOW, hoặc giữ dưới mức đã thủng đủ số phiên. Bác bỏ ứng viên: close lấy lại mức đã thủng.
    Sau xác nhận: close trên giữa range (nội bộ: trên resistance) trong `sow_watch_bars` phiên. Gộp như SOS. Chỉ dùng dữ liệu <= t.

    `sow_hold_bars` > 0 (chỉ breakdown): cú thoát xuống còn có thể là Spring hay shakeout, nên chỉ xác nhận khi đủ số phiên đó không có
    close nào lấy lại support; mọi phiên giảm mạnh về sau của cùng lần thoát gộp vào SOW đầu tiên còn hiệu lực."""
    rc, dc = cfg.revision, cfg.distribution
    r_ = _rounded(df, cfg.indicators.ratio_decimals)
    vr, cp, sa = (r_[k].to_numpy(dtype=float) for k in ("vol_ratio", "close_pos", "spread_atr"))
    o, lo, c = (df[k].to_numpy(dtype=float) for k in ("open", "low", "close"))
    atr_ref = df["atr_ref"].to_numpy(dtype=float)
    dates = df.index
    last = len(df) - 1
    lows = sorted((s for s in swings if s.kind == "low"), key=lambda s: s.idx)
    low_conf = [s.confirmed_idx for s in lows]
    with np.errstate(invalid="ignore"):
        weak = (c < o) & (sa > dc.sow_min_spread_atr) & (vr > dc.sow_min_vol_ratio) & (cp <= dc.sow_max_close_pos + _EPS)
    weak = np.where(np.isnan(atr_ref), False, weak)
    if "floor_locked" in df.columns:
        lk = df["floor_locked"].astype(bool)
        reached = lk & (lk.astype(int).rolling(dc.sow_floor_chain_window, min_periods=1).sum() >= dc.sow_floor_chain_min_days)
        chain = (reached & ~reached.shift(1, fill_value=False)).to_numpy(dtype=bool)
        floor_locked = lk.to_numpy(dtype=bool)
    else:
        chain = floor_locked = np.zeros(len(df), dtype=bool)
    n = rc.sow_follow_through_bars

    confirmed: list[Event] = []
    others: list[Event] = []
    for rng in ranges:
        sup, res = float(rng.support), float(rng.resistance)
        mid = (sup + res) / 2
        end = rng.end_confirmed_idx if rng.end_confirmed_idx is not None else last
        found: list[tuple[int, float, str, str]] = []      # (phiên, mức đã thủng, phạm vi, dạng)
        for i in range(rng.confirmed_idx + 1, end + 1):
            if np.isnan(atr_ref[i]):
                continue
            if c[i] < sup - dc.sow_min_breakdown_atr * atr_ref[i] - _EPS and (weak[i] or chain[i]):
                found.append((i, sup, "breakdown", "wide_spread" if weak[i] else "floor_chain"))
                continue
            if not weak[i]:
                continue
            known = lows[:bisect_right(low_conf, i)]
            if known and sup - _EPS <= c[i] < known[-1].price - _EPS:
                found.append((i, float(known[-1].price), "internal", "wide_spread"))
        prev: dict[str, tuple[int, int | None]] = {}       # phạm vi -> (phiên, phiên hết hiệu lực hoặc None)
        waited: dict[str, int] = {}                        # phạm vi -> phiên xác nhận của SOW chờ qua nhịp hồi kiểm tra support
        for i, level, scope, form in found:
            details: dict[str, Any] = {
                "sow_definition": "candidate_confirmed", "scope": scope, "form": form, "level": round(level, 4),
                "support": round(sup, 4), "resistance": round(res, 4), "range_mid": round(mid, 4),
                "breakdown_atr": round(float((level - c[i]) / atr_ref[i]), 3), "floor_locked": bool(floor_locked[i]),
            }
            pending = StatusChange(EventStatus.CANDIDATE, i, dates[i], "nến giảm mạnh thủng " + ("đáy swing trong range" if scope == "internal" else "support") + ", chờ follow-through")
            p = prev.get(scope)
            hold = rc.sow_hold_bars if scope == "breakdown" else 0
            if p is not None and (p[1] is None or p[1] > i) and (hold > 0 or i - max(p[0], waited.get(scope, 0)) < rc.sow_merge_bars):
                others.append(_candidate(df, EventType.SOW, i, rng.range_id, details, [
                    pending, StatusChange(EventStatus.REVISED, i, dates[i], f"gộp vào SOW {vn_ts(dates[p[0]])}")]))
                continue
            conf: int | None = None
            how = ""
            ended: tuple[int, str] | None = None
            # `break_retest_max`: hồi nông về trên support chưa phủ định breakdown (LPSY), chờ tiếp tới khi close dưới low phiên SOW
            allow = level + rc.break_retest_max * (res - sup) if scope == "breakdown" else level
            retested = False
            if hold > 0:
                back = next((j for j in range(i + 1, min(i + hold, last) + 1) if c[j] > level + _EPS), None)
                if back is not None:
                    ended = back, f"close {vn_num(c[back])} lấy lại mức đã thủng {vn_num(level)} trong {hold} phiên: có thể là Spring hoặc shakeout"
                elif i + hold <= last:
                    conf, how = i + hold, f"{hold} phiên không close nào lấy lại mức đã thủng {vn_num(level)}"
            for j in range(i + 1, last + 1) if hold <= 0 else ():
                if j > i + n and not (retested and j <= i + rc.sow_watch_bars):
                    break
                if c[j] > level + _EPS and c[j] <= allow + _EPS:
                    retested = True
                    continue
                if c[j] > level + _EPS:
                    ended = j, f"close {vn_num(c[j])} lấy lại mức đã thủng {vn_num(level)}" + (" quá sâu vào range" if retested else f" trong {n} phiên")
                    break
                if c[j] < lo[i] - _EPS:
                    conf, how = j, "close dưới low phiên SOW" + (f" sau nhịp hồi kiểm tra support {vn_num(level)}" if retested else "")
                    break
            if conf is None and ended is None and retested and i + rc.sow_watch_bars <= last:
                ended = i + rc.sow_watch_bars, f"sau {rc.sow_watch_bars} phiên không close dưới low phiên SOW"
            if hold <= 0 and conf is None and ended is None and not retested and i + n <= last:
                conf, how = i + n, f"giữ dưới mức đã thủng {n} phiên"
            if conf is None:
                hist = [pending] + ([StatusChange(EventStatus.INVALIDATED, ended[0], dates[ended[0]], ended[1])] if ended else [])
                others.append(_candidate(df, EventType.SOW, i, rng.range_id, details, hist))
                prev[scope] = (i, ended[0] if ended else None)
                continue
            # Sau xác nhận: hồi lên kiểm tra support cũ là bình thường (LPSY); chỉ khi quay sâu vào range thì SOW thất bại
            fail_at, what = (res, f"resistance {vn_num(res)}") if scope == "internal" else (mid, f"giữa range {vn_num(mid)}")
            gone = next((t for t in range(conf + 1, min(conf + rc.sow_watch_bars, last) + 1) if c[t] > fail_at + _EPS), None)
            details.update({"follow_through": how, "follow_through_bars": conf - i})
            hist = [pending, StatusChange(EventStatus.CONFIRMED, conf, dates[conf], how)]
            if gone is not None:
                hist.append(StatusChange(EventStatus.INVALIDATED, gone, dates[gone], f"close {vn_num(c[gone])} > {what}: "
                                         + ("mất cấu trúc" if scope == "internal" else "breakdown thất bại")))
            confirmed.append(replace(_make_event(df, EventType.SOW, i, conf, rng.range_id, details), history=tuple(hist)))
            prev[scope] = (i, gone)
            if retested:
                waited[scope] = conf
    return sorted(confirmed, key=lambda e: e.idx), sorted(others, key=lambda e: e.idx)


def _lpsy_break(close: np.ndarray, level: float, start: int, watch: int, cfg: Config) -> tuple[int, str] | None:
    """LPSY đã xác nhận bị bác bỏ khi close cao quá `lpsy_max_depth` trên kháng cự, hoặc quá `lpsy_max_bars` close liên tiếp trên kháng cự."""
    rc = cfg.revision
    run = 0
    for t in range(start + 1, min(start + watch, len(close) - 1) + 1):
        if close[t] <= level + _EPS:
            run = 0
            continue
        run += 1
        if (close[t] - level) / level > rc.lpsy_max_depth + _EPS:
            return t, f"close {vn_num(close[t])} cao hơn {vn_g(rc.lpsy_max_depth * 100)}% trên kháng cự {vn_num(level)}"
        if run > rc.lpsy_max_bars:
            return t, f"quá {rc.lpsy_max_bars} close liên tiếp trên kháng cự {vn_num(level)}"
    return None


def _same_bar_conflicts(
    df: pd.DataFrame, losers: list[Event], winners: list[Event], why: Callable[[Event], str]
) -> tuple[list[Event], set[int]]:
    """Hai cách đọc cùng một nến: khi sự kiện thắng (`winners`, đã xác nhận) xác nhận, sự kiện thua cùng phiên bị bác bỏ tại phiên đó;
    lần bác bỏ muộn hơn của nó (nếu có) được thay, lần bác bỏ sớm hơn giữ nguyên. Trả về (sự kiện thua, các phiên bị bác bỏ)."""
    dates = df.index
    win_at = {w.idx: w for w in winners if w.confirmed_idx >= 0}
    out: list[Event] = []
    hit: set[int] = set()
    for e in losers:
        w = win_at.get(e.idx)
        if w is None:
            out.append(e)
            continue
        ended = next((h for h in e.history if h.status in (EventStatus.INVALIDATED, EventStatus.REVISED)), None)
        if ended is not None and ended.idx <= w.confirmed_idx:
            out.append(e)          # đã bị bác bỏ trước khi sự kiện kia xác nhận
            continue
        base = [h for h in e.history if h.status not in (EventStatus.INVALIDATED, EventStatus.REVISED)]
        at = max(w.confirmed_idx, max(h.idx for h in base))
        out.append(replace(e, history=tuple(base) + (StatusChange(EventStatus.INVALIDATED, at, dates[at], why(w)),)))
        hit.add(e.idx)
    return out, hit


def _sows_after_sc(sows: list[Event], scs: list[Event]) -> tuple[list[Event], list[Event]]:
    """`sow_hold_bars`: SC cùng phiên xác nhận trong lúc SOW còn chờ thì SOW chưa từng được xác nhận. Trả về (SOW, ứng viên SOW bị SC loại)."""
    sc_at = {s.idx: s.confirmed_idx for s in scs if s.confirmed_idx >= 0 and s.invalidated is None}
    late = [e for e in sows if e.idx in sc_at and sc_at[e.idx] < e.confirmed_idx]
    return [e for e in sows if e not in late], [
        replace(e, confirmed_idx=-1, confirmed_date=pd.NaT, history=tuple(h for h in e.history if h.status == EventStatus.CANDIDATE)) for e in late]


def _sow_sc_conflicts(df: pd.DataFrame, sows: list[Event], scs: list[Event], standing_only: bool = False) -> tuple[list[Event], set[int]]:
    """SOW cùng phiên với SC đã xác nhận: cùng một nến không thể vừa là cung kiểm soát vừa là cung cạn kiệt. Khi SC xác nhận
    (giá phản ứng tăng), cách đọc SOW bị bác bỏ tại phiên đó. Trả về (SOW, phiên bị bác bỏ).
    `standing_only`: SC về sau bị bác bỏ thì không còn loại SOW, cách đọc cung kiểm soát được khôi phục."""
    return _same_bar_conflicts(df, sows, [s for s in scs if not standing_only or s.invalidated is None], lambda sc: f"SC {vn_ts(sc.date)} đã xác nhận cùng phiên: cao trào bán, cung cạn kiệt, không phải SOW")


def _sc_in_range_springs(df: pd.DataFrame, ranges: list[TradingRange], scs: list[Event], cfg: Config) -> list[Event]:
    """SC rũ bỏ trong range (`sc_in_range_spring`): SC đã xác nhận có đáy dưới hỗ trợ của range đang hoạt động tại phiên SC, và range
    lấy lại hỗ trợ (close >= support) trong `revision.spring_max_bars` phiên tính từ phiên SC, trước khi range
    xác nhận thoát: cú giảm là rũ bỏ của range đó (Spring), không phải cao trào mở cấu trúc mới. SC bị bác bỏ tại phiên lấy lại (hoặc
    phiên xác nhận nếu muộn hơn); `details["in_range_id"]` ghi range để Spring của range đó không bị coi là "đã có SC mới".
    Chỉ dùng dữ liệu đến phiên lấy lại."""
    c = df["close"].to_numpy(dtype=float)
    dates = df.index
    last = len(df) - 1
    out: list[Event] = []
    for sc in scs:
        if sc.invalidated is not None:
            out.append(sc)
            continue
        rng = next((r for r in reversed(ranges) if r.confirmed_idx <= sc.idx
                    and (r.end_confirmed_idx is None or r.end_confirmed_idx > sc.idx) and sc.low < r.support - _EPS), None)
        if rng is None:
            out.append(sc)
            continue
        stop = min(sc.idx + cfg.revision.spring_max_bars - 1, last)
        if rng.end_confirmed_idx is not None:
            stop = min(stop, rng.end_confirmed_idx - 1)
        back = next((t for t in range(sc.idx + 1, stop + 1) if c[t] >= rng.support - _EPS), None)
        if back is None:
            out.append(sc)
            continue
        at = max(back, sc.confirmed_idx)
        why = (f"close {vn_num(c[back])} lấy lại hỗ trợ {vn_num(rng.support)} của TR {vn_ts(rng.start_date)} khi range chưa thoát: "
               "rũ bỏ trong range (Spring), không phải SC mới")
        out.append(replace(sc, details={**sc.details, "in_range_id": rng.range_id},
                           history=sc.history + (StatusChange(EventStatus.INVALIDATED, at, dates[at], why),)))
    return out


def _st_spring_conflicts(df: pd.DataFrame, sts: list[Event], springs: list[Event]) -> tuple[list[Event], set[int]]:
    """ST cùng phiên với Spring hoặc Spring Test đã xác nhận (`st_spring_conflict`): range đã có hỗ trợ, cú xuyên hỗ trợ rồi lấy lại là
    Spring (pha C), không phải ST của pha A/B. ST bị bác bỏ tại phiên Spring (Test) xác nhận."""
    return _same_bar_conflicts(df, sts, springs, lambda sp: f"{sp.kind.value} {vn_ts(sp.date)} đã xác nhận cùng phiên: cú xuyên hỗ trợ range, không phải ST")


def _lpsy_events(df: pd.DataFrame, sows: list[Event], cfg: Config) -> tuple[list[Event], list[Event]]:
    """LPSY theo định nghĩa 11/11/2026 (docs/event-definitions.md), đối xứng với `_lps_events`: (đã từng xác nhận, ứng viên chưa / không xác nhận).
    Nền là SOW đã xác nhận theo định nghĩa mới; kháng cự là mức SOW đã thủng. Mỗi SOW tối đa một LPSY. Mọi điều kiện tại t chỉ dùng dữ liệu <= t."""
    rc = cfg.revision
    r_ = _rounded(df, cfg.indicators.ratio_decimals)
    vr, cp, sa = (r_[k].to_numpy(dtype=float) for k in ("vol_ratio", "close_pos", "spread_atr"))
    o, lo, c = (df[k].to_numpy(dtype=float) for k in ("open", "low", "close"))
    atr_ref = df["atr_ref"].to_numpy(dtype=float)
    floor_locked = (df["floor_locked"] if "floor_locked" in df.columns else pd.Series(False, index=df.index)).to_numpy(dtype=bool)
    ceiling_locked = (df["ceiling_locked"] if "ceiling_locked" in df.columns else pd.Series(False, index=df.index)).to_numpy(dtype=bool)
    value_bn = (df["vol_ma"] * df["close"] * 1000 / 1e9).to_numpy(dtype=float)    # giá trị giao dịch TB20, tỷ đồng
    dates = df.index
    last = len(df) - 1
    out: list[Event] = []
    cands: list[Event] = []
    seen: set[tuple[int | None, int]] = set()
    for sow in sorted(sows, key=lambda e: e.idx):
        level = float(sow.details["level"])
        if level <= 0:
            continue
        trough = sow.idx
        rally: int | None = None
        cand: int | None = None
        first: int | None = None
        run = 0
        conf: int | None = None
        fail: tuple[int, str] | None = None
        for t in range(sow.idx + 1, last + 1):
            if cand is not None:
                if c[t] < lo[cand] - _EPS and c[t] < o[t] and cp[t] <= rc.lpsy_supply_close_pos + _EPS and (floor_locked[t] or vr[t] > vr[cand] + _EPS):
                    conf = t
                    break
                if t - cand > rc.lpsy_confirm_bars:
                    fail = t, f"không có phản ứng giảm từ cung trong {rc.lpsy_confirm_bars} phiên"
                    break
            if c[t] <= c[trough] + _EPS:
                if cand is not None:
                    fail = t, "xuống dưới đáy nhưng chưa thấy cung quay lại"
                    break
                trough, rally = t, None
                if t > sow.idx + rc.lpsy_window:
                    break
                continue
            if rally is None:
                if t > sow.idx + rc.lpsy_window:
                    break
                rally = t
            run = run + 1 if c[t] > level + _EPS else 0
            if (c[t] - level) / level > rc.lpsy_max_depth + _EPS:
                fail = t, f"close {vn_num(c[t])} cao hơn {vn_g(rc.lpsy_max_depth * 100)}% trên kháng cự {vn_num(level)}"
                break
            if run > rc.lpsy_max_bars:
                fail = t, f"quá {rc.lpsy_max_bars} close liên tiếp trên kháng cự {vn_num(level)}"
                break
            if ceiling_locked[t]:
                fail = t, "phiên khóa trần: cầu còn mạnh"
                break
            if c[t] > o[t] and vr[t] >= rc.lpsy_demand_vol_ratio and sa[t] >= rc.lpsy_demand_spread_atr:
                fail = t, f"phiên tăng volume {vn_num(vr[t])}x, biên độ {vn_num(sa[t])} ATR: cầu còn mạnh"
                break
            if t == rally or np.isnan(atr_ref[t]) or value_bn[t] < rc.lpsy_min_value_bn:
                continue
            near = c[t] >= level - rc.lpsy_near_atr * atr_ref[t] - _EPS and c[t] - c[trough] >= rc.lpsy_min_rally_atr * atr_ref[t] - _EPS
            weaker = vr[t] < np.nanmean(vr[rally:t]) - _EPS and sa[t] < np.nanmean(sa[rally:t]) - _EPS
            below_fall = np.nanmean(vr[rally:t + 1]) < np.nanmean(vr[sow.idx:trough + 1]) - _EPS
            # Phiên đủ điều kiện được dời lên phiên có close cao hơn: LPSY là điểm cầu yếu nhất ở vùng kháng cự
            if near and weaker and below_fall and (cand is None or c[t] > c[cand] + _EPS):
                first = t if first is None else first
                cand = t
        if cand is None or (sow.range_id, cand) in seen:
            continue
        seen.add((sow.range_id, cand))
        # Nhịp hồi được dò ngay sau phiên SOW, nhưng mọi trạng thái của LPSY chỉ được biết từ khi SOW đã xác nhận
        known = sow.confirmed_idx
        first = max(first, known)
        fail = None if fail is None else (max(fail[0], known), fail[1])
        supply_at = conf
        conf = None if conf is None else max(conf, known)
        details = {
            "lpsy_definition": "candidate_confirmed", "sow_date": f"{sow.date:%Y-%m-%d}", "sow_scope": sow.details["scope"],
            "resistance_level": round(level, 4), "rally_mean_vol_ratio": round(float(np.nanmean(vr[rally:cand + 1])), 3),
            "above_level_pct": round(max(float((c[rally:cand + 1].max() - level) / level * 100), 0.0), 2),
        }
        pending = StatusChange(EventStatus.CANDIDATE, first, dates[first], f"hồi về kháng cự {vn_num(level)}, volume và biên độ giảm, chờ cung quay lại")
        if conf is None:
            hist = [pending] + ([StatusChange(EventStatus.INVALIDATED, fail[0], dates[fail[0]], fail[1])] if fail else [])
            cands.append(_candidate(df, EventType.LPSY, cand, sow.range_id, details, hist))
            continue
        details.update({"supply_date": f"{dates[supply_at]:%Y-%m-%d}", "supply_vol_ratio": float(vr[supply_at]),
                        "supply_close_pos": float(cp[supply_at]), "supply_floor_locked": bool(floor_locked[supply_at])})
        hist = [pending, StatusChange(EventStatus.CONFIRMED, conf, dates[conf], f"close {vn_num(c[supply_at])} đảo chiều giảm, volume cao hơn phiên LPSY")]
        broke = _lpsy_break(c, level, supply_at, rc.sow_watch_bars, cfg)
        if broke is not None:
            hist.append(StatusChange(EventStatus.INVALIDATED, max(broke[0], conf), dates[max(broke[0], conf)], broke[1]))
        out.append(replace(_make_event(df, EventType.LPSY, cand, conf, sow.range_id, details), history=tuple(hist)))
    return out, cands


def _multi_bar_climax(
    i: int, h: np.ndarray, lo: np.ndarray, c: np.ndarray, vr: np.ndarray, atr_ref: np.ndarray, rc: Any,
    volume: np.ndarray | None = None,
) -> tuple[int, float] | None:
    """SC nhiều phiên (`sc_multi_bars`): cao trào bán trải trên 2..N phiên giảm liên tiếp, kết thúc ở phiên i có volume lớn nhất chuỗi.
    Biên độ gộp tính kiểu True Range: từ max(close trước chuỗi, high cao nhất) tới low thấp nhất, theo ATR tại phiên đầu chuỗi
    (ATR chưa bị chính chuỗi giảm làm phình). Chuỗi ngắn nhất đạt ngưỡng được chọn. Trả về (phiên đầu chuỗi, biên độ ATR) hoặc None.
    `volume` (khi bật `sc_multi_raw_volume`): phiên cuối so volume thật với các phiên trong chuỗi thay cho tỷ lệ TB20.
    Chỉ dùng dữ liệu đến phiên i."""
    peak = vr if volume is None else volume
    if rc.sc_multi_bars < 2 or c[i] >= c[i - 1] - _EPS:
        return None
    for k in range(2, rc.sc_multi_bars + 1):
        s = i - k + 1
        if s < 1 or np.isnan(atr_ref[s]) or atr_ref[s] <= 0:
            return None
        if c[s] >= c[s - 1] - _EPS:          # chuỗi chỉ gồm phiên close giảm
            return None
        if peak[s:i].max() > peak[i] + _EPS:    # phiên cuối là phiên volume lớn nhất chuỗi
            continue
        if rc.sc_multi_total_vol_ratio > 0 and vr[s:i + 1].sum() < rc.sc_multi_total_vol_ratio - _EPS:   # tổng volume chuỗi
            continue
        span = (max(c[s - 1], h[s:i + 1].max()) - lo[s:i + 1].min()) / atr_ref[s]
        if span >= rc.sc_multi_spread_atr - _EPS:
            return s, round(float(span), 3)
    return None


def _selling_climaxes(df: pd.DataFrame, stages: StageResult, cfg: Config) -> tuple[list[Event], list[Event]]:
    """SC theo định nghĩa 05/11/2026: (đã từng xác nhận, ứng viên chưa / không xác nhận). Mọi điều kiện tại t chỉ dùng dữ liệu <= t."""
    rc, sc = cfg.revision, cfg.sc
    dec = cfg.indicators.ratio_decimals
    r = _rounded(df, dec)
    width = ((df["tr"] / df["atr_ref"]).round(dec) if sc.spread_measure == "true_range" else r["spread_atr"]).to_numpy(dtype=float)
    o, h, lo, c = (df[k].to_numpy(dtype=float) for k in ("open", "high", "low", "close"))
    vr, cp = r["vol_ratio"].to_numpy(dtype=float), r["close_pos"].to_numpy(dtype=float)
    atr_ref = df["atr_ref"].to_numpy(dtype=float)
    sma = df["sma"].to_numpy(dtype=float)
    dates = df.index
    last = len(df) - 1
    raw_vol = df["volume"].to_numpy(dtype=float) if rc.sc_multi_raw_volume else None
    max_close = df["close"].rolling(sc.trend_lookback, min_periods=sc.trend_lookback).max().to_numpy(dtype=float)
    lowest = df["low"].rolling(sc.lowest_low_lookback, min_periods=sc.lowest_low_lookback).min().to_numpy(dtype=float)
    floors = floor_days(df, cfg.data.price_limit, cfg.data.limit_tolerance).astype(int)
    floor_count = floors.shift(1).rolling(sc.floor_chain_window, min_periods=1).sum().to_numpy(dtype=float)
    stage = stages.series["stage"].to_numpy(dtype=object)
    slope = cfg.stage.slope_bars

    stubs: list[Event] = []
    for i in range(1, len(df)):
        if np.isnan(max_close[i]) or np.isnan(lowest[i]) or np.isnan(sma[i]) or np.isnan(atr_ref[i]):
            continue
        decline = 1 - c[i] / max_close[i]
        falling = i >= slope and sma[i] < sma[i - slope]
        prior = decline >= sc.min_decline and lo[i] <= lowest[i] and (not sc.require_below_sma or c[i] < sma[i]) \
            and (stage[i] == MARKDOWN or falling)
        wide = width[i] > sc.min_spread_atr and c[i] < c[i - 1]
        chain = floor_count[i] >= sc.floor_chain_min_days and cp[i] >= sc.min_close_pos
        single = vr[i] > sc.min_vol_ratio and (wide or chain)
        multi_vol = vr[i] >= rc.sc_multi_last_vol_ratio - _EPS if rc.sc_multi_last_vol_ratio > 0 else vr[i] > sc.min_vol_ratio
        # Phiên đủ biên độ một phiên mà thiếu volume chỉ xét dạng nhiều phiên khi bật `sc_multi_wide_low_vol` (ví dụ VCI 16/07/2026)
        skip = single or ((wide or chain) and not rc.sc_multi_wide_low_vol)
        multi = None if skip or not prior or not multi_vol else _multi_bar_climax(i, h, lo, c, vr, atr_ref, rc, raw_vol)
        # SC một phiên đủ biên độ mà volume chỉ từ `sc_low_vol_min_ratio` (ví dụ VCI 20/07/2026): chỉ xác nhận bằng phản ứng tăng mạnh
        low_vol = bool(rc.sc_low_vol_min_ratio > 0 and wide and not single and not multi and vr[i] >= rc.sc_low_vol_min_ratio - _EPS)
        if not prior or not (single or multi or low_vol):
            continue
        span = h[i] - lo[i]
        wick = (min(o[i], c[i]) - lo[i]) / span if span > 0 else 0.0
        absorbed = bool(cp[i] >= sc.min_close_pos or wick >= 1 / 3)
        stubs.append(_make_event(df, EventType.SC, i, i, None, {
            "sc_definition": "candidate_confirmed", "form": "multi_bar" if multi else "wide_low_vol" if low_vol else "wide_spread" if wide else "floor_chain",
            "decline_from_high": round(float(decline), 4), "width_atr": float(width[i]), "lower_wick": round(float(wick), 3),
            "absorption": "cùng phiên" if absorbed else "chờ phản ứng", "floor_days_before": int(floor_count[i]),
            **({} if not multi else {"multi_bar_start": f"{dates[multi[0]]:%Y-%m-%d}", "multi_bar_atr": multi[1],
                                    "multi_bar_vol": round(float(vr[multi[0]:i + 1].sum()), 2)}),
        }))
    ar_conf = {f"{dates[r['parent'].idx]:%Y-%m-%d}": r["conf"] for r in _ar_reactions(df, stubs, "up", cfg) if r["conf"] is not None}

    confirmed: list[Event] = []
    others: list[Event] = []
    prev: tuple[int, float, int | None, int | None] | None = None   # phiên, đáy, phiên xác nhận, phiên bác bỏ của ứng viên trước
    for stub in stubs:
        i = stub.idx
        day = f"{dates[i]:%Y-%m-%d}"
        pending = StatusChange(EventStatus.CANDIDATE, i, dates[i], "giảm mạnh, volume đột biến, chờ phản ứng các phiên sau")
        # Vẫn trong vùng climax của ứng viên trước và chưa thủng ngưỡng: gộp, không tính là SC mới
        if prev is not None and i - prev[0] < sc.cooldown_bars and (prev[3] is None or prev[3] > i) and lo[i] >= prev[1] - rc.sc_max_undercut_atr * atr_ref[prev[0]]:
            others.append(replace(_candidate(df, EventType.SC, i, None, dict(stub.details), [
                pending, StatusChange(EventStatus.REVISED, i, dates[i], f"gộp vào ứng viên SC {vn_ts(dates[prev[0]])}")])))
            continue
        floor = lo[i] - rc.sc_max_undercut_atr * atr_ref[i]
        zone = lo[i]
        how: str | None = None
        conf: int | None = None
        rej: tuple[int, str] | None = None
        horizon = max(rc.sc_confirm_window, cfg.ar.window)
        waiting = False
        expire = i + horizon                   # phiên hết hạn; thủng ở phiên cuối cửa sổ thì kết luận dời sang phiên sau
        for t in range(i + 1, min(i + horizon, last) + 1):
            if c[t] < floor - _EPS:
                why = f"close {vn_num(c[t])} thủng đáy ứng viên {vn_num(lo[i])} quá {vn_g(rc.sc_max_undercut_atr)} ATR"
                if not rc.sc_undercut_reclaim:
                    rej = t, why
                elif t == last:
                    waiting = True             # chờ phiên sau: có phủ định cú thủng không
                elif _is_demand(t + 1, vr, cp, o, c, cfg) and c[t + 1] >= floor - _EPS:
                    zone = min(zone, lo[t])    # phiên cầu lấy lại ngưỡng: rũ bỏ, đáy vùng dời xuống
                    expire = max(expire, t + 1)
                    continue
                else:
                    rej = t + 1, f"{why}, phiên sau không lấy lại"
                break
            zone = min(zone, lo[t])
            strict = stub.details["form"] == "wide_low_vol"     # volume thấp: chỉ phản ứng tăng mạnh mới xác nhận
            if ar_conf.get(day) == t and not strict:
                how = "có Automatic Rally"
            elif t - i <= rc.sc_confirm_window:
                if c[t] >= zone + rc.sc_reaction_atr * atr_ref[t] - _EPS:
                    how = f"phản ứng tăng mạnh: close {vn_num(c[t])} cách đáy vùng tối thiểu {vn_g(rc.sc_reaction_atr)} ATR"
                elif not strict and stub.details["absorption"] == "cùng phiên" and t - i >= rc.sc_stabilize_bars \
                        and c[i + 1:t + 1].min() >= lo[i] - _EPS and np.nanmean(vr[i + 1:t + 1]) <= rc.sc_stabilize_vol_factor * vr[i]:
                    how = "giá ổn định, volume giảm"
            if how:
                conf = t
                break
        if conf is None and rej is None and not waiting and expire <= last:
            rej = expire, f"không có phản ứng tăng hoặc AR trong {horizon} phiên"
        details = {**stub.details, "lowest_low": float(zone)}
        if conf is None:
            hist = [pending] + ([StatusChange(EventStatus.INVALIDATED, rej[0], dates[rej[0]], rej[1])] if rej else [])
            others.append(_candidate(df, EventType.SC, i, None, details, hist))
            prev = (i, float(lo[i]), None, rej[0] if rej else None)
            continue
        # Đã xác nhận: chỉ bác bỏ khi thủng ngưỡng trước khi giá kịp hồi thành AR; sau đó là việc của range (ST, Spring)
        level = zone + sc.ar_min_atr * atr_ref[i]
        after = None
        peak = c[conf]
        for t in range(conf + 1, min(conf + sc.fail_window, last) + 1):
            if peak >= level:
                break
            if c[t] < floor - _EPS:
                if rc.sc_undercut_reclaim:
                    if t == last:
                        break
                    if _is_demand(t + 1, vr, cp, o, c, cfg) and c[t + 1] >= floor - _EPS:
                        continue
                after = t
                break
            peak = max(peak, c[t])
        details["confirmation"] = how
        hist = [pending, StatusChange(EventStatus.CONFIRMED, conf, dates[conf], how)]
        at = None if after is None else after + 1 if rc.sc_undercut_reclaim else after   # bật phủ định: kết luận tại phiên sau
        if at is not None:
            hist.append(StatusChange(EventStatus.INVALIDATED, at, dates[at], f"close {vn_num(c[after])} thủng đáy SC {vn_num(lo[i])} trước khi có AR"
                                     + (", phiên sau không lấy lại" if rc.sc_undercut_reclaim else "")))
        e = replace(_make_event(df, EventType.SC, i, conf, None, details), low=float(zone), history=tuple(hist))
        confirmed.append(e)
        prev = (i, float(lo[i]), conf, at)
    return confirmed, others


def _preliminary_supplies(
    df: pd.DataFrame, stages: StageResult, bcs: list[Event], bc_others: list[Event], cfg: Config,
) -> list[Event]:
    """PSY (22/12/2026, docs/event-definitions.md#psy), đối xứng với PS: chỉ trả PSY đã từng xác nhận.

    Ứng viên: bối cảnh tăng, vùng đỉnh mới, volume và biên độ lớn, có dấu hiệu cung, không khóa trần, rồi giá phản ứng giảm trong
    `ps_reaction_bars` phiên. Xác nhận tại phiên BC xác nhận: BC cách `ps_min_gap`..`ps_sc_window` phiên, đỉnh cao hơn đỉnh PSY;
    mỗi BC nhận ứng viên gần nhất. BC bị bác bỏ thì PSY bị bác bỏ theo. Ngưỡng dùng chung với PS, trừ `psy_min_rise`."""
    rc = cfg.revision
    dec = cfg.indicators.ratio_decimals
    r = _rounded(df, dec)
    width = (df["tr"] / df["atr_ref"]).round(dec).to_numpy(dtype=float)
    o, h, lo, c = (df[k].to_numpy(dtype=float) for k in ("open", "high", "low", "close"))
    vr, cp = r["vol_ratio"].to_numpy(dtype=float), r["close_pos"].to_numpy(dtype=float)
    atr_ref, sma = df["atr_ref"].to_numpy(dtype=float), df["sma"].to_numpy(dtype=float)
    dates, last = df.index, len(df) - 1
    look = cfg.distribution.bc_trend_lookback
    min_close = df["close"].rolling(look, min_periods=look).min().to_numpy(dtype=float)
    prior_high = df["high"].shift(1).rolling(rc.ps_low_lookback, min_periods=rc.ps_low_lookback).max().to_numpy(dtype=float)
    locked = (df["ceiling_locked"] if "ceiling_locked" in df.columns else pd.Series(False, index=df.index)).to_numpy(dtype=bool)
    stage = stages.series["stage"].to_numpy(dtype=object)
    slope = cfg.stage.slope_bars
    climax = {e.idx for e in bcs + bc_others}      # phiên ứng viên BC thuộc nhịp cao trào, không phải PSY
    span = h - lo
    with np.errstate(divide="ignore", invalid="ignore"):
        wick = np.where(span > 0, (h - np.maximum(o, c)) / span, 0.0)
        rise = c / min_close - 1
        base = (rise >= rc.psy_min_rise - _EPS) & (c > sma) & (h >= prior_high - rc.ps_low_near_atr * atr_ref - _EPS) \
            & (vr >= rc.ps_min_vol_ratio) & (width >= rc.ps_min_spread_atr) & ~locked & ((cp <= 1 - rc.ps_min_close_pos) | (wick >= 1 / 3))

    cands: list[tuple[int, int, str]] = []         # (phiên PSY, phiên phản ứng giảm, lý do)
    for i in np.flatnonzero(base):
        if i in climax or not (stage[i] == MARKUP or (i >= slope and sma[i] > sma[i - slope])):
            continue
        for t in range(i + 1, min(i + rc.ps_reaction_bars, last) + 1):
            if c[t] > h[i] + rc.ps_max_undercut_atr * atr_ref[i] + _EPS:
                break
            if c[t] < lo[i] - _EPS or c[t] <= c[i] - rc.ps_reaction_atr * atr_ref[i] + _EPS:
                cands.append((int(i), t, f"close {vn_num(c[t])} dưới low phiên PSY {vn_num(lo[i])}" if c[t] < lo[i] - _EPS
                              else f"close {vn_num(c[t])} thấp hơn close PSY từ {vn_g(rc.ps_reaction_atr)} ATR"))
                break

    out: list[Event] = []
    used: set[int] = set()
    for b in bcs:
        fit = [x for x in cands if rc.ps_min_gap <= b.idx - x[0] <= rc.ps_sc_window and x[1] < b.idx and h[b.idx] > h[x[0]] + _EPS]
        if not fit or fit[-1][0] in used:
            continue
        i, rt, why = fit[-1]
        used.add(i)
        conf = b.confirmed_idx
        hist = [StatusChange(EventStatus.CANDIDATE, i, dates[i], "volume và biên độ lớn ở vùng đỉnh mới, có dấu hiệu cung; chờ phản ứng giảm"),
                StatusChange(EventStatus.CANDIDATE, rt, dates[rt], f"phản ứng giảm: {why}; chờ BC"),
                StatusChange(EventStatus.CONFIRMED, conf, dates[conf], f"BC {vn_ts(b.date)} xác nhận, đỉnh cao hơn high PSY")]
        if b.invalidated is not None:
            at = max(b.invalidated.idx, conf)
            hist.append(StatusChange(EventStatus.INVALIDATED, at, dates[at], f"BC {vn_ts(b.date)} bị bác bỏ"))
        details = {"psy_definition": "candidate_confirmed", "rise_from_low": round(float(rise[i]), 4), "width_atr": float(width[i]),
                   "upper_wick": round(float(wick[i]), 3), "reaction": why, "reaction_date": f"{dates[rt]:%Y-%m-%d}",
                   "bc_date": f"{b.date:%Y-%m-%d}", "bars_before_bc": b.idx - i}
        out.append(replace(_make_event(df, EventType.PSY, i, conf, None, details), history=tuple(hist)))
    return out


def _buying_climaxes(df: pd.DataFrame, stages: StageResult, cfg: Config) -> tuple[list[Event], list[Event]]:
    """BC theo định nghĩa 10/11/2026 (docs/event-definitions.md), đối xứng với `_selling_climaxes`:
    (đã từng xác nhận, ứng viên chưa / không xác nhận). Mọi điều kiện tại t chỉ dùng dữ liệu <= t."""
    rc, dc = cfg.revision, cfg.distribution
    dec = cfg.indicators.ratio_decimals
    r = _rounded(df, dec)
    width = (df["tr"] / df["atr_ref"]).round(dec).to_numpy(dtype=float)
    o, h, lo, c = (df[k].to_numpy(dtype=float) for k in ("open", "high", "low", "close"))
    vr, cp = r["vol_ratio"].to_numpy(dtype=float), r["close_pos"].to_numpy(dtype=float)
    atr_ref = df["atr_ref"].to_numpy(dtype=float)
    sma = df["sma"].to_numpy(dtype=float)
    dates = df.index
    last = len(df) - 1
    min_close = df["close"].rolling(dc.bc_trend_lookback, min_periods=dc.bc_trend_lookback).min().to_numpy(dtype=float)
    highest = df["high"].rolling(dc.bc_highest_high_lookback, min_periods=dc.bc_highest_high_lookback).max().to_numpy(dtype=float)
    ceilings = (df["close"].pct_change() >= cfg.data.price_limit - cfg.data.limit_tolerance).astype(int)
    ceiling_count = ceilings.shift(1).rolling(dc.ceiling_chain_window, min_periods=1).sum().to_numpy(dtype=float)
    locked = (df["ceiling_locked"] if "ceiling_locked" in df.columns else pd.Series(False, index=df.index)).to_numpy(dtype=bool)
    stage = stages.series["stage"].to_numpy(dtype=object)
    slope = cfg.stage.slope_bars

    stubs: list[Event] = []
    for i in range(1, len(df)):
        if np.isnan(min_close[i]) or np.isnan(highest[i]) or np.isnan(sma[i]) or np.isnan(atr_ref[i]) or min_close[i] <= 0:
            continue
        rise = c[i] / min_close[i] - 1
        rising = i >= slope and sma[i] > sma[i - slope]
        prior = rise >= dc.bc_min_rise and h[i] >= highest[i] and c[i] > sma[i] and (stage[i] == MARKUP or rising)
        # Phiên khóa trần chưa cho thấy cung: không phải ứng viên dạng biên độ lớn
        wide = width[i] > dc.bc_min_spread_atr and c[i] > c[i - 1] and not (dc.bc_exclude_ceiling_locked and locked[i])
        chain = ceiling_count[i] >= dc.ceiling_chain_min_days and cp[i] <= dc.bc_max_close_pos
        if not prior or not vr[i] > dc.bc_min_vol_ratio or not (wide or chain):
            continue
        span = h[i] - lo[i]
        wick = (h[i] - max(o[i], c[i])) / span if span > 0 else 0.0
        supply = bool(cp[i] <= dc.bc_max_close_pos or wick >= 1 / 3)
        stubs.append(_make_event(df, EventType.BC, i, i, None, {
            "bc_definition": "candidate_confirmed", "form": "wide_spread" if wide else "ceiling_chain",
            "rise_from_low": round(float(rise), 4), "width_atr": float(width[i]), "upper_wick": round(float(wick), 3),
            "supply": "cùng phiên" if supply else "chờ phản ứng", "ceiling_days_before": int(ceiling_count[i]),
        }))
    ar_conf = {f"{dates[r['parent'].idx]:%Y-%m-%d}": r["conf"] for r in _ar_reactions(df, stubs, "down", cfg) if r["conf"] is not None}

    confirmed: list[Event] = []
    others: list[Event] = []
    prev: tuple[int, float, int | None, int | None] | None = None   # phiên, đỉnh, phiên xác nhận, phiên bác bỏ của ứng viên trước
    for stub in stubs:
        i = stub.idx
        day = f"{dates[i]:%Y-%m-%d}"
        pending = StatusChange(EventStatus.CANDIDATE, i, dates[i], "tăng mạnh, volume đột biến, chờ phản ứng các phiên sau")
        # Vẫn trong vùng climax của ứng viên trước và chưa vượt ngưỡng: gộp, không tính là BC mới
        if prev is not None and i - prev[0] < dc.bc_cooldown_bars and (prev[3] is None or prev[3] > i) and h[i] <= prev[1] + rc.bc_max_overshoot_atr * atr_ref[prev[0]]:
            others.append(replace(_candidate(df, EventType.BC, i, None, dict(stub.details), [
                pending, StatusChange(EventStatus.REVISED, i, dates[i], f"gộp vào ứng viên BC {vn_ts(dates[prev[0]])}")])))
            continue
        ceiling = h[i] + rc.bc_max_overshoot_atr * atr_ref[i]
        zone = h[i]
        how: str | None = None
        conf: int | None = None
        rej: tuple[int, str] | None = None
        horizon = max(rc.bc_confirm_window, dc.ar_window)
        for t in range(i + 1, min(i + horizon, last) + 1):
            if c[t] > ceiling + _EPS:
                rej = t, f"close {vn_num(c[t])} vượt đỉnh ứng viên {vn_num(h[i])} quá {vn_g(rc.bc_max_overshoot_atr)} ATR"
                break
            zone = max(zone, h[t])
            if ar_conf.get(day) == t:
                how = "có Automatic Reaction"
            elif t - i <= rc.bc_confirm_window:
                if c[t] <= zone - rc.bc_reaction_atr * atr_ref[t] + _EPS:
                    how = f"phản ứng giảm mạnh: close {vn_num(c[t])} cách đỉnh vùng tối thiểu {vn_g(rc.bc_reaction_atr)} ATR"
                elif stub.details["supply"] == "cùng phiên" and t - i >= rc.bc_stabilize_bars \
                        and c[i + 1:t + 1].max() <= h[i] + _EPS and np.nanmean(vr[i + 1:t + 1]) <= rc.bc_stabilize_vol_factor * vr[i]:
                    how = "giá ngừng tăng, volume giảm"
            if how:
                conf = t
                break
        if conf is None and rej is None and i + horizon <= last:
            rej = i + horizon, f"không có phản ứng giảm hoặc AR trong {horizon} phiên"
        details = {**stub.details, "highest_high": float(zone)}
        if conf is None:
            hist = [pending] + ([StatusChange(EventStatus.INVALIDATED, rej[0], dates[rej[0]], rej[1])] if rej else [])
            others.append(_candidate(df, EventType.BC, i, None, details, hist))
            prev = (i, float(h[i]), None, rej[0] if rej else None)
            continue
        # Đã xác nhận: chỉ bác bỏ khi vượt ngưỡng trước khi giá kịp giảm thành AR; sau đó là việc của range (ST, UT, UTAD)
        level = zone - dc.ar_min_atr * atr_ref[i]
        after = None
        trough = c[conf]
        for t in range(conf + 1, min(conf + dc.bc_fail_window, last) + 1):
            if trough <= level:
                break
            if c[t] > ceiling + _EPS:
                after = t
                break
            trough = min(trough, c[t])
        details["confirmation"] = how
        hist = [pending, StatusChange(EventStatus.CONFIRMED, conf, dates[conf], how)]
        if after is not None:
            hist.append(StatusChange(EventStatus.INVALIDATED, after, dates[after], f"close {vn_num(c[after])} vượt đỉnh BC {vn_num(h[i])} trước khi có AR"))
        e = replace(_make_event(df, EventType.BC, i, conf, None, details), high=float(zone), history=tuple(hist))
        confirmed.append(e)
        prev = (i, float(h[i]), conf, after)
    return confirmed, others


def _ar_reactions(df: pd.DataFrame, parents: list[Event], side: str, cfg: Config) -> list[dict[str, Any]]:
    """Phản ứng ngược chiều sau SC (side "up") hoặc BC (side "down"), chỉ dùng dữ liệu đến phiên đang xét. Phía BC tính trên giá đổi dấu.
    Phiên phản ứng: giá đi đúng chiều, biên độ từ `ar_min_spread_atr` ATR, đóng cửa ở nửa thuận chiều của phiên.
    Ứng viên: đã có phiên phản ứng kể từ đáy vùng, và close rời đáy vùng tối thiểu `ar_min_displacement_atr` ATR. Không phụ thuộc volume hay phiên kế tiếp.
    Xác nhận: pivot `k` phiên mỗi bên, từ phiên ứng viên trở đi. Không đạt ứng viên thì không có sự kiện nào."""
    rc = cfg.revision
    sign = 1.0 if side == "up" else -1.0
    window, k = (cfg.ar.window, cfg.ar.pivot_bars) if side == "up" else (cfg.distribution.ar_window, cfg.distribution.ar_pivot_bars)
    undercut = rc.sc_max_undercut_atr if side == "up" else rc.bc_max_overshoot_atr
    band = cfg.st.band_above_atr if side == "up" else cfg.distribution.st_band_below_atr    # dải ST phía trong vùng cao trào
    r_ = _rounded(df, cfg.indicators.ratio_decimals)
    cp_raw = r_["close_pos"].to_numpy(dtype=float)
    cp = cp_raw if side == "up" else 1.0 - cp_raw
    c = sign * df["close"].to_numpy(dtype=float)
    top = (df["high"] if side == "up" else -df["low"]).to_numpy(dtype=float)
    bottom = (df["low"] if side == "up" else -df["high"]).to_numpy(dtype=float)
    atr_ref = df["atr_ref"].to_numpy(dtype=float)
    width = (df["tr"] / df["atr_ref"]).round(cfg.indicators.ratio_decimals).to_numpy(dtype=float)
    last = len(c) - 1
    # `sc_undercut_reclaim` (phía SC): close thủng ngưỡng mà phiên sau là phiên cầu lấy lại ngưỡng thì không bác bỏ
    reclaim = rc.sc_undercut_reclaim and side == "up"
    vr_ = r_["vol_ratio"].to_numpy(dtype=float)
    o_ = df["open"].to_numpy(dtype=float)
    out: list[dict[str, Any]] = []
    for par in parents:
        i = par.idx
        floor = bottom[i] - undercut * atr_ref[i]
        zone = float(bottom[i])
        wide: int | None = None
        t0: int | None = None
        conf: int | None = None
        rej: tuple[int, str] | None = None
        waiting = False
        expire = i + window + k
        for t in range(i + 1, min(i + window + k, last) + 1):
            if c[t] < floor - _EPS:
                if reclaim and t == last:
                    waiting = True
                    break
                if reclaim and _is_demand(t + 1, vr_, cp_raw, o_, c, cfg) and c[t + 1] >= floor - _EPS:
                    if t0 is None and bottom[t] < zone - _EPS:
                        zone, wide = float(bottom[t]), None
                    expire = max(expire, t + 1)
                    continue
                rej = (t + 1 if reclaim else t), "lost"
                break
            if t0 is None:
                if t > i + window:
                    break
                if bottom[t] < zone - _EPS:
                    zone, wide = float(bottom[t]), None
                if c[t] > c[t - 1] + _EPS and width[t] >= rc.ar_min_spread_atr - _EPS and cp[t] >= rc.ar_min_close_pos - _EPS:
                    wide = t
                if wide is not None and c[t] >= zone + rc.ar_min_displacement_atr * atr_ref[t] - _EPS:
                    t0 = t
            p = t - k
            if t0 is not None and p >= t0 and top[p] > top[max(p - k, 0):p].max() + _EPS and top[p] >= top[p + 1:t + 1].max() - _EPS:
                conf = t
                break
        if t0 is None:
            continue
        if conf is None and rej is None and not waiting and expire <= last:
            rej = expire, "no_swing"
        moves = [] if conf is None or not rc.ar_extend else _ar_moves(c, top, bottom, atr_ref, conf - k, conf, i + window, k, floor, zone, band, last,
                                                                                rc.ar_extend_min_atr)
        out.append({"parent": par, "wide": wide, "t0": t0, "conf": conf, "peak": None if conf is None else conf - k, "zone": sign * zone, "rej": rej,
                    "moves": moves})
    return out


def _ar_moves(
    c: np.ndarray, top: np.ndarray, bottom: np.ndarray, atr_ref: np.ndarray, peak: int, conf: int, max_peak: int, k: int,
    floor: float, zone: float, band: float, last: int, min_atr: float = 0.0,
) -> list[tuple[int, int]]:
    """AR kéo dài (`ar_extend`): nhịp phản ứng sau cao trào chưa kết thúc ở pivot đầu tiên nếu giá còn tạo đỉnh cao hơn trước khi
    quay về vùng cao trào. Từ sau phiên xác nhận, mỗi pivot `k` phiên mỗi bên cao hơn đỉnh hiện tại, với đỉnh nằm trong cửa sổ AR
    (`max_peak`) và vượt đỉnh hiện tại tối thiểu `min_atr` ATR (`ar_extend_min_atr`, ATR tại đỉnh mới), là một lần dời. Dừng khi low về dải ST quanh đáy SC (`zone` + `band` ATR) hoặc close mất vùng cao trào.
    Trả về [(phiên đỉnh mới, phiên biết)]; chỉ dùng dữ liệu đến phiên đang xét. Phía BC truyền giá đổi dấu."""
    moves: list[tuple[int, int]] = []
    for t in range(conf + 1, min(max_peak + k, last) + 1):
        if c[t] < floor - _EPS or bottom[t] <= zone + band * atr_ref[t] + _EPS:
            break
        p = t - k
        if peak < p <= max_peak and top[p] > top[peak] + min_atr * atr_ref[p] + _EPS and top[p] > top[p - k:p].max() + _EPS and top[p] >= top[p + 1:t + 1].max() - _EPS:
            moves.append((p, t))
            peak = p
    return moves


def _ar_events(df: pd.DataFrame, scs: list[Event], bcs: list[Event], cfg: Config) -> tuple[list[Event], list[Event]]:
    """AR theo định nghĩa 06/11/2026 (docs/event-definitions.md): (đã từng xác nhận, ứng viên chưa / không xác nhận).
    `ar_high` / `ar_low` cùng đáy SC / đỉnh BC là biên Trading Range ban đầu. SC, BC bị bác bỏ thì AR bị bác bỏ theo."""
    dates = df.index
    confirmed: list[Event] = []
    others: list[Event] = []
    r_ = _rounded(df, cfg.indicators.ratio_decimals)
    vr = r_["vol_ratio"].to_numpy(dtype=float)
    atr_ref = df["atr_ref"].to_numpy(dtype=float)
    groups = (("up", EventType.AR, "sc", _ar_reactions(df, scs, "up", cfg)), ("down", EventType.AR_D, "bc", _ar_reactions(df, bcs, "down", cfg)))
    for side, kind, tag, reactions in groups:
        for r in reactions:
            par, t0, peak, conf = r["parent"], r["t0"], r["peak"], r["conf"]
            day = f"{par.date:%Y-%m-%d}"
            name = "SC" if side == "up" else "BC"
            at = peak if peak is not None else t0
            end = float(df["high"].iloc[at] if side == "up" else df["low"].iloc[at])
            details: dict[str, Any] = {
                "ar_definition": "candidate_confirmed", "side": "accumulation" if side == "up" else "distribution", f"{tag}_date": day,
                ("sc_low" if side == "up" else "bc_high"): round(r["zone"], 4),
                ("rally_atr" if side == "up" else "reaction_atr"): round(abs(end - r["zone"]) / float(atr_ref[par.idx]), 3),
                "reaction_date": f"{dates[r['wide']]:%Y-%m-%d}", "reaction_vol_ratio": float(vr[r["wide"]]),
            }
            pending = StatusChange(EventStatus.CANDIDATE, t0, dates[t0], f"phản ứng mạnh sau {name}, chờ hoàn tất nhịp")
            lost = (r["rej"] is not None and r["rej"][1] == "lost")
            why = None if r["rej"] is None else (f"close mất vùng {name} trước khi tạo swing" if lost else "hết thời gian, chưa tạo swing")
            if conf is None:
                hist = [pending] + ([StatusChange(EventStatus.INVALIDATED, r["rej"][0], dates[r["rej"][0]], why)] if r["rej"] else [])
                others.append(_candidate(df, kind, t0, None, details, hist))
                continue
            details["ar_high" if side == "up" else "ar_low"] = end
            parent_conf = max(par.confirmed_idx, 0)
            known = max(conf, parent_conf)
            hist = [pending, StatusChange(EventStatus.CONFIRMED, known, dates[known], "hoàn tất nhịp phản ứng, " + ("tạo swing high" if side == "up" else "tạo swing low"))]
            gone = None if par.invalidated is None else par.invalidated.idx
            # AR kéo dài: đỉnh cao hơn trước khi giá về vùng cao trào thì AR dời lên đỉnh đó; AR cũ ghi "đã dời", không còn là mốc
            for p, t in r["moves"]:
                moved = max(t, known)
                if gone is not None and gone <= moved:
                    break
                new_end = float(df["high"].iloc[p] if side == "up" else df["low"].iloc[p])
                why = f"dời lên {'đỉnh' if side == 'up' else 'đáy'} nhịp phản ứng {vn_num(new_end)} ngày {vn_ts(dates[p])}, giá chưa về vùng {name}"
                # vẫn thuộc nhóm "đã từng xác nhận" để trạng thái tại từng phiên khớp lần chạy cắt dữ liệu (không look-ahead)
                confirmed.append(replace(_make_event(df, kind, peak, known, None, dict(details)),
                                      history=tuple(hist) + (StatusChange(EventStatus.REVISED, moved, dates[moved], why),)))
                details = {**details, "ar_high" if side == "up" else "ar_low": new_end, "extended_from": f"{dates[peak]:%Y-%m-%d}",
                           ("rally_atr" if side == "up" else "reaction_atr"): round(abs(new_end - r["zone"]) / float(atr_ref[par.idx]), 3)}
                hist = [pending, StatusChange(EventStatus.CONFIRMED, moved, dates[moved],
                                              f"{'đỉnh' if side == 'up' else 'đáy'} nhịp phản ứng {'cao' if side == 'up' else 'thấp'} hơn AR {vn_ts(dates[peak])}, "
                                              f"giá chưa về vùng {name}")]
                peak, known = p, moved
            if gone is not None:
                gone = max(int(gone), known)
                hist.append(StatusChange(EventStatus.INVALIDATED, gone, dates[gone], f"{name} {vn_ts(par.date)} bị bác bỏ"))
            confirmed.append(replace(_make_event(df, kind, peak, known, None, details), history=tuple(hist)))
    return confirmed, others


def _st_tests(df: pd.DataFrame, par: Event, ar: Event, side: str, fail: float, cfg: Config) -> list[dict[str, Any]]:
    """Các lần kiểm tra vùng cao trào sau SC + AR (side "up") hoặc BC + AR (side "down"), chỉ dùng dữ liệu đến phiên đang xét. Phía BC tính trên giá đổi dấu.
    Áp lực "tương đương cao trào": phiên đi về phía vùng mà cả volume lẫn biên độ đều không yếu hơn, hoặc phiên khóa sàn (khóa trần với BC)."""
    rc = cfg.revision
    if side == "up":
        sign, window, below, above, max_vol, max_spread, gap = 1.0, cfg.st.window, cfg.st.band_below_atr, cfg.st.band_above_atr, cfg.st.max_vol_vs_sc, cfg.st.max_spread_vs_sc, cfg.st.min_gap_bars
        bottom, base, lock = df["low"].to_numpy(dtype=float), float(par.low), "floor_locked"
    else:
        d = cfg.distribution
        sign, window, below, above, max_vol, max_spread, gap = -1.0, d.st_window, d.st_band_above_atr, d.st_band_below_atr, d.st_max_vol_vs_bc, d.st_max_spread_vs_bc, d.st_min_gap_bars
        bottom, base, lock = -df["high"].to_numpy(dtype=float), -float(par.high), "ceiling_locked"
    c = sign * df["close"].to_numpy(dtype=float)
    volume = df["volume"].to_numpy(dtype=float)
    spread = (df["high"] - df["low"]).to_numpy(dtype=float)
    atr_ref = df["atr_ref"].to_numpy(dtype=float)
    vr = np.nan_to_num(_rounded(df, cfg.indicators.ratio_decimals)["vol_ratio"].to_numpy(dtype=float))
    locked = df[lock].to_numpy(dtype=bool) if lock in df.columns else np.zeros(len(c), dtype=bool)
    last = len(c) - 1
    par_vol, par_spread = float(volume[par.idx]), float(spread[par.idx])

    def weak_volume(t: int) -> bool:
        # So với cả cao trào và TB20: volume thấp hơn SC nhưng vẫn đột biến so với TB20 thì chưa phải suy yếu
        return bool(volume[t] < max_vol * par_vol and vr[t] < cfg.sc.min_vol_ratio)

    def weak_spread(t: int) -> bool:
        return bool(spread[t] < max_spread * par_spread)

    def toward(t: int) -> bool:
        return bool(c[t] < c[t - 1] - _EPS)

    out: list[dict[str, Any]] = []
    k = max(ar.idx, ar.confirmed_idx) + 1
    end = min(ar.idx + window, last)
    while k <= end and k < fail:
        a = atr_ref[k]
        in_zone = base - below * a - _EPS <= bottom[k] <= base + above * a + _EPS
        if not (in_zone and toward(k) and not locked[k] and (weak_volume(k) or weak_spread(k))):
            k += 1
            continue
        lowest, conf, rej = float(bottom[k]), None, None
        for t in range(k, min(k + rc.st_confirm_bars, last) + 1):
            lowest = min(lowest, float(bottom[t]))
            if bottom[t] < base - below * atr_ref[t] - _EPS:
                rej = t, "deep"
                break
            if toward(t) and (locked[t] or not (weak_volume(t) or weak_spread(t))):
                rej = t, "pressure"
                break
            if t > k and c[t] >= lowest + rc.st_reaction_atr * atr_ref[t] - _EPS:
                conf = t
                break
        if conf is None and rej is None and k + rc.st_confirm_bars <= last:
            rej = k + rc.st_confirm_bars, "no_reaction"
        stop = conf if conf is not None else rej[0] if rej is not None else last
        at = k + int(np.argmin(bottom[k:stop + 1]))
        out.append({"k": k, "idx": at, "conf": conf, "rej": rej, "stop": stop, "low": sign * lowest,
                    "volume_vs": round(float(volume[k:stop + 1].max() / par_vol), 3) if par_vol > 0 else None,
                    "spread_vs": round(float(spread[k:stop + 1].max() / par_spread), 3) if par_spread > 0 else None,
                    "vol_ratio": float(vr[k:stop + 1].max()), "zone_atr": round(float((bottom[at] - base) / atr_ref[at]), 3)})
        if conf is None and rej is None:
            break
        k = max(stop + 1, k + gap)
    return out


def _st_events(
    df: pd.DataFrame, ranges: list[TradingRange], scs: list[Event], bcs: list[Event], ars: list[Event], cfg: Config
) -> tuple[list[Event], list[Event]]:
    """ST theo định nghĩa 06/11/2026 (docs/event-definitions.md): (đã từng xác nhận, ứng viên chưa / không xác nhận). Có thể có nhiều ST cho một cao trào.
    ST thất bại chỉ bác bỏ lần ST đó; SC, BC bị bác bỏ thì ST bị bác bỏ theo."""
    dates = df.index
    last = len(df) - 1
    sc_by, bc_by = {f"{s.date:%Y-%m-%d}": s for s in scs}, {f"{b.date:%Y-%m-%d}": b for b in bcs}
    why = {"deep": "xuyên sâu khỏi vùng kiểm tra", "no_reaction": "không có phản ứng giá", "pressure": "có áp lực tương đương cao trào"}

    def range_at(i: int, known_at: int) -> int | None:
        """Range chứa phiên i và đã được xác nhận tại phiên biết sự kiện: range xác nhận muộn hơn thì sự kiện chưa thuộc range đó."""
        return next((r.range_id for r in reversed(ranges) if r.start_idx <= i and r.confirmed_idx <= known_at and (r.end_confirmed_idx is None or i <= r.end_confirmed_idx)), None)

    confirmed: list[Event] = []
    others: list[Event] = []
    for ar in ars:
        up = ar.kind == EventType.AR
        day = ar.details["sc_date" if up else "bc_date"]
        par = (sc_by if up else bc_by).get(day)
        if par is None:
            continue
        name = "SC" if up else "BC"
        gone: int | None = None if par.invalidated is None else par.invalidated.idx
        for r in _st_tests(df, par, ar, "up" if up else "down", np.inf if gone is None else gone, cfg):
            details: dict[str, Any] = {
                "st_definition": "candidate_confirmed", "side": "accumulation" if up else "distribution", f"{name.lower()}_date": day,
                f"volume_vs_{name.lower()}": r["volume_vs"], f"spread_vs_{name.lower()}": r["spread_vs"], "max_vol_ratio": r["vol_ratio"],
                "test_price": round(r["low"], 4), f"{'low_vs_sc' if up else 'high_vs_bc'}_atr": r["zone_atr"], "test_bars": r["stop"] - r["k"] + 1,
            }
            kind = EventType.ST if up else EventType.ST_D
            pending = StatusChange(EventStatus.CANDIDATE, r["k"], dates[r["k"]], f"quay lại vùng {name}, áp lực yếu hơn cao trào, chờ phản ứng")
            if r["conf"] is None:
                hist = [pending] + ([StatusChange(EventStatus.INVALIDATED, r["rej"][0], dates[r["rej"][0]], why[r["rej"][1]])] if r["rej"] else [])
                others.append(_candidate(df, kind, r["idx"], range_at(r["idx"], r["k"]), details, hist))
                continue
            known = min(max(r["conf"], par.confirmed_idx, ar.confirmed_idx), last)
            hist = [pending, StatusChange(EventStatus.CONFIRMED, known, dates[known], f"vùng {name} được bảo vệ, giá phản ứng, không có áp lực tương đương cao trào")]
            if gone is not None:
                at = max(int(gone), known)
                hist.append(StatusChange(EventStatus.INVALIDATED, at, dates[at], f"{name} {vn_ts(par.date)} bị bác bỏ"))
            confirmed.append(replace(_make_event(df, kind, r["idx"], known, range_at(r["idx"], known), details), history=tuple(hist)))
    return confirmed, others


def _log_redefined_assessments(
    df: pd.DataFrame, log_events: list[Event], kinds: tuple[EventType, ...], new: list[Event], reason: str, assessments: dict[str, tuple[Verdict, ...]]
) -> dict[str, tuple[Verdict, ...]]:
    """Sự kiện của nhật ký đánh giá lại theo định nghĩa mới: cùng phiên -> lấy trạng thái mới; không đạt -> bác bỏ. Nhật ký và điểm tin cậy không đổi."""
    out = dict(assessments)
    by_key = {(e.kind, e.idx): e for e in new}
    dates = df.index
    for e in log_events:
        if e.kind not in kinds:
            continue
        match = by_key.get((e.kind, e.idx))
        at = e.confirmed_idx
        out[e.event_id] = _from_history(match) if match is not None else (
            Verdict(CONFIRMED, at, dates[at], "theo quy tắc nhật ký"), Verdict(REJECTED, at, dates[at], reason))
    return out


def _preliminary_supports(
    df: pd.DataFrame, stages: StageResult, scs: list[Event], sc_others: list[Event], cfg: Config,
) -> tuple[list[Event], list[Event]]:
    """PS theo định nghĩa 11/11/2026 (docs/event-definitions.md): (đã từng xác nhận, ứng viên chưa / không xác nhận).

    Ứng viên: bối cảnh giảm, vùng đáy mới, volume và biên độ lớn, có dấu hiệu cầu, không khóa sàn, rồi phản ứng tăng trong vài phiên.
    Xác nhận: SC theo định nghĩa mới xuất hiện sau đó `ps_min_gap`..`ps_sc_window` phiên, có đáy thấp hơn low PS; biết tại phiên
    SC xác nhận. Mỗi SC một PS: ứng viên gần SC nhất đã có phản ứng trước phiên SC. SC bị bác bỏ thì PS bị bác bỏ theo.
    Mọi trạng thái tại t chỉ dùng dữ liệu <= t."""
    rc = cfg.revision
    dec = cfg.indicators.ratio_decimals
    r = _rounded(df, dec)
    width = (df["tr"] / df["atr_ref"]).round(dec).to_numpy(dtype=float)
    o, h, lo, c = (df[k].to_numpy(dtype=float) for k in ("open", "high", "low", "close"))
    vr, cp = r["vol_ratio"].to_numpy(dtype=float), r["close_pos"].to_numpy(dtype=float)
    atr_ref = df["atr_ref"].to_numpy(dtype=float)
    sma = df["sma"].to_numpy(dtype=float)
    dates = df.index
    last = len(df) - 1
    max_close = df["close"].rolling(cfg.sc.trend_lookback, min_periods=cfg.sc.trend_lookback).max().to_numpy(dtype=float)
    prior_low = df["low"].shift(1).rolling(rc.ps_low_lookback, min_periods=rc.ps_low_lookback).min().to_numpy(dtype=float)
    locked = (df["floor_locked"] if "floor_locked" in df.columns else pd.Series(False, index=df.index)).to_numpy(dtype=bool)
    stage = stages.series["stage"].to_numpy(dtype=object)
    slope = cfg.stage.slope_bars

    # Phiên là ứng viên SC (biết ngay tại phiên đó) thuộc nhịp cao trào, không phải PS
    sc_bars = {e.idx for e in scs + sc_others}

    # Ứng viên: phiên đạt điều kiện, rồi phản ứng tăng hoặc bị bác bỏ trong `ps_reaction_bars` phiên
    cands: list[dict[str, Any]] = []
    for i in range(1, len(df)):
        if i in sc_bars or np.isnan(max_close[i]) or np.isnan(prior_low[i]) or np.isnan(sma[i]) or np.isnan(atr_ref[i]):
            continue
        decline = 1 - c[i] / max_close[i]
        falling = i >= slope and sma[i] < sma[i - slope]
        if not (decline >= rc.ps_min_decline - _EPS and c[i] < sma[i] and (stage[i] == MARKDOWN or falling)):
            continue
        if lo[i] > prior_low[i] + rc.ps_low_near_atr * atr_ref[i] + _EPS:
            continue
        if vr[i] < rc.ps_min_vol_ratio or width[i] < rc.ps_min_spread_atr or locked[i]:
            continue
        span = h[i] - lo[i]
        wick = (min(o[i], c[i]) - lo[i]) / span if span > 0 else 0.0
        if not (cp[i] >= rc.ps_min_close_pos or wick >= 1 / 3):
            continue
        floor = lo[i] - rc.ps_max_undercut_atr * atr_ref[i]
        resp: tuple[int, str] | None = None
        fail: tuple[int, str] | None = None
        for t in range(i + 1, min(i + rc.ps_reaction_bars, last) + 1):
            if c[t] < floor - _EPS:
                fail = t, f"close {vn_num(c[t])} thấp hơn low PS {vn_num(lo[i])} quá {vn_g(rc.ps_max_undercut_atr)} ATR trước khi có phản ứng tăng"
                break
            if c[t] > h[i] + _EPS:
                resp = t, f"close {vn_num(c[t])} vượt high phiên PS {vn_num(h[i])}"
                break
            if c[t] >= c[i] + rc.ps_reaction_atr * atr_ref[i] - _EPS:
                resp = t, f"close {vn_num(c[t])} cao hơn close PS từ {vn_g(rc.ps_reaction_atr)} ATR"
                break
        if resp is None and fail is None and i + rc.ps_reaction_bars <= last:
            fail = i + rc.ps_reaction_bars, f"không có phản ứng tăng trong {rc.ps_reaction_bars} phiên"
        cands.append({"i": i, "resp": resp, "fail": fail, "details": {
            "ps_definition": "candidate_confirmed", "decline_from_high": round(float(decline), 4), "width_atr": float(width[i]),
            "lower_wick": round(float(wick), 3)}})

    # SC trong cửa sổ của từng ứng viên: SC mới đã xác nhận, và ứng viên SC chưa gộp (để biết lúc nào hết hy vọng có SC)
    sc_pool = sorted([s for s in scs] + [s for s in sc_others if not any(x.status == EventStatus.REVISED for x in s.history)], key=lambda s: s.idx)

    def _sc_end(s: Event) -> int | None:
        """Phiên SC được biết là đã xác nhận hoặc đã bị bác bỏ trước xác nhận; None nếu chưa rõ ở cuối dữ liệu."""
        if s.confirmed_idx >= 0:
            return s.confirmed_idx
        return s.invalidated.idx if s.invalidated is not None else None

    # Mỗi SC xác nhận nhận ứng viên gần nhất đã phản ứng trước phiên SC
    chosen: dict[int, Event] = {}      # chỉ số ứng viên -> SC
    for s in scs:
        best = None
        for k, cd in enumerate(cands):
            i = cd["i"]
            if cd["resp"] is None or not (rc.ps_min_gap <= s.idx - i <= rc.ps_sc_window) or cd["resp"][0] >= s.idx:
                continue
            if lo[s.idx] >= lo[i] - _EPS:
                continue
            if best is None or i > cands[best]["i"]:
                best = k
        if best is not None and best not in chosen:
            chosen[best] = s

    confirmed: list[Event] = []
    others: list[Event] = []
    for k, cd in enumerate(cands):
        i = cd["i"]
        hist = [StatusChange(EventStatus.CANDIDATE, i, dates[i], "volume và biên độ lớn ở vùng đáy mới, có dấu hiệu cầu; chờ phản ứng tăng")]
        details = dict(cd["details"])
        if cd["fail"] is not None:
            hist.append(StatusChange(EventStatus.INVALIDATED, cd["fail"][0], dates[cd["fail"][0]], cd["fail"][1]))
            others.append(_candidate(df, EventType.PS, i, None, details, hist))
            continue
        if cd["resp"] is None:
            others.append(_candidate(df, EventType.PS, i, None, details, hist))
            continue
        rt, why = cd["resp"]
        details["reaction"] = why
        details["reaction_date"] = f"{dates[rt]:%Y-%m-%d}"
        hist.append(StatusChange(EventStatus.CANDIDATE, rt, dates[rt], f"phản ứng tăng: {why}; chờ SC"))
        s = chosen.get(k)
        if s is not None:
            conf = max(rt, s.confirmed_idx)
            details.update({"sc_date": f"{s.date:%Y-%m-%d}", "bars_before_sc": s.idx - i})
            hist.append(StatusChange(EventStatus.CONFIRMED, conf, dates[conf], f"SC {vn_ts(s.date)} xác nhận, đáy thấp hơn low PS"))
            if s.invalidated is not None:
                at = max(s.invalidated.idx, conf)
                hist.append(StatusChange(EventStatus.INVALIDATED, at, dates[at], f"SC {vn_ts(s.date)} bị bác bỏ"))
            confirmed.append(replace(_make_event(df, EventType.PS, i, conf, None, details), history=tuple(hist)))
            continue
        # Không thành PS: có ứng viên gần SC hơn, hoặc không có SC trong cửa sổ
        closer = [(kk, ss) for kk, ss in chosen.items() if cands[kk]["i"] > i and rc.ps_min_gap <= ss.idx - i <= rc.ps_sc_window and lo[ss.idx] < lo[i] - _EPS]
        if closer:
            kk, ss = min(closer, key=lambda x: x[1].confirmed_idx)
            at = max(ss.confirmed_idx, rt)
            hist.append(StatusChange(EventStatus.INVALIDATED, at, dates[at], f"PS của SC {vn_ts(ss.date)} là ứng viên gần SC hơn {vn_ts(dates[cands[kk]['i']])}"))
        else:
            pending = [s for s in sc_pool if rc.ps_min_gap <= s.idx - i <= rc.ps_sc_window and lo[s.idx] < lo[i] - _EPS]
            ends = [_sc_end(s) for s in pending]
            end = i + rc.ps_sc_window
            if all(x is not None for x in ends) and (max(ends + [end])) <= last:
                at = max(ends + [end, rt])
                hist.append(StatusChange(EventStatus.INVALIDATED, at, dates[at], f"không có SC xác nhận trong {rc.ps_sc_window} phiên sau, thấp hơn low PS"))
        others.append(_candidate(df, EventType.PS, i, None, details, hist))
    return confirmed, others


def _log_sc_assessments(
    df: pd.DataFrame, events: list[Event], scs: list[Event], sc_others: list[Event], assessments: dict[str, tuple[Verdict, ...]]
) -> dict[str, tuple[Verdict, ...]]:
    """SC, AR, ST của nhật ký đánh giá lại theo định nghĩa SC mới (PS theo định nghĩa PS riêng): cùng phiên -> lấy trạng thái SC mới;
    không còn là SC -> bác bỏ từ phiên nhật ký xác nhận. Nhật ký và điểm tin cậy không đổi."""
    out = dict(assessments)
    by_idx = {e.idx: e for e in scs + sc_others}
    dates = df.index
    log_sc = {f"{e.date:%Y-%m-%d}": e for e in events if e.kind == EventType.SC}
    verdict: dict[str, tuple[Verdict, ...]] = {}
    for day, e in log_sc.items():
        match = by_idx.get(e.idx)
        if match is not None:
            verdict[day] = _from_history(match)
        else:
            verdict[day] = (Verdict(CONFIRMED, e.confirmed_idx, dates[e.confirmed_idx], "theo quy tắc nhật ký"),
                            Verdict(REJECTED, e.confirmed_idx, dates[e.confirmed_idx], "không đạt định nghĩa SC: thiếu bối cảnh giảm, biên độ giảm hoặc volume"))
        out[e.event_id] = verdict[day]
    for e in events:
        if e.kind not in (EventType.AR, EventType.ST) or e.details.get("sc_date") not in verdict:
            continue
        rej = next((v for v in verdict[e.details["sc_date"]] if v.status == REJECTED), None)
        if rej is None:
            continue
        at = max(rej.idx, e.confirmed_idx)
        base = out.get(e.event_id, ())
        kept = tuple(v for v in base if v.status != REJECTED and v.idx <= at)
        out[e.event_id] = kept + (Verdict(REJECTED, at, dates[at], f"SC {vn_ts(pd.Timestamp(e.details['sc_date']))} bị bác bỏ"),)
    return out


def _log_bc_assessments(
    df: pd.DataFrame, distribution: list[Event], bcs: list[Event], bc_others: list[Event], assessments: dict[str, tuple[Verdict, ...]]
) -> dict[str, tuple[Verdict, ...]]:
    """BC, AR(d), ST(d) của nhật ký phân phối đánh giá lại theo định nghĩa BC mới: cùng phiên -> lấy trạng thái BC mới;
    không còn là BC -> bác bỏ từ phiên nhật ký xác nhận. Nhật ký phân phối không đổi."""
    out = dict(assessments)
    by_idx = {e.idx: e for e in bcs + bc_others}
    dates = df.index
    verdict: dict[str, tuple[Verdict, ...]] = {}
    for e in distribution:
        if e.kind != EventType.BC:
            continue
        match = by_idx.get(e.idx)
        if match is not None:
            verdict[f"{e.date:%Y-%m-%d}"] = _from_history(match)
        else:
            verdict[f"{e.date:%Y-%m-%d}"] = (
                Verdict(CONFIRMED, e.confirmed_idx, dates[e.confirmed_idx], "theo quy tắc nhật ký"),
                Verdict(REJECTED, e.confirmed_idx, dates[e.confirmed_idx], "không đạt định nghĩa BC: thiếu bối cảnh tăng, biên độ tăng hoặc volume"))
        out[e.event_id] = verdict[f"{e.date:%Y-%m-%d}"]
    for e in distribution:
        if e.kind not in (EventType.AR_D, EventType.ST_D) or e.details.get("bc_date") not in verdict:
            continue
        rej = next((v for v in verdict[e.details["bc_date"]] if v.status == REJECTED), None)
        if rej is None:
            continue
        at = max(rej.idx, e.confirmed_idx)
        base = out.get(e.event_id, ())
        kept = tuple(v for v in base if v.status != REJECTED and v.idx <= at)
        out[e.event_id] = kept + (Verdict(REJECTED, at, dates[at], f"BC {vn_ts(pd.Timestamp(e.details['bc_date']))} bị bác bỏ"),)
    return out


def _with_ids(items: list[Event], ranges: dict[int, TradingRange], suffix: str) -> list[Event]:
    seen: dict[str, int] = {}
    out = []
    for e in sorted(items, key=lambda x: (x.idx, x.history[0].idx if x.history else 0)):
        base = f"{base_event_id(e, ranges)}-{suffix}"
        seen[base] = seen.get(base, 0) + 1
        out.append(replace(e, event_id=base if seen[base] == 1 else f"{base}-{seen[base]}"))
    return out


# ---------------------------------------------------- Đánh giá sự kiện đã có

def _from_history(e: Event) -> tuple[Verdict, ...]:
    return tuple(Verdict(_FROM_EVENT_STATUS[h.status], h.idx, h.date, h.reason) for h in e.history)


def _assess_sos(df: pd.DataFrame, e: Event, cfg: Config) -> tuple[Verdict, ...]:
    """SOS xác nhận cùng phiên: tiềm năng cho đến khi có follow-through. Không theo tiếp được vẫn là tiềm năng, chưa phải bác bỏ."""
    base = _from_history(e)
    rejected = next((v for v in base if v.status == REJECTED), None)
    dates = df.index
    out = [Verdict(POTENTIAL, e.idx, dates[e.idx], "breakout, chờ follow-through")]
    conf, _, how = _follow_through(df, e.idx, float(e.details["resistance"]), cfg.sos)
    if conf is not None and (rejected is None or conf < rejected.idx):
        out.append(Verdict(CONFIRMED, conf, dates[conf], how))
    if rejected is not None:
        out.append(rejected)
    return tuple(out)


def _assess_upthrust(df: pd.DataFrame, e: Event, rng: TradingRange, cfg: Config) -> tuple[Verdict, ...]:
    """UTAD mode v2 (xác nhận ngay khi quay lại): dùng cùng phép thử yếu kém của mode ut_utad."""
    dates = df.index
    close = df["close"].to_numpy(dtype=float)
    ret = int(df.index.get_loc(pd.Timestamp(e.details["return_date"])))
    highest = float(e.details["highest_high"])
    mid = (rng.support + rng.resistance) / 2
    out = [Verdict(POTENTIAL, e.idx, dates[e.idx], "vượt resistance rồi quay lại, chờ yếu kém")]
    conf, _ = _weakness(df, ret, mid, highest, cfg.utad.weakness_window)
    if conf is not None:
        out.append(Verdict(CONFIRMED, conf, dates[conf], f"close {vn_num(close[conf])} dưới giữa range {vn_num(mid)}"))
    start = conf if conf is not None else ret
    t = next((j for j in range(start + 1, min(ret + cfg.revision.utad_watch_bars, len(close) - 1) + 1) if close[j] > highest + _EPS), None)
    if t is not None:
        out.append(Verdict(REJECTED, t, dates[t], f"close {vn_num(close[t])} vượt đỉnh upthrust {vn_num(highest)}"))
    return tuple(out)


def _assess_all(df: pd.DataFrame, items: list[Event], ranges: dict[int, TradingRange], cfg: Config) -> dict[str, tuple[Verdict, ...]]:
    out: dict[str, tuple[Verdict, ...]] = {}
    for e in items:
        confirmed = e.confirmed_idx >= 0
        if confirmed and e.kind == EventType.SOS and "follow_through" not in e.details and "resistance" in e.details:
            out[e.event_id] = _assess_sos(df, e, cfg)
        elif confirmed and e.kind in (EventType.UTAD, EventType.UT) and "weakness_date" not in e.details and e.range_id in ranges:
            out[e.event_id] = _assess_upthrust(df, e, ranges[e.range_id], cfg)
        elif e.history:
            out[e.event_id] = _from_history(e)
    return out


# ------------------------------------------------------------- Range là Accumulation

def _prior_markup(
    rng: TradingRange, close: np.ndarray, hyps: list[TrendHypothesis], stage_before: str | None, cfg: Config,
) -> tuple[bool, str]:
    """Điều kiện "Markup trước đó", dùng chung cho Re-accumulation và Distribution để việc phân xử dựa vào cung cầu:
    ngay từ đầu range, Markup đã đạt từ Developing trở lên (đã có HH-HL; xét tại đầu range để đỉnh, đáy trong range không được tính);
    hoặc xu hướng tăng kéo dài: close đầu range cao hơn đáy `context_lookback` phiên trước từ `prior_up_min_rise`, và trước range không phải Markdown."""
    start = rng.start_idx
    h = next((x for x in reversed(hyps) if x.stage == MARKUP and x.start_idx < start and x.end_idx >= start
              and x.status_at(start) in (DEVELOPING, CONFIRMED)), None)
    if h is not None:
        return True, f"Markup từ {vn_ts(h.start_date)}"
    low = close[max(0, start - cfg.ranges.context_lookback):start + 1].min()
    rise = close[start] / low - 1 if low > 0 else 0.0
    if stage_before != MARKDOWN and rise >= cfg.revision.prior_up_min_rise:
        return True, f"tăng {vn_g(round(rise * 100, 1))}% trước range"
    return False, ""


def _range_verdicts(
    df: pd.DataFrame, ranges: list[TradingRange], stages: StageResult, hyps: list[TrendHypothesis], events: list[Event],
    swings: list[Swing], scs: list[Event], assessments: dict[str, tuple[Verdict, ...]], cfg: Config, sows: list[Event] | None = None,
) -> dict[int, RangeVerdict]:
    """Accumulation là quá trình hấp thụ cung, không phải chuỗi sự kiện (docs/stage-definitions.md). Mỗi range đi qua:
    Candidate (có Markdown trước đó, cung yếu đi) -> Developing (TR duy trì, hấp thụ cung, cầu tăng) ->
    Confirmed (breakout, cầu chiếm ưu thế, giữ hỗ trợ hoặc có LPS, HH-HL). Không bắt buộc qua Developing.
    SC, ST, Spring, SOS, LPS chỉ là bằng chứng, không sự kiện nào bắt buộc.
    `acc_breakdown_rejects`: support bị phá và được chấp nhận bên dưới thì giả thuyết chưa xác nhận bị bác bỏ ngay, không chờ
    range kết thúc; `sows` là các SOW thủng support."""
    rc, sc = cfg.revision, cfg.sc
    r_ = _rounded(df, cfg.indicators.ratio_decimals)
    vr = np.nan_to_num(r_["vol_ratio"].to_numpy(dtype=float))
    sa = np.nan_to_num(r_["spread_atr"].to_numpy(dtype=float))
    cp = np.nan_to_num(r_["close_pos"].to_numpy(dtype=float))
    o, c = df["open"].to_numpy(dtype=float), df["close"].to_numpy(dtype=float)
    atr = df["atr"].to_numpy(dtype=float)
    atr_ref = df["atr_ref"].to_numpy(dtype=float)
    sma = df["sma"].to_numpy(dtype=float)
    dates = df.index
    last = len(df) - 1
    prior = {r.range_id: r.prior_stage for r in stages.ranges}
    hyp_by_range = {h.range_id: h for h in hyps if h.source == "range_exit"}
    range_conf = sorted(r.confirmed_idx for r in ranges)

    mean = _SideStats(df, cfg).mean

    def status_time(e: Event, status: str) -> int | None:
        return next((v.idx for v in assessments.get(e.event_id, ()) if v.status == status), None)

    by_range: dict[int, list[Event]] = {}
    for e in events:
        if e.range_id is not None:
            by_range.setdefault(e.range_id, []).append(e)
    highs = sorted((s for s in swings if s.kind == "high"), key=lambda s: s.idx)
    lows = sorted((s for s in swings if s.kind == "low"), key=lambda s: s.idx)

    out: dict[int, RangeVerdict] = {}
    for rng in ranges:
        rid, start, sup, res = rng.range_id, rng.start_idx, rng.support, rng.resistance
        hyp = hyp_by_range.get(rid)
        # --- Bối cảnh: có Markdown trước đó
        look = max(0, start - cfg.ranges.context_lookback)
        decline = 1 - c[start] / c[look:start + 1].max() if c[look:start + 1].max() > 0 else 0.0
        falling = start >= cfg.stage.slope_bars and sma[start] < sma[start - cfg.stage.slope_bars]
        near_sc = [s for s in scs if start - cfg.ar.window <= s.idx <= rng.confirmed_idx and s.confirmed_idx <= rng.confirmed_idx
                   and (s.invalidated is None or s.invalidated.idx > rng.confirmed_idx)]
        stage_before = prior.get(rid)
        # Có Markup trước đó: xét Re-accumulation (song song với Distribution). Không có thì xét Accumulation.
        reacc, prior_up_text = _prior_markup(rng, c, hyps, stage_before, cfg)
        # Markdown trong nhật ký đã là bối cảnh giảm; mức giảm sc.min_decline chỉ bắt buộc khi dựa vào SMA50 hoặc SC.
        markdown_ctx = rc.acc_markdown_context and stage_before == MARKDOWN
        prior_ok = markdown_ctx or (decline >= sc.min_decline and (stage_before == MARKDOWN or bool(falling) or bool(near_sc)))
        if not reacc and not prior_ok:
            continue
        if reacc:
            near_sc = []
            prior_text = prior_up_text
        else:
            prior_text = (("Markdown trước range, " if markdown_ctx and decline < sc.min_decline else "")
                          + f"giảm {vn_g(round(decline * 100, 1))}% trước range"
                          + (f", SC {vn_ts(near_sc[-1].date)}" if near_sc else ""))
        # Cấu trúc tăng: đáy swing gần nhất trước range, là HL cuối cùng của xu hướng
        last_hl = next((s.price for s in reversed(lows) if s.idx < start and s.confirmed_idx <= rng.confirmed_idx), sup)

        x = rng.end_confirmed_idx
        next_range = next((q for q in range_conf if q > rng.confirmed_idx), last + 1)
        if x is None:
            stop = min(last, next_range - 1)
        elif rng.exit_direction == "up":
            stop = min(x + rc.trend_watch_bars, last, next_range - 1)
        else:
            stop = _watch_stop(c, x, sup, res, rc.spring_window, min(last, next_range - 1))
        mid = (sup + res) / 2
        changes = np.abs(np.r_[0.0, np.diff(c)])
        absorb = (vr >= rc.acc_absorb_vol_ratio) & (c <= mid) & ((cp >= sc.min_close_pos) | (changes < 0.5 * np.nan_to_num(atr_ref)))
        absorb_cum = np.cumsum(np.where(np.arange(len(c)) >= start, absorb, False))

        own = by_range.get(rid, [])
        evidence = [e for e in own + near_sc if e.kind in (EventType.SC, EventType.ST, EventType.SPRING, EventType.TEST)]
        sos_list = [e for e in own if e.kind == EventType.SOS]
        lps_list = [e for e in own if e.kind == EventType.LPS]
        spring_list = [e for e in own if e.kind == EventType.SPRING]
        sow_list = [e for e in sows or [] if e.range_id == rid]

        def evaluate(t: int) -> tuple[Condition, ...]:
            a = max(start, t - rc.acc_window + 1)
            # Cung yếu đi: phiên giảm gần đây volume hoặc biên độ thấp hơn đoạn giảm trước range, không có đáy mới
            before = (max(0, start - rc.acc_window), start - 1)
            v_now, s_now = mean("down", "vr", a, t), mean("down", "sa", a, t)
            v_old, s_old = mean("down", "vr", *before), mean("down", "sa", *before)
            floor = sup - cfg.ranges.exit_atr * atr[t]
            holds = c[max(a, t - 9):t + 1].min() >= floor - _EPS
            if reacc:
                # Đoạn trước range là xu hướng tăng, ít phiên giảm: so phiên giảm với phiên tăng ngay trong range
                v_up, s_up = mean("up", "vr", a, t), mean("up", "sa", a, t)
                calmer = v_now is None or (v_up is not None and (v_now <= v_up + _EPS or s_now <= s_up + _EPS))
                selling_text = "rất ít phiên giảm" if v_now is None else f"phiên giảm volume {vn_num(v_now)}x, biên độ {vn_num(s_now)} ATR; " + ("không có đáy mới" if holds else "vừa có đáy mới")
            else:
                calmer = v_now is not None and v_old is not None and s_now is not None and s_old is not None and (v_now <= v_old + _EPS or s_now <= s_old + _EPS)
                selling_text = "chưa đủ phiên giảm để so sánh" if v_now is None or v_old is None else \
                    f"phiên giảm volume {vn_num(v_now)}x, trước range {vn_num(v_old)}x; " + ("không có đáy mới" if holds else "vừa có đáy mới")
            selling = Condition("weak_selling", "Áp lực bán suy yếu", bool(holds and calmer), selling_text)
            # TR được duy trì: còn trong range, hoặc đã thoát lên, hoặc thoát xuống nhưng Markdown bị bác bỏ
            back_in = hyp is not None and hyp.stage == MARKDOWN and hyp.status_at(t) == REJECTED
            kept = rng.known_active_at(t, last) or back_in or (rng.exit_direction == "up" and x is not None and t >= x)
            maintained = Condition("range_kept", "Trading Range được duy trì", bool(kept), f"support {vn_num(sup)}, resistance {vn_num(res)}")
            # Hấp thụ cung: phiên bán lớn nhưng giá không giảm tương ứng; sự kiện chỉ là bằng chứng bổ sung
            n_abs = int(absorb_cum[t] - (absorb_cum[start - 1] if start > 0 else 0))
            known_ev = [e for e in evidence if status_time(e, CONFIRMED) is not None and status_time(e, CONFIRMED) <= t]
            absorption = Condition("absorption", "Hấp thụ cung", n_abs > 0 or bool(known_ev), f"{n_abs} phiên volume lớn giá không giảm tương ứng"
                                   + (", " + ", ".join(sorted({e.kind.value for e in known_ev})) if known_ev else ""))
            # Cầu gia tăng / chiếm ưu thế: phiên tăng so với phiên giảm gần đây
            vu, vd = mean("up", "vr", a, t), mean("down", "vr", a, t)
            su, sd = mean("up", "sa", a, t), mean("down", "sa", a, t)
            enough = None not in (vu, vd, su, sd)
            rising = Condition("demand", "Cầu gia tăng", bool(enough and vu >= vd - _EPS and su >= sd - _EPS),
                               "chưa đủ phiên để so sánh" if not enough else f"phiên tăng: volume {vn_num(vu)}x, biên độ {vn_num(su)} ATR; phiên giảm: {vn_num(vd)}x, {vn_num(sd)} ATR")
            # Gần như không có phiên giảm trong khi có phiên tăng cũng là cầu chiếm ưu thế
            dominant = Condition("dominance", "Cầu chiếm ưu thế", bool(vu is not None and (vd is None or vu > vd + _EPS)),
                                 "chưa đủ phiên tăng để so sánh" if vu is None else
                                 (f"volume phiên tăng {vn_num(vu)}x, rất ít phiên giảm" if vd is None else f"volume phiên tăng {vn_num(vu)}x, phiên giảm {vn_num(vd)}x"))
            # Breakout: SOS đã xác nhận, hoặc range thoát lên
            live_sos = [e for e in sos_list if (status_time(e, CONFIRMED) or last + 1) <= t and (status_time(e, REJECTED) or last + 1) > t]
            exited_up = rng.exit_direction == "up" and x is not None and x <= t
            b = min([e.idx for e in live_sos] + ([x] if exited_up else []), default=None)
            breakout = Condition("breakout", "SOS hoặc breakout đáng tin cậy", b is not None,
                                 "chưa có" if b is None else f"từ {vn_ts(dates[b])}" + (" (SOS)" if live_sos else " (thoát lên)"))
            lps_now = [e for e in lps_list if (status_time(e, CONFIRMED) or last + 1) <= t and (status_time(e, REJECTED) or last + 1) > t]
            if b is None:
                hold = Condition("hold", "Giữ hỗ trợ sau breakout hoặc có LPS", False, "chưa có breakout")
                turn = Condition("hh_hl", "Cấu trúc HH–HL", False, "chưa có breakout")
            else:
                after = c[b:t + 1]
                floor_b = res * (1 - rc.lps_max_depth)
                held = t - b >= rc.acc_hold_bars and after.min() >= floor_b - _EPS
                hold = Condition("hold", "Giữ hỗ trợ sau breakout hoặc có LPS", bool(lps_now or held),
                                 f"LPS {vn_ts(lps_now[0].date)}" if lps_now else f"{t - b} phiên sau breakout, close thấp nhất {vn_num(after.min())}")
                prev_low = next((s.price for s in reversed(lows) if s.idx < b and s.confirmed_idx <= t), sup)
                new_lows = [s for s in lows if s.idx > b and s.confirmed_idx <= t]
                # Có đáy swing sau breakout thì dùng đáy đó; chưa có thì LPS, hoặc đã giữ trên hỗ trợ đủ lâu mà chưa quay xuống
                hl = new_lows[-1].price > prev_low + _EPS if new_lows else bool(lps_now and lps_now[0].close > prev_low + _EPS) or bool(held)
                hh = after.max() > res + _EPS
                turn = Condition("hh_hl", "Cấu trúc HH–HL", bool(hl and hh), f"đỉnh sau breakout {vn_num(after.max())}, đáy trước {vn_num(prev_low)}" + ("" if hl else ", chưa có đáy cao hơn"))
            base = (selling, maintained, absorption, rising, dominant, breakout, hold, turn)
            if reacc:
                floor_hl = last_hl - cfg.ranges.exit_atr * atr[t]
                return base + (Condition("structure", "Cấu trúc tăng chưa bị phá", bool(c[t] >= floor_hl - _EPS), f"HL trước range {vn_num(last_hl)}, close {vn_num(c[t])}"),)
            return base

        hist: list[Verdict] = []
        level = None
        conds: tuple[Condition, ...] = ()
        conf_at: int | None = None
        demand_idx: int | None = None
        demand_run = 0
        below_run = 0           # số close liên tiếp dưới support quá exit_atr ATR
        broken = False          # support đang bị phá: giả thuyết tạm bị bác bỏ, chờ lấy lại support
        for t in range(rng.confirmed_idx, stop + 1):
            if np.isnan(atr[t]):
                continue
            if hyp is not None and hyp.stage == MARKDOWN and hyp.status_at(t) == CONFIRMED and hyp.status_at(t - 1) != CONFIRMED:
                if hist and not broken:
                    hist.append(Verdict(REJECTED, t, dates[t], "Markdown đã xác nhận"))
                level = REJECTED
                break
            if rc.acc_breakdown_rejects:
                below_run = below_run + 1 if c[t] < sup - cfg.ranges.exit_atr * atr[t] - _EPS else 0
                live_sow = next((e for e in reversed(sow_list) if _at(assessments.get(e.event_id, ()), t) == CONFIRMED), None)
                if not broken and c[t] < sup - _EPS and (below_run >= cfg.ranges.exit_bars or live_sow is not None):
                    broken = True
                    if hist:
                        why = f"SOW {vn_ts(live_sow.date)} thủng support" if live_sow is not None else f"{below_run} phiên liên tiếp close dưới support quá {vn_g(cfg.ranges.exit_atr)} ATR"
                        hist.append(Verdict(REJECTED, t, dates[t], f"{why}, close {vn_num(c[t])} so với support {vn_num(sup)}"))
                elif broken and c[t] >= sup - _EPS and (live_sow is None or any(
                        e.idx >= live_sow.idx and _at(assessments.get(e.event_id, ()), t) == CONFIRMED for e in spring_list)):
                    broken = False
                    if hist:
                        hist.append(Verdict(POTENTIAL, t, dates[t], f"close {vn_num(c[t])} lấy lại support {vn_num(sup)}"))
                        level = POTENTIAL
            conds = evaluate(t)
            met = {k.key: k.met for k in conds}
            if reacc and not met["structure"]:
                if hist and not broken:
                    hist.append(Verdict(REJECTED, t, dates[t], f"close {vn_num(c[t])} phá cấu trúc tăng, HL trước range {vn_num(last_hl)}"))
                level = REJECTED
                break
            # Cầu bắt đầu kiểm soát: duy trì đủ số phiên cầu chiếm ưu thế ở nửa trên range, với đáy swing gần nhất cao hơn đáy trước.
            # Close thủng support nghĩa là cầu chưa kiểm soát được: bỏ mốc, xét lại từ đầu.
            known = [s.price for s in lows if s.idx >= start and s.confirmed_idx <= t]
            higher_low = len(known) >= 2 and known[-1] > known[-2] + _EPS
            demand_run = demand_run + 1 if met["dominance"] and c[t] > mid + _EPS and higher_low else 0
            if rc.phase_d_fades and demand_idx is not None and t - demand_idx >= rc.acc_demand_bars and c[t - rc.acc_demand_bars + 1:t + 1].max() < mid - _EPS:
                demand_idx, demand_run = None, 0
            if c[t] < sup - _EPS:
                demand_idx, demand_run = None, 0
            elif demand_idx is None and demand_run >= rc.acc_demand_bars:
                demand_idx = t - rc.acc_demand_bars + 1
            if broken:
                level = REJECTED if hist else None
                continue
            if met["breakout"] and met["dominance"] and met["hold"] and met["hh_hl"]:
                hist.append(Verdict(CONFIRMED, t, dates[t], "breakout, cầu chiếm ưu thế, giữ hỗ trợ hoặc có LPS, cấu trúc HH–HL"))
                level, conf_at = CONFIRMED, t
                break
            if level != DEVELOPING and met["weak_selling"] and met["range_kept"] and met["absorption"] and met["demand"]:
                hist.append(Verdict(DEVELOPING, t, dates[t], "TR duy trì, có hấp thụ cung, cung yếu đi, cầu tăng"))
                level = DEVELOPING
            elif level is None and reacc:
                hist.append(Verdict(POTENTIAL, t, dates[t], f"sau {prior_text}, hình thành range, cấu trúc tăng chưa bị phá"))
                level = POTENTIAL
            elif level is None and met["weak_selling"]:
                hist.append(Verdict(POTENTIAL, t, dates[t], f"sau Markdown ({prior_text}), áp lực bán yếu đi"))
                level = POTENTIAL
        if not hist:
            continue
        if level in (POTENTIAL, DEVELOPING):
            if rng.exit_direction == "down" and stop < next_range - 1 and stop < last and c[stop] < sup - _EPS:
                hist.append(Verdict(REJECTED, stop, dates[stop], f"thoát xuống, {rc.spring_window} phiên không close trong range"))
            elif next_range <= last:
                hist.append(Verdict(REJECTED, next_range, dates[next_range], "range mới đã xác nhận, chưa đủ bằng chứng cầu"))
        if conf_at is not None:
            # Sau xác nhận: chỉ gỡ khi SOS đang làm căn cứ bị bác bỏ, hoặc close thủng đáy Spring / support. LPS thất bại không gỡ nhãn.
            springs = [e for e in own if e.kind == EventType.SPRING]
            broke: tuple[int, str] | None = None
            for t in range(conf_at + 1, min(conf_at + rc.trend_watch_bars, last) + 1):
                live = [float(e.details["lowest_low"]) for e in springs if _at(assessments.get(e.event_id, ()), t) == CONFIRMED]
                lvl, name = (min(live), "đáy Spring") if live else (sup, "support")
                if c[t] < lvl - _EPS:
                    broke = t, f"close {vn_num(c[t])} thủng {name} {vn_num(lvl)}"
                    break
            s_rej = min((r for r in (status_time(e, REJECTED) for e in sos_list if (status_time(e, CONFIRMED) or last + 1) <= conf_at) if r is not None and r > conf_at), default=None)
            if s_rej is not None and (broke is None or s_rej < broke[0]):
                broke = s_rej, "SOS bị bác bỏ"
            if broke is not None:
                hist.append(Verdict(REJECTED, broke[0], dates[broke[0]], broke[1]))
        # Đoạn vẽ hồi cứu: đến trước Markup nếu Markup bắt đầu trong thời gian đang xét, không thì đến hết range / phiên xác nhận
        up_start = next((h.start_idx for h in hyps if h.stage == MARKUP and rng.confirmed_idx < h.start_idx <= stop + 1 and h.status != REJECTED), None)
        ref = conf_at if conf_at is not None else rng.end_idx
        end = up_start - 1 if up_start is not None and (conf_at is None or up_start <= conf_at) else ref
        supporting = tuple(sorted({f"{e.kind.value} {vn_ts(e.date)}" for e in evidence + sos_list + lps_list if _final(assessments.get(e.event_id, (Verdict(REJECTED, 0, e.date),))) == CONFIRMED}))
        typ = "Re-accumulation" if reacc else "Initial Accumulation" if stage_before == MARKDOWN else "Accumulation"
        leaning = None
        if reacc:
            # Markup -> range -> phân tích cung cầu -> Re-accumulation hoặc Distribution, không mặc định là Re-accumulation
            t_end = conf_at if conf_at is not None else stop
            a_end = max(start, t_end - rc.acc_window + 1)
            vu_l, vd_l, su_l, sd_l = mean("up", "vr", a_end, t_end), mean("down", "vr", a_end, t_end), mean("up", "sa", a_end, t_end), mean("down", "sa", a_end, t_end)
            new_lows = [s.price for s in lows if s.idx >= start and s.confirmed_idx <= t_end]
            new_highs = [s.price for s in highs if s.idx >= start and s.confirmed_idx <= t_end]
            lower_low = len(new_lows) >= 2 and new_lows[-1] < new_lows[-2] - _EPS
            lower_high = len(new_highs) >= 2 and new_highs[-1] < new_highs[-2] - _EPS
            sides = None not in (vu_l, vd_l, su_l, sd_l)
            if conf_at is not None or (sides and vu_l > vd_l + _EPS and not lower_low):
                leaning = "Re-accumulation"
            elif sides and vd_l > vu_l + _EPS and sd_l > su_l + _EPS and (lower_high or lower_low):
                leaning = "Distribution"
            else:
                leaning = "chưa rõ"
        watch_end = dates[min(conf_at + rc.trend_watch_bars, last) if conf_at is not None else stop]
        # Dải giai đoạn: từ SC (nếu có, có thể trước khung range) tới LPS đầu tiên đã xác nhận (nếu có)
        sc_ok = [e for e in near_sc if _final(assessments.get(e.event_id, (Verdict(CONFIRMED, 0, e.date),))) == CONFIRMED]
        lps_ok = sorted(e.idx for e in lps_list if e.idx >= start and _final(assessments.get(e.event_id, (Verdict(CONFIRMED, 0, e.date),))) == CONFIRMED)
        band_start = min(sc_ok[-1].idx, start) if sc_ok else None
        band_end = lps_ok[0] if lps_ok else None
        out[rid] = RangeVerdict(rid, typ, start, max(end, start), tuple(hist), conds, supporting, demand_idx, leaning, watch_end,
                                band_start, band_end)
    return out


def _primary_verdict(main: RangeVerdict | None, dist: RangeVerdict | None) -> tuple[RangeVerdict | None, bool]:
    """Cấu trúc đại diện của range và cờ đã phân định. Markup -> range -> phân tích cung cầu -> Re-accumulation hoặc Distribution:
    mức cao hơn thắng; cùng mức thì theo hướng nghiêng; cùng mức mà chưa rõ thì chưa phân định."""
    rank = {POTENTIAL: 1, DEVELOPING: 2, CONFIRMED: 3}
    a = main if main is not None and main.status != REJECTED else None
    b = dist if dist is not None and dist.status != REJECTED else None
    if a is not None and b is None and a.is_reaccumulation and a.status == POTENTIAL and a.leaning != "Re-accumulation":
        return a, False     # Candidate mới dựa vào xu hướng trước, chưa có bằng chứng cung cầu: chưa phân định
    if a is None or b is None:
        return a or b, True
    if rank[a.status] != rank[b.status]:
        return (a if rank[a.status] > rank[b.status] else b), True
    if b.leaning == b.structure_type:
        return b, True
    if a.leaning == "Re-accumulation" or (b.is_redistribution and b.leaning == "Accumulation"):
        return a, True
    return a, False


def _contested(main: RangeVerdict | None, dist: RangeVerdict | None) -> bool:
    return main is not None and dist is not None and REJECTED not in (main.status, dist.status) and not _primary_verdict(main, dist)[1]


def _distribution_verdicts(
    df: pd.DataFrame, ranges: list[TradingRange], stages: StageResult, hyps: list[TrendHypothesis], events: list[Event],
    dist_events: list[Event], swings: list[Swing], assessments: dict[str, tuple[Verdict, ...]], verdicts: dict[int, RangeVerdict], cfg: Config,
) -> dict[int, RangeVerdict]:
    """Distribution là quá trình chuyển giao cung cầu, không phải vùng đi ngang ở đỉnh (docs/stage-definitions.md). Range sau xu hướng tăng đi qua:
    Candidate (đà tăng yếu đi, cung xuất hiện) -> Developing (TR duy trì, nhịp tăng yếu, cung áp đảo, thất bại ở kháng cự) ->
    Confirmed (phá hỗ trợ có volume và spread xác nhận, LH-LL). Không sự kiện nào bắt buộc; UT, UTAD, SOW, BC chỉ là bằng chứng.
    Confirmed không đồng nghĩa Markdown đã xác nhận. Có sửa `verdicts`: Re-accumulation bị bác bỏ khi Distribution xác nhận trước.
    `revision.redistribution`: range sau Markdown xét Re-distribution với cùng điều kiện cung; Candidate cần nhịp hồi yếu và cung
    xuất hiện, vì trước range không có đà tăng để suy yếu. Đối trọng là Accumulation của cùng range."""
    rc, dc = cfg.revision, cfg.distribution
    r_ = _rounded(df, cfg.indicators.ratio_decimals)
    vr = np.nan_to_num(r_["vol_ratio"].to_numpy(dtype=float))
    sa = np.nan_to_num(r_["spread_atr"].to_numpy(dtype=float))
    o, c = df["open"].to_numpy(dtype=float), df["close"].to_numpy(dtype=float)
    atr = df["atr"].to_numpy(dtype=float)
    dates = df.index
    last = len(df) - 1
    mean = _SideStats(df, cfg).mean
    prior = {r.range_id: r.prior_stage for r in stages.ranges}
    hyp_by_range = {h.range_id: h for h in hyps if h.source == "range_exit"}
    range_conf = sorted(r.confirmed_idx for r in ranges)
    heavy = (c < o) & (vr >= dc.sow_min_vol_ratio) & (sa >= dc.sow_min_spread_atr)    # phiên giảm spread rộng, volume tăng
    heavy_cum = np.r_[0, np.cumsum(heavy)]
    highs = sorted((s for s in swings if s.kind == "high"), key=lambda s: s.idx)
    lows = sorted((s for s in swings if s.kind == "low"), key=lambda s: s.idx)
    by_range: dict[int, list[Event]] = {}
    for e in list(events) + list(dist_events):
        if e.range_id is not None:
            by_range.setdefault(e.range_id, []).append(e)

    out: dict[int, RangeVerdict] = {}
    for rng in ranges:
        rid, start, sup, res = rng.range_id, rng.start_idx, rng.support, rng.resistance
        existing = verdicts.get(rid)
        after_up = (existing is None or existing.is_reaccumulation) and _prior_markup(rng, c, hyps, prior.get(rid), cfg)[0]
        redist = rc.redistribution and not after_up and (existing is not None or prior.get(rid) == MARKDOWN)
        if not after_up and not redist:
            continue                    # Distribution: cùng điều kiện bối cảnh với Re-accumulation
        typ, opposite = (REDISTRIBUTION, "Accumulation") if redist else ("Distribution", "Re-accumulation")
        own = by_range.get(rid, [])
        up_thrusts = [e for e in own if e.kind in (EventType.UT, EventType.UTAD)]
        sows = [e for e in own if e.kind == EventType.SOW]
        x = rng.end_confirmed_idx
        next_range = next((q for q in range_conf if q > rng.confirmed_idx), last + 1)
        hyp = hyp_by_range.get(rid)
        if x is None:
            stop = min(last, next_range - 1)
        elif rng.exit_direction == "up":
            stop = min(x + rc.acc_hold_bars, last, next_range - 1)
        else:
            stop = _watch_stop(c, x, sup, res, rc.spring_window, min(last, next_range - 1))
        below = next((j for j in range(rng.confirmed_idx, stop + 1) if c[j] < sup - _EPS), None)

        def evaluate(t: int) -> tuple[Condition, ...]:
            nonlocal below
            a = max(start, t - rc.acc_window + 1)
            vu, vd = mean("up", "vr", a, t), mean("down", "vr", a, t)
            su, sd = mean("up", "sa", a, t), mean("down", "sa", a, t)
            before = (max(0, start - rc.acc_window), start - 1)
            vu_old, su_old = mean("up", "vr", *before), mean("up", "sa", *before)
            quiet_top = c[max(a, t - 9):t + 1].max() <= res + cfg.ranges.exit_atr * atr[t] + _EPS
            lost_pace = vu is None or vu_old is None or vu <= vu_old + _EPS or su <= su_old + _EPS
            fading = Condition("fading", "Đà tăng suy yếu", bool(quiet_top and lost_pace),
                               "chưa đủ phiên để so sánh" if vu is None or vu_old is None else f"phiên tăng volume {vn_num(vu)}x, trước range {vn_num(vu_old)}x")
            n_heavy = int(heavy_cum[t + 1] - heavy_cum[start])
            emerging = Condition("supply_emerging", "Cung xuất hiện", n_heavy > 0, f"{n_heavy} phiên giảm spread rộng, volume tăng")
            kept = Condition("range_kept", "Trading Range được duy trì", rng.known_active_at(t, last), f"support {vn_num(sup)}, resistance {vn_num(res)}")
            weak = Condition("weak_rally", "Nhịp tăng yếu dần", bool(vd is not None and (vu is None or vu < vd - _EPS or su < sd - _EPS)),
                             "rất ít phiên giảm" if vd is None else "rất ít phiên tăng" if vu is None else f"phiên tăng volume {vn_num(vu)}x, biên độ {vn_num(su)} ATR")
            dom = bool(vd is not None and vu is not None and vd > vu + _EPS and sd >= su - _EPS)
            dominance = Condition("supply_dominance", "Cung chiếm ưu thế", dom,
                                  "chưa đủ phiên để so sánh" if vd is None or vu is None else f"phiên giảm volume {vn_num(vd)}x, biên độ {vn_num(sd)} ATR; phiên tăng {vn_num(vu)}x, {vn_num(su)} ATR")
            known_up = [e for e in up_thrusts if 0 <= e.confirmed_idx <= t]
            new_highs = [s.price for s in highs if s.idx >= start and s.confirmed_idx <= t]
            lower_high = len(new_highs) >= 2 and new_highs[-1] < new_highs[-2] - _EPS
            fail = Condition("resistance_fail", "Thất bại ở kháng cự", bool(known_up or lower_high),
                             ", ".join(sorted({e.kind.value for e in known_up})) or ("đỉnh thấp hơn đỉnh trước" if lower_high else "chưa thấy"))
            known_x = rng.exit_direction == "down" and x is not None and x <= t
            broke = Condition("breakdown", "Phá hỗ trợ", bool(known_x), f"close {vn_num(c[t])} so với support {vn_num(sup)}")
            first = below if below is not None and below <= t else None
            backed = first is not None and heavy_cum[t + 1] - heavy_cum[first] > 0
            live_sow = [e for e in sows if 0 <= e.confirmed_idx <= t and first is not None and e.idx >= first]
            confirm = Condition("breakdown_backed", "Breakdown có volume và spread", bool(backed or live_sow),
                                ", ".join(sorted({e.kind.value for e in live_sow})) or ("có phiên giảm spread rộng, volume tăng" if backed else "chưa có"))
            lows_now = [s.price for s in lows if s.idx >= start and s.confirmed_idx <= t]
            lower_low = c[t] < sup - _EPS or (len(lows_now) >= 2 and lows_now[-1] < lows_now[-2] - _EPS)
            lh_ll = Condition("lh_ll", "Cấu trúc LH–LL", bool(lower_high and lower_low), ("có đỉnh thấp hơn" if lower_high else "chưa có đỉnh thấp hơn") + ("; có đáy thấp hơn" if lower_low else "; chưa có đáy thấp hơn"))
            rest = (emerging, kept, weak, dominance, fail, broke, confirm, lh_ll)
            return rest if redist else (fading, *rest)

        reacc_conf = next((v.idx for v in existing.history if v.status == CONFIRMED), None) if existing is not None else None
        hist: list[Verdict] = []
        level = None
        conds: tuple[Condition, ...] = ()
        conf_at: int | None = None
        for t in range(rng.confirmed_idx, stop + 1):
            if np.isnan(atr[t]):
                continue
            if reacc_conf is not None and t >= reacc_conf:
                if hist:
                    hist.append(Verdict(REJECTED, t, dates[t], f"{opposite} đã xác nhận"))
                level = REJECTED
                break
            conds = evaluate(t)
            met = {k.key: k.met for k in conds}
            if met["breakdown"] and met["breakdown_backed"] and met["lh_ll"]:
                hist.append(Verdict(CONFIRMED, t, dates[t], "phá hỗ trợ có volume và spread xác nhận, cấu trúc LH–LL"))
                level, conf_at = CONFIRMED, t
                break
            if level != DEVELOPING and met["range_kept"] and met["weak_rally"] and met["supply_dominance"] and met["resistance_fail"]:
                hist.append(Verdict(DEVELOPING, t, dates[t], "TR duy trì, nhịp tăng yếu, cung áp đảo, thất bại ở kháng cự"))
                level = DEVELOPING
            elif level is None and met["weak_rally" if redist else "fading"] and met["supply_emerging"]:
                hist.append(Verdict(POTENTIAL, t, dates[t], "sau Markdown, nhịp hồi trong range yếu, cung xuất hiện" if redist
                                    else "sau xu hướng tăng, đà tăng yếu đi, cung xuất hiện"))
                level = POTENTIAL
        if not hist:
            continue
        if level in (POTENTIAL, DEVELOPING):
            if rng.exit_direction == "up" and x is not None and stop == x + rc.acc_hold_bars and stop <= last and c[x:stop + 1].min() >= res * (1 - rc.lps_max_depth) - _EPS:
                hist.append(Verdict(REJECTED, stop, dates[stop], "breakout giữ được, không phải đỉnh giả"))
            elif rng.exit_direction == "down" and stop < next_range - 1 and stop < last and not (hyp is not None and hyp.status_at(stop) == REJECTED):
                pass                    # đã thoát xuống nhưng thiếu xác nhận của volume hoặc cấu trúc: giữ mức hiện tại
            elif next_range <= last:
                hist.append(Verdict(REJECTED, next_range, dates[next_range], "range mới đã xác nhận, chưa đủ bằng chứng cung"))
        if conf_at is not None:
            t = next((j for j in range(conf_at + 1, min(conf_at + rc.trend_watch_bars, last) + 1) if c[j] > res + _EPS), None)
            if t is not None:
                hist.append(Verdict(REJECTED, t, dates[t], f"close {vn_num(c[t])} vượt lại resistance {vn_num(res)}"))
            # Distribution xác nhận trước: Re-accumulation của range không còn
            if existing is not None:
                kept_hist = tuple(v for v in existing.history if v.idx < conf_at)
                verdicts[rid] = replace(existing, history=kept_hist + (Verdict(REJECTED, conf_at, dates[conf_at], f"{typ} đã xác nhận"),)) if kept_hist else existing
        # Hướng nghiêng theo cùng tiêu chí với Re-accumulation
        t_end = conf_at if conf_at is not None else stop
        a_end = max(start, t_end - rc.acc_window + 1)
        vu_l, vd_l, su_l, sd_l = mean("up", "vr", a_end, t_end), mean("down", "vr", a_end, t_end), mean("up", "sa", a_end, t_end), mean("down", "sa", a_end, t_end)
        h_now = [s.price for s in highs if s.idx >= start and s.confirmed_idx <= t_end]
        l_now = [s.price for s in lows if s.idx >= start and s.confirmed_idx <= t_end]
        down_shape = (len(h_now) >= 2 and h_now[-1] < h_now[-2] - _EPS) or (len(l_now) >= 2 and l_now[-1] < l_now[-2] - _EPS)
        sides = None not in (vu_l, vd_l, su_l, sd_l)
        if conf_at is not None or (sides and vd_l > vu_l + _EPS and sd_l > su_l + _EPS and down_shape):
            leaning = typ
        elif sides and vu_l > vd_l + _EPS and not (len(l_now) >= 2 and l_now[-1] < l_now[-2] - _EPS):
            leaning = opposite
        else:
            leaning = "chưa rõ"
        supporting = tuple(sorted({f"{e.kind.value} {vn_ts(e.date)}" for e in own if e.kind in (EventType.BC, EventType.AR_D, EventType.ST_D, EventType.UT, EventType.UTAD, EventType.SOW, EventType.LPSY)
                                   and e.confirmed_idx >= 0 and _final(assessments.get(e.event_id, (Verdict(CONFIRMED, 0, e.date),))) != REJECTED}))
        # Mốc pha D: phiên đầu tiên cung chiếm ưu thế sau khi TR xác nhận, không cần SOW
        d_mark = next((Verdict(DEVELOPING, v.idx, v.date).idx for v in hist if v.status == DEVELOPING), None)
        watch_end = dates[min(conf_at + rc.trend_watch_bars, last) if conf_at is not None else stop]
        # Dải giai đoạn: từ BC (nếu có, có thể trước khung range) tới LPSY đầu tiên còn hiệu lực (nếu có)
        def alive(e: Event) -> bool:
            return e.confirmed_idx >= 0 and _final(assessments.get(e.event_id, (Verdict(CONFIRMED, 0, e.date),))) != REJECTED

        bc_ok = [e for e in dist_events if e.kind == EventType.BC and alive(e) and start - cfg.ar.window <= e.idx <= rng.confirmed_idx
                 and e.confirmed_idx <= rng.confirmed_idx]
        lpsy_ok = sorted(e.idx for e in own if e.kind == EventType.LPSY and e.idx >= start and alive(e))
        band_start = min(bc_ok[-1].idx, start) if bc_ok else None
        band_end = lpsy_ok[0] if lpsy_ok else None
        out[rid] = RangeVerdict(rid, typ, start, max(rng.end_idx, start), tuple(hist), conds, supporting, d_mark, leaning, watch_end,
                                band_start, band_end)
    return out


def _side_lost_idx(close: np.ndarray, lo: int, hi: int, mid: float, bars: int, below: bool) -> int:
    """Phiên cuối trong [lo, hi] mà `bars` close liên tiếp nằm dưới (`below`) hoặc trên giữa range; không có -> -1."""
    seg = close[lo:hi + 1]
    away = seg < mid - _EPS if below else seg > mid + _EPS
    run, found = 0, -1
    for k, hit in enumerate(away):
        run = run + 1 if hit else 0
        if run >= bars:
            found = lo + k
    return found


PHASE_C_WAITING = "chờ xác nhận"      # đuôi lý do của pha C mở bởi phép thử còn tiềm năng; view model đọc để ghi tiêu đề


def _phase_b_start(swings: list[Swing], a0: int, rng: TradingRange, after_decline: bool, cfg: Config) -> int:
    """Mốc pha B. `phase_b_first_reaction`: hành động dừng xu hướng xong khi có phản ứng tự động rồi nhịp thử lại đầu tiên (sau nhịp
    giảm: swing high rồi swing low; sau nhịp tăng: ngược lại), tính tại phiên swing thứ hai được xác nhận; không muộn hơn phiên
    xác nhận range."""
    if not cfg.revision.phase_b_first_reaction:
        return rng.confirmed_idx
    first, second = ("high", "low") if after_decline else ("low", "high")
    reaction = next((s.idx for s in swings if s.kind == first and s.idx > a0 - (a0 == rng.start_idx)), None)
    if reaction is None:
        return rng.confirmed_idx
    retest = next((s.confirmed_idx for s in swings if s.kind == second and s.idx > reaction), rng.confirmed_idx)
    return min(retest, rng.confirmed_idx)


def _phase_c_start(swings: list[Swing], c0: int, b0: int, low_side: bool, cfg: Config) -> int:
    """Mốc pha C. `phase_c_approach`: từ swing cuối trước phép thử `c0`, nơi bắt đầu nhịp giá đi vào biên (thử hỗ trợ: swing high;
    thử kháng cự: swing low), sau mốc pha B."""
    if not cfg.revision.phase_c_approach:
        return c0
    return max((s.idx for s in swings if s.kind == ("high" if low_side else "low") and b0 < s.idx < c0), default=c0)


def _last_test(swings: list[Swing], b0: int, d0: int | None, rng: TradingRange, low_side: bool, cfg: Config) -> tuple[int, int] | None:
    """Pha C không có Spring / UT (`phase_c_last_test`): (đầu nhịp, phiên thử) của nhịp thử cuối trước pha D. Phân phối: nhịp hồi lên
    đỉnh thấp hơn đỉnh trước, còn ở nửa trên range (cầu thử lần cuối và thất bại); tích lũy đối xứng (đáy cao hơn ở nửa dưới)."""
    if not cfg.revision.phase_c_last_test or d0 is None:
        return None
    kind, other = ("low", "high") if low_side else ("high", "low")
    ends = [s for s in swings if s.kind == kind and rng.start_idx <= s.idx < d0]
    if len(ends) < 2:
        return None
    mid, tip, before = (rng.support + rng.resistance) / 2, ends[-1], ends[-2]
    held = before.price < tip.price <= mid if low_side else before.price > tip.price >= mid
    leg = max((s.idx for s in swings if s.kind == other and before.idx < s.idx < tip.idx), default=None)
    return (leg, tip.idx) if held and leg is not None and leg > b0 else None


def _shakeout(df: pd.DataFrame, rng: TradingRange, low_side: bool, cfg: Config) -> int | None:
    """Cú rũ biên gần nhất của range đang hoạt động (`phase_c_last_test`) mà chưa đạt định nghĩa Spring / UT, ví dụ chưa thủng đáy cũ của
    range: giá xuyên biên quá `spring.min_penetration_atr` ATR, rồi close trở lại trong range và vượt high (dưới low) của phiên close xa
    biên nhất. Trả về phiên cực trị; chỉ mở pha C, không tạo sự kiện. Còn đang ở ngoài biên hoặc chưa có phản ứng: None."""
    if not cfg.revision.phase_c_last_test or rng.end_confirmed_idx is not None:
        return None
    sign = 1.0 if low_side else -1.0
    edge = sign * (rng.support if low_side else rng.resistance)
    c = sign * df["close"].to_numpy(dtype=float)
    far, near = (df[k].to_numpy(dtype=float) * sign for k in (("low", "high") if low_side else ("high", "low")))
    gap = cfg.spring.min_penetration_atr * df["atr"].to_numpy(dtype=float)
    first = rng.confirmed_idx + 1
    out = [t for t in range(first, len(c)) if far[t] < edge - gap[t] - _EPS]
    if not out or c[-1] < edge - _EPS:
        return None
    a = b = out[-1]
    while a - 1 >= first and b - a < cfg.revision.spring_window and any(far[t] < edge - gap[t] - _EPS for t in range(max(first, a - 3), a)):
        a -= 1
    worst = a + int(np.argmin(c[a:b + 1]))
    if not bool((c[worst + 1:] > near[worst] + _EPS).any()):
        return None
    return a + int(np.argmin(far[a:b + 1]))


def _first_break(close: np.ndarray, rng: TradingRange, cfg: Config) -> int | None:
    """Phiên đầu tiên của cú phá biên dẫn tới lần thoát đã xác nhận (`phase_e_first_break`): close ngoài biên, và mọi close từ đó tới
    phiên xác nhận thoát chỉ đi lại vào range tối đa `break_retest_max` chiều cao range. Chưa thoát: None."""
    x = rng.end_confirmed_idx
    if x is None or not cfg.revision.phase_e_first_break:
        return x
    depth = cfg.revision.break_retest_max * rng.height
    first = x
    for t in range(x - 1, rng.confirmed_idx, -1):
        c = close[t]
        if (c > rng.support + depth + _EPS) if rng.exit_direction == "down" else (c < rng.resistance - depth - _EPS):
            break
        if (c < rng.support - _EPS) if rng.exit_direction == "down" else (c > rng.resistance + _EPS):
            first = t
    return first


def _swing_break(close: np.ndarray, swings: list[Swing], b0: int, d0: int | None, e0: int | None, low_side: bool, cfg: Config) -> int | None:
    """Mốc pha D (`phase_d_swing_break`). Range đã thoát mà chưa có SOW / SOS hay phe nào chiếm ưu thế trước pha E: D từ close đầu
    tiên phá swing cuối cùng của pha B, C (`low_side`: đáy, thoát xuống; ngược lại là đỉnh, thoát lên). Phá cùng phiên với biên thì
    không có đoạn D. Đã có pha D trước pha E, hoặc chưa thoát: giữ `d0`."""
    if not cfg.revision.phase_d_swing_break or e0 is None or (d0 is not None and d0 < e0):
        return d0
    sign = 1.0 if low_side else -1.0
    piv = max((s for s in swings if s.kind == ("low" if low_side else "high") and b0 < s.idx < e0), key=lambda s: s.idx, default=None)
    if piv is None:
        return d0
    return next((t for t in range(piv.idx + 1, e0) if sign * close[t] < sign * piv.price - _EPS), d0)


def _early_breaks(df: pd.DataFrame, ranges: list[TradingRange], primary: dict[int, RangeVerdict | None], cfg: Config) -> dict[int, int]:
    """Range có pha E bắt đầu trước phiên cuối của khung: khung và dải giai đoạn trên biểu đồ kết thúc ở cú phá biên."""
    close = df["close"].to_numpy(dtype=float)
    out = {}
    for r in ranges:
        v = primary.get(r.range_id)
        if v is None or v.status != CONFIRMED or r.exit_direction != ("down" if v.is_distribution else "up"):
            continue
        b = _first_break(close, r, cfg)
        if b is not None and b <= r.end_idx:
            out[r.range_id] = b
    return out


def _phase_c_expiry(tests: list[int], d0: int | None, end: int, cfg: Config) -> list[tuple[str, int, str]]:
    """Mốc quay về pha B khi phép thử gần nhất đã quá `phase_c_max_bars` phiên mà chưa có pha D."""
    n = cfg.revision.phase_c_max_bars
    if n <= 0 or not tests:
        return []
    at = max(tests) + n + 1
    return [("B", at, f"Building Cause: {n} phiên sau phép thử gần nhất chưa có pha D")] if at <= end and (d0 is None or at < d0) else []


def _distribution_phases(
    df: pd.DataFrame, series: pd.DataFrame, ranges: list[TradingRange], primary: dict[int, RangeVerdict], events: list[Event], dist_events: list[Event],
    assessments: dict[str, tuple[Verdict, ...]], cfg: Config, hyps: list[TrendHypothesis] | None = None,
    swings: list[Swing] | None = None, pending: list[Event] | None = None,
) -> pd.DataFrame:
    """Vẽ pha A đến E cho range có cấu trúc đại diện là Distribution. A: BC nếu có, không thì đầu range; B: TR xác nhận;
    C: UT / UTAD; D: SOW hoặc khi cung bắt đầu chiếm ưu thế; E: breakdown đã xác nhận. Không sự kiện nào bắt buộc."""
    out = series.copy()
    close = df["close"].to_numpy(dtype=float)
    phase = out["phase"].to_numpy(dtype=object)
    reason = out["reason"].to_numpy(dtype=object)
    range_col = out["range_id"].to_numpy(dtype=float)
    struct = out["structure_id"].to_numpy(dtype=float)
    dates = df.index
    last = len(df) - 1
    range_conf = sorted(r.confirmed_idx for r in ranges)
    # Thoát xuống nhưng Markdown bị bác bỏ (giá đã quay lại range): pha vẽ tiếp như phía Accumulation
    returned = {h.range_id for h in hyps or [] if h.source == "range_exit" and h.stage == MARKDOWN and h.status == REJECTED}

    def alive(e: Event) -> bool:
        return e.confirmed_idx >= 0 and _final(assessments.get(e.event_id, (Verdict(CONFIRMED, 0, e.date),))) != REJECTED

    for rng in ranges:
        v = primary.get(rng.range_id)
        if v is None or not v.is_distribution:
            continue
        rid = rng.range_id
        own = [e for e in list(events) + list(dist_events) if e.range_id == rid and alive(e)]
        bcs = [e for e in dist_events if e.kind == EventType.BC and alive(e) and rng.start_idx - cfg.ar.window <= e.idx <= rng.confirmed_idx]
        a0 = bcs[-1].idx if bcs else rng.start_idx
        b0 = _phase_b_start(swings or [], a0, rng, v.is_redistribution, cfg)
        x = rng.end_confirmed_idx
        lost = -1
        if cfg.revision.phase_d_fades:
            lost = _side_lost_idx(close, rng.confirmed_idx, last if x is None else rng.end_idx, (rng.support + rng.resistance) / 2, cfg.revision.acc_demand_bars, below=False)
        sow = [e.idx for e in own if e.kind == EventType.SOW and e.idx > lost]
        d_list = sow + ([v.demand_idx] if v.demand_idx is not None and v.demand_idx > lost else [])
        conf = next((h.idx for h in v.history if h.status == CONFIRMED), None)
        e0 = _first_break(close, rng, cfg) if conf is not None and rng.exit_direction == "down" else None
        d0 = _swing_break(close, swings or [], b0, min(d_list, default=None), e0, True, cfg)
        tests = [e.idx for e in own if e.kind in (EventType.UT, EventType.UTAD) and (d0 is None or e.idx < d0)]
        waiting = "" if tests else f", {PHASE_C_WAITING}"
        tests += [e.idx for e in pending or [] if e.range_id == rid and e.kind in (EventType.UT, EventType.UTAD) and d0 is None]
        shaken = _shakeout(df, rng, False, cfg) if not tests and d0 is None else None
        if shaken is not None:
            tests, waiting = [shaken], ", xuyên kháng cự rồi quay lại range, chưa đạt định nghĩa UT"
        c0 = min(tests, default=None)
        next_range = next((q for q in range_conf if q > rng.confirmed_idx), last + 1)
        last_test = None if tests else _last_test(swings or [], b0, d0, rng, False, cfg)
        end = e0 - 1 if e0 is not None else (rng.end_idx if x is not None and rid not in returned else min(next_range - 1, last))
        marks = [("A", a0, "Stopping Action: " + (f"BC {vn_ts(bcs[-1].date)}" if bcs else "tạm dừng Markdown, hình thành TR" if v.is_redistribution else "dừng xu hướng tăng, hình thành TR")),
                 ("B", b0, f"Building Cause: {'tái phân phối' if v.is_redistribution else 'phân phối'} trong Trading Range")]
        marks += _phase_c_expiry(tests, d0, end, cfg)
        if c0 is not None:
            marks.append(("C", _phase_c_start(swings or [], c0, b0, False, cfg), f"Testing Demand: kiểm tra cầu {vn_ts(dates[c0])}{waiting}"))
        elif last_test is not None:
            marks.append(("C", last_test[0], f"Testing Demand: nhịp hồi tạo đỉnh thấp hơn {vn_ts(dates[last_test[1]])}, cầu thất bại"))
        if d0 is not None:
            marks.append(("D", d0, "Supply Dominance: " + (f"SOW {vn_ts(dates[d0])}" if d0 in sow else f"close dưới đáy gần nhất trong range {vn_ts(dates[d0])}" if d0 not in d_list else f"cung bắt đầu chiếm ưu thế {vn_ts(dates[d0])}")))
        marks = sorted(marks, key=lambda m: m[1])
        for i, (name, begin, why) in enumerate(marks):
            stop = (marks[i + 1][1] - 1) if i + 1 < len(marks) else end
            for t in range(begin, min(stop, end) + 1):
                phase[t], reason[t] = name, why
                if np.isnan(struct[t]):
                    struct[t] = -1
                range_col[t] = rid
        if e0 is not None:
            why = f"{'Markdown Resumption' if v.is_redistribution else 'Markdown'}: giá thoát khỏi TR#{rid} {vn_ts(dates[e0])}" + (f", xác nhận {vn_ts(dates[x])}" if e0 < x else "")
            t = e0
            while t <= last and t < next_range and (t < x or pd.isna(phase[t]) or phase[t] in (PHASE_POTENTIAL, "invalid")):
                phase[t], reason[t] = "E", why
                if np.isnan(struct[t]):
                    struct[t] = -1
                range_col[t] = rid
                t += 1
    out["phase"], out["reason"], out["range_id"], out["structure_id"] = phase, reason, range_col, struct
    return out


def _accumulation_phases(
    df: pd.DataFrame, series: pd.DataFrame, ranges: list[TradingRange], verdicts: dict[int, RangeVerdict], hyps: list[TrendHypothesis],
    events: list[Event], scs: list[Event], assessments: dict[str, tuple[Verdict, ...]], cfg: Config,
    swings: list[Swing] | None = None, pending: list[Event] | None = None,
) -> pd.DataFrame:
    """Pha A đến E là pha của Accumulation và Re-accumulation (docs/stage-definitions.md): chỉ các range này mới có pha.
    Không sự kiện nào bắt buộc: A dừng xu hướng giảm (SC nếu có, không thì đầu range); B từ khi TR xác nhận hoặc có ST;
    C từ Spring / Test nếu có; D từ SOS hoặc khi cầu bắt đầu kiểm soát; E khi giá thoát khỏi TR.
    Range không phải Accumulation hoặc đã bị bác bỏ: bỏ các pha A đến E của nhật ký, giữ 'invalid' và 'potential'."""
    out = series.copy()
    phase = out["phase"].to_numpy(dtype=object)
    reason = out["reason"].to_numpy(dtype=object)
    range_col = out["range_id"].to_numpy(dtype=float)
    struct = out["structure_id"].to_numpy(dtype=float)
    close = df["close"].to_numpy(dtype=float)
    log_phase = series["phase"].to_numpy(dtype=object)
    log_reason = series["reason"].to_numpy(dtype=object)
    dates = df.index
    last = len(df) - 1
    hyp_by_range = {h.range_id: h for h in hyps if h.source == "range_exit"}
    range_conf = sorted(r.confirmed_idx for r in ranges)

    def confirmed_now(e: Event) -> bool:
        return _final(assessments.get(e.event_id, (Verdict(REJECTED, 0, e.date),))) == CONFIRMED

    for rng in ranges:
        rid = rng.range_id
        v = verdicts.get(rid)
        if v is None or v.status == REJECTED:
            drop = (range_col == rid) & np.isin(log_phase, ("A", "B", "C", "D", "E"))
            phase[drop], reason[drop] = None, ""
            continue
        own = [e for e in events if e.range_id == rid and confirmed_now(e)]
        near_sc = [] if v.is_reaccumulation else [s for s in scs if rng.start_idx - cfg.ar.window <= s.idx <= rng.confirmed_idx and s.invalidated is None]
        a0 = near_sc[-1].idx if near_sc else rng.start_idx
        st = [e.idx for e in events if e.kind == EventType.ST and e.details.get("sc_date") in {f"{s.date:%Y-%m-%d}" for s in near_sc} and confirmed_now(e)]
        b0 = min(st + [_phase_b_start(swings or [], a0, rng, not v.is_reaccumulation, cfg)])
        x = rng.end_confirmed_idx
        lost = -1
        if cfg.revision.phase_d_fades and v.status != CONFIRMED:
            lost = _side_lost_idx(close, rng.confirmed_idx, last if x is None else rng.end_idx, (rng.support + rng.resistance) / 2, cfg.revision.acc_demand_bars, below=True)
        sos = [e.idx for e in own if e.kind == EventType.SOS and e.idx > lost]
        e0 = _first_break(close, rng, cfg) if rng.exit_direction == "up" else next((t for t in range(rng.confirmed_idx, last + 1) if log_phase[t] == "E" and range_col[t] == rid), None)
        d_list = sos + ([v.demand_idx] if v.demand_idx is not None and v.demand_idx > lost else [])
        d0 = _swing_break(close, swings or [], b0, min(d_list, default=None), e0 if rng.exit_direction == "up" else None, False, cfg)
        tests = [e.idx for e in own if e.kind in (EventType.SPRING, EventType.TEST) and (d0 is None or e.idx < d0)]
        waiting = "" if tests else f", {PHASE_C_WAITING}"
        tests += [e.idx for e in pending or [] if e.range_id == rid and e.kind == EventType.SPRING and d0 is None]
        shaken = _shakeout(df, rng, True, cfg) if not tests and d0 is None else None
        if shaken is not None:
            tests, waiting = [shaken], ", xuyên hỗ trợ rồi quay lại range, chưa đạt định nghĩa Spring"
        c0 = min(tests, default=None)
        next_range = next((q for q in range_conf if q > rng.confirmed_idx), last + 1)
        last_test = None if tests else _last_test(swings or [], b0, d0, rng, True, cfg)
        if e0 is not None:
            end = e0 - 1
        elif rng.exit_direction == "down" and c0 is None and not (hyp_by_range.get(rid) is not None and hyp_by_range[rid].status == REJECTED):
            end = rng.end_idx          # thoát xuống chưa rõ kết quả: phần sau do 'potential' / 'invalid' mô tả
        else:
            end = min(next_range - 1, last)
        marks = [("A", a0, "Stopping Action: " + (f"SC {vn_ts(near_sc[-1].date)}" if near_sc else "tạm dừng Markup, hình thành TR" if v.is_reaccumulation else "dừng xu hướng giảm, hình thành TR")),
                 ("B", b0, "Building Cause: hấp thụ cung, xây dựng nền giá")]
        marks += _phase_c_expiry(tests, d0, end, cfg)
        if c0 is not None:
            marks.append(("C", _phase_c_start(swings or [], c0, b0, True, cfg), f"Testing Supply: kiểm tra cung {vn_ts(dates[c0])}{waiting}"))
        elif last_test is not None:
            marks.append(("C", last_test[0], f"Testing Supply: nhịp giảm tạo đáy cao hơn {vn_ts(dates[last_test[1]])}, cung cạn"))
        if d0 is not None:
            marks.append(("D", d0, ("Demand Dominance: SOS " if d0 in sos else "Demand Dominance: close trên đỉnh gần nhất trong range " if d0 not in d_list else "Demand Dominance: cầu bắt đầu kiểm soát ") + vn_ts(dates[d0])))
        marks = sorted(marks, key=lambda m: m[1])
        for i, (name, begin, why) in enumerate(marks):
            stop = (marks[i + 1][1] - 1) if i + 1 < len(marks) else end
            for t in range(begin, min(stop, end) + 1):
                phase[t], reason[t] = name, why
                if np.isnan(struct[t]):
                    struct[t] = -1
                range_col[t] = rid
        if e0 is not None:
            why = f"{'Markup Resumption' if v.is_reaccumulation else 'Markup'}: giá thoát khỏi TR#{rid} {vn_ts(dates[e0])}" + (f", xác nhận {vn_ts(dates[x])}" if x is not None and e0 < x else "")
            t = e0
            while t <= last and (t == e0 or (x is not None and t < x) or log_phase[t] == "E" or pd.isna(log_phase[t])) and t < next_range:
                phase[t], reason[t] = "E", why
                if np.isnan(struct[t]):
                    struct[t] = -1
                range_col[t] = rid
                t += 1
    out["phase"], out["reason"], out["range_id"], out["structure_id"] = phase, reason, range_col, struct
    return out


def _align_phases(
    df: pd.DataFrame, series: pd.DataFrame, ranges: list[TradingRange], hyps: list[TrendHypothesis], primary: dict[int, RangeVerdict | None],
    undecided: set[int], events: list[Event], assessments: dict[str, tuple[Verdict, ...]], cfg: Config,
    swings: list[Swing] | None = None, pending: list[Event] | None = None,
) -> pd.DataFrame:
    """Bước cuối (`phase_alignment`): pha khớp với giai đoạn, không để hai lớp nói ngược nhau.

    - Markdown còn hiệu lực: pha E khi đã xác nhận, chờ xác nhận thì "potential". Pha B, C, D của Accumulation hay "invalid" kéo
      dài sang đoạn này bị thay; pha A (SC mới, hoặc đầu range kế tiếp) giữ nguyên.
    - Markup còn hiệu lực: pha E khi Developing trở lên, còn lại "potential"; pha của Accumulation / Re-accumulation còn hiệu lực giữ nguyên.
    - Range đang hoạt động mà chưa có cấu trúc nào còn hiệu lực, hoặc hai phía còn ngang nhau (`undecided`): A, B trung tính, C trong `phase_c_max_bars` phiên sau phép thử
      biên đã xác nhận (Spring, Test, UT, UTAD); close ngoài biên thì "potential".
    - Các close liên tiếp tới phiên cuối vượt biên quá `ranges.exit_atr` ATR: "potential", chờ chấp nhận hay bác bỏ; vượt về cùng phía
      cấu trúc thì pha D, E giữ nguyên. Pha C có phép thử cùng biên còn tiềm năng (`pending`) cũng giữ: giá đang ở trong phép thử."""
    out = series.copy()
    phase, reason = out["phase"].to_numpy(dtype=object), out["reason"].to_numpy(dtype=object)
    range_col = out["range_id"].to_numpy(dtype=float)
    close = df["close"].to_numpy(dtype=float)
    dates = df.index

    def done() -> pd.DataFrame:
        out["phase"], out["reason"], out["range_id"] = phase, reason, range_col
        # -1: đoạn có pha nhưng không thuộc cấu trúc nào của nhật ký, như `_accumulation_phases`
        out["structure_id"] = out["structure_id"].where(out["structure_id"].notna() | out["phase"].isna(), -1)
        return out

    def owner(t: int) -> RangeVerdict | None:
        v = None if np.isnan(range_col[t]) else primary.get(int(range_col[t]))
        return v if v is not None and v.status != REJECTED else None

    # Đoạn hình thành range đã sang pha B (`phase_b_first_reaction`) được giữ như pha A
    formed = {r.range_id: r.confirmed_idx for r in ranges} if cfg.revision.phase_b_first_reaction else {}

    for h in hyps:
        if h.status == REJECTED:
            continue
        down = h.stage == MARKDOWN
        strong = h.status == CONFIRMED or (not down and h.status == DEVELOPING)
        why = f"{h.stage} từ {vn_ts(h.start_date)}" + ("" if strong else ", chờ xác nhận")
        for t in range(h.start_idx, h.end_idx + 1):
            v = owner(t)
            if phase[t] == "A" and (down or not np.isnan(range_col[t])):
                continue
            if phase[t] in ("B", "C", "D") and v is not None and t < formed.get(v.range_id, 0):
                continue
            # Cấu trúc cùng phía còn hiệu lực giữ pha của nó; trong Markdown chỉ giữ E
            if v is not None and v.is_distribution == down and phase[t] in PHASE_LETTERS and (not down or phase[t] == "E"):
                continue
            phase[t], reason[t] = "E" if strong else PHASE_POTENTIAL, why
    rng = next((r for r in reversed(ranges) if r.end_confirmed_idx is None), None)
    if rng is None:
        return done()
    v = primary.get(rng.range_id)
    under = f"close dưới support {vn_num(rng.support)} của TR#{rng.range_id}, chờ lấy lại range hoặc xác nhận thoát xuống"
    over = f"close trên resistance {vn_num(rng.resistance)} của TR#{rng.range_id}, chờ xác nhận thoát lên"
    contested = rng.range_id in undecided
    if v is None or v.status == REJECTED or contested:
        tests: dict[int, int] = {}          # phiên -> phép thử gần nhất còn trong hạn
        for e in sorted((e for e in events if e.range_id == rng.range_id and e.kind in (EventType.SPRING, EventType.TEST, EventType.UT, EventType.UTAD)
                         and _final(assessments.get(e.event_id, (Verdict(REJECTED, 0, e.date),))) == CONFIRMED), key=lambda e: e.idx):
            tests.update(dict.fromkeys(range(e.idx, e.idx + (cfg.revision.phase_c_max_bars or len(df)) + 1), e.idx))
        b0 = _phase_b_start(swings or [], rng.start_idx, rng, (rng.prior_return or 0) <= 0, cfg)
        for t in range(rng.start_idx, len(df)):
            if phase[t] in PHASE_LETTERS and not (contested and t >= rng.confirmed_idx):
                continue
            if t < b0:
                phase[t], reason[t] = "A", "Stopping Action: dừng xu hướng trước, hình thành TR"
            elif t >= rng.confirmed_idx and close[t] < rng.support - _EPS:
                phase[t], reason[t] = PHASE_POTENTIAL, under
            elif t >= rng.confirmed_idx and close[t] > rng.resistance + _EPS:
                phase[t], reason[t] = PHASE_POTENTIAL, over
            elif t in tests:
                phase[t], reason[t] = "C", f"Testing: kiểm tra biên range {vn_ts(dates[tests[t]])}, cung cầu chưa phân định"
            else:
                phase[t], reason[t] = "B", "Building Cause: trong Trading Range, cung cầu chưa phân định"
            range_col[t] = rng.range_id
    else:
        atr = df["atr"].to_numpy(dtype=float)
        gap = cfg.ranges.exit_atr * atr
        up, down = close > rng.resistance + gap + _EPS, close < rng.support - gap - _EPS
        away, ahead = (up, down) if v.is_distribution else (down, up)
        kinds = (EventType.UT, EventType.UTAD) if v.is_distribution else (EventType.SPRING,)
        testing = any(e.range_id == rng.range_id and e.kind in kinds for e in pending or [])
        t = len(df) - 1
        # Cùng phía cấu trúc: pha D (SOS, SOW) và E đã có bằng chứng phá biên nên giữ; A, B, C thì cú phá biên còn chờ xác nhận
        while t >= rng.confirmed_idx and ((away[t] and not (testing and phase[t] == "C")) or (ahead[t] and phase[t] not in ("D", "E"))):
            phase[t], reason[t] = PHASE_POTENTIAL, over if up[t] else under
            t -= 1
    return done()


# ------------------------------------------------------------- Pha hồi cứu

def _revise_phases(
    phases: PhaseResult, hyps: list[TrendHypothesis], springs: list[Event], scs: list[Event],
    assessments: dict[str, tuple[Verdict, ...]],
) -> pd.DataFrame:
    """Đoạn pha 'invalid' do range thoát xuống: pha C từ phiên Spring khi Spring kéo dài đã xác nhận và chưa bị bác bỏ;
    còn lại là tiềm năng khi Markdown chưa xác nhận. Spring bị bác bỏ thì không tính, nhãn trở lại tiềm năng.
    Markdown đã xác nhận và chưa bị bác bỏ thì giữ 'invalid'. Các lý do vô hiệu khác (UTAD, thủng đáy Spring) không đổi.
    Pha A: đoạn A mở bởi SC của nhật ký không còn là SC xác nhận thì bỏ; SC xác nhận còn hiệu lực mở pha A từ phiên SC,
    đè lên đoạn trống hoặc vô hiệu, đến khi gặp pha khác."""
    series = phases.series.copy()
    phase = series["phase"].to_numpy(dtype=object)
    reason = series["reason"].to_numpy(dtype=object)
    range_ids = series["range_id"].to_numpy(dtype=float)
    structure_ids = series["structure_id"].to_numpy(dtype=float)
    for sid, s in phases.structures.items():
        if s.sc is not None and _final(assessments.get(s.sc.event_id, (Verdict(CONFIRMED, 0, s.sc.date),))) != CONFIRMED:
            drop = (structure_ids == sid) & (phase == "A")
            phase[drop] = None
            reason[drop] = ""
    spring_by: dict[int | None, Event] = {}
    for e in sorted((x for x in springs if x.invalidated is None), key=lambda x: x.idx):
        spring_by.setdefault(e.range_id, e)
    n = len(series)
    for h in hyps:
        if h.stage != MARKDOWN or h.source != "range_exit" or h.status == CONFIRMED:
            continue
        marker = f"TR#{h.range_id} thoát xuống"
        sp = spring_by.get(h.range_id)
        spring_reason = "" if sp is None else f"{_event_name(sp)} {vn_ts(sp.date)}, xác nhận {vn_ts(sp.confirmed_date)}: quay lại range"
        if sp is not None:
            for t in range(sp.idx, h.start_idx):   # các phiên đầu của cú thủng, trước phiên xác nhận thoát
                if range_ids[t] == h.range_id and phase[t] in ("A", "B", "C"):
                    phase[t], reason[t] = "C", spring_reason
        t = h.start_idx
        while t < n and phase[t] == "invalid" and str(reason[t]).startswith(marker):
            if sp is not None:
                phase[t], reason[t] = "C", spring_reason
            else:
                phase[t] = PHASE_POTENTIAL
                reason[t] = (f"TR#{h.range_id} thoát xuống: Markdown bị bác bỏ, {h.reason}" if h.status == REJECTED
                             else f"TR#{h.range_id} thoát xuống, chờ xác nhận Markdown")
            t += 1
    for sc in sorted(scs, key=lambda e: e.idx):
        if sc.invalidated is not None:
            continue
        why = f"SC {vn_ts(sc.date)}, xác nhận {vn_ts(sc.confirmed_date)}"
        t = sc.idx
        while t < n and (pd.isna(phase[t]) or phase[t] == "invalid"):
            phase[t], reason[t] = "A", why
            if np.isnan(structure_ids[t]):
                structure_ids[t] = -1      # SC chưa thuộc cấu trúc nào của nhật ký
            t += 1
    series["structure_id"] = structure_ids
    series["phase"] = phase
    series["reason"] = reason
    return series


def build_revision(
    df: pd.DataFrame, ranges: list[TradingRange], events: list[Event], candidates: list[Event],
    phases: PhaseResult, stages: StageResult, distribution: list[Event], swings: list[Swing], cfg: Config,
) -> RevisionResult:
    rng_by_id = {r.range_id: r for r in ranges}
    sos_raw, sos_others = _signs_of_strength(df, ranges, swings, cfg)
    sos = _with_ids(sos_raw, rng_by_id, "V2")
    sos_others = _with_ids(sos_others, rng_by_id, "V2C")
    taken_sos = {e.event_id for e in sos}
    sos_others = [replace(c, event_id=f"{c.event_id}-C") if c.event_id in taken_sos else c for c in sos_others]
    # SOS nội bộ chỉ là nền cho LPS và sự kiện hiển thị; nhãn Accumulation, pha D và xu hướng chỉ dùng SOS vượt resistance
    sos_outer = [e for e in sos if e.details["scope"] != "internal"]
    log_events = events
    events = [e for e in log_events if e.kind != EventType.SOS] + sos_outer
    lps, lps_cands = _lps_events(df, ranges, sos, cfg)
    sows_raw, sow_others = _signs_of_weakness(df, ranges, swings, cfg)
    # SC không phụ thuộc SOW hay xu hướng, nên tính trước để SOW trùng phiên SC được bác bỏ trước khi dùng ở các bước sau
    scs_raw, sc_others = _selling_climaxes(df, stages, cfg)
    if cfg.revision.sc_in_range_spring:
        scs_raw = _sc_in_range_springs(df, ranges, scs_raw, cfg)
    sow_vs_sc: set[int] = set()
    if cfg.revision.sow_sc_conflict:
        if cfg.revision.sow_hold_bars > 0:
            sows_raw, late = _sows_after_sc(sows_raw, scs_raw)
            sow_others = sorted(sow_others + late, key=lambda e: e.idx)
        sows_raw, sow_vs_sc = _sow_sc_conflicts(df, sows_raw, scs_raw, cfg.revision.break_retest_max > 0)
        sow_others, hit = _sow_sc_conflicts(df, sow_others, scs_raw, cfg.revision.break_retest_max > 0)
        sow_vs_sc |= hit
    # SOW nội bộ (thủng đáy swing trong range) chỉ là nền cho LPSY và sự kiện hiển thị, như SOS nội bộ;
    # nhãn Distribution, pha D phân phối và xu hướng Markdown chỉ dùng SOW thủng support. SOW trùng phiên SC không làm nền LPSY.
    lpsy_base = [e for e in sows_raw if (e.details["scope"] != "internal" or cfg.revision.lpsy_internal_weakness) and e.idx not in sow_vs_sc]
    lpsy_raw, lpsy_others = _lpsy_events(df, lpsy_base, cfg)
    sows = _with_ids(sows_raw, rng_by_id, "V2")
    sows_outer = [e for e in sows if e.details["scope"] != "internal"]
    lpsys = _with_ids(lpsy_raw, rng_by_id, "V2")
    weak_others = _with_ids(sow_others + lpsy_others, rng_by_id, "V2C")
    taken_weak = {e.event_id for e in sows + lpsys}
    weak_others = [replace(c, event_id=f"{c.event_id}-C") if c.event_id in taken_weak else c for c in weak_others]
    # SOW, LPSY của nhật ký phân phối được thay bằng định nghĩa mới trong mọi phần của lớp đánh giá lại
    dist_new = [e for e in distribution if e.kind not in (EventType.SOW, EventType.LPSY)] + sows_outer + lpsys
    hyps = _trend_hypotheses(df, stages, ranges, events, swings, dist_new, cfg, lps)
    ups_raw, up_others = _upthrusts(df, ranges, hyps, stages, cfg)
    ups = _with_ids(ups_raw, rng_by_id, "V2")
    up_others = _with_ids(up_others, rng_by_id, "V2C")
    taken_up = {e.event_id for e in ups}
    up_others = [replace(c, event_id=f"{c.event_id}-C") if c.event_id in taken_up else c for c in up_others]
    springs, spring_cands, spring_tests = _springs(df, ranges, hyps, scs_raw, cfg)
    springs = _with_ids(springs, rng_by_id, "V2")
    spring_tests = _with_ids(spring_tests, rng_by_id, "V2")
    lps = _with_ids(lps, rng_by_id, "V2")
    lps_cands = _with_ids(lps_cands, rng_by_id, "V2C")
    cands = _with_ids(spring_cands, rng_by_id, "V2C") + lps_cands
    # ID của ứng viên có thể trùng với sự kiện đã xác nhận khác phiên kết thúc: thêm hậu tố
    taken = {e.event_id for e in springs + lps}
    cands = [replace(c, event_id=f"{c.event_id}-C") if c.event_id in taken else c for c in cands]
    scs = _with_ids(scs_raw, rng_by_id, "V2")
    bcs_raw, bc_others = _buying_climaxes(df, stages, cfg)
    bcs = _with_ids(bcs_raw, rng_by_id, "V2")
    bc_others = _with_ids(bc_others, rng_by_id, "V2C")
    psys = _with_ids(_preliminary_supplies(df, stages, bcs_raw, bc_others, cfg), rng_by_id, "V2") if cfg.revision.psy_events else []
    ars_raw, ar_others = _ar_events(df, scs_raw, bcs_raw, cfg)
    ars = _with_ids(ars_raw, rng_by_id, "V2")
    ar_others = _with_ids(ar_others, rng_by_id, "V2C")
    ps_raw, ps_others = _preliminary_supports(df, stages, scs_raw, sc_others, cfg)
    sc_children = _with_ids(ps_raw, rng_by_id, "V2")
    ps_others = _with_ids(ps_others, rng_by_id, "V2C")
    taken_ps = {e.event_id for e in sc_children}
    ps_others = [replace(c, event_id=f"{c.event_id}-C") if c.event_id in taken_ps else c for c in ps_others]
    # ST chỉ tìm sau AR cuối của mỗi cao trào: AR đã dời lên đỉnh cao hơn (REVISED) không còn là mốc
    live_ars = [a for a in ars_raw if not any(h.status == EventStatus.REVISED for h in a.history)]
    sts_raw, st_others = _st_events(df, ranges, scs_raw, bcs_raw, live_ars, cfg)
    if cfg.revision.st_spring_conflict:
        sts_raw = _st_spring_conflicts(df, sts_raw, springs + spring_tests)[0]
        st_others = _st_spring_conflicts(df, st_others, springs + spring_tests)[0]
    sts = _with_ids(sts_raw, rng_by_id, "V2")
    st_others = _with_ids(st_others, rng_by_id, "V2C")
    sc_others = _with_ids(sc_others, rng_by_id, "V2C")
    everything = log_events + sos + sos_others + candidates + springs + spring_tests + lps + cands + distribution + scs + sc_children + ps_others + sc_others + psys + bcs + bc_others + ars + ar_others + sts + st_others + ups + up_others + sows + lpsys + weak_others
    assessments = _log_sc_assessments(df, events, scs, sc_others, _assess_all(df, everything, rng_by_id, cfg))
    assessments = _log_bc_assessments(df, distribution, bcs, bc_others, assessments)
    assessments = _log_redefined_assessments(df, distribution, (EventType.SOW,), [e for e in weak_others if e.kind == EventType.SOW] + sows,
                                             "không đạt định nghĩa SOW: không có follow-through hoặc thiếu biên độ, volume", assessments)
    assessments = _log_redefined_assessments(df, distribution, (EventType.LPSY,), [e for e in weak_others if e.kind == EventType.LPSY] + lpsys,
                                             "không đạt định nghĩa LPSY: thiếu vị trí, volume, biên độ hoặc phản ứng của cung", assessments)
    assessments = _log_redefined_assessments(df, log_events, (EventType.PS,), ps_others + sc_children,
                                             "không đạt định nghĩa PS: thiếu bối cảnh, phản ứng tăng hoặc SC thấp hơn sau đó", assessments)
    assessments = _log_redefined_assessments(df, log_events, (EventType.SOS,), sos_others + sos,
                                             "không đạt định nghĩa SOS", assessments)
    assessments = _log_upthrust_assessments(df, log_events, up_others + ups, assessments)
    assessments = _log_lps_assessments(df, events, lps, [c for c in cands if c.kind == EventType.LPS], assessments)
    assessments = _log_redefined_assessments(df, events + distribution, (EventType.AR, EventType.AR_D), ar_others + ars,
                                             "không đạt định nghĩa AR: thiếu phản ứng biên độ lớn hoặc chưa rời vùng cao trào đủ xa", assessments)
    assessments = _log_redefined_assessments(df, events, (EventType.SPRING,), [c for c in cands if c.kind == EventType.SPRING] + springs,
                                             "không đạt định nghĩa Spring: " + ("chưa thủng đáy cũ của range, " if cfg.revision.spring_strict else "")
                                             + "không có dấu hiệu từ chối giá thấp hoặc không có phản ứng cầu", assessments)
    assessments = _log_redefined_assessments(df, events, (EventType.TEST,), spring_tests,
                                             "không đạt định nghĩa Spring Test", assessments)
    assessments = _log_redefined_assessments(df, events + distribution, (EventType.ST, EventType.ST_D), st_others + sts,
                                             "không đạt định nghĩa ST: không có phản ứng giá hoặc còn áp lực mạnh", assessments)
    new_view = [e for e in events if e.kind not in (EventType.LPS, EventType.ST, EventType.SPRING, EventType.TEST, EventType.UT, EventType.UTAD)] \
        + lps + springs + spring_tests + [e for e in sts if e.kind == EventType.ST] + ups
    verdicts = _range_verdicts(df, ranges, stages, hyps, new_view, swings, scs, assessments, cfg, sows_outer)
    # BC của nhật ký trùng phiên với BC mới chỉ giữ một bản (bản mới, có lịch sử trạng thái)
    new_bc_idx = {e.idx for e in bcs}
    dist_view = [e for e in dist_new if e.kind != EventType.ST_D and not (e.kind == EventType.BC and e.idx in new_bc_idx)] \
        + bcs + [e for e in sts if e.kind == EventType.ST_D]
    dist_verdicts = _distribution_verdicts(df, ranges, stages, hyps, new_view, dist_view, swings, assessments, verdicts, cfg)
    primary = {r.range_id: _primary_verdict(verdicts.get(r.range_id), dist_verdicts.get(r.range_id))[0] for r in ranges}
    # Pha C trên đoạn range đã thoát: theo Spring sớm nhất có liên quan đến cú thoát
    series = _revise_phases(phases, hyps, [e for e in springs if e.details.get("exit_date")], scs, assessments)
    # Range có đại diện là Distribution thì không vẽ pha Accumulation / Re-accumulation
    non_dist = {rid: v for rid, v in primary.items() if v is not None and not v.is_distribution}
    # Phép thử biên của range đang hoạt động, chưa xác nhận cũng chưa bị bác bỏ: mở pha C chờ xác nhận
    active = {r.range_id for r in ranges if r.end_confirmed_idx is None}
    pending = [e for e in cands + up_others if cfg.revision.phase_c_approach and e.range_id in active
               and e.kind in (EventType.SPRING, EventType.UT, EventType.UTAD) and e.event_id in assessments
               and _final(assessments[e.event_id]) == POTENTIAL]
    series = _accumulation_phases(df, series, ranges, non_dist, hyps, new_view + sc_children, scs, assessments, cfg, swings, pending)
    series = _distribution_phases(df, series, ranges, primary, new_view, dist_view, assessments, cfg,
                                  hyps if cfg.revision.phase_alignment else None, swings, pending)
    if cfg.revision.phase_alignment:
        series = _align_phases(df, series, ranges, hyps, primary, {r.range_id for r in ranges if _contested(verdicts.get(r.range_id), dist_verdicts.get(r.range_id))},
                               new_view, assessments, cfg, swings, pending)
    return RevisionResult(hypotheses=hyps, events=springs + spring_tests + lps + sos + scs + sc_children + psys + bcs + ars + sts + ups + sows + lpsys, candidates=cands + sos_others + sc_others + ps_others + bc_others + ar_others + st_others + up_others + weak_others, assessments=assessments,
                          phase_series=series, phase_segments=_segments(series),
                          labels={e.event_id: f"{_event_name(e)} {vn_ts(e.date)}" for e in everything},
                          range_verdicts=verdicts, distribution_verdicts=dist_verdicts,
                          breaks=_early_breaks(df, ranges, primary, cfg))
