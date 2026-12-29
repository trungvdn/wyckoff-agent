// Phần vẽ thêm trên Lightweight Charts: nhãn cố định của pane.
import type { IPrimitivePaneRenderer, IPrimitivePaneView, ISeriesPrimitive, Time } from "lightweight-charts";

/** Chữ cố định ở góc trên bên trái pane chứa series (vd. "Khối lượng"). */
export class PaneLabel implements ISeriesPrimitive<Time> {
  private readonly views: IPrimitivePaneView[];

  constructor(text: string, color: string, font: string) {
    const renderer: IPrimitivePaneRenderer = {
      draw: (target) => {
        target.useMediaCoordinateSpace(({ context }) => {
          context.font = font;
          context.fillStyle = color;
          context.fillText(text, 6, 16);
        });
      },
    };
    this.views = [{ zOrder: () => "top", renderer: () => renderer }];
  }

  paneViews() {
    return this.views;
  }
}
