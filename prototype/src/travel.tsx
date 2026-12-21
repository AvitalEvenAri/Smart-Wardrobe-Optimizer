import { useState, useEffect } from "react";
import { Luggage, Plane, CloudSun, CalendarPlus } from "lucide-react";
import { api, Picture, type Item } from "./closet";
import { iso, occasions, type Entry } from "./personal";
import "./travel.css";

type Day = {
  city: string;
  occasion: string;
  weather: number | null;
  source: "manual" | "forecast";
  detail: string;
};
type Trip = {
  start: string;
  days: Day[];
  grams: number;
  limit: number;
  laundry: number;
  priority: string;
  carry: boolean;
  weights: Record<string, number>;
};
type Saved = {
  trip: Trip;
  revision: string;
  checked: string[];
  packing: Record<string, number>;
  grams: number;
  covered: number;
  schedule: {
    day: string;
    look: { pieces: string[]; reasons: string[] } | null;
  }[];
};
type Props = {
  lang: number;
  items: Item[];
  today: string;
  weather: Record<string, string[]>;
  plans: Entry[];
  run: (task: () => Promise<void>) => Promise<void>;
  add: (entry: Entry) => Promise<void>;
};
const manual = { weather: null, source: "manual" as const, detail: "" };
const blank: Day = { city: "", occasion: "casual", ...manual };
function plus(start: string, n: number) {
  if (!start) return "";
  const d = new Date(start + "T12:00:00");
  d.setDate(d.getDate() + n);
  return iso(d);
}
function fresh(today: string): Trip {
  return {
    start: today,
    days: [blank, blank, blank],
    grams: 5000,
    limit: 10,
    laundry: 0,
    priority: "weight",
    carry: false,
    weights: {},
  };
}
export function Travel({
  lang,
  items,
  today,
  weather,
  plans,
  run,
  add,
}: Props) {
  const t = (he: string, en: string) => (lang ? en : he);
  const [saved, setSaved] = useState<Saved | null>();
  const [draft, set] = useState(() => fresh(today));
  const [editing, edit] = useState(false);
  const [miss, missing] = useState(-1);
  const [kg, weight] = useState("5");
  const byId = new Map(items.map((i) => [i.id, i]));
  function restore(value: Saved | null) {
    setSaved(value);
    const d = value?.trip ?? fresh(today);
    set({
      ...d,
      days: d.days.map((day, i) =>
        i && day.city === d.days[0].city ? { ...day, city: "" } : day,
      ),
      weights: Object.fromEntries(
        Object.entries(d.weights).filter(([id]) => byId.has(id)),
      ),
    });
    weight(String(d.grams / 1000));
    edit(!value);
    missing(-1);
  }
  function refresh() {
    void run(async () => restore(await api<Saved | null>("travel")));
  }
  useEffect(refresh, []);
  if (saved === undefined)
    return (
      <button className="plain" onClick={refresh}>
        {t("טעינת נסיעה", "Load trip")}
      </button>
    );
  const patch = (p: Partial<Trip>) => set({ ...draft, ...p });
  const update = (n: number, p: Partial<Day>) => {
    missing(-1);
    patch({ days: draft.days.map((d, i) => (i === n ? { ...d, ...p } : d)) });
  };
  const city = (n: number) =>
    draft.days[n].city.trim() || draft.days[0].city.trim();
  function forecast(n: number) {
    void run(async () => {
      const f = await api<{
        score: number;
        place: string;
        temperature: number;
        rain: number | null;
      } | null>("style/forecast", "POST", {
        city: city(n),
        day: plus(draft.start, n),
        hour: 14,
      });
      if (f)
        update(n, {
          weather: f.score,
          source: "forecast",
          detail: [
            f.place,
            "14:00",
            f.temperature + "°C",
            ...(f.rain === null ? [] : ["☂ " + f.rain + "%"]),
          ].join(" · "),
        });
      else {
        update(n, manual);
        missing(n);
      }
    });
  }
  const label = (d: Day) =>
    d.source === "forecast"
      ? t("תחזית שמורה", "Saved forecast") + " · " + d.detail
      : d.weather
        ? t("ידני", "Manual") + " · " + weather[d.weather][lang]
        : t("ללא תחזית · ברירת מחדל מתונה", "No forecast · mild default");
  const fmt = (date: string) =>
    date
      ? new Date(date + "T12:00:00").toLocaleDateString(
          lang ? "en-GB" : "he-IL",
          { weekday: "short", month: "short", day: "numeric" },
        )
      : "";
  if (editing || !saved)
    return (
      <form
        className="voyage"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            const days = draft.days.map((d, i) => ({ ...d, city: city(i) }));
            restore(
              await api<Saved>("travel", "PUT", {
                ...draft,
                days,
                grams: Math.round(Number(kg) * 1000),
                revision: saved?.revision,
              }),
            );
            window.scrollTo(0, 0);
          });
        }}
      >
        <section>
          <h2>
            <Plane /> {t("לאן נוסעים?", "Where to?")}
          </h2>
          <label>
            {t("יעד ראשון", "First city")}
            <input
              required
              pattern={".*\\S.*"}
              maxLength={80}
              value={draft.days[0].city}
              onChange={(e) => {
                missing(-1);
                patch({
                  days: draft.days.map((d, i) =>
                    i === 0
                      ? { ...d, ...manual, city: e.target.value }
                      : d.city.trim()
                        ? d
                        : { ...d, ...manual },
                  ),
                });
              }}
            />
          </label>
          <div className="duo tripDates">
            <label>
              {t("יציאה", "Departure")}
              <input
                required
                type="date"
                min={today}
                max="9999-11-30"
                value={draft.start}
                onChange={(e) => {
                  missing(-1);
                  patch({
                    start: e.target.value,
                    days: draft.days.map((d) => ({ ...d, ...manual })),
                  });
                }}
              />
            </label>
            <label>
              {t("חזרה", "Return")}
              <input
                type="date"
                required
                min={draft.start}
                max={plus(draft.start, 30)}
                value={plus(draft.start, draft.days.length - 1)}
                onChange={(e) => {
                  const n =
                    1 +
                    (Date.parse(e.target.value) - Date.parse(draft.start)) /
                      86400000;
                  if (n >= 1 && n <= 31)
                    patch({
                      days: Array.from(
                        { length: n },
                        (_, i) => draft.days[i] ?? blank,
                      ),
                    });
                }}
              />
            </label>
          </div>
          <h2>
            <Luggage /> {t("תקציב האריזה", "Packing limits")}
          </h2>
          <label className="tick">
            <input
              type="checkbox"
              checked={draft.carry}
              onChange={(e) =>
                patch(
                  e.target.checked
                    ? { carry: true, limit: 8 }
                    : { carry: false },
                )
              }
            />
            {t(
              "תיק יד בלבד · הצעה של 8 פריטים",
              "Carry-on only · preset of 8 pieces",
            )}
          </label>
          <small>
            {t(
              "לבגדים ונעליים בלבד. הפחיתו מראש את משקל התיק ושאר הציוד ובדקו את מגבלות הטיסה.",
              "Clothing and shoes only. Allow for your luggage and other gear. Check airline rules.",
            )}
          </small>
          <div className="duo">
            <label>
              {t("משקל בק״ג", "Weight in kg")}
              <input
                type="number"
                required
                min=".001"
                step=".001"
                max="50"
                value={kg}
                onChange={(e) => weight(e.target.value)}
              />
            </label>
            <label>
              {t("עד כמה פריטים", "Item limit")}
              <input
                type="number"
                required
                min="1"
                max="100"
                value={draft.limit || ""}
                onChange={(e) => patch({ limit: +e.target.value })}
              />
            </label>
          </div>
          <label>
            {t("עדיפות", "Priority")}
            <select
              value={draft.priority}
              onChange={(e) => patch({ priority: e.target.value })}
            >
              <option value="weight">{t("משקל נמוך", "Less weight")}</option>
              <option value="count">{t("פחות פריטים", "Fewer items")}</option>
            </select>
          </label>
          <label>
            {t("כביסה", "Laundry")}
            <select
              value={draft.laundry}
              onChange={(e) => patch({ laundry: +e.target.value })}
            >
              <option value="0">{t("ללא כביסה", "No laundry")}</option>
              {Array.from({ length: 30 }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i === 0
                    ? t("מדי יום", "Every day")
                    : t(
                        "כל " + (i + 1) + " ימים",
                        "Every " + (i + 1) + " days",
                      )}
                </option>
              ))}
            </select>
          </label>
          <small>
            {t(
              "חולצות, שמלות ובגדי ספורט ישמשו פעם אחת בין כביסות.",
              "Tops, dresses and sportswear are worn once between washes.",
            )}
          </small>
          <details>
            <summary>{t("משקל בגרמים לפי פריט", "Grams per piece")}</summary>
            <p>
              {t(
                "שדה ריק ישתמש באומדן לפי קטגוריה.",
                "Blank weights use category estimates.",
              )}
            </p>
            {items
              .filter(
                (i) =>
                  [
                    "Top",
                    "Dress",
                    "Bottom",
                    "Footwear",
                    "Outerwear",
                    "Activewear",
                  ].includes(i.category) && i.status === "available",
              )
              .slice(0, 500)
              .map((i) => (
                <label className="weigh" key={i.id}>
                  {i.name}
                  <input
                    type="number"
                    min={1}
                    max={30000}
                    value={draft.weights[i.id] ?? ""}
                    onChange={(e) => {
                      const weights = { ...draft.weights };
                      if (!e.target.value) delete weights[i.id];
                      else weights[i.id] = +e.target.value;
                      patch({ weights });
                    }}
                  />
                </label>
              ))}
          </details>
        </section>
        <section>
          <h2>
            {t("מסלול יומי", "Daily itinerary")} · {draft.days.length}
          </h2>
          <small>
            {t(
              "עד 31 ימים. בדיקת תחזית שולחת את שם העיר ל־",
              "Up to 31 days. Checking a forecast sends the city to ",
            )}
            <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
              Open-Meteo
            </a>
            {t(
              " לשעה 14:00 המקומית, עד שבעה ימים כולל היום.",
              " for 14:00 local time, up to seven days including today.",
            )}
          </small>
          {draft.days.map((d, i) => (
            <article key={i}>
              <strong>
                {fmt(plus(draft.start, i))}
                {!i && " · " + city(0)}
              </strong>
              {i > 0 && (
                <input
                  aria-label={t("יעד ליום ", "Day city ") + (i + 1)}
                  placeholder={city(0) || t("עיר", "City")}
                  value={d.city}
                  maxLength={80}
                  onChange={(e) =>
                    update(i, { city: e.target.value, ...manual })
                  }
                />
              )}
              <div className="duo">
                <select
                  aria-label={t("פעילות ", "Activity ") + (i + 1)}
                  value={d.occasion}
                  onChange={(e) => update(i, { occasion: e.target.value })}
                >
                  {Object.entries(occasions).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v[lang]}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={t("טמפרטורה ", "Temperature ") + (i + 1)}
                  value={d.weather ?? ""}
                  onChange={(e) =>
                    update(i, { ...manual, weather: +e.target.value || null })
                  }
                >
                  <option value="">{t("לא ידוע", "Unknown")}</option>
                  {Object.entries(weather).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v[lang]}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                className="plain"
                disabled={!city(i) || !draft.start}
                onClick={() => forecast(i)}
              >
                <CloudSun size={17} /> {t("בדיקת תחזית", "Check forecast")}
              </button>{" "}
              <small>
                {miss === i
                  ? t(
                      "אין תחזית זמינה · בחרו ידנית",
                      "Unavailable · choose manually",
                    )
                  : label(d)}
              </small>
            </article>
          ))}
          {saved && (
            <p>
              {t(
                "שמירה תחליף את הנסיעה הפעילה ותאפס את הסימונים. אירועים ביומן יישארו.",
                "Saving replaces the active trip and resets checks. Calendar events remain.",
              )}
            </p>
          )}
          <button className="primary">
            {saved
              ? t("החלפה ושמירה", "Replace and save")
              : t("בניית רשימה ושמירה", "Build and save")}
          </button>
          {saved && (
            <button
              type="button"
              className="plain"
              onClick={() => restore(saved)}
            >
              {t("ביטול", "Cancel")}
            </button>
          )}
        </section>
      </form>
    );
  const { packing, schedule, checked, trip, revision } = saved;
  const ids = Object.keys(packing);
  const ready = schedule.filter((row) =>
    row.look?.pieces.every((id) => byId.get(id)?.status === "available"),
  ).length;
  const estimated = ids.some((id) => !trip.weights[id]);
  const available = (id: string) => byId.get(id)?.status === "available";
  return (
    <div className="voyage">
      <section>
        <div className="ticket">
          <Luggage /> {trip.carry && t("תיק יד בלבד", "Carry-on only")}
          <h2>{[...new Set(trip.days.map((d) => d.city))].join(" · ")}</h2>
          <p>
            {fmt(trip.start)} — {fmt(schedule[schedule.length - 1].day)} ·{" "}
            {trip.start.slice(0, 4)}
          </p>
          <strong>
            {ready} / {schedule.length} {t("ימים עם לוק", "days styled")}
          </strong>
          <p>
            {estimated
              ? t("משקל משוער", "Estimated weight")
              : t("משקל", "Weight")}{" "}
            · {saved.grams / 1000} / {trip.grams / 1000} {t("ק״ג", "kg")}
          </p>
          <small>
            {ids.length} / {trip.limit} {t("פריטים", "items")} ·{" "}
            {trip.laundry === 1
              ? t("כביסה יומית", "Daily laundry")
              : trip.laundry
                ? t(
                    "כביסה כל " + trip.laundry + " ימים",
                    "Laundry every " + trip.laundry + " day(s)",
                  )
                : t("ללא כביסה", "No laundry")}
          </small>
        </div>
        <h2>
          {t("מה ארזתי", "Packing list")} · {checked.length}/{ids.length}
        </h2>
        <progress max={ids.length || 1} value={checked.length} />
        {ids.map((id) => {
          const item = byId.get(id);
          return (
            <label key={id} className="tick packLine">
              <input
                type="checkbox"
                disabled={!available(id) && !checked.includes(id)}
                checked={checked.includes(id)}
                onChange={(e) => {
                  const packed = e.target.checked;
                  void run(async () =>
                    setSaved(
                      await api<Saved>("travel", "PATCH", {
                        item: id,
                        packed,
                        revision,
                      }),
                    ),
                  );
                }}
              />
              <span>{item && <Picture item={item} />}</span>
              <div>
                {item?.name ?? t("פריט שנמחק", "Deleted item")}
                <small>
                  {!available(id) &&
                    t("לא זמין · יש לתכנן מחדש", "Unavailable · replan")}
                </small>
              </div>
              <small>
                {!trip.weights[id] ? "≈ " : ""}
                {packing[id]} g
              </small>
            </label>
          );
        })}
        {estimated && (
          <p>
            {t(
              "≈ אומדן לפי קטגוריה. מומלץ לשקול לפני הטיסה.",
              "≈ Category estimate. Weigh before flying.",
            )}
          </p>
        )}
        <button className="primary" onClick={() => edit(true)}>
          {t("עריכת נסיעה", "Edit trip")}
        </button>
        <button
          className="plain"
          onClick={() => {
            if (
              confirm(
                t(
                  "למחוק את הנסיעה? תכנונים ביומן יישמרו.",
                  "Delete trip? Calendar entries will stay.",
                ),
              )
            )
              void run(async () => {
                await api("travel/" + revision, "DELETE");
                restore(null);
              });
          }}
        >
          {t("מחיקת נסיעה", "Delete trip")}
        </button>
      </section>
      <section>
        <h2>
          <Plane /> {t("מה ללבוש בכל יום", "What to wear")}
        </h2>
        {schedule.map(({ day, look }, i) => {
          const d = trip.days[i];
          const planned = plans.some(
            (e) =>
              e.day === day &&
              e.pieces.length === look?.pieces.length &&
              e.pieces.every((id) => look.pieces.includes(id)),
          );
          return (
            <article key={day}>
              <strong>
                {fmt(day)} · {d.city}
              </strong>
              <p>
                {occasions[d.occasion][lang]} · {label(d)}
              </p>
              {!look ? (
                <p>
                  {t(
                    "לא נמצא לוק. בדקו זמינות, מזג אוויר, קוד לבוש, כביסה ומגבלות אריזה.",
                    "No look found. Check availability, weather, dress code, laundry and limits.",
                  )}
                </p>
              ) : (
                <>
                  <div className="minis">
                    {look.pieces.map((id) => (
                      <span key={id}>
                        {byId.has(id) && <Picture item={byId.get(id)!} />}
                      </span>
                    ))}
                  </div>
                  <small>
                    {look.pieces
                      .map((id) => byId.get(id)?.name ?? "—")
                      .join(" · ")}
                  </small>
                  {look.reasons.includes("partial") && (
                    <small>
                      {t(
                        "חסרים נתוני חום או רשמיות",
                        "Some warmth or formality data missing",
                      )}
                    </small>
                  )}
                  {!look.pieces.every(available) ? (
                    <p>
                      {t(
                        "פריט אינו זמין · יש לתכנן מחדש",
                        "Unavailable piece · replan",
                      )}
                    </p>
                  ) : planned ? (
                    <p>{t("נוסף ליומן", "On calendar")}</p>
                  ) : (
                    day >= today && (
                      <button
                        className="plain"
                        onClick={() =>
                          run(() =>
                            add({
                              day,
                              occasion: d.occasion,
                              pieces: look.pieces,
                              event: d.city,
                            }),
                          )
                        }
                      >
                        <CalendarPlus size={16} />{" "}
                        {t("הוספה ליומן", "Add to calendar")}
                      </button>
                    )
                  )}
                </>
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}
