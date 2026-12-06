import * as stylex from "@stylexjs/stylex";
import { useEffect, useRef } from "react";
import { radius } from "../../ui/tokens.stylex.ts";

const SIZE = 72;

/** 写真を正方形に切り抜いて表示する */
export function Thumbnail({ bitmap, label }: { bitmap: ImageBitmap | undefined; label: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || !bitmap) return;

    const pixels = Math.round(SIZE * window.devicePixelRatio);
    canvas.width = pixels;
    canvas.height = pixels;
    const side = Math.min(bitmap.width, bitmap.height);
    context.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      pixels,
      pixels,
    );
  }, [bitmap]);

  return <canvas ref={canvasRef} role="img" aria-label={label} {...stylex.props(styles.canvas)} />;
}

const styles = stylex.create({
  canvas: {
    display: "block",
    width: SIZE,
    height: SIZE,
    borderRadius: radius.sm,
    backgroundColor: "#000",
  },
});
