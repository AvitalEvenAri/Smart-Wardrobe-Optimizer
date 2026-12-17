import { useState } from "react";
import { ChevronLeft, ChevronRight, Check } from "lucide-react";
import { Picture, type Item } from "./closet";
import { Editorial } from "./visuals";
export type Prefs = {
  occasion: string;
  style: string;
  comfort: number;
  colors: string[];
  learn: boolean;
};
export const defaults: Prefs = {
  occasion: "casual",
  style: "balanced",
  comfort: 0,
  colors: [],
  learn: true,
};
export type Entry = {
  day: string;
  pieces: string[];
  occasion: string;
  event?: string;
};
export type Signals = [string, number][][];
type Options = Record<string, string[]>;
export const occasions: Options = {
  casual: ["יום חופשי", "Casual"],
  work: ["עבודה", "Work"],
  evening: ["ערב", "Evening"],
  sport: ["ספורט", "Sport"],
};
export const moods: Options = {
  balanced: ["מאוזן", "Balanced"],
  minimal: ["מינימליסטי", "Minimal"],
  fresh: ["פחות חזרות", "Fewer repeats"],
};
export const feels: Options = {
  "-1": ["קר לי בקלות", "I run cold"],
  0: ["רגיל", "Neutral"],
  1: ["חם לי בקלות", "I run warm"],
};
const shades: Options = {
  black: ["שחור", "#2c292b"],
  white: ["לבן", "#fff"],
  cream: ["שמנת", "#efddbe"],
  brown: ["חום", "#87523d"],
  navy: ["כחול כהה", "#263450"],
  grey: ["אפור", "#a5a3a7"],
  blue: ["כחול", "#72a5d4"],
  pink: ["ורוד", "#efb0bf"],
  red: ["אדום", "#b51d35"],
  green: ["ירוק", "#537961"],
  purple: ["סגול", "#a588c4"],
  yellow: ["צהוב", "#efcb6d"],
};
export const tr = (lang: number) => (he: string, en: string) =>
  lang ? en : he;
export function DNA({
  lang,
  prefs,
  signals,
  save,
}: {
  lang: number;
  prefs: Prefs | null;
  signals: Signals;
  save: (p: Prefs) => void;
}) {
  const t = tr(lang),
    [p, set] = useState(prefs ?? defaults);
  const label = (key: string) => (lang ? key : (shades[key]?.[0] ?? key));
  return (
    <div className="dna">
      <section>
        <h2>{t("מה מתאים לשגרה שלך?", "What fits your routine?")}</h2>
        <p>
          {t(
            "נשתמש בבחירות האלה כנקודת פתיחה לכל לוק.",
            "Your picks become the starting point for new looks.",
          )}
        </p>
        <div className="moodGrid">
          {Object.entries(moods).map(([k, v], i) => (
            <button
              key={k}
              aria-pressed={p.style === k}
              onClick={() => set({ ...p, style: k })}
            >
              <Editorial i={[0, 3, 2][i]} />
              <span>{v[lang]}</span>
            </button>
          ))}
        </div>
        <h3>
          {t("צבעים אהובים", "Favorite colors")} · {p.colors.length}/5
        </h3>
        <div className="tones">
          {Object.entries(shades).map(([key, [, color]]) => {
            const on = p.colors.includes(key);
            return (
              <button
                key={key}
                disabled={!on && p.colors.length >= 5}
                title={label(key)}
                aria-label={label(key)}
                aria-pressed={on}
                onClick={() =>
                  set({
                    ...p,
                    colors: on
                      ? p.colors.filter((x) => x !== key)
                      : [...p.colors, key],
                  })
                }
              >
                <span style={{ backgroundColor: color }}>
                  {on && <Check />}
                </span>
              </button>
            );
          })}
        </div>
        <div className="defaults">
          {(["occasion", "comfort"] as const).map((k) => (
            <label key={k}>
              {k === "occasion"
                ? t("בדרך כלל", "Usual occasion")
                : t("תחושת חום", "Comfort")}
              <select
                value={p[k]}
                onChange={(e) =>
                  set({
                    ...p,
                    [k]: k === "comfort" ? +e.target.value : e.target.value,
                  })
                }
              >
                {Object.entries(k === "occasion" ? occasions : feels).map(
                  ([value, name]) => (
                    <option key={value} value={value}>
                      {name[lang]}
                    </option>
                  ),
                )}
              </select>
            </label>
          ))}
        </div>
        <label className="learn">
          <input
            type="checkbox"
            checked={p.learn}
            onChange={(e) => set({ ...p, learn: e.target.checked })}
          />
          {t(
            "ללמוד מדירוגים ומהשראות שסימנתי",
            "Learn from ratings and selected inspirations",
          )}
        </label>
        <button className="primary" onClick={() => save(p)}>
          {t("שמירת הפרופיל", "Save preferences")}
        </button>
      </section>
      <section className="signature">
        <small>FORMA / STYLE DNA</small>
        <h2>
          {moods[p.style][lang]} · {occasions[p.occasion][lang]}
        </h2>
        <div className="ribbons">
          {p.colors.map((c) => (
            <span key={c} style={{ background: shades[c][1] }} />
          ))}
        </div>
        <p>{p.colors.map(label).join(" · ")}</p>
        <h3>{t("מהבחירות שלך", "From your choices")}</h3>
        {!p.learn
          ? t("למידה בין לוקים כבויה", "Learning across looks is off")
          : signals.flat().length
            ? signals.map(
                (s, i) =>
                  s.length > 0 && (
                    <p key={i}>
                      {i ? t("סגנונות", "Styles") : t("צבעים", "Colors")} ·{" "}
                      {s
                        .map(([k, v]) => label(k) + " (+" + v + ")")
                        .join(" · ")}
                    </p>
                  ),
              )
            : t(
                "כאן יופיעו צבעים וסגנונות בולטים אחרי דירוג הלוקים.",
                "Rate looks to discover your recurring colors and styles.",
              )}
        <p>
          {t(
            "כל לוק שאהבת מוסיף נקודה. דחייה עם סיבה מורידה נקודה רק במאפיין שבחרת.",
            "A like adds one point. Choosing colors or style as a reason subtracts one from that attribute.",
          )}
        </p>
      </section>
    </div>
  );
}

export function iso(d: Date) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function Calendar({
  lang,
  day,
  today,
  plans,
  history,
  items,
  pick,
  build,
  act,
  reopen,
}: {
  lang: number;
  day: string;
  today: string;
  plans: Entry[];
  history: Entry[];
  items: Item[];
  pick: (s: string) => void;
  build: () => void;
  act: (verb: string, e: Entry) => void;
  reopen: (e: Entry) => void;
}) {
  const t = tr(lang),
    locale = lang ? "en-US" : "he-IL";
  const [year, month] = day.split("-").map(Number);
  const at = (d: number, m = 0) => new Date(year, month - 1 + m, d, 12);
  const shown = new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "long",
  }).format(at(1));
  const entries = [
    ...plans.map((x) => ({ ...x, planned: true })),
    ...history.map((x) => ({ ...x, planned: false })),
  ];
  const chosen = entries.filter((e) => e.day === day);
  return (
    <div className="planner">
      <section>
        <div className="period">
          {[-1, 1].map((n) => (
            <button
              className="circle"
              key={n}
              aria-label={
                n > 0
                  ? t("חודש הבא", "Next month")
                  : t("חודש קודם", "Previous month")
              }
              onClick={() => pick(iso(at(1, n)))}
            >
              {n > 0 === !!lang ? <ChevronRight /> : <ChevronLeft />}
            </button>
          ))}
          <h2>{shown}</h2>
        </div>
        <div className="dates">
          {(lang
            ? ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]
            : ["א", "ב", "ג", "ד", "ה", "ו", "ש"]
          ).map((x) => (
            <small key={x}>{x}</small>
          ))}
          {Array.from({ length: at(1).getDay() }, (_, i) => (
            <span key={"e" + i} />
          ))}
          {Array.from({ length: at(0, 1).getDate() }, (_, i) => {
            const key = iso(at(i + 1)),
              events = entries.filter((e) => e.day === key);
            return (
              <button
                key={key}
                aria-label={
                  key + " " + events.length + " " + t("לוקים", "looks")
                }
                aria-current={key === today ? "date" : undefined}
                aria-pressed={key === day}
                onClick={() => pick(key)}
              >
                {i + 1}
                <span>
                  {events.some((e) => e.planned) && <i />}
                  {events.some((e) => !e.planned) && <i className="actual" />}
                </span>
              </button>
            );
          })}
        </div>
        <div className="key">
          <button className="plain" onClick={() => pick(today)}>
            {t("היום", "Today")}
          </button>
          <i />
          {t("מתוכנן", "Planned")} <i className="actual" />
          {t("נלבש", "Worn")}
        </div>
      </section>
      <section>
        <h2>
          {new Date(day + "T12:00:00").toLocaleDateString(locale, {
            weekday: "long",
            day: "numeric",
            month: "long",
          })}
        </h2>
        {!chosen.length && (
          <p>{t("אין לוקים ביום הזה.", "No outfits on this day.")}</p>
        )}
        {chosen.map((e, i) => {
          const parts = e.pieces.map((id) => items.find((x) => x.id === id));
          const ready = parts.every((x) => x?.status === "available");
          return (
            <article key={i}>
              <strong>
                {e.planned ? t("מתוכנן", "Planned") : t("נלבש", "Worn")} ·{" "}
                {e.event || occasions[e.occasion][lang]}
              </strong>
              <div className="minis">
                {parts.map((x, j) => (
                  <span key={j}>
                    {x ? <Picture item={x} /> : t("נמחק", "Removed")}
                  </span>
                ))}
              </div>
              <small>
                {parts
                  .map((x) => x?.name)
                  .filter(Boolean)
                  .join(" · ")}
              </small>
              {!ready && (
                <p>
                  {t(
                    "אחד הפריטים כבר לא זמין",
                    "One or more pieces are unavailable",
                  )}
                </p>
              )}
              <button
                className="plain"
                disabled={!ready}
                onClick={() => reopen(e)}
              >
                {t("פתיחה בסטודיו", "Open in studio")}
              </button>
              {e.planned && day <= today && (
                <button
                  className="plain"
                  disabled={!ready}
                  onClick={() => act("wear", e)}
                >
                  {t("לבשתי", "Mark worn")}
                </button>
              )}
              <button
                className="plain"
                onClick={() => act(e.planned ? "cancel" : "undo", e)}
              >
                {e.planned
                  ? t("ביטול תכנון", "Cancel plan")
                  : t("ביטול לבישה", "Undo wear")}
              </button>
            </article>
          );
        })}
        <button className="primary" onClick={build}>
          {day < today
            ? t("תיעוד לוק", "Record a look")
            : t("יצירת לוק לתאריך", "Style this date")}
        </button>
      </section>
    </div>
  );
}

export function Insights({
  items,
  history,
  today,
  lang,
  style,
}: {
  items: Item[];
  history: Entry[];
  today: string;
  lang: number;
  style: (id: string) => void;
}) {
  const t = tr(lang);
  const [period, set] = useState(7);
  const month = today.slice(0, period);
  const events = history.filter((e) => e.day.startsWith(month));
  const used = new Set(events.flatMap((e) => e.pieces));
  const worn = items.filter((i) => used.has(i.id)).length;
  const seen = new Map<string, string>();
  for (const entry of history)
    for (const id of entry.pieces)
      if (!seen.has(id) || seen.get(id)! < entry.day) seen.set(id, entry.day);
  const cutoff = new Date(today + "T12:00:00");
  cutoff.setDate(cutoff.getDate() - 30);
  const neglected = items
    .filter(
      (i) =>
        i.status === "available" &&
        (!seen.has(i.id) || seen.get(i.id)! <= iso(cutoff)),
    )
    .sort(
      (a, b) =>
        (seen.get(a.id) || "").localeCompare(seen.get(b.id) || "") ||
        a.legacy_usage_count - b.legacy_usage_count,
    );
  const stats = Object.entries(occasions).map(
    ([k, label]) =>
      [label[lang], events.filter((e) => e.occasion === k).length] as const,
  );
  return (
    <div className="insights">
      <section>
        {[7, 4].map((n) => (
          <button
            className="plain"
            key={n}
            aria-pressed={period === n}
            onClick={() => set(n)}
          >
            {n === 7 ? t("החודש", "This month") : t("השנה", "This year")}
          </button>
        ))}
        <h2>
          {events.length}{" "}
          {events.length === 1
            ? t("לוק שנלבש", "outfit worn")
            : t("לוקים שנלבשו", "outfits worn")}
        </h2>
        <p>
          {worn} / {items.length}{" "}
          {t("פריטים מהארון בשימוש", "current pieces worn")}
        </p>
        <progress value={worn} max={items.length || 1} />
        {stats.map(([name, n]) => (
          <div className="breakdown" key={name}>
            <span>{name}</span>
            <b>{n}</b>
          </div>
        ))}
        <small>
          {t("לפי לבישות מתוארכות בלבד", "Based on dated wears only")}
        </small>
      </section>
      <section>
        <h2>{t("מבט חדש על הארון", "Back in rotation")}</h2>
        <p>
          {t(
            "פריטים זמינים ללא לבישה מתועדת ב־30 הימים האחרונים.",
            "Available pieces with no recorded wear in the last 30 days.",
          )}
        </p>
        {!neglected.length && (
          <p>{t("אין פריטים מתאימים כרגע", "No matching pieces right now")}</p>
        )}
        <div className="revive">
          {neglected.map((i) => (
            <button key={i.id} onClick={() => style(i.id)}>
              <span>
                <Picture item={i} />
              </span>
              <strong>{i.name}</strong>
              <small>{seen.get(i.id) || t("ללא תאריך", "No dated wear")}</small>
              {t("יצירת לוק", "Style it")}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
