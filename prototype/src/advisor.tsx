import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  ShoppingBag,
  Sparkles,
  RotateCcw,
  Images,
} from "lucide-react";
import {
  api,
  groups,
  Picture,
  statuses,
  type Item,
  type Fields,
} from "./closet";
import { Recognition } from "./recognition";
import { occasions, moods } from "./personal";
import "./advisor.css";

type Labels = Record<string, string[]>;
type Common = {
  items: Item[];
  lang: number;
  run: (work: () => Promise<void>) => Promise<void>;
  weather: Labels;
};
type Context = {
  locked: string[];
  target: string;
  occasion: string;
  weather: number;
  offset: number;
  style: string;
  comfort: number;
};
type Choice = { pieces: string[]; id: string; reasons?: string[] };
type Answer = {
  context?: Context;
  options?: Choice[];
  another?: boolean;
  issue?: string;
  choices?: string[];
};
type Turn = { message: string; answer: Answer; index: number };
const problems: Labels = {
  clarify: [
    "לא בטוחה שהבנתי. נסי לציין אירוע אחד, צבע או שם פריט מהארון.",
    "Try one occasion, a color or the name of a piece from your closet.",
  ],
  missing: [
    "לא מצאתי פריט מתאים. נסי את השם המדויק מהארון.",
    "I couldn’t find that piece. Try its exact closet name.",
  ],
  unavailable: [
    "הפריט בכביסה או לא זמין. ננסה פריט אחר?",
    "That piece is in laundry or unavailable. Try another piece.",
  ],
  choose: ["לאיזה פריט התכוונת?", "Which piece did you mean?"],
};
export function Chat({
  items,
  lang,
  run,
  weather,
  reasons,
  initial,
  open,
}: Common & {
  reasons: Labels;
  initial: Context;
  open: (ctx: Context, look: Choice) => void;
}) {
  const t = (he: string, en: string) => (lang ? en : he);
  const [draft, type] = useState("");
  const [turns, update] = useState<Turn[]>([]);
  const latest = useRef<HTMLDivElement>(null);
  const byId = new Map(items.map((i) => [i.id, i]));
  const previous = [...turns].reverse().find((r) => !r.answer.issue);
  const ctx = previous?.answer.context ?? initial;
  useEffect(() => {
    if (turns.length) latest.current?.scrollIntoView({ block: "nearest" });
  }, [turns]);
  function send(message: string, selected?: Context) {
    if (!message.trim()) return;
    void run(async () => {
      const answer = await api<Answer>("style/chat", "POST", {
        message: selected ? "outfit" : message.trim(),
        context: selected ?? ctx,
      });
      const options = answer.options ?? [];
      const old = previous?.answer.options?.[previous.index]?.id;
      const index =
        answer.another && options.length > 1
          ? (options.findIndex((o) => o.id === old) + 1) % options.length
          : 0;
      update([...turns, { message, answer, index }].slice(-12));
      type("");
    });
  }
  const suggestions = [
    t("מחר לעבודה", "Work tomorrow"),
    t("דייט בערב, משהו מינימליסטי", "Minimal date night"),
    t("לוק ליום קר", "Outfit for cold weather"),
  ];
  return (
    <div className="consult">
      <aside>
        <Sparkles size={26} />
        <h2>{t("מה בתוכנית?", "What’s the plan?")}</h2>
        <p>
          {t(
            "ספרי לי לאן את יוצאת או איזה פריט לשלב. אפשר להמשיך עם ״עוד לוק״ או ״יותר חם״.",
            "Tell me the occasion or name a piece. Follow up with “another look” or “cold weather”.",
          )}
        </p>
        <small>
          {t(
            "פענוח לפי כללים בשרת האפליקציה. השיחה זמנית ואינה נשמרת בחשבון. מזג האוויר נלקח מהבחירה בסטודיו או מהבקשה.",
            "Rule-based matching on the app server. Chat is temporary. Temperature comes from your studio setting or request.",
          )}
        </small>
        <button
          className="plain"
          onClick={() => {
            update([]);
            type("");
          }}
        >
          <RotateCcw size={16} />
          {t("שיחה חדשה", "New chat")}
        </button>
      </aside>
      <section>
        <div className="dialogue" aria-live="polite">
          {!turns.length && (
            <>
              <h2>{t("נתחיל מהארון שלך", "Let’s start with your closet")}</h2>
              <div className="examples">
                {suggestions.map((s) => (
                  <button key={s} onClick={() => send(s)}>
                    {s}
                  </button>
                ))}
              </div>
            </>
          )}
          {turns.map(({ message, answer, index }, i) => {
            const look = answer.options?.[index],
              context = answer.context,
              last = i === turns.length - 1;
            return (
              <div key={i} ref={last ? latest : null}>
                <p className="question" dir="auto">
                  {message}
                </p>
                {answer.issue ? (
                  <>
                    <strong>{problems[answer.issue][lang]}</strong>
                    {last &&
                      context &&
                      answer.choices?.map((id) => (
                        <button
                          className="secondary"
                          key={id}
                          onClick={() =>
                            send(byId.get(id)?.name ?? "✓", {
                              ...context,
                              locked: [id],
                            })
                          }
                        >
                          {byId.get(id)?.name}
                        </button>
                      ))}
                  </>
                ) : (
                  context && (
                    <>
                      <strong>
                        {occasions[context.occasion][lang]} ·{" "}
                        {moods[context.style][lang]} ·{" "}
                        {weather[context.weather][lang]}
                        {context.comfort === -1
                          ? t(" · לבוש חם יותר", " · warmer layers")
                          : context.comfort === 1
                            ? t(" · לבוש קל יותר", " · lighter layers")
                            : ""}{" "}
                        · <bdi>{context.target}</bdi>
                      </strong>
                      {look ? (
                        <>
                          {answer.another && answer.options?.length === 1 && (
                            <p>
                              {t(
                                "מצאתי רק שילוב אחד בתנאים האלה.",
                                "Only one combination fits these constraints.",
                              )}
                            </p>
                          )}
                          <div className="suggestion">
                            {look.pieces.map((id) => {
                              const item = byId.get(id);
                              return (
                                item && (
                                  <div key={id}>
                                    <span>
                                      <Picture item={item} />
                                    </span>
                                    {item.name}
                                  </div>
                                )
                              );
                            })}
                          </div>
                          <small>
                            {look.reasons
                              ?.map((k) => reasons[k]?.[lang])
                              .filter(Boolean)
                              .join(" · ")}
                          </small>
                          {last && (
                            <div className="examples">
                              <button
                                className="primary"
                                onClick={() => open(context, look)}
                              >
                                {t("פתיחה בסטודיו", "Open in studio")}
                              </button>
                              <button
                                onClick={() =>
                                  send(t("עוד לוק", "Another look"))
                                }
                              >
                                {t("עוד לוק", "Another look")}
                              </button>
                            </div>
                          )}
                        </>
                      ) : (
                        <p>
                          {t(
                            "אין כרגע לוק מלא. בדקי שיש שמלה או חולצה ומכנסיים או חצאית זמינים.",
                            "No complete look. Check for an available dress or a top and bottom.",
                          )}
                        </p>
                      )}
                    </>
                  )
                )}
              </div>
            );
          })}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(draft);
          }}
        >
          <input
            value={draft}
            dir="auto"
            maxLength={320}
            onChange={(e) => type(e.target.value)}
            aria-label={t("בקשה לסטייליסטית", "Styling request")}
            placeholder={t(
              "למשל, מחר עם החצאית שלי…",
              "Tomorrow with my skirt…",
            )}
          />
          <button
            className="primary"
            aria-label={t("שליחה", "Send")}
            disabled={!draft.trim()}
          >
            <ArrowUp size={20} />
          </button>
        </form>
      </section>
    </div>
  );
}

type Report = {
  checked: number;
  score: number | null;
  supported: number | null;
  missing_partner: string | null;
  compatible: number;
  partial: number;
  limited: boolean;
  similar: string[];
  examples: string[][];
};
export function Shopping({
  lang,
  items,
  run,
  weather,
  useItem,
}: Common & { useItem: (id: string) => void }) {
  const t = (he: string, en: string) => (lang ? en : he);
  const [file, select] = useState<File>();
  const [preview, url] = useState("");
  const [data, change] = useState<Partial<Fields>>({ category: "Top" });
  const [report, result] = useState<Report>();
  const [price, cost] = useState("");
  const [budget, cap] = useState("");
  const byId = new Map(items.map((i) => [i.id, i]));
  function patch(values: Partial<Fields>) {
    change({ ...data, ...values });
    result(undefined);
  }
  useEffect(() => {
    if (!file) {
      url("");
      return;
    }
    const link = URL.createObjectURL(file);
    url(link);
    return () => URL.revokeObjectURL(link);
  }, [file]);
  const over = price !== "" && budget !== "" && +price > +budget;
  const name = data.name?.trim() || groups[data.category!][lang];
  const gap: Labels = {
    Top: ["חולצה זמינה", "an available top"],
    Bottom: ["חצאית או מכנסיים זמינים", "an available skirt or trousers"],
    layers: ["נעליים או שכבה עליונה", "shoes or an outer layer"],
    base: [
      "שמלה או חלק עליון ותחתון זמינים",
      "an available dress or top and bottom",
    ],
  };
  const headline = over
    ? t("מעל התקציב שקבעת", "Over your budget")
    : report?.similar.length
      ? t("כדאי לבדוק קודם בארון", "Check your closet first")
      : !report?.compatible
        ? t("אין מספיק שילובים כרגע", "Not enough combinations yet")
        : report.partial === report.compatible
          ? t("צריך עוד פרטים", "More details needed")
          : t("יש עם מה לשלב", "You have matching pieces");
  return (
    <div className="purchase">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            result(
              await api<Report>("style/purchase", "POST", { ...data, name }),
            );
            document
              .querySelector(".verdict")
              ?.scrollIntoView({ block: "nearest" });
          });
        }}
      >
        <h2>{t("מה מצאת?", "What did you find?")}</h2>
        <label className="photoPick">
          <Images size={19} />
          {t("בחירת תמונה (רשות)", "Choose photo (optional)")}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              if (e.target.files?.[0]) {
                select(e.target.files[0]);
                result(undefined);
                change({ category: "Top" });
              }
              e.target.value = "";
            }}
          />
        </label>
        {file && (
          <>
            <img src={preview} alt={t("מועמד לרכישה", "Potential purchase")} />
            <button
              type="button"
              className="plain"
              onClick={() => select(undefined)}
            >
              {t("הסרת תמונה", "Remove photo")}
            </button>
            <Recognition
              {...{ lang, file, items, run }}
              apply={(values, crop) => {
                patch(values);
                if (crop) select(crop);
              }}
            />
          </>
        )}
        <small>
          {t(
            "זיהוי תמונה מתבצע בשרת האפליקציה. הבדיקה לא מוסיפה פריטים לארון.",
            "Image detection runs on the app server. Checking won’t add the item to your closet.",
          )}
        </small>
        <label>
          {t("שם הפריט", "Item name")}
          <input
            maxLength={160}
            value={data.name ?? ""}
            onChange={(e) => patch({ name: e.target.value })}
          />
        </label>
        <div className="twins">
          <label>
            {t("קטגוריה", "Category")}
            <select
              value={data.category}
              onChange={(e) =>
                patch({
                  category: e.target.value as Fields["category"],
                  subcategory: "",
                })
              }
            >
              {Object.entries(groups).map(([id, labels]) => (
                <option key={id} value={id}>
                  {labels[lang]}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("צבע", "Color")}
            <input
              required
              maxLength={80}
              value={data.color ?? ""}
              onChange={(e) => patch({ color: e.target.value })}
            />
          </label>
          <label>
            {t("מזג אוויר", "Weather")}
            <select
              value={data.weather ?? ""}
              onChange={(e) => patch({ weather: +e.target.value || null })}
            >
              <option value="">{t("לא ידוע", "Unknown")}</option>
              {Object.entries(weather).map(([k, v]) => (
                <option key={k} value={k}>
                  {v[lang]}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("רשמיות", "Formality")}
            <select
              value={data.formal_level ?? ""}
              onChange={(e) => patch({ formal_level: +e.target.value || null })}
            >
              <option value="">{t("לא ידוע", "Unknown")}</option>
              {[1, 2, 3, 4, 5].map((n, i) => (
                <option key={n} value={n}>
                  {n} ·{" "}
                  {t(
                    ["ספורט", "יומיומי", "מסודר", "עסקי", "אירוע"][i],
                    ["Sport", "Casual", "Smart", "Business", "Formal"][i],
                  )}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("מחיר", "Price")}
            <input
              type="number"
              min="0"
              step="0.01"
              value={price}
              onChange={(e) => cost(e.target.value)}
            />
          </label>
          <label>
            {t("תקציב", "Budget")}
            <input
              type="number"
              min="0"
              step="0.01"
              value={budget}
              onChange={(e) => cap(e.target.value)}
            />
          </label>
        </div>
        <small>
          {t(
            "מחיר ותקציב אופציונליים, באותו מטבע. נשארים בדפדפן.",
            "Optional price and budget in the same currency. Both stay in the browser.",
          )}
        </small>
        <button className="primary" disabled={!data.color?.trim()}>
          {t("בדיקת התאמה לארון", "Check compatibility")}
        </button>
      </form>
      <section className="verdict" aria-live="polite">
        {!report ? (
          <>
            <ShoppingBag />
            <h2>
              {t("כמה לוקים ייפתחו לך?", "How many looks could it unlock?")}
            </h2>
            <p>
              {t(
                "נבדוק איך הפריט משתלב עם מה שכבר זמין, ונחפש פריטים באותו צבע ובאותה קטגוריה גם בכביסה.",
                "Try a piece against available clothes and check for same-color alternatives, including laundry.",
              )}
            </p>
          </>
        ) : (
          <>
            <div className="receipt">
              <strong>
                {name} · {data.color}
              </strong>
              <h2>{headline}</h2>
              <b dir="ltr">
                {report.score === null
                  ? "—"
                  : report.partial
                    ? report.supported + "–" + report.score + "%"
                    : report.score + "%"}
              </b>
              {report.missing_partner && (
                <p>
                  {t("כדי להשוות צריך ", "To compare, add ")}
                  {gap[report.missing_partner][lang]}
                </p>
              )}
              <p>
                {report.compatible} / {report.checked}{" "}
                {t(
                  "שילובים אפשריים מתוך אלה שנבדקו",
                  "potential combinations among those checked",
                )}
              </p>
              {!!report.partial && (
                <p>
                  {t("עם מידע מלא · ", "Complete data · ")}
                  {report.compatible - report.partial}
                  {" · "}
                  {t("עם מידע חלקי · ", "Partial data · ")}
                  {report.partial}
                </p>
              )}
              {report.limited && (
                <p>
                  {t(
                    "הבדיקה הוגבלה ל־5,000 שילובים",
                    "Limited to 5,000 combinations",
                  )}
                </p>
              )}
            </div>
            {!!report.similar.length && (
              <>
                <h3>
                  {t("אותה קטגוריה וצבע בארון", "Same category and color")}
                </h3>
                {report.similar.map((id) => {
                  const item = byId.get(id);
                  return (
                    item && (
                      <div className="owned" key={id}>
                        <span>
                          <Picture item={item} />
                        </span>
                        <div>
                          {item.name}
                          <small>{statuses[item.status][lang]}</small>
                        </div>
                        {item.status === "available" && (
                          <button className="plain" onClick={() => useItem(id)}>
                            {t("לנסות במקום", "Style instead")}
                          </button>
                        )}
                      </div>
                    )
                  );
                })}
              </>
            )}
            {!!report.examples.length && (
              <h3>{t("אפשר לשלב עם", "Could pair with")}</h3>
            )}
            {report.examples.map((ids, i) => (
              <div className="owned" key={i}>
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
                <div>{ids.map((id) => byId.get(id)?.name).join(" · ")}</div>
              </div>
            ))}
            <small>
              {t(
                "בטווח אחוזים, הקצה העליון כולל גם אפשרויות עם מידע חסר. בדקנו צבעים, רשמיות וחום לפי הנתונים הזמינים. אלה שילובים עם הפריט המוצע, וחלקם עשויים להיות דומים ללוקים קיימים.",
                "The upper end includes partial matches. We compare available color, formality and warmth details. These possibilities may resemble looks you already own.",
              )}
            </small>
          </>
        )}
      </section>
    </div>
  );
}
