"use client";

// Trang Bộ quy tắc (#38): tạo, đổi tên, xóa bộ; thêm, sửa quy tắc trong bộ. Gắn bộ vào mã ở trang Nắm giữ.
// Hệ thống chỉ báo quy tắc đạt hay chưa, quyết định bán thuộc về người dùng.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { SetStatus } from "@/components/layout/StatusContext";
import { Button } from "@/components/ui/Button";
import { Card, cx } from "@/components/ui/Card";
import { ApiError, addRuleSet, deleteRuleSet, renameRuleSet } from "@/lib/api";
import { PORTFOLIO_HREF } from "@/lib/market";
import type { RuleSetInfo, RuleSetRule, RuleSets } from "@/lib/types";
import { RuleDialog } from "./RuleDialog";

const FIELD = "h-11 min-w-0 rounded-lg border border-line-strong bg-sunken px-3 text-[15px] text-fg outline-none transition-colors focus:border-pos";
const SIDE = { profit: { text: "Chốt lãi", className: "border-pos text-pos" }, loss: { text: "Chốt lỗ", className: "border-neg text-neg" } };

function PageBar({ children }: { children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <h1 className="m-0 w-full text-lg font-semibold sm:w-auto">Bộ quy tắc</h1>
      {children}
    </div>
  );
}

export function RuleSetsBarLoading() {
  return <PageBar />;
}

/** Ô tên bộ kèm nút; dùng cho tạo mới và đổi tên. */
function NameForm({ initial, submitText, onSubmit, onCancel }: {
  initial: string;
  submitText: string;
  onSubmit: (name: string) => Promise<void>;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("Nhập tên bộ quy tắc.");
    setSaving(true);
    setError(null);
    try {
      await onSubmit(name.trim());
      if (!onCancel) setName("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không lưu được. Thử lại sau.");
    }
    setSaving(false);
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-1.5">
      <div className="flex flex-wrap gap-2">
        <input value={name} onChange={(e) => { setName(e.target.value); setError(null); }} maxLength={60} aria-label="Tên bộ quy tắc"
          placeholder="Ví dụ: Phá vỡ mức hỗ trợ mạnh" autoComplete="off" className={cx(FIELD, "flex-1 basis-56")} />
        <Button type="submit" disabled={saving}>{saving ? "Đang lưu…" : submitText}</Button>
        {onCancel && <Button variant="ghost" disabled={saving} onClick={onCancel}>Hủy</Button>}
      </div>
      {error && <p role="alert" className="m-0 text-[13px] text-neg">{error}</p>}
    </form>
  );
}

function RuleLine({ rule, onEdit }: { rule: RuleSetRule; onEdit: () => void }) {
  const side = SIDE[rule.side];
  return (
    <li className="flex items-center gap-2 border-t border-line py-1.5 pl-5 pr-3">
      <span className="min-w-0 flex-1">
        {rule.label}
        {rule.sufficient && <span className="ml-2 inline-flex h-5 items-center rounded border border-line-strong px-1.5 text-xs font-medium whitespace-nowrap text-fg-2">Đạt là đủ</span>}
      </span>
      <span className={cx("inline-flex h-6 flex-none items-center rounded-full border px-2.5 text-xs font-semibold whitespace-nowrap", side.className)}>{side.text}</span>
      <button type="button" aria-label={`Sửa hoặc xóa quy tắc ${rule.label}`} onClick={onEdit} className="inline-grid size-11 flex-none cursor-pointer place-items-center rounded-lg text-muted hover:bg-raised hover:text-fg">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
      </button>
    </li>
  );
}

function SetCard({ set, ruleLimit, onAddRule, onEditRule, refresh }: {
  set: RuleSetInfo;
  ruleLimit: number;
  onAddRule: () => void;
  onEditRule: (r: RuleSetRule) => void;
  refresh: () => void;
}) {
  const [mode, setMode] = useState<"view" | "rename" | "delete">("view");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const full = set.rules.length >= ruleLimit;

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await deleteRuleSet(set.id);
      refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không xóa được. Thử lại sau.");
      setBusy(false);
    }
  }

  return (
    <section id={`bo-${set.id}`} aria-labelledby={`bo-${set.id}-h`} className="scroll-mt-4 overflow-hidden rounded-xl border border-line bg-surface target:border-pos">
      <div className="flex flex-col gap-2 px-5 pt-4 pb-3">
        {mode === "rename" ? (
          <NameForm initial={set.name} submitText="Lưu tên" onCancel={() => setMode("view")} onSubmit={async (name) => {
            await renameRuleSet(set.id, name);
            setMode("view");
            refresh();
          }} />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <div className="flex min-w-0 flex-col gap-0.5">
              <h2 id={`bo-${set.id}-h`} className="m-0 text-base font-semibold">{set.name}</h2>
              <span className="text-[13px] text-muted">
                {set.rules.length}/{ruleLimit} quy tắc ·{" "}
                {set.symbols.length ? <>đang gắn cho <span className="font-mono text-fg-2">{set.symbols.join(", ")}</span></> : "chưa gắn mã nào"}
              </span>
            </div>
            <div className="flex flex-wrap gap-1">
              <Button variant="ghost" onClick={() => setMode("rename")}>Đổi tên</Button>
              <Button variant="ghost" onClick={() => setMode("delete")} className="text-neg">Xóa bộ</Button>
            </div>
          </div>
        )}
        {mode === "delete" && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-sunken px-3 py-2.5">
            <span>
              Xóa bộ <span className="font-semibold">{set.name}</span> và {set.rules.length} quy tắc trong bộ?
              {set.symbols.length > 0 && <> Bộ sẽ được gỡ khỏi <span className="font-mono">{set.symbols.join(", ")}</span>.</>}
            </span>
            <div className="flex gap-2">
              <Button variant="ghost" disabled={busy} onClick={() => setMode("view")}>Không</Button>
              <Button disabled={busy} onClick={() => void remove()} className="bg-neg! text-[#2A0B0B]! hover:enabled:opacity-90">Xóa</Button>
            </div>
          </div>
        )}
        {error && <p role="alert" className="m-0 text-neg">{error}</p>}
      </div>
      {set.rules.length === 0 ? (
        <p className="m-0 border-t border-line px-5 py-5 text-center text-fg-2">Bộ chưa có quy tắc nào.</p>
      ) : (
        <ul className="m-0 list-none p-0 text-[13px]">
          {set.rules.map((r) => <RuleLine key={r.id} rule={r} onEdit={() => onEditRule(r)} />)}
        </ul>
      )}
      <div className="border-t border-line px-5 py-3">
        <button type="button" disabled={full} onClick={onAddRule}
          className="h-11 cursor-pointer rounded-lg border border-line-strong px-3.5 font-semibold transition-colors hover:border-muted disabled:cursor-not-allowed disabled:opacity-50">
          {full ? `Đã đủ ${ruleLimit} quy tắc` : "Thêm quy tắc vào bộ"}
        </button>
      </div>
    </section>
  );
}

export function RuleSetsView({ data }: { data: RuleSets }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [dialog, setDialog] = useState<{ set: RuleSetInfo; rule: RuleSetRule | null } | null>(null);
  const refresh = () => startTransition(() => router.refresh());
  const full = data.sets.length >= data.limit;

  return (
    <>
      <SetStatus kind="ok" text={`${data.sets.length}/${data.limit} bộ quy tắc`} />
      <PageBar />
      <main className="flex flex-col gap-4 sm:gap-5">
        <Card className="gap-3">
          <p className="m-0 text-fg-2">
            Một bộ là một nhóm điều kiện dùng chung cho nhiều mã. Gắn bộ vào mã ở trang{" "}
            <Link href={PORTFOLIO_HREF} className="font-semibold text-fg underline underline-offset-2">Nắm giữ</Link> (nút Gắn bộ quy tắc).
            Trong một bộ, mỗi phía chốt lãi, chốt lỗ đủ điều kiện khi đạt toàn bộ quy tắc của phía đó, hoặc khi một quy tắc &quot;Đạt là đủ&quot; đạt.
            Mã đủ điều kiện chốt khi quy tắc riêng hoặc một bộ bất kỳ đủ. Quyết định bán thuộc về bạn.
          </p>
          {full ? (
            <p className="m-0 text-[13px] text-muted">Đã đủ {data.limit} bộ. Xóa bớt bộ không dùng để tạo bộ mới.</p>
          ) : (
            <NameForm initial="" submitText="Tạo bộ" onSubmit={async (name) => {
              await addRuleSet(name);
              refresh();
            }} />
          )}
        </Card>
        {data.sets.length === 0 ? (
          <Card className="items-center py-10 text-center text-fg-2">Chưa có bộ quy tắc nào.</Card>
        ) : (
          data.sets.map((s) => (
            <SetCard key={s.id} set={s} ruleLimit={data.rule_limit} refresh={refresh}
              onAddRule={() => setDialog({ set: s, rule: null })} onEditRule={(rule) => setDialog({ set: s, rule })} />
          ))
        )}
      </main>
      {dialog && (
        <RuleDialog
          key={dialog.rule ? `${dialog.set.id}-${dialog.rule.id}` : `new-${dialog.set.id}`}
          symbols={data.symbols}
          symbol={dialog.set.symbols.find((x) => data.symbols.includes(x)) ?? data.symbols[0] ?? ""}
          rule={dialog.rule}
          ruleSet={{ id: dialog.set.id, name: dialog.set.name }}
          catalog={data.rule_catalog}
          costOf={() => null}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            refresh();
          }}
        />
      )}
    </>
  );
}
