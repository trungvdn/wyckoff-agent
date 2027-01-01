// Chữ người dùng đặt thẳng lên biểu đồ (nút Text): chọn, sửa, đổi kiểu, dời, xóa. Chữ là một loại nét vẽ nên lưu, hoàn tác và giới hạn số lượng
// theo nét vẽ (useDrawings.ts). Phần hiện và kéo ở ChartTexts.tsx.
import { useCallback, useEffect, useState } from "react";
import { cleanText, newDrawingId, type Drawing, type DrawPoint, type TextStyle } from "@/lib/drawings";

/** Chữ đang gõ; `id` null là chữ mới */
export interface TextDraft extends TextStyle { page: string; id: string | null; a: DrawPoint; dx: number; text: string }
export type Texts = ReturnType<typeof useTexts>;

const styleOf = (x: TextStyle | undefined): TextStyle => ({ size: x?.size, color: x?.color, box: x?.box });

export function useTexts({ page, drawings, onDrawings, onPick }: {
  page: string;
  drawings: Drawing[];
  onDrawings: (next: Drawing[]) => void;
  /** Vừa chọn một chữ: bỏ chọn thứ khác trên biểu đồ */
  onPick: () => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [open, setDraft] = useState<TextDraft | null>(null);
  const draft = open?.page === page ? open : null;                 // đổi mã thì bỏ
  const list = drawings.filter((x) => x.kind === "text");
  const selected = (!draft && list.find((x) => x.id === picked)) || null;

  const replace = (next: Drawing) => onDrawings(drawings.map((x) => (x.id === next.id ? next : x)));
  function select(id: string) {
    if (id === picked) return;
    onPick();
    setPicked(id);
  }
  const clear = useCallback(() => setPicked(null), []);
  /** Mở ô gõ tại chỗ vừa bấm; kiểu chữ như chữ gần nhất. */
  function begin(a: DrawPoint, dx: number) {
    setPicked(null);
    setDraft({ ...styleOf(list.at(-1)), page, id: null, a, dx, text: "" });
  }
  function edit(x: Drawing) {
    setDraft({ ...styleOf(x), page, id: x.id, a: x.a, dx: x.dx ?? 0, text: x.text ?? "" });
  }
  /** Xong ô gõ. `keys`: bấm Enter, khi đó chữ vừa viết được chọn luôn, và xóa hết chữ nghĩa là bỏ chữ cũ. Trả về mã của chữ vừa lưu. */
  function commit(raw: string, keys: boolean): string | null {
    if (!draft) return null;
    setDraft(null);
    const text = cleanText(raw), old = list.find((x) => x.id === draft.id);
    if (!text) {
      if (old && keys) onDrawings(drawings.filter((x) => x !== old));
      return null;
    }
    const id = old?.id ?? newDrawingId();
    if (!old) onDrawings([...drawings, { id, kind: "text", a: draft.a, dx: draft.dx, text, ...styleOf(draft) }]);
    else if (old.text !== text) replace({ ...old, text });
    setPicked(keys ? id : null);
    return id;
  }
  const cancel = () => setDraft(null);
  const restyle = (patch: TextStyle) => { if (selected) replace({ ...selected, ...patch }); };
  const move = (x: Drawing, a: DrawPoint, dx: number) => replace({ ...x, a, dx });
  function remove() {
    if (selected) onDrawings(drawings.filter((x) => x !== selected));
    setPicked(null);
  }

  // Bấm ra ngoài chữ và các nút của nó thì bỏ chọn
  const on = selected !== null;
  useEffect(() => {
    if (!on) return;
    const away = (e: PointerEvent) => { if (!(e.target instanceof Element && e.target.closest("[data-text], [data-text-tools]"))) setPicked(null); };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [on]);

  return { list, selected, draft, select, clear, begin, edit, commit, cancel, restyle, move, remove };
}
