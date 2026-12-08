"use client";

// Cột phải của bàn điều tra (#103): 4 thẻ kết luận (phím A–D hoặc 1–4, nút soi riêng trên màn cảm ứng) và nút Kính lúp
// (-3 Hạt Mầm, một lần mỗi vụ): gạch một phương án sai và viền vàng dòng số liệu đáng chú ý bên bảng (hồ sơ sạch cũng
// có, để không lộ đáp án). Điểm trừ tính vào thưởng của vụ này nên Hạt Mầm không bao giờ âm.
import { ScanEye, Search } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { MAGNIFIER_COST, OPTION_KEYS, OPTION_ROWS, POINTS_PER_SOLVE, fmtCell, type Option, type TableRow } from "@/lib/games/redflag";
import { QUARTERS, type OptionId } from "@/lib/games/redflagCases";

export function SuspectBoard({ options, rows, probe, eliminated, magnifierUsed, locked, onChoose, onMagnifier, lensStock = 0, onProbe }: {
  options: Option[];
  /** Dòng của hồ sơ đang mở, để hiện số ngay dưới phương án trên màn cảm ứng */
  rows: TableRow[];
  /** Phương án đang soi */
  probe: OptionId | null;
  /** Phương án kính lúp đã loại */
  eliminated: OptionId | null;
  magnifierUsed: boolean;
  /** Đang tạm dừng */
  locked: boolean;
  onChoose: (id: OptionId) => void;
  onMagnifier: () => void;
  /** Kính lúp trong kho (đổi ở cửa hàng Sảnh Gieo Hạt): dùng không trừ điểm */
  lensStock?: number;
  /** Rê chuột, focus hoặc chạm nút soi (null khi rời): hồ sơ bên trái chiếu đèn dòng số liệu phương án đó nói tới */
  onProbe: (id: OptionId | null) => void;
}) {
  return (
    <section aria-labelledby="suspect-title" className="game-card flex flex-col gap-3 rounded-xl p-3 sm:p-4">
      <div>
        <h2 id="suspect-title" className="m-0 text-sm font-black tracking-wide text-fg uppercase">Kết luận điều tra: đâu là điểm mù lớn nhất?</h2>
        <p className="m-0 mt-0.5 text-xs leading-relaxed text-muted tabular-nums">Phím A–D hoặc 1–4. Phá án được +{POINTS_PER_SOLVE} Hạt Mầm. Rê vào phương án (hoặc bấm nút soi) để chiếu đèn dòng số liệu liên quan.</p>
      </div>

      <ul className="m-0 flex list-none flex-col gap-2 p-0"
        onPointerLeave={(e) => { if (e.pointerType === "mouse") onProbe(null); }}
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) onProbe(null); }}>
        {options.map((o, i) => {
          const out = eliminated === o.id;
          const probed = !out && probe === o.id;
          const related = probed ? OPTION_ROWS[o.id].flatMap((k) => rows.filter((r) => r.key === k)) : [];
          return (
            <li key={o.id} className="flex flex-col gap-1">
              <div className="flex items-stretch gap-1.5">
                <button
                  type="button"
                  disabled={locked || out}
                  onClick={() => onChoose(o.id)}
                  // chỉ chuột: màn cảm ứng phát sự kiện rê giả khi bố cục dịch dưới ngón tay
                  onPointerEnter={(e) => { if (e.pointerType === "mouse") onProbe(out ? null : o.id); }}
                  onFocus={() => onProbe(out ? null : o.id)}
                  aria-label={`${OPTION_KEYS[i]}. ${o.text}${out ? " (đã loại)" : ""}`}
                  aria-keyshortcuts={`${OPTION_KEYS[i]} ${i + 1}`}
                  className={cx(
                    "game-card-hi flex min-w-0 flex-1 cursor-pointer items-start gap-3 rounded-lg py-2.5 pr-3 pl-2.5 text-left transition-[opacity,transform,box-shadow] duration-150",
                    "enabled:hover:-translate-y-px enabled:hover:shadow-[0_0_0_1px_var(--color-medal-gold)] disabled:cursor-default",
                    "focus-visible:outline-2 focus-visible:outline-medal-gold",
                    probed && "shadow-[0_0_0_1px_var(--color-medal-gold)]",
                    out && "opacity-45",
                  )}
                >
                  <kbd className="grid size-8 shrink-0 place-items-center rounded-md border border-b-[3px] border-line-strong bg-game-elev-3 font-mono text-sm font-bold text-medal-gold">{OPTION_KEYS[i]}</kbd>
                  <span className={cx("min-w-0 flex-1 self-center text-[13px] leading-snug text-fg", out && "line-through decoration-neg/70")}>{o.text}</span>
                  {out && <span className="shrink-0 self-center rounded bg-sunken px-1.5 py-0.5 text-[11px] font-semibold text-muted">Đã loại</span>}
                </button>
                {/* Màn cảm ứng không có rê chuột, chạm thẻ là chốt án: nút riêng để soi */}
                {OPTION_ROWS[o.id].some((k) => rows.some((r) => r.key === k)) && (
                  <button
                    type="button" disabled={locked || out} aria-pressed={probed}
                    onClick={() => onProbe(probed ? null : o.id)}
                    aria-label={`Soi số liệu của phương án ${OPTION_KEYS[i]}`}
                    className={cx("hidden w-11 shrink-0 cursor-pointer place-items-center rounded-lg border bg-raised disabled:opacity-40 [@media(hover:none)]:grid",
                      probed ? "border-medal-gold text-medal-gold" : "border-line text-muted")}
                  >
                    <ScanEye className="size-5" aria-hidden />
                  </button>
                )}
              </div>
              {related.length > 0 && (
                <dl className="m-0 hidden flex-col gap-1 rounded-lg bg-game-spotlight px-2.5 py-2 text-xs [@media(hover:none)]:flex">
                  <div aria-hidden className="grid grid-cols-4 gap-1 text-right font-mono text-muted tabular-nums">
                    {QUARTERS.map((q) => <span key={q}>{q.replace("/20", "/")}</span>)}
                  </div>
                  {related.map((r) => (
                    <div key={r.key}>
                      <dt className="font-semibold text-fg">{r.label}</dt>
                      <dd className="m-0 grid grid-cols-4 gap-1 text-right font-mono text-fg-2 tabular-nums">
                        {r.values.map((v, q) => <span key={QUARTERS[q]}>{fmtCell(v, r.unit)}</span>)}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </li>
          );
        })}
      </ul>

      {/* Slot cố định: đổi trạng thái không đẩy layout */}
      <div className="flex min-h-11 items-center gap-2 border-t border-line pt-3">
        <button
          type="button"
          onClick={onMagnifier}
          disabled={magnifierUsed || locked}
          className={cx(
            "inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-[13px] font-semibold tabular-nums transition-colors",
            "border-medal-gold/50 text-medal-gold enabled:hover:bg-medal-gold/10 disabled:cursor-not-allowed disabled:opacity-45",
          )}
        >
          <Search className="size-4" aria-hidden />
          {lensStock > 0 ? `Dùng kính lúp (kho còn ${lensStock})` : `Dùng kính lúp (-${MAGNIFIER_COST} Hạt Mầm)`}
        </button>
        <p className="m-0 text-xs leading-snug text-muted">
          {magnifierUsed ? "Đã loại một phương án sai, viền vàng dòng đáng chú ý." : "Loại một phương án sai, viền vàng dòng đáng chú ý. Phím K."}
        </p>
      </div>
    </section>
  );
}
