"use client";

// Hộp Chỉ báo (như Indicators của TradingView): tìm, thêm, đổi chu kỳ, xóa. Lựa chọn áp ngay lên biểu đồ.
import { useState } from "react";
import { cx } from "@/components/ui/Card";
import { addIndicator, CATALOG, colorsOf, indicatorId, indicatorLabel, KINDS, MAX_ITEMS, paramError, type Indicator, type IndicatorKind } from "@/lib/chartIndicators";
import { ProDialog } from "./ProDialog";
import { ProIcon } from "./ProIcon";
import css from "./Pro.module.css";

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

export function IndicatorDialog({ items, onChange, onClose }: { items: Indicator[]; onChange: (next: Indicator[]) => void; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const found = KINDS.filter((k) => fold(`${CATALOG[k].short} ${CATALOG[k].name}`).includes(fold(query.trim())));
  const full = items.length >= MAX_ITEMS;
  return (
    <ProDialog title="Chỉ báo" sub="Chỉ để đối chiếu, không tính vào pha, sự kiện hay điểm hỗ trợ" onClose={onClose}>
      <label className={cx(css.search, css.noteSearch)}>
        <ProIcon name="search" size={16} />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Tìm chỉ báo" placeholder="Tìm chỉ báo" data-autofocus />
      </label>
      <h3>Đang dùng</h3>
      {!items.length ? <p className={css.small}>Chưa dùng chỉ báo nào. Chọn ở danh sách dưới để thêm.</p> : (
        <ul className={css.indList} aria-label="Chỉ báo đang dùng">
          {items.map((x, i) => (
            <Row key={indicatorId(x)} item={x} others={items.filter((_, k) => k !== i)}
              onChange={(next) => onChange(items.map((o, k) => (k === i ? next : o)))} onRemove={() => onChange(items.filter((_, k) => k !== i))} />
          ))}
        </ul>
      )}
      {([["Trên giá", false], ["Làn dưới", true]] as const).map(([title, lane]) => {
        const kinds = found.filter((k) => CATALOG[k].lane === lane);
        return kinds.length > 0 && (
          <section key={title} aria-label={title}>
            <h3>{title}</h3>
            <ul className={css.indList}>
              {kinds.map((k) => <Add key={k} kind={k} used={!CATALOG[k].multiple && items.some((x) => x.kind === k)} full={full} onAdd={() => onChange(addIndicator(items, k))} />)}
            </ul>
          </section>
        );
      })}
      {!found.length && <p role="status">Không có chỉ báo nào khớp “{query.trim()}”.</p>}
      {full && <p role="status" className={css.small}>Đã đủ {MAX_ITEMS} chỉ báo. Xóa bớt để thêm.</p>}
    </ProDialog>
  );
}

function Add({ kind, used, full, onAdd }: { kind: IndicatorKind; used: boolean; full: boolean; onAdd: () => void }) {
  return (
    <li>
      <button type="button" className={css.indAdd} disabled={used || full} onClick={onAdd} aria-label={`Thêm ${CATALOG[kind].short}`}>
        <span>{CATALOG[kind].name}</span>
        {used ? <ProIcon name="check" size={15} /> : <b aria-hidden="true">+</b>}
      </button>
    </li>
  );
}

const shown = (v: number) => String(v).replace(".", ",");

function Row({ item, others, onChange, onRemove }: { item: Indicator; others: Indicator[]; onChange: (next: Indicator) => void; onRemove: () => void }) {
  const spec = CATALOG[item.kind];
  const [draft, setDraft] = useState(() => item.params.map(shown));
  const [error, setError] = useState<string | null>(null);
  const label = indicatorLabel(item);
  /** Áp khi rời ô hoặc bấm Enter: đang gõ dở "2" của "20" thì chưa vẽ */
  function commit() {
    const params = draft.map((x) => (x.trim() === "" ? NaN : Number(x.replace(",", "."))));
    const wrong = paramError(item.kind, params) ?? (others.some((o) => indicatorId(o) === indicatorId({ kind: item.kind, params })) ? "Chỉ báo này đã có." : null);
    setError(wrong);
    if (!wrong && indicatorId({ kind: item.kind, params }) !== indicatorId(item)) onChange({ ...item, params });
  }
  return (
    <li className={css.indRow}>
      <div className={css.indFields}>
      <span className={css.indName}>
        {colorsOf(item.kind, item.color).map((c) => <i key={c} aria-hidden="true" style={{ borderColor: `var(--color-ind-${c})` }} />)}
        <b>{spec.short}</b>
      </span>
      {spec.params.map((p, i) => (
        <label key={p.label}>
          <span>{p.label}</span>
          <input inputMode="decimal" value={draft[i]} aria-label={`${p.label} của ${label}`} aria-invalid={error !== null || undefined}
            onChange={(e) => setDraft(draft.map((v, k) => (k === i ? e.target.value : v)))} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") commit(); }} />
        </label>
      ))}
      </div>
      <button type="button" className={css.indRemove} aria-label={`Xóa ${label}`} title="Xóa" onClick={onRemove}><ProIcon name="trash" size={16} /></button>
      {error && <p role="alert" className="text-neg">{error}</p>}
    </li>
  );
}
