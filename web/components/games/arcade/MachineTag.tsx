/** Nhãn của người chơi máy ở bảng xếp hạng (#103, docs/games.md#người-chơi-máy): luôn hiện cạnh hoặc ngay dưới tên, không ẩn ở màn hẹp. */
export function MachineTag() {
  return (
    <span className="inline-flex shrink-0 items-center rounded-full border border-line-strong bg-sunken px-1.5 text-[11px] leading-4 font-semibold text-fg-2">
      Máy
    </span>
  );
}
