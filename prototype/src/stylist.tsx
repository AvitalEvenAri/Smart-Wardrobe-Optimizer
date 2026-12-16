import { useEffect, useState } from "react";
import { Lock, LockOpen, Shuffle, Heart, Check } from "lucide-react";
import { api, groups, Picture, type Item } from "./closet";
type Look = { pieces: string[]; id: string; reasons?: string[] };
type Result = {
  recommendations: Look[];
  looks: (Look & { saved: boolean; rating: number; reason: string })[];
  history: { day: string; pieces: string[]; occasion: string }[];
};
type Options = Record<string, string[]>;
const occasions: Options = {
  casual: ["יום חופשי", "Casual"],
  work: ["עבודה", "Work"],
  evening: ["ערב", "Evening"],
  sport: ["ספורט", "Sport"],
};
const weather: Options = {
  1: ["קר מאוד", "Very cold"],
  2: ["קריר", "Cool"],
  3: ["נעים", "Mild"],
  4: ["חמים", "Warm"],
  5: ["חם מאוד", "Hot"],
};
const reasons: Options = {
  style: ["סגנון משותף", "Matching style tags"],
  colors: ["צבעים שמשתלבים", "Coordinated palette"],
  favorite: ["כולל פריט מועדף", "Includes a favorite"],
  weather: ["מתאים לטמפרטורה", "Temperature match"],
  weatherGap: ["כדאי לבדוק התאמה לטמפרטורה", "Check warmth before wearing"],
  occasion: ["מתאים לאירוע", "Dress code match"],
  partial: ["חסרים נתוני חום או רשמיות", "Some warmth or dress data missing"],
  liked: ["אהבת את הלוק בעבר", "Liked before"],
};
const feedback: Options = {
  "": ["ללא פירוט", "No reason"],
  color: ["הצבעים", "Colors"],
  comfort: ["נוחות", "Comfort"],
  formal: ["רשמיות", "Dress code"],
  repeat: ["חוזר על עצמו", "Repetitive"],
  style: ["הסגנון", "Style"],
};
const moods: Options = {
  balanced: ["מאוזן", "Balanced"],
  minimal: ["מינימליסטי", "Minimal"],
  fresh: ["פחות חזרות", "Fewer repeats"],
};
const feels: Options = {
  "-1": ["קר לי בקלות", "I run cold"],
  0: ["רגיל", "Neutral"],
  1: ["חם לי בקלות", "I run warm"],
};
export function Stylist({
  items,
  lang,
  initial,
  run,
  busy,
  back,
}: {
  items: Item[];
  lang: number;
  initial: string;
  run: (task: () => Promise<void>) => Promise<void>;
  busy: boolean;
  back: () => void;
}) {
  const t = (he: string, en: string) => (lang ? en : he);
  const [ctx, set] = useState({
    occasion: "casual",
    weather: 3,
    comfort: 0,
    style: "balanced",
    locked: initial ? [initial] : [],
  });
  const [data, update] = useState<Result>(),
    [look, choose] = useState<Look>(),
    [city, place] = useState(""),
    [forecast, source] = useState<string | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const [day, date] = useState(today);
  const find = (id: string) => items.find((i) => i.id === id);
  const available = (id: string) => find(id)?.status === "available";
  const vote = data?.looks.find((v) => v.id === look?.id);
  const counts = new Map(items.map((i) => [i.id, i.legacy_usage_count]));
  for (const event of data?.history || [])
    for (const id of event.pieces)
      if (counts.has(id)) counts.set(id, counts.get(id)! + 1);
  const usages = [...counts].sort((a, b) => b[1] - a[1]);
  async function load(next: typeof ctx, keep?: Look) {
    const response = await api<Result>("style/recommend", "POST", next);
    set(next);
    update(response);
    choose(
      keep
        ? (response.recommendations.find((x) => x.id === keep.id) ?? keep)
        : response.recommendations[0],
    );
  }
  useEffect(() => {
    void run(() => load(ctx));
  }, []);
  function change(patch: Partial<typeof ctx>, keep?: Look) {
    void run(() => load({ ...ctx, ...patch }, keep));
  }
  function action(action: string, pieces: string[], extra: object = {}) {
    void run(async () => {
      await api("style/actions", "POST", {
        action,
        pieces,
        occasion: ctx.occasion,
        day,
        ...extra,
      });
      await load(ctx, look);
    });
  }
  const choices = (options: Options) =>
    Object.entries(options).map(([key, label]) => (
      <option value={key} key={key}>
        {label[lang]}
      </option>
    ));
  const names = (ids: string[]) =>
    ids
      .map((id) => find(id)?.name || t("פריט שנמחק", "Removed item"))
      .join(" · ");
  const index = data?.recommendations.findIndex((x) => x.id === look?.id) ?? -1;
  const worn = data?.history.some(
    (h) =>
      h.day === day &&
      h.pieces.length === look?.pieces.length &&
      h.pieces.every((id) => look.pieces.includes(id)),
  );
  return (
    <fieldset className="studio" disabled={busy} aria-busy={busy}>
      <button className="plain" onClick={back}>
        {t("חזרה לארון", "Back to closet")}
      </button>
      <h1>{t("סטיילינג אישי", "Style studio")}</h1>
      <div className="composer">
        <aside>
          <label>
            {t("מה בתוכנית?", "Occasion")}
            <select
              value={ctx.occasion}
              onChange={(e) => change({ occasion: e.target.value })}
            >
              {choices(occasions)}
            </select>
          </label>
          <label>
            {t("סגנון", "Style")}
            <select
              value={ctx.style}
              onChange={(e) => change({ style: e.target.value })}
            >
              {choices(moods)}
            </select>
          </label>
          <label>
            {t("מזג האוויר", "Weather")}
            <select
              value={ctx.weather}
              onChange={(e) => {
                source(null);
                change({ weather: +e.target.value });
              }}
            >
              {choices(weather)}
            </select>
          </label>
          <label>
            {t("תחושת חום", "Comfort")}
            <select
              value={ctx.comfort}
              onChange={(e) => change({ comfort: +e.target.value })}
            >
              {choices(feels)}
            </select>
          </label>
          <small role="status">
            {forecast === null
              ? t("בחירה ידנית", "Manual selection")
              : forecast
                ? t("תחזית קרובה · ", "Near-term forecast · ") + forecast
                : t(
                    "אין תחזית · בחירה ידנית",
                    "Forecast unavailable · Manual selection",
                  )}
          </small>
          <details>
            <summary>{t("תחזית לפי עיר", "Forecast by city")}</summary>
            <input
              aria-label={t("עיר", "City")}
              value={city}
              maxLength={100}
              placeholder={t("שם העיר", "City name")}
              onChange={(e) => place(e.target.value)}
            />
            <button
              className="plain"
              disabled={!city.trim()}
              onClick={() =>
                run(async () => {
                  const { score } = await api<{ score: number | null }>(
                    "style/weather",
                    "POST",
                    { city: city.trim() },
                  );
                  if (score) await load({ ...ctx, weather: score });
                  source(score ? city : "");
                })
              }
            >
              {t("בדיקה דרך OpenWeather", "Check via OpenWeather")}
            </button>
          </details>
          {ctx.locked.length > 0 && (
            <button className="plain" onClick={() => change({ locked: [] })}>
              {t("שחרור נעילות", "Unlock all")}
            </button>
          )}
        </aside>
        <section aria-live="polite">
          {!data ? (
            <button className="secondary" onClick={() => change({})}>
              {busy
                ? t("מחפשת שילובים…", "Finding looks…")
                : t("ניסיון חוזר", "Retry")}
            </button>
          ) : !look || !look.pieces.every(available) ? (
            <p>
              {t(
                "כדי ליצור לוק צריך שמלה או חלק עליון ותחתון זמינים. אפשר גם לשחרר נעילות.",
                "Add an available dress or a top and bottom, or release pins.",
              )}
            </p>
          ) : (
            <>
              <div className="ensemble">
                {look.pieces.map((id) => {
                  const i = find(id)!;
                  const pinned = ctx.locked.includes(id);
                  const others = items.filter(
                    (x) =>
                      x.status === "available" && x.category === i.category,
                  );
                  return (
                    <article key={id}>
                      <div className="fabric">
                        <Picture item={i} />
                        <button
                          className="circle"
                          aria-label={t("נעילה ", "Lock ") + i.name}
                          aria-pressed={pinned}
                          onClick={() =>
                            change(
                              {
                                locked: pinned
                                  ? ctx.locked.filter((x) => x !== id)
                                  : [...ctx.locked, id],
                              },
                              look,
                            )
                          }
                        >
                          {pinned ? <Lock /> : <LockOpen />}
                        </button>
                      </div>
                      <small>
                        {groups[i.category][lang]} · {i.color}
                      </small>
                      <select
                        value={id}
                        disabled={pinned || others.length < 2}
                        aria-label={t("החלפה ", "Swap ") + i.name}
                        onChange={(e) => {
                          const locked = look.pieces.map((x) =>
                            x === id ? e.target.value : x,
                          );
                          void run(async () => {
                            const result = await api<Result>(
                              "style/recommend",
                              "POST",
                              { ...ctx, locked },
                            );
                            choose(result.recommendations[0]);
                          });
                        }}
                      >
                        {others.map((x) => (
                          <option value={x.id} key={x.id}>
                            {x.name}
                          </option>
                        ))}
                      </select>
                    </article>
                  );
                })}
              </div>
              <p>{look.reasons?.map((r) => reasons[r][lang]).join(" · ")}</p>
              <div className="controls">
                <button
                  className="primary"
                  disabled={
                    data.recommendations.length === 0 ||
                    (data.recommendations.length === 1 && index === 0)
                  }
                  onClick={() =>
                    choose(
                      data.recommendations[
                        (index + 1) % data.recommendations.length
                      ],
                    )
                  }
                >
                  <Shuffle />
                  {t("שילוב אחר", "Remix")}
                </button>
                <button
                  className="secondary"
                  aria-pressed={!!vote?.saved}
                  onClick={() =>
                    action(vote?.saved ? "unsave" : "save", look.pieces)
                  }
                >
                  <Heart />
                  {vote?.saved
                    ? t("שמור", "Saved")
                    : t("שמירת לוק", "Save look")}
                </button>
              </div>
              <div className="controls">
                {[1, -1].map((r) => (
                  <button
                    key={r}
                    className="plain"
                    aria-pressed={vote?.rating === r}
                    onClick={() =>
                      action("rate", look.pieces, {
                        rating: vote?.rating === r ? 0 : r,
                      })
                    }
                  >
                    {r === 1 ? t("אהבתי", "Like") : t("פחות מתאים", "Dislike")}
                  </button>
                ))}
                {vote?.rating === -1 && (
                  <select
                    aria-label={t("למה?", "Why?")}
                    value={vote.reason}
                    onChange={(e) =>
                      action("rate", look.pieces, {
                        rating: -1,
                        reason: e.target.value,
                      })
                    }
                  >
                    {choices(feedback)}
                  </select>
                )}
              </div>
              <div className="controls">
                <input
                  aria-label={t("תאריך לבישה", "Wear date")}
                  type="date"
                  max={today}
                  value={day}
                  onChange={(e) => date(e.target.value)}
                />
                <button
                  className="plain"
                  disabled={!day || day > today}
                  onClick={() => action(worn ? "undo" : "wear", look.pieces)}
                >
                  <Check />
                  {worn ? t("ביטול לבישה", "Undo wear") : t("לבשתי", "Wore it")}
                </button>
              </div>
            </>
          )}
        </section>
      </div>
      {data && (
        <div className="journal">
          <section>
            <h2>{t("לוקים שמורים", "Saved looks")}</h2>
            {!data.looks.some((v) => v.saved) && (
              <small>
                {t("כאן יופיעו לוקים ששמרת", "Save a look to see it here")}
              </small>
            )}
            {data.looks
              .filter((v) => v.saved)
              .map((v) => (
                <div key={v.id}>
                  <button
                    disabled={!v.pieces.every(available)}
                    onClick={() => {
                      change({ locked: [] }, v);
                      window.scrollTo(0, 0);
                    }}
                  >
                    {names(v.pieces)}{" "}
                    {!v.pieces.every(available) &&
                      t("· לא זמין", "· unavailable")}
                  </button>
                  <button
                    className="plain"
                    onClick={() => action("unsave", v.pieces)}
                  >
                    {t("הסרה", "Remove")}
                  </button>
                </div>
              ))}
          </section>
          <section>
            <h2>
              {t("יומן לבישה", "Wear journal")} · {data.history.length}
            </h2>
            {data.history.map((h) => (
              <div key={h.day + h.pieces.join()}>
                <span>
                  {h.day} · {occasions[h.occasion][lang]}
                  <br />
                  {names(h.pieces)}
                </span>
                <button
                  className="plain"
                  onClick={() => action("undo", h.pieces, { day: h.day })}
                >
                  {t("ביטול", "Undo")}
                </button>
              </div>
            ))}
          </section>
          <section>
            <h2>{t("לבישות לפי פריט", "Wears by item")}</h2>
            <small>
              {t(
                "כולל נתונים מיובאים · ללא שימוש",
                "Includes imports · Unused",
              )}{" "}
              {usages.filter((x) => !x[1]).length}
            </small>
            {usages.map(([id, n]) => (
              <div key={id}>
                {find(id)?.name}
                <strong>{n}</strong>
              </div>
            ))}
          </section>
        </div>
      )}
    </fieldset>
  );
}
