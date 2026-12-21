import { Rotation } from "./rotation";
import { Chat, Shopping } from "./advisor";
import { Inspiration } from "./inspiration";
import { Travel } from "./travel";
import { useEffect, useState, useRef } from "react";
import { Lock, LockOpen, Shuffle, Heart, Check } from "lucide-react";
import { api, groups, Picture, type Item } from "./closet";
import {
  Calendar,
  DNA,
  occasions,
  feels,
  moods,
  defaults,
  iso,
  type Entry,
  type Prefs,
  type Signals,
} from "./personal";
import "./personal.css";
type Look = { pieces: string[]; id: string; reasons?: string[] };
type Result = {
  recommendations: Look[];
  looks: (Look & { saved: boolean; rating: number; reason: string })[];
  history: Entry[];
  plans: Entry[];
  signals: Signals;
};
type Options = Record<string, string[]>;
const weather: Options = {
  1: ["קר מאוד", "Very cold"],
  2: ["קריר", "Cool"],
  3: ["נעים", "Mild"],
  4: ["חמים", "Warm"],
  5: ["חם מאוד", "Hot"],
};
const reasons: Options = {
  palette: ["צבע שבחרת", "Your palette"],
  learned: ["בהשראת הבחירות שלך", "Based on your feedback"],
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
export function Stylist({
  updateItem,
  items,
  lang,
  initial,
  run,
  busy,
  back,
}: {
  items: Item[];
  updateItem: (row: Item) => void;
  lang: number;
  initial: string;
  run: (task: () => Promise<void>) => Promise<void>;
  busy: boolean;
  back: () => void;
}) {
  const t = (he: string, en: string) => (lang ? en : he);
  const [view, show] = useState(
    initial.startsWith("#") ? initial.slice(1) : "looks",
  );
  const [prefs, remember] = useState<Prefs | null>(null);
  const [event, title] = useState("");
  const [hour, when] = useState(14);
  const [note, notify] = useState("");
  const offset = -new Date().getTimezoneOffset();
  const today = iso(new Date());
  const [day, date] = useState(today);
  const [ctx, set] = useState({
    target: today,
    offset,
    occasion: "casual",
    weather: 3,
    comfort: 0,
    style: "balanced",
    locked: initial && !initial.startsWith("#") ? [initial] : [],
  });
  const [data, update] = useState<Result>(),
    [look, choose] = useState<Look>(),
    [city, place] = useState(""),
    [forecast, source] = useState<string | null>(null);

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
    void run(async () => {
      const profile = await api<Prefs | null>("style/profile");
      remember(profile);
      const { occasion, comfort, style } = profile ?? defaults;
      await load({ ...ctx, occasion, comfort, style });
    });
  }, []);
  function change(patch: Partial<typeof ctx>, keep?: Look) {
    void run(() => load({ ...ctx, ...patch }, keep));
  }
  function action(action: string, pieces: string[], extra: object = {}) {
    void run(async () => {
      await api("style/actions", "POST", {
        action,
        offset,
        pieces,
        occasion: ctx.occasion,
        day,
        ...extra,
      });
      await load(ctx, look);
      if (action === "plan") {
        notify("");
        show("calendar");
        title("");
      }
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
  const labels: Record<string, string> = {
    looks: t("סטיילינג אישי", "Style studio"),
    chat: t("שיחה עם הסטייליסטית", "Stylist chat"),
    shop: t("לפני שקונים", "Before you buy"),
    inspiration: t("השראה", "Inspiration"),
    travel: t("תכנון נסיעה", "Travel planner"),
    calendar: t("יומן ותכנון", "Calendar"),
    dna: t("הסגנון שלי", "Style DNA"),
    insights: t("תובנות", "Insights"),
  };
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const [shift, move] = useState(0);
  function rate(rating: number) {
    if (!look || busy) return;
    void run(async () => {
      await api("style/actions", "POST", {
        pieces: look.pieces,
        action: "rate",
        rating,
      });
      const result = await api<Result>("style/recommend", "POST", ctx);
      update(result);
      choose(
        result.recommendations.find(
          (x) =>
            x.id !== look.id &&
            !result.looks.some((v) => v.id === x.id && v.rating),
        ) ??
          result.recommendations.find((x) => x.id !== look.id) ??
          look,
      );
      notify(
        rating > 0
          ? t("נשמר · אהבתי", "Rated · Like")
          : t("נשמר · פחות מתאים", "Rated · Dislike"),
      );
    });
  }
  function pick(key: string) {
    if (!key) return;
    date(key);
    title("");
    if (key !== ctx.target) {
      source(null);
      change({ target: key, weather: forecast ? 3 : ctx.weather }, look);
    }
  }
  function save(p: Prefs) {
    void run(async () => {
      const result = await api<Prefs>("style/profile", "PUT", p);
      remember(result);
      await load({
        ...ctx,
        style: p.style,
        comfort: p.comfort,
        occasion: p.occasion,
      });
      notify(t("הפרופיל נשמר", "Preferences saved"));
      show("looks");
      window.scrollTo(0, 0);
    });
  }
  function open(e: Entry) {
    const v = data?.looks.find(
      (l) =>
        l.pieces.length === e.pieces.length &&
        l.pieces.every((id) => e.pieces.includes(id)),
    );
    title(e.event ?? "");
    change({ occasion: e.occasion, locked: [] }, v);
    show("looks");
  }
  const forecastDay = async () => {
    const f = await api<{
      score: number;
      place: string;
      temperature: number;
      rain: number | null;
      time: string;
    } | null>("style/forecast", "POST", { city: city.trim(), day, hour });
    if (f) await load({ ...ctx, weather: f.score });
    else if (forecast) await load({ ...ctx, weather: 3 });
    source(
      f
        ? f.place +
            " · " +
            f.time.replace("T", " ") +
            " · " +
            f.temperature +
            "°C" +
            (f.rain === null
              ? ""
              : " · " + t("משקעים ", "Precipitation ") + f.rain + "%")
        : "",
    );
  };
  return (
    <fieldset className="studio" disabled={busy} aria-busy={busy}>
      <button className="plain" onClick={back}>
        {t("חזרה לארון", "Back to closet")}
      </button>
      <div className="personalNav">
        {Object.entries(labels).map(([k, label]) => (
          <button
            key={k}
            aria-pressed={view === k}
            onClick={() => {
              show(k);
              notify("");
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <h1>{labels[view]}</h1>
      {note && <p role="status">{note}</p>}
      {data && view === "chat" ? (
        <Chat
          {...{ items, lang, run, weather, reasons }}
          initial={ctx}
          open={(next, choice) => {
            void run(async () => {
              await load(next, choice);
              date(next.target);
              source(null);
              title("");
              show("looks");
              window.scrollTo(0, 0);
            });
          }}
        />
      ) : data && view === "shop" ? (
        <Shopping
          {...{ items, lang, run, weather }}
          useItem={(id) => {
            change({ locked: [id] });
            show("looks");
            window.scrollTo(0, 0);
          }}
        />
      ) : data && view === "inspiration" ? (
        <Inspiration
          {...{ lang, items, run }}
          learn={prefs?.learn ?? true}
          refresh={() => load(ctx, look)}
          build={(locked) => {
            change({ locked });
            show("looks");
            window.scrollTo(0, 0);
          }}
        />
      ) : data && view === "travel" ? (
        <Travel
          {...{ lang, items, today, run, weather }}
          plans={data.plans}
          add={async (entry) => {
            await api("style/actions", "POST", {
              ...entry,
              action: "plan",
              offset,
            });
            await load(ctx, look);
          }}
        />
      ) : data && view === "dna" ? (
        <DNA {...{ prefs, save, lang }} signals={data.signals} />
      ) : data && view === "calendar" ? (
        <Calendar
          {...{ day, today, items, lang, pick }}
          history={data.history}
          plans={data.plans}
          build={() => {
            show("looks");
            change({ target: day });
          }}
          reopen={open}
          act={(verb, e) =>
            action(verb, e.pieces, { day: e.day, occasion: e.occasion })
          }
        />
      ) : data && view === "insights" ? (
        <Rotation
          {...{ items, today, lang, run, updateItem, counts, offset }}
          history={data.history}
          build={(locked, occasion) => {
            void run(async () => {
              await load({
                ...ctx,
                locked,
                target: today,
                occasion: occasion === "all" ? ctx.occasion : occasion,
                weather: forecast ? 3 : ctx.weather,
              });
              date(today);
              source(null);
              title("");
              show("looks");
              window.scrollTo(0, 0);
            });
          }}
        />
      ) : (
        <>
          {data && !prefs && (
            <button className="profilePrompt" onClick={() => show("dna")}>
              {t(
                "נעים להכיר · התאמת הסטיילינג לטעם שלך",
                "Get started · Personalize your recommendations",
              )}
            </button>
          )}
          <div className="composer">
            <aside>
              <label className="outfitDate">
                {t("תאריך הלוק", "Outfit date")}
                <input
                  type="date"
                  value={day}
                  onChange={(e) => pick(e.target.value)}
                />
              </label>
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
                    ? t("תחזית · ", "Forecast · ") + forecast
                    : t(
                        "אין תחזית · בחירה ידנית",
                        "Forecast unavailable · Manual selection",
                      )}
              </small>
              <details>
                <summary>{t("תחזית לפי עיר", "Forecast by city")}</summary>
                <select
                  aria-label={t("שעה בעיר", "Local time")}
                  value={hour}
                  onChange={(e) => {
                    when(+e.target.value);
                    if (forecast) {
                      source(null);
                      change({ weather: 3 });
                    }
                  }}
                >
                  {[9, 14, 20].map((h) => (
                    <option key={h} value={h}>
                      {h}:00
                    </option>
                  ))}
                </select>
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
                  onClick={() => run(forecastDay)}
                >
                  {t("בדיקת תחזית לתאריך", "Check date forecast")}
                </button>
                <small>
                  {t("העיר תישלח אל ", "City shared with ")}
                  <a
                    href="https://open-meteo.com/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open-Meteo
                  </a>{" "}
                  ·{" "}
                  {t(
                    "עד 7 ימים · טמפרטורה מורגשת",
                    "Up to 7 days · Feels like",
                  )}
                </small>
                <button
                  className="plain"
                  disabled={!city.trim() || day !== today}
                  onClick={() =>
                    run(async () => {
                      const { score } = await api<{ score: number | null }>(
                        "style/weather",
                        "POST",
                        { city: city.trim() },
                      );
                      if (score) await load({ ...ctx, weather: score });
                      else if (forecast) await load({ ...ctx, weather: 3 });
                      source(score ? city + " · OpenWeather" : "");
                    })
                  }
                >
                  {t("תחזית קרובה · OpenWeather", "Check via OpenWeather")}
                </button>
              </details>
              {ctx.locked.length > 0 && (
                <button
                  className="plain"
                  onClick={() => change({ locked: [] })}
                >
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
                  <small className="swipeLabel">
                    {t(
                      "ימינה לאהבה · שמאלה לדילוג עם דירוג",
                      "Swipe right to like · left to dislike",
                    )}
                  </small>
                  <div
                    className="ensemble"
                    style={{ transform: "translateX(" + shift + "px)" }}
                    onPointerDown={(e) => {
                      if (
                        !e.isPrimary ||
                        e.button !== 0 ||
                        (e.target as HTMLElement).closest("button, select")
                      )
                        return;
                      e.currentTarget.setPointerCapture(e.pointerId);
                      swipe.current = { x: e.clientX, y: e.clientY };
                    }}
                    onPointerMove={(e) => {
                      if (swipe.current && e.isPrimary)
                        move(
                          Math.max(
                            -24,
                            Math.min(24, (e.clientX - swipe.current.x) / 4),
                          ),
                        );
                    }}
                    onPointerCancel={() => {
                      swipe.current = null;
                      move(0);
                    }}
                    onPointerUp={(e) => {
                      const from = swipe.current;
                      swipe.current = null;
                      move(0);
                      if (!from || !e.isPrimary) return;
                      const dx = e.clientX - from.x;
                      if (
                        Math.abs(dx) > 65 &&
                        Math.abs(dx) > Math.abs(e.clientY - from.y) * 1.5
                      )
                        rate(dx > 0 ? 1 : -1);
                    }}
                  >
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
                  <p>
                    {look.reasons?.map((r) => reasons[r][lang]).join(" · ")}
                  </p>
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
                        {r === 1
                          ? t("אהבתי", "Like")
                          : t("פחות מתאים", "Dislike")}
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
                    {day >= today && !worn && (
                      <>
                        <input
                          value={event}
                          onChange={(e) => title(e.target.value)}
                          maxLength={100}
                          placeholder={t(
                            "שם האירוע (רשות)",
                            "Event (optional)",
                          )}
                          aria-label={t("אירוע", "Event")}
                        />
                        <button
                          className="secondary"
                          onClick={() => action("plan", look.pieces, { event })}
                        >
                          {t("תכנון ביומן", "Plan outfit")}
                        </button>
                      </>
                    )}
                    <small>{day}</small>
                    <button
                      className="plain"
                      disabled={!day || day > today}
                      onClick={() =>
                        action(worn ? "undo" : "wear", look.pieces)
                      }
                    >
                      <Check />
                      {worn
                        ? t("ביטול לבישה", "Undo wear")
                        : t("לבשתי", "Wore it")}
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
        </>
      )}{" "}
    </fieldset>
  );
}
