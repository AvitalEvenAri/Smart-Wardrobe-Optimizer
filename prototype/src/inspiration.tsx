import { useEffect, useState } from "react";
import {
  Images,
  Plus,
  Bookmark,
  Trash2,
  Sparkles,
  ArrowUpRight,
  Pipette,
  X,
} from "lucide-react";
import { api, groups, Picture, type Item } from "./closet";
import { translations, type Region } from "./recognition";
import { Editorial } from "./visuals";
import "./inspiration.css";

type Piece = {
  category: keyof typeof groups | "";
  color: string;
  secondary_color: string;
  subcategory: string;
  pattern: string;
  outline: string | null;
};
type Draft = Piece & { crop?: string; score?: number };
type Saved = {
  influence: boolean;
  title: string;
  pieces: Piece[];
  style_tag: string;
  id: string;
};
type Hit = {
  id: string;
  score: number | null;
  matched: string[];
  unknown: string[];
  different: string[];
};
type Row = { options: Hit[]; unavailable: number };
const blank: Piece = {
  category: "",
  color: "",
  secondary_color: "",
  subcategory: "",
  pattern: "",
  outline: null,
};
const palette: Record<string, string> = {
  black: "181818",
  white: "f9f9f8",
  grey: "888888",
  cream: "eee1c4",
  brown: "815337",
  red: "cf3037",
  orange: "ee8936",
  yellow: "edd24a",
  green: "409056",
  blue: "336dc1",
  navy: "212e50",
  purple: "8952a0",
  pink: "e697b2",
  teal: "269797",
};
const fields: Record<string, string[]> = {
  color: ["צבע", "Color"],
  secondary_color: ["צבע נוסף", "Second color"],
  subcategory: ["סוג פריט", "Subtype"],
  pattern: ["דוגמה", "Pattern"],
  outline: ["גזרה", "Outline"],
  style_tag: ["סגנון", "Style"],
};
const describe = ({
  category,
  color,
  secondary_color,
  subcategory,
  pattern,
  outline,
}: Piece) => ({
  category,
  color,
  secondary_color,
  subcategory,
  pattern,
  outline,
});
function sample(img: HTMLImageElement, x: number, y: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d")!;
  const rect = img.getBoundingClientRect();
  ctx.drawImage(
    img,
    ((x - rect.left) * img.naturalWidth) / rect.width,
    ((y - rect.top) * img.naturalHeight) / rect.height,
    3,
    3,
    0,
    0,
    1,
    1,
  );
  const pixel = ctx.getImageData(0, 0, 1, 1).data;
  if (pixel[3] < 100) return "";
  const distance = (hex: string) =>
    [0, 1, 2].reduce(
      (sum, i) =>
        sum + (pixel[i] - parseInt(hex.slice(2 * i, 2 * i + 2), 16)) ** 2,
      0,
    );
  return Object.keys(palette).sort(
    (a, b) => distance(palette[a]) - distance(palette[b]),
  )[0];
}
type Props = {
  lang: number;
  items: Item[];
  run: (task: () => Promise<void>) => Promise<void>;
  learn: boolean;
  refresh: () => Promise<void>;
  build: (ids: string[]) => void;
};
export function Inspiration({
  lang,
  items,
  run,
  build,
  learn,
  refresh,
}: Props) {
  const t = (he: string, en: string) => (lang ? en : he);
  const local = (key: string) => (lang ? key : translations[key] || key);
  const [file, select] = useState<File>();
  const [src, url] = useState("");
  const [pieces, set] = useState<Draft[]>([]);
  const [style, tag] = useState("");
  const [title, name] = useState("");
  const [bookmarks, collect] = useState<Saved[]>([]);
  const [rows, results] = useState<Row[]>();
  const [indexes, pick] = useState<number[]>([]);
  const [sampling, aim] = useState<number>();
  const [empty, miss] = useState(false);
  const [influence, allow] = useState(false);
  const [saved, done] = useState(false);
  useEffect(() => {
    if (!file) {
      url("");
      return;
    }
    const link = URL.createObjectURL(file);
    url(link);
    return () => URL.revokeObjectURL(link);
  }, [file]);
  useEffect(() => {
    void run(async () => collect(await api<Saved[]>("inspiration")));
  }, []);
  function change(list: Draft[]) {
    set(list);
    results(undefined);
    aim(undefined);
    done(false);
  }
  function patch(n: number, update: Partial<Draft>) {
    change(pieces.map((p, i) => (i === n ? { ...p, ...update } : p)));
  }
  function start(value?: File, bookmark?: Saved) {
    select(value);
    allow(false);
    change(bookmark?.pieces ?? []);
    name(bookmark?.title ?? "");
    tag(bookmark?.style_tag ?? "");
    miss(false);
  }
  function analyze() {
    if (!file) return;
    void run(async () => {
      const data = new FormData();
      data.append("photo", file);
      const { regions } = await api<{ regions: Region[] }>(
        "recognize",
        "POST",
        data,
      );
      miss(!regions.length);
      change(
        regions.length
          ? regions.map((r) => ({
              ...blank,
              category: r.category ?? "",
              subcategory: local(r.kind ?? ""),
              color: local(r.colors[0] ?? ""),
              secondary_color: local(r.colors[1] ?? ""),
              pattern: r.striped ? t("פסים", "Stripes") : "",
              outline: r.outline ?? null,
              crop: r.photo,
              score: r.score,
            }))
          : [blank],
      );
    });
  }
  const cats = new Set(pieces.map((p) => p.category));
  const conflict =
    cats.size !== pieces.length ||
    (cats.has("Dress") && (cats.has("Top") || cats.has("Bottom")));
  const reference = { pieces: pieces.map(describe), style_tag: style };
  const selected =
    rows?.flatMap((r, i) =>
      r.options[indexes[i]] ? [r.options[indexes[i]].id] : [],
    ) ?? [];
  const list = (keys: string[]) => keys.map((k) => fields[k][lang]).join(" · ");
  const available = items.filter((i) => i.status === "available");
  const bases =
    available.some((i) => i.category === "Dress") ||
    (["Top", "Bottom"] as const).every((c) =>
      available.some((i) => i.category === c),
    );
  const compatible =
    bases &&
    (!selected.some((id) =>
      available.some(
        (i) => i.id === id && ["Top", "Bottom"].includes(i.category),
      ),
    ) ||
      ["Top", "Bottom"].every((c) => available.some((i) => i.category === c)));
  return (
    <div className="muse">
      <section>
        {src ? (
          <div className="reference">
            <img
              src={src}
              alt={t("תמונת השראה", "Reference photo")}
              className={sampling === undefined ? "" : "sampling"}
              onClick={(e) => {
                if (sampling !== undefined) {
                  const color = sample(e.currentTarget, e.clientX, e.clientY);
                  if (color) patch(sampling, { color: local(color) });
                }
              }}
            />
          </div>
        ) : (
          <div className="moodboard" aria-hidden>
            <Editorial i={0} />
            <Editorial i={1} />
            <Editorial i={2} />
          </div>
        )}
        {sampling !== undefined && (
          <p role="status">
            {t(
              "לחצי על הצבע הרצוי בתמונה למעלה",
              "Tap the desired color in the photo above",
            )}
          </p>
        )}
        <h2>{t("מהתמונה לארון שלך", "From photo to closet")}</h2>
        <label className="choosePhoto">
          <Images size={20} />
          {file
            ? t("החלפת תמונה", "Change photo")
            : t("בחירת תמונה", "Choose photo")}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              if (e.target.files?.[0]) start(e.target.files[0]);
              e.target.value = "";
            }}
          />
        </label>
        {file && (
          <>
            <button className="primary" onClick={analyze}>
              <Sparkles size={17} />
              {t("זיהוי פריטים", "Detect pieces")}
            </button>
            <button className="plain" onClick={() => start()}>
              {t("הסרה והתחלה מחדש", "Clear and restart")}
            </button>
          </>
        )}
        <small>
          {t(
            "רק בלחיצה על זיהוי התמונה נשלחת לשרת האפליקציה לעיבוד זמני. אין שמירה של התמונה או העברה לשירות AI חיצוני.",
            "Only detection sends the image to the app server for temporary processing. No photo storage or external AI provider.",
          )}
        </small>
        <h3>
          {t("האוסף שלי", "My collection")} · {bookmarks.length}
        </h3>
        {!bookmarks.length && (
          <small>
            {t(
              "שמרי מאפיינים כדי לנסות את הלוק שוב כשהארון משתנה.",
              "Save details to revisit a look as your closet changes.",
            )}
          </small>
        )}
        {bookmarks.map((b) => (
          <div className="bookmark" key={b.id}>
            <button onClick={() => start(undefined, b)}>
              {b.title}{" "}
              {b.influence && learn && <Sparkles aria-hidden size={14} />}
              <small>
                {b.pieces
                  .map(
                    (p) =>
                      local(p.color) ||
                      groups[p.category as keyof typeof groups][lang],
                  )
                  .join(" · ")}
              </small>
            </button>
            <button
              aria-label={t("מחיקת השראה ", "Delete inspiration ") + b.title}
              onClick={() => {
                if (confirm(t("למחוק מהאוסף?", "Remove from collection?")))
                  void run(async () => {
                    await api("inspiration/" + b.id, "DELETE");
                    collect(bookmarks.filter((v) => v.id !== b.id));
                    if (b.influence) await refresh();
                    done(false);
                  });
              }}
            >
              <Trash2 size={17} />
            </button>
          </div>
        ))}
      </section>
      <section>
        {rows ? (
          <>
            <h2>{t("הגרסה שלך", "Your interpretation")}</h2>
            <p>
              {t(
                "הציון משקלל מאפיינים שנבחרו. פרטים חסרים לא מקבלים נקודות. זהו מדד דמיון בלבד.",
                "Similarity uses the selected attributes. Missing details earn no points. This is a comparison score.",
              )}
            </p>
            {rows.map((r, i) => {
              const p = pieces[i],
                hit = r.options[indexes[i]];
              const item = items.find((v) => v.id === hit?.id);
              const category = groups[p.category as keyof typeof groups][lang];
              const query = [
                category,
                local(p.subcategory),
                local(p.color),
                local(p.secondary_color),
                p.pattern === "Stripes" ? t("פסים", "Stripes") : p.pattern,
                style,
              ]
                .filter(Boolean)
                .join(" ");
              return (
                <article key={i} className="comparison">
                  <strong>{query}</strong>
                  {item && hit ? (
                    <>
                      <div className="pair">
                        {p.crop && (
                          <img
                            src={"data:image/webp;base64," + p.crop}
                            alt={t("מקור", "Reference")}
                          />
                        )}
                        <span>
                          <Picture item={item} />
                        </span>
                        <div>
                          <strong>{item.name}</strong>
                          <b>
                            {hit.score === null
                              ? t("קטגוריה בלבד", "Category only")
                              : hit.score + "% " + t("דמיון", "similarity")}
                          </b>
                          {!!hit.matched.length && (
                            <small>
                              {t("משותף · ", "Shared · ") + list(hit.matched)}
                            </small>
                          )}
                          {!!hit.different.length && (
                            <small>
                              {t("שונה · ", "Different · ") +
                                list(hit.different)}
                            </small>
                          )}
                          {!!hit.unknown.length && (
                            <small>
                              {t("חסר מידע · ", "Unknown · ") +
                                list(hit.unknown)}
                            </small>
                          )}
                        </div>
                      </div>
                      {r.options.length > 1 && (
                        <label>
                          {t("חלופה מהארון", "Alternative")}
                          <select
                            value={indexes[i]}
                            onChange={(e) =>
                              pick(
                                indexes.map((n, j) =>
                                  i === j ? +e.target.value : n,
                                ),
                              )
                            }
                          >
                            {r.options.map((m, n) => (
                              <option key={m.id} value={n}>
                                {items.find((a) => a.id === m.id)?.name}{" "}
                                {m.score !== null && "· " + m.score + "%"}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                    </>
                  ) : (
                    <p>
                      {r.unavailable
                        ? t(
                            "קיים בארון, כרגע לא זמין. בדקי כביסה לפני קנייה.",
                            "Already owned but unavailable. Check laundry before shopping.",
                          )
                        : t(
                            "אין פריט מהקטגוריה בארון.",
                            "No piece in this category yet.",
                          )}
                    </p>
                  )}
                  {!r.unavailable &&
                    (!hit || (hit.score !== null && hit.score < 50)) && (
                      <details>
                        <summary>
                          {t("אפשרויות להשלמה", "Find missing details")}
                        </summary>
                        <p>
                          {t(
                            "בלחיצה יישלח רק תיאור החיפוש ל־Google. אין מידע על מחיר או מלאי.",
                            "Opening sends only the search terms to Google. Prices and stock are unknown.",
                          )}
                        </p>
                        <a
                          target="_blank"
                          rel="noreferrer"
                          href={
                            "https://www.google.com/search?tbm=shop&q=" +
                            encodeURIComponent(query)
                          }
                        >
                          {query} <ArrowUpRight size={15} />
                        </a>
                      </details>
                    )}
                </article>
              );
            })}
            {selected.length > 0 &&
              (compatible ? (
                <button className="primary" onClick={() => build(selected)}>
                  {t("השלמת הלוק בסטודיו", "Complete in studio")}
                </button>
              ) : (
                <p>
                  {t(
                    "להשלמת הלוק נדרשים שמלה או חלק עליון ותחתון זמינים שמתאימים לבחירה.",
                    "A compatible dress or top and bottom are needed to finish this look.",
                  )}
                </p>
              ))}
            <button className="plain" onClick={() => results(undefined)}>
              {t("עריכת מאפיינים", "Edit details")}
            </button>
            <div className="saveMuse">
              <label>
                {t("שם ההשראה", "Inspiration name")}
                <input
                  maxLength={80}
                  value={title}
                  onChange={(e) => {
                    name(e.target.value);
                    done(false);
                  }}
                />
              </label>
              {learn && (
                <label className="learn">
                  <input
                    type="checkbox"
                    disabled={saved}
                    checked={influence}
                    onChange={(e) => allow(e.target.checked)}
                  />
                  {t(
                    "להשתמש בצבעים ובסגנון להמלצות הבאות",
                    "Learn from these colors and style",
                  )}
                </label>
              )}
              <button
                className="secondary"
                disabled={saved || !title.trim()}
                onClick={() =>
                  run(async () => {
                    const b = await api<Saved>("inspiration", "POST", {
                      ...reference,
                      title: title.trim(),
                      influence: learn && influence,
                    });
                    collect([b, ...bookmarks]);
                    done(true);
                    if (b.influence) await refresh();
                  })
                }
              >
                <Bookmark size={16} />
                {saved
                  ? t("נשמר באוסף", "Saved to collection")
                  : t("שמירה באוסף", "Save to collection")}
              </button>
              <small>
                {t(
                  "יישמרו התיאור ומתאר גזרה גס בלבד.",
                  "Only the description and coarse outline are saved.",
                )}
              </small>
            </div>
          </>
        ) : (
          <>
            <h2>{t("מה אהבת בלוק?", "What caught your eye?")}</h2>
            <p>
              {t(
                "הזיהוי מתאים לפריטים נפרדים על רקע אחיד. בתמונה של אדם לבוש אפשר להוסיף פריטים ידנית ולדגום צבע בלחיצה.",
                "Detection works best with separated pieces on a plain surface. For a worn look, add pieces manually and sample colors from the photo.",
              )}
            </p>
            {empty && (
              <p role="status">
                {t(
                  "לא זוהה מתאר ברור. אפשר להמשיך ידנית.",
                  "No clear outline. Continue manually.",
                )}
              </p>
            )}
            <label>
              {t("סגנון כללי (רשות)", "Overall style (optional)")}
              <input
                maxLength={80}
                placeholder={t("למשל מינימליסטי", "e.g. minimal")}
                value={style}
                onChange={(e) => {
                  tag(e.target.value);
                  done(false);
                }}
              />
            </label>
            {pieces.map((p, i) => (
              <article className="target" key={i}>
                <header>
                  {p.crop && (
                    <img
                      src={"data:image/webp;base64," + p.crop}
                      alt={t("גזירה", "Cutout")}
                    />
                  )}
                  <strong>
                    {t("פריט ", "Piece ") + (i + 1)}
                    <small>
                      {p.score
                        ? t("ציון סיווג ", "Classification score ") +
                          p.score +
                          "/1"
                        : p.crop
                          ? t("סיווג לא ודאי", "Uncertain category")
                          : ""}
                    </small>
                  </strong>
                  <button
                    aria-label={t("הסרת פריט ", "Remove piece ") + (i + 1)}
                    onClick={() => change(pieces.filter((_, j) => j !== i))}
                  >
                    <X size={18} />
                  </button>
                </header>
                <div className="two">
                  <label>
                    {t("קטגוריה", "Category")}
                    <select
                      value={p.category}
                      onChange={(e) =>
                        patch(i, {
                          category: e.target.value as Piece["category"],
                          score: undefined,
                          subcategory: "",
                        })
                      }
                    >
                      <option value="">{t("בחירה", "Select")}</option>
                      {Object.entries(groups).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v[lang]}
                        </option>
                      ))}
                    </select>
                  </label>
                  {(
                    [
                      "color",
                      "secondary_color",
                      "subcategory",
                      "pattern",
                    ] as const
                  ).map((k) => (
                    <label key={k}>
                      {fields[k][lang]}
                      <input
                        maxLength={80}
                        value={p[k]}
                        onChange={(e) => patch(i, { [k]: e.target.value })}
                      />
                    </label>
                  ))}
                  {src && (
                    <button
                      className="plain"
                      aria-pressed={sampling === i}
                      onClick={() => {
                        aim(sampling === i ? undefined : i);
                        document
                          .querySelector(".reference")
                          ?.scrollIntoView({ block: "center" });
                      }}
                    >
                      <Pipette size={16} />
                      {t("דגימת צבע", "Pick color")}
                    </button>
                  )}
                </div>
                {p.outline && (
                  <button
                    className="plain"
                    onClick={() => patch(i, { outline: null })}
                  >
                    {t("הסרת הגזרה מההשוואה", "Ignore outline")}
                  </button>
                )}
              </article>
            ))}
            {pieces.length < 8 && (
              <button
                className="secondary"
                onClick={() => change([...pieces, blank])}
              >
                <Plus size={16} />
                {t("הוספה ידנית", "Add manually")}
              </button>
            )}
            {conflict && (
              <p>
                {t(
                  "בחרי פריט אחד מכל קטגוריה ושמלה או חלקים נפרדים.",
                  "Choose one per category and either a dress or separates.",
                )}
              </p>
            )}
            {!!pieces.length && (
              <button
                className="primary"
                disabled={conflict || cats.has("")}
                onClick={() =>
                  run(async () => {
                    const matches = await api<Row[]>(
                      "inspiration/search",
                      "POST",
                      reference,
                    );
                    results(matches);
                    pick(matches.map(() => 0));
                    aim(undefined);
                    window.scrollTo(0, 0);
                  })
                }
              >
                {t("אישור וחיפוש בארון", "Confirm and match")}
              </button>
            )}
          </>
        )}
      </section>
    </div>
  );
}
