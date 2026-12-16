import { Heart, Plus, Shirt } from "lucide-react";
import type { ReactNode } from "react";
import { useApp } from "./state";

export function Logo() {
  return (
    <span className="logo" dir="ltr">
      <svg viewBox="0 0 40 40" aria-hidden>
        {[0, 45, 90, 135].map((d) => (
          <rect
            key={d}
            x="15.6"
            width="8.8"
            height="40"
            rx="4.4"
            transform={`rotate(${d} 20 20)`}
          />
        ))}
      </svg>
      Forma
    </span>
  );
}
export function Sun() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 60 60"
      className="sun"
      fill="none"
      stroke="currentColor"
      strokeWidth="3.3"
      strokeLinecap="round"
    >
      <ellipse cx="30" cy="31" rx="15" ry="15.3" fill="#ffcf45" stroke="none" />
      <path
        d="M31 3l-1 7m17-1-5 6M56 24l-7 1m6 15-7-2m-6 15-3-6m-14 9 1-6M9 48l5-5M3 31l7 1M9 14l6 5"
        stroke="#f4ab1d"
      />
      <path
        d="M24 30v1m11-1v1m-9 5q4 4 8-1"
        strokeWidth="2.4"
        stroke="#342918"
      />
    </svg>
  );
}
export function ImageFilter() {
  // Smooth alpha falloff keeps the generated garment edges clean on colored paper.
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden>
      <defs>
        <filter id="cutout" colorInterpolationFilters="sRGB">
          <feComponentTransfer>
            <feFuncA type="linear" slope="2" intercept="-0.94" />
          </feComponentTransfer>
        </filter>
      </defs>
    </svg>
  );
}
export function Product({ id }: { id: number }) {
  const { items, tr } = useApp();
  const entry = items[id];
  if (entry.image)
    return (
      <img
        className="product uploaded"
        alt={tr(entry.name)}
        src={entry.image}
      />
    );
  if (id >= 12)
    return (
      <span className="product manual">
        <Shirt size="55%" />
      </span>
    );
  return (
    <span
      role="img"
      aria-label={tr(entry.name)}
      className={"product " + (id >= 6 ? "extras" : "basics")}
      style={{
        backgroundPosition:
          (id % 3) * 50 + "% " + (id % 6 >= 3 ? 100 : 0) + "%",
      }}
    />
  );
}
export function Editorial({ i }: { i: number }) {
  return <span className={"editorial photo" + i} aria-hidden />;
}
export function Circle({
  label,
  children,
  click,
  extra = "",
  active,
}: {
  label: string;
  children: ReactNode;
  click: () => void;
  extra?: string;
  active?: boolean;
}) {
  return (
    <button
      className={"circle " + extra}
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={click}
    >
      {children}
    </button>
  );
}
export function Love({
  active,
  click,
  what,
}: {
  active: boolean;
  click: () => void;
  what: string;
}) {
  const { t } = useApp();
  return (
    <Circle
      label={t("שמירה · ", "Save · ") + what}
      extra={"love" + (active ? " liked" : "")}
      click={click}
      active={active}
    >
      <Heart fill={active ? "currentColor" : "none"} />
    </Circle>
  );
}
function Doodles() {
  return (
    <svg
      viewBox="0 0 620 400"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="doodles"
    >
      <path
        d="M170 34q-1 23-20 25 19 1 20 21 2-20 18-22-17-3-18-24Zm-23 32q-1 10-10 11 10 1 10 10 2-9 10-10-9-2-10-11Z"
        strokeWidth="3.5"
      />
      <path d="M555 276l17-12m-12 24 26 3m-34 12 13 13" strokeWidth="5" />
      <path
        d="M605 122c-4 29-36 52-51 35-12-17 25-22 16 8-5 15-20 28-39 34m9-16-11 17 20 4"
        strokeWidth="3.7"
      />
    </svg>
  );
}
export function Flatlay({
  ids,
  interactive = false,
}: {
  ids: number[];
  interactive?: boolean;
}) {
  const { detail, tr, items, t } = useApp();
  return (
    <div className={"flatlay n" + ids.length} dir="ltr">
      {interactive && <Doodles />}
      {ids.map((id, i) => (
        <div key={id} className={"garment g" + i + " kind" + items[id].type}>
          <Product id={id} />
        </div>
      ))}
      {interactive &&
        ids.map((id, i) => (
          <button
            className={"pin p" + i + " kind" + items[id].type}
            key={id}
            title={tr(items[id].name)}
            aria-label={t("פרטים · ", "Details · ") + tr(items[id].name)}
            onClick={() => detail(id)}
          >
            <Plus size={16} />
          </button>
        ))}
    </div>
  );
}
export function Inspiration({ onlySaved = false }: { onlySaved?: boolean }) {
  const { t, boards, flipBoard, inspire } = useApp();
  const captions = [
    t("מחויט ונינוח", "Relaxed tailoring"),
    t("ספורט עם טוויסט", "Varsity mood"),
    t("אדום ושמנת", "Cherry & cream"),
    t("שחור ולבן", "Minimal monochrome"),
  ];
  return (
    <div className="inspirations">
      {captions.map((caption, i) =>
        onlySaved && !boards.includes(i + 1) ? null : (
          <article key={i}>
            <button className="photoCard" onClick={() => inspire(i + 1)}>
              <Editorial i={i} />
              <strong>{caption}</strong>
            </button>
            <Love
              active={boards.includes(i + 1)}
              what={caption}
              click={() => flipBoard(i + 1)}
            />
          </article>
        ),
      )}
    </div>
  );
}
