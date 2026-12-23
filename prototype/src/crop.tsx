import { useEffect, useRef, useState } from "react";
import "./crop.css";

const initial = { left: 0, top: 0, right: 1, bottom: 1 };
type Rect = typeof initial;
type Edge = keyof Rect;
type Corner = "top-left" | "top-right" | "bottom-left" | "bottom-right";
const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));
function adjust(box: Rect, key: Edge, value: number) {
  const min =
    key === "right" ? box.left + 0.1 : key === "bottom" ? box.top + 0.1 : 0;
  const max =
    key === "left" ? box.right - 0.1 : key === "top" ? box.bottom - 0.1 : 1;
  return { ...box, [key]: clamp(value, min, max) };
}
async function renderCrop(img: HTMLImageElement, box: Rect) {
  const w = img.naturalWidth,
    h = img.naturalHeight;
  const x = Math.round(box.left * w),
    y = Math.round(box.top * h);
  const sw = Math.round(box.right * w) - x,
    sh = Math.round(box.bottom * h) - y;
  if (Math.min(sw, sh) < 1) throw Error();
  const scale = Math.min(1, 1600 / Math.max(sw, sh));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error();
  ctx.drawImage(img, x, y, sw, sh, 0, 0, canvas.width, canvas.height);
  // Safari may return a PNG when WebP encoding is unavailable.
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", 0.94),
  );
  if (!blob || blob.size > 12 * 1024 * 1024) throw Error();
  return new File(
    [blob],
    blob.type === "image/png" ? "crop.png" : "crop.webp",
    { type: blob.type },
  );
}

export function CropEditor({
  file,
  lang,
  done,
  cancel,
}: {
  file: File;
  lang: number;
  done: (f: File) => void;
  cancel: () => void;
}) {
  const t = (he: string, en: string) => (lang ? en : he);
  const [url, setUrl] = useState("");
  const [ready, setReady] = useState(false);
  const [error, fail] = useState(false);
  const [saving, save] = useState(false);
  const [box, set] = useState(initial);
  const img = useRef<HTMLImageElement>(null);
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    from: Rect;
    part: Corner | "move";
  } | null>(null);
  useEffect(() => {
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  const edges: Record<Edge, string> = {
    left: t("שמאל", "Left"),
    right: t("ימין", "Right"),
    top: t("למעלה", "Top"),
    bottom: t("למטה", "Bottom"),
  };
  const frameStyle = {
    left: box.left * 100 + "%",
    top: box.top * 100 + "%",
    width: (box.right - box.left) * 100 + "%",
    height: (box.bottom - box.top) * 100 + "%",
  };
  return (
    <div className="cropEditor">
      <p>
        {t(
          "גררו את הפינות או הזיזו את המסגרת. החיתוך נעשה במכשיר.",
          "Drag the corners or move the frame. Cropping happens on this device.",
        )}
      </p>
      <div
        className="cropStage"
        dir="ltr"
        onPointerDown={(e) => {
          if (!ready || saving || !e.isPrimary) return;
          const part = (e.target as HTMLElement).dataset.part as
            Corner | "move" | undefined;
          if (!part) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = {
            id: e.pointerId,
            x: e.clientX,
            y: e.clientY,
            from: box,
            part,
          };
        }}
        onLostPointerCapture={() => (drag.current = null)}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          const r = e.currentTarget.getBoundingClientRect();
          const dx = (e.clientX - d.x) / r.width,
            dy = (e.clientY - d.y) / r.height,
            b = d.from;
          if (d.part === "move") {
            const x = clamp(dx, -b.left, 1 - b.right),
              y = clamp(dy, -b.top, 1 - b.bottom);
            set({
              left: b.left + x,
              top: b.top + y,
              right: b.right + x,
              bottom: b.bottom + y,
            });
          } else {
            const [v, h] = d.part.split("-") as [Edge, Edge];
            set(adjust(adjust(b, v, b[v] + dy), h, b[h] + dx));
          }
        }}
      >
        {url && (
          <img
            ref={img}
            draggable={false}
            src={url}
            alt={t("תמונה לחיתוך", "Photo to crop")}
            onLoad={() => setReady(true)}
            onError={() => fail(true)}
          />
        )}
        {ready && (
          <div className="cropShade" aria-hidden>
            <span style={frameStyle} />
          </div>
        )}
        {ready && (
          <div className="cropFrame" data-part="move" style={frameStyle}>
            {(
              [
                "top-left",
                "top-right",
                "bottom-left",
                "bottom-right",
              ] as Corner[]
            ).map((part) => (
              <span key={part} data-part={part} />
            ))}
          </div>
        )}
      </div>
      {error && (
        <p role="alert">
          {t(
            "החיתוך נכשל. נסו תמונה אחרת או בטלו כדי לחזור למקור.",
            "Could not crop. Try another image or cancel to keep the original.",
          )}
        </p>
      )}
      <fieldset disabled={!ready || saving}>
        <div className="cropRanges">
          {(Object.keys(edges) as Edge[]).map((key) => (
            <label key={key}>
              {edges[key]}
              <input
                type="range"
                dir="ltr"
                min={0}
                max={100}
                value={Math.round(box[key] * 100)}
                onChange={(e) =>
                  set(adjust(box, key, Number(e.target.value) / 100))
                }
              />
            </label>
          ))}
        </div>
        <button
          type="button"
          className="primary"
          onClick={async () => {
            save(true);
            try {
              done(await renderCrop(img.current!, box));
            } catch {
              fail(true);
              save(false);
            }
          }}
        >
          {t("אישור חיתוך", "Apply crop")}
        </button>
        <button type="button" className="plain" onClick={() => set(initial)}>
          {t("איפוס", "Reset")}
        </button>
      </fieldset>
      <button
        type="button"
        className="plain"
        disabled={saving}
        onClick={cancel}
      >
        {t("ביטול חיתוך", "Cancel crop")}
      </button>
    </div>
  );
}
