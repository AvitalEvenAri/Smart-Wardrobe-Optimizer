import { useState } from "react";
import { api, groups, type Fields, type Item } from "./closet";
export type Region = {
  category?: Fields["category"];
  kind?: string;
  score?: number;
  colors: string[];
  striped: boolean;
  outline?: string | null;
  photo: string;
};
type Result = { duplicate: string | null; regions: Region[] };
export const translations: Record<string, string> = {
  "T-shirt": "טי שירט",
  Trousers: "מכנסיים",
  Pullover: "סוודר",
  Dress: "שמלה",
  Coat: "מעיל",
  Sandal: "סנדל",
  Shirt: "חולצה",
  Sneaker: "נעל ספורט",
  Bag: "תיק",
  "Ankle boot": "מגפון",
  black: "שחור",
  white: "לבן",
  grey: "אפור",
  cream: "שמנת",
  brown: "חום",
  red: "אדום",
  orange: "כתום",
  yellow: "צהוב",
  green: "ירוק",
  blue: "כחול",
  navy: "כחול כהה",
  purple: "סגול",
  pink: "ורוד",
  teal: "טורקיז",
};
export type PendingPhoto = File & { suggestion?: Partial<Fields> };
export function Recognition({
  batch,
  file,
  run,
  lang,
  items,
  apply,
}: {
  batch?: (files: PendingPhoto[]) => void;
  file: File;
  lang: number;
  items: Item[];
  run: (task: () => Promise<void>) => Promise<void>;
  apply: (patch: Partial<Fields>, photo?: File) => void;
}) {
  const [analysis, set] = useState<{ file: File; result: Result }>();
  const result = analysis?.file === file ? analysis.result : null;
  const t = (he: string, en: string) => (lang ? en : he);
  const local = (key: string) => (lang ? key : translations[key] || key);
  const details = (r: Region) => ({
    ...(r.category
      ? { category: r.category, subcategory: local(r.kind!) }
      : {}),
    ...(r.striped ? { pattern: t("פסים", "Stripes") } : {}),
    ...(r.colors.length > 1 ? { secondary_color: local(r.colors[1]) } : {}),
    ...(r.colors.length ? { color: local(r.colors[0]) } : {}),
  });
  const crop = (r: Region) =>
    Object.assign(
      new File(
        [Uint8Array.from(atob(r.photo), (c) => c.charCodeAt(0))],
        "piece.webp",
        { type: "image/webp" },
      ),
      { suggestion: details(r) },
    );
  return (
    <div className="scan">
      <button
        className="secondary"
        type="button"
        onClick={() =>
          run(async () => {
            const body = new FormData();
            body.append("photo", file);
            set({ file, result: await api<Result>("recognize", "POST", body) });
          })
        }
      >
        {t("זיהוי והסרת רקע", "Identify & cut out")}
      </button>
      <small>
        {t(
          "ניתוח מקומי · מומלץ לצלם פריטים בנפרד על רקע אחיד ומנוגד",
          "Local analysis · Space pieces apart on a contrasting plain surface",
        )}
      </small>
      {result && (
        <div aria-live="polite">
          {result.duplicate && (
            <strong>
              {t("תמונה זהה בארון · ", "Same photo in closet · ")}
              {items.find((i) => i.id === result.duplicate)?.name}
            </strong>
          )}
          {result.regions.length === 0
            ? t(
                "לא נמצא מתאר ברור. אפשר למלא ידנית או לצלם שוב.",
                "No clear outline. Enter details manually or retake.",
              )
            : t(
                "יש לבדוק את ההצעה לפני השמירה.",
                "Review suggestions before saving.",
              )}
          {batch && result.regions.length > 1 && (
            <button
              type="button"
              className="secondary"
              onClick={() => batch(result.regions.map(crop))}
            >
              {t("הוספת כל הגזירות לבדיקה", "Review all cutouts")}
            </button>
          )}
          {result.regions.map((r, i) => {
            const patch = details(r);
            return (
              <div className="region" key={i}>
                <img
                  alt={t("גזירת פריט", "Cutout")}
                  src={"data:image/webp;base64," + r.photo}
                />
                <div>
                  {r.category ? (
                    <>
                      {groups[r.category][lang]} · {patch.subcategory}
                      <small>
                        {t("ציון מודל", "Model score")} {r.score} / 1
                      </small>
                    </>
                  ) : (
                    t("הסיווג לא ודאי", "Uncertain category")
                  )}
                  <small>
                    {[...r.colors.map(local), patch.pattern]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </div>
                <button
                  type="button"
                  className="plain"
                  onClick={() => {
                    apply(patch);
                    set(undefined);
                  }}
                >
                  {t("רק פרטים", "Details only")}
                </button>
                <button
                  type="button"
                  className="plain"
                  onClick={() => apply(patch, crop(r))}
                >
                  {t("עם גזירה", "Use cutout")}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
