import { useState } from "react";
import { Layers, Shirt, TrendingUp, Check } from "lucide-react";
import { api, groups, Picture, type Item } from "./closet";
import { Insights, occasions, type Entry } from "./personal";
import { translations } from "./recognition";
import "./rotation.css";

type Props = {
  items: Item[];
  today: string;
  lang: number;
  offset: number;
  history: Entry[];
  counts: Map<string, number>;
  run: (task: () => Promise<void>) => Promise<void>;
  updateItem: (row: Item) => void;
  build: (ids: string[], occasion: string) => void;
};
type Report = {
  next_look: string[] | null;
  remix_look: string[] | null;
  capsule: {
    ids: string[];
    looks: string[][];
    partial: number;
    limited: boolean;
  };
  gaps: { category: keyof typeof groups | "base"; reason: string }[];
  colors: [string, number][];
  tags: [string, number][];
  variety: number;
  remix: number;
  laundry: { id: string; unlocks: number; planned: number }[];
};
const sections = {
  overview: ["סקירה", "Overview"],
  capsule: ["קפסולה וחוסרים", "Capsule & gaps"],
  dna: ["סגנון ואתגרים", "Style & challenges"],
  cost: ["עלות ללבישה", "Cost per wear"],
  wash: ["כביסה", "Laundry"],
};
type Tab = keyof typeof sections;
const gaps: Record<string, string[]> = {
  laundry: ["הפריטים המתאימים בכביסה", "Matching pieces are in laundry"],
  unavailable: [
    "הפריטים המתאימים לא זמינים כרגע",
    "Matching pieces are unavailable",
  ],
  missing: ["אין פריט מתאים למסנן הזה", "No matching piece for this filter"],
  empty: [
    "אין פריטי בסיס זמינים לבחירה הזו. נסי לשנות את המסנן או לבדוק מה בכביסה.",
    "No available bases for this filter. Try a different occasion or check laundry.",
  ],
  mismatch: [
    "לא נמצא שילוב קרוב בחום וברשמיות. בדקי את נתוני הפריטים.",
    "No pair aligns in warmth and formality. Review your item details.",
  ],
};
const money = (value: number, currency: string, lang: number) =>
  new Intl.NumberFormat(lang ? "en-US" : "he-IL", {
    style: "currency",
    currency,
  }).format(value / 100);
function Cost({ items, lang, counts, run, updateItem }: Props) {
  const t = (he: string, en: string) => (lang ? en : he);
  const [id, choose] = useState("");
  const [price, write] = useState("");
  const [currency, unit] = useState("ILS");
  const [query, filter] = useState("");
  const [saved, confirm] = useState("");
  const list = items.filter((i) =>
    i.name.toLowerCase().includes(query.toLowerCase().trim()),
  );
  return (
    <div className="costPanel">
      <h2>{t("כמה עלתה כל לבישה?", "What did each wear cost?")}</h2>
      <p>
        {t(
          "מחיר הרכישה חלקי מספר הלבישות, כולל שימושים שיובאו. תכנון עתידי אינו נספר.",
          "Purchase price divided by recorded wears, including imported counts. Plans are excluded.",
        )}
      </p>
      <input
        type="search"
        aria-label={t("חיפוש לפי שם", "Find by name")}
        placeholder={t("חיפוש לפי שם", "Find by name")}
        value={query}
        onChange={(e) => filter(e.target.value)}
      />
      {saved && (
        <small role="status">
          {t("נשמר · ", "Saved · ")}
          {saved}
        </small>
      )}
      {!list.length && <p>{t("אין פריטים להצגה", "No pieces to display")}</p>}
      {list.map((item) => {
        const uses = counts.get(item.id) ?? 0;
        return (
          <article key={item.id}>
            <div className="turnRow">
              <span>
                <Picture item={item} />
              </span>
              <div>
                <strong>{item.name}</strong>
                <small>
                  {item.price_minor === null
                    ? t("מחיר לא ידוע", "Price unknown")
                    : money(item.price_minor, item.currency, lang)}{" "}
                  ·{" "}
                  {uses === 1
                    ? t("לבישה אחת", "1 wear")
                    : uses + " " + t("לבישות", "wears")}
                </small>
                <b>
                  {!uses
                    ? t("אין לבישה מתועדת", "No wear recorded")
                    : item.price_minor !== null
                      ? money(item.price_minor / uses, item.currency, lang) +
                        " " +
                        t("ללבישה", "per wear")
                      : "—"}
                </b>
              </div>
              <button
                className="plain"
                onClick={() => {
                  choose(item.id);
                  write(
                    item.price_minor === null
                      ? ""
                      : (item.price_minor / 100).toFixed(2),
                  );
                  unit(item.currency);
                  confirm("");
                }}
              >
                {t("עדכון מחיר", "Set price")}
              </button>
            </div>
            {id === item.id && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(async () => {
                    const row = await api<Item>(
                      "items/" + id + "/cost",
                      "PATCH",
                      {
                        price_minor:
                          price === "" ? null : Math.round(Number(price) * 100),
                        currency,
                      },
                    );
                    updateItem(row);
                    choose("");
                    confirm(item.name);
                  });
                }}
              >
                <div className="costFields">
                  <label>
                    {t("מחיר הרכישה", "Purchase price")}
                    <input
                      type="number"
                      min="0"
                      max="21474836.47"
                      step="0.01"
                      value={price}
                      onChange={(e) => write(e.target.value)}
                    />
                  </label>
                  <label>
                    {t("מטבע", "Currency")}
                    <select
                      value={currency}
                      onChange={(e) => unit(e.target.value)}
                    >
                      {["ILS", "USD", "EUR", "GBP"].map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <small>
                  {t(
                    "מחיר ריק מסיר את הסכום. 0 מציין פריט בחינם. שינוי מטבע אינו ממיר את הסכום.",
                    "Leave blank to remove, or enter 0 for free. Changing currency does not convert the amount.",
                  )}
                </small>
                <button className="primary">
                  {t("שמירת מחיר", "Save price")}
                </button>
                <button
                  type="button"
                  className="plain"
                  onClick={() => choose("")}
                >
                  {t("ביטול", "Cancel")}
                </button>
              </form>
            )}
          </article>
        );
      })}
    </div>
  );
}

export function Rotation(props: Props) {
  const { items, run, lang, history, today, offset, build, updateItem } = props;
  const t = (he: string, en: string) => (lang ? en : he);
  const [tab, show] = useState<Tab>("overview");
  const [report, set] = useState<Report>();
  const [limit, size] = useState(6);
  const [occasion, filter] = useState("all");
  const [cleaned, notify] = useState("");
  const byId = new Map(items.map((i) => [i.id, i]));
  async function load(n = limit, o = occasion) {
    const value = await api<Report>("style/rotation", "POST", {
      limit: n,
      occasion: o,
      offset,
    });
    set(value);
    size(n);
    filter(o);
  }
  function switchTo(k: Tab) {
    if (k === "overview" || k === "cost") show(k);
    else
      void run(async () => {
        await load();
        show(k);
      });
  }
  const cap = report?.capsule;
  return (
    <>
      <div className="insightTabs">
        {(Object.keys(sections) as Tab[]).map((k) => (
          <button key={k} aria-pressed={tab === k} onClick={() => switchTo(k)}>
            {sections[k][lang]}
          </button>
        ))}
      </div>
      {tab === "overview" ? (
        <Insights
          {...{ items, lang, history, today }}
          style={(id) => build([id], "all")}
        />
      ) : tab === "cost" ? (
        <Cost {...props} />
      ) : (
        report &&
        cap && (
          <div className="rotation">
            {tab === "capsule" ? (
              <>
                <section>
                  <h2>
                    <Layers />
                    {t("מלתחת קפסולה", "Capsule wardrobe")}
                  </h2>
                  <p>
                    {t(
                      "בחרי גודל וסוג אירוע. ננסה להפיק כמה שיותר לוקים בסיסיים מפריטים זמינים.",
                      "Choose a size and occasion to build a versatile set from available pieces.",
                    )}
                  </p>
                  <div className="costFields">
                    <label>
                      {t("סוג אירוע", "Occasion filter")}
                      <select
                        value={occasion}
                        onChange={(e) => run(() => load(limit, e.target.value))}
                      >
                        <option value="all">{t("הכול", "All")}</option>
                        {Object.entries(occasions).map(([key, value]) => (
                          <option value={key} key={key}>
                            {value[lang]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {t("מקסימום פריטים", "Item cap")}
                      <select
                        value={limit}
                        onChange={(e) =>
                          run(() => load(+e.target.value, occasion))
                        }
                      >
                        {Array.from({ length: 11 }, (_, i) => (
                          <option key={i} value={i + 2}>
                            {i + 2}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="capHero">
                    <h3>
                      {cap.ids.length} {t("פריטים", "pieces")} ·{" "}
                      {cap.looks.length} {t("שילובים", "combinations")}
                    </h3>
                    <div className="capGrid">
                      {cap.ids.map((id) => {
                        const i = byId.get(id);
                        return (
                          i && (
                            <div key={id}>
                              <span>
                                <Picture item={i} />
                              </span>
                              {i.name}
                            </div>
                          )
                        );
                      })}
                    </div>
                  </div>
                  {cap.partial > 0 && (
                    <small>
                      {t(
                        "מספר פריטים עם נתוני חום או רשמיות חסרים",
                        "Pieces with missing warmth or formality",
                      )}{" "}
                      · {cap.partial}
                    </small>
                  )}
                  {cap.limited && (
                    <small>
                      {t(
                        "החיפוש מוגבל ל־60 פריטים מכל צד של השילוב",
                        "Search limited to 60 tops and 60 bottoms",
                      )}
                    </small>
                  )}
                  <h3>{t("מה חסר לשילוב?", "What’s missing?")}</h3>
                  {!report.gaps.length && (
                    <p>
                      {t(
                        "נמצא בסיס זמין ללוק. נסי לשלב אותו לפני קנייה.",
                        "A base is available. Try styling it before buying.",
                      )}
                    </p>
                  )}
                  {report.gaps.map((g) => (
                    <p key={g.category}>
                      {g.category !== "base" &&
                        groups[g.category][lang] + " · "}
                      {gaps[g.reason][lang]}
                      {g.reason === "laundry" && (
                        <button
                          className="plain"
                          onClick={() => switchTo("wash")}
                        >
                          {t("לכביסה", "View laundry")}
                        </button>
                      )}
                    </p>
                  ))}
                </section>
                <section>
                  <h2>{t("לוקים מהקפסולה", "Capsule looks")}</h2>
                  <small>
                    {t(
                      "בחרי שילוב לפתיחה בסטודיו עם הפריטים נעולים. שם ניתן להשלים שכבות ולשמור.",
                      "Pick a combination to lock its pieces in the studio, add layers and save.",
                    )}
                  </small>
                  {!cap.looks.length && (
                    <p>{t("אין כרגע לוק לבחירה", "No look available yet")}</p>
                  )}
                  {cap.looks.map((ids) => (
                    <button
                      className="turnRow"
                      key={ids.join()}
                      onClick={() => build(ids, occasion)}
                    >
                      {ids.map((id) => {
                        const item = byId.get(id);
                        return (
                          item && (
                            <span key={id}>
                              <Picture item={item} />
                            </span>
                          )
                        );
                      })}
                      <div>
                        {ids.map((id) => byId.get(id)?.name).join(" · ")}
                      </div>
                    </button>
                  ))}
                </section>
              </>
            ) : tab === "wash" ? (
              <>
                <section>
                  <h2>
                    <Shirt />
                    {t("מה לכבס קודם?", "What to wash first")}
                  </h2>
                  <p>
                    {t(
                      "קודם פריטים שתוכננו לשבעת הימים הקרובים, ואז פריטים שיפתחו יותר שילובי בסיס.",
                      "Prioritizing plans in the next seven days, then pieces that unlock more base outfits.",
                    )}
                  </p>
                  <small>
                    {t(
                      "הספירה מניחה שרק הפריט הזה חוזר לארון. פריטי בסיס הם שמלה או חלק עליון ותחתון. בדקי את תווית הכביסה.",
                      "Counts assume only this piece returns. A base means a dress or a top and bottom. Check the care label.",
                    )}
                  </small>
                  {cleaned && (
                    <p role="status">
                      {t("חזר לארון · ", "Available again · ")}
                      {cleaned}
                    </p>
                  )}
                </section>
                <section>
                  <h2>
                    {t("בסל הכביסה", "In laundry")} · {report.laundry.length}
                  </h2>
                  {!report.laundry.length && (
                    <p>
                      {t(
                        "הסל ריק. אפשר לסמן פריט בכביסה דרך עריכת הפריט.",
                        "Basket empty. Set a piece to laundry in the item editor.",
                      )}
                    </p>
                  )}
                  {report.laundry.map((row) => {
                    const i = byId.get(row.id);
                    return (
                      i &&
                      i.status === "laundry" && (
                        <div className="turnRow" key={i.id}>
                          <span>
                            <Picture item={i} />
                          </span>
                          <div>
                            {i.name}
                            <small>
                              {t("תכנונים", "Plans")} · {row.planned}
                              <br />
                              {t("שילובים נוספים", "Additional looks")} ·{" "}
                              {row.unlocks}
                            </small>
                          </div>
                          <button
                            className="plain"
                            onClick={() =>
                              run(async () => {
                                const item = await api<Item>(
                                  "items/" + i.id + "/clean",
                                  "POST",
                                  {},
                                );
                                updateItem(item);
                                notify(item.name);
                                await load();
                              })
                            }
                          >
                            {t("חזר מכביסה", "Mark clean")}
                          </button>
                        </div>
                      )
                    );
                  })}
                </section>
              </>
            ) : (
              <>
                <section>
                  <h2>
                    <TrendingUp />
                    {t("הסגנון שלי בפועל", "Style DNA in practice")}
                  </h2>
                  <p>
                    {t(
                      "90 הימים האחרונים · לפי לוקים שלבשת, ללא תכנונים ודירוגים. כל מאפיין נספר פעם אחת ללוק לפי הפריטים שעדיין בארון.",
                      "Last 90 days · recorded outfits only. Each attribute is counted once per look using current pieces.",
                    )}
                  </p>
                  {[report.colors, report.tags].map((entries, k) => (
                    <div key={k}>
                      <h3>
                        {k ? t("סגנונות", "Styles") : t("צבעים", "Colors")}
                      </h3>
                      {!entries.length && (
                        <small>
                          {t(
                            "אין מספיק מידע. הוסיפי מאפיינים ותעדי לבישה.",
                            "Add details and record a wear to see patterns.",
                          )}
                        </small>
                      )}
                      {entries.map(([label, n]) => (
                        <div className="trend" key={label}>
                          <span>
                            {lang || k ? label : (translations[label] ?? label)}
                          </span>
                          <progress value={n} max={entries[0][1]} />
                          <b>{n}</b>
                        </div>
                      ))}
                    </div>
                  ))}
                </section>
                <section>
                  <h2>{t("אתגרי השבוע", "Weekly challenges")}</h2>
                  <small>
                    {t(
                      "מיום שני עד ראשון · ההתקדמות מתעדכנת בתיעוד לבישה ביומן.",
                      "Monday through Sunday · record wears in the calendar to progress.",
                    )}
                  </small>
                  {[
                    [report.variety, 3],
                    [report.remix, 2],
                  ].map(([value, goal], k) => {
                    const ids = k ? report.remix_look : report.next_look;
                    return (
                      <div className="capHero" key={k}>
                        <h3>
                          {k
                            ? t("פריט אחד, שני לוקים", "One piece, two looks")
                            : t("שלושה לוקים שונים", "Three different looks")}
                        </h3>
                        <p>
                          {k
                            ? t(
                                "שלבי את אותו חלק עליון או תחתון בשני שילובים שונים.",
                                "Repeat a top or bottom in two different combinations.",
                              )
                            : t(
                                "לבשי שלושה שילובי בסיס שונים. החלפת אביזר בלבד אינה נספרת.",
                                "Wear three different bases. Swapping accessories alone won’t count.",
                              )}
                        </p>
                        <progress value={Math.min(value, goal)} max={goal} />{" "}
                        <bdi>
                          {Math.min(value, goal)} / {goal}
                        </bdi>
                        {value >= goal ? (
                          <strong>
                            <Check size={17} />
                            {t("הושלם", "Complete")}
                          </strong>
                        ) : (
                          <button
                            className="primary"
                            onClick={() =>
                              ids ? build(ids, occasion) : switchTo("capsule")
                            }
                          >
                            {ids
                              ? t("לנסות שילוב", "Try a look")
                              : t("למצוא שילוב בקפסולה", "Browse capsule")}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </section>
              </>
            )}
          </div>
        )
      )}
    </>
  );
}
