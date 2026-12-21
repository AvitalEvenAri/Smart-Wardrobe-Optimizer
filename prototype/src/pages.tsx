import { useState } from "react";
import {
  ArrowLeft,
  ArrowRightLeft,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  Lock,
  LockOpen,
  Plus,
  Search,
  Shuffle,
  Trash2,
  Plane,
} from "lucide-react";
import { categories, holiday, keyOf, looks, toggle } from "./data";
import { useApp } from "./state";
import { Circle, Flatlay, Inspiration, Love, Product } from "./visuals";

function Tabs({
  labels,
  value,
  change,
}: {
  labels: string[];
  value: number;
  change: (i: number) => void;
}) {
  return (
    <div className="chips">
      {labels.map((label, i) => (
        <button key={i} aria-pressed={value === i} onClick={() => change(i)}>
          {label}
        </button>
      ))}
    </div>
  );
}
export function Closet() {
  const { t, tr, open, items, detail, favorites, favorite } = useApp();
  const [filter, setFilter] = useState(0);
  const [query, search] = useState("");
  const [liked, showLiked] = useState(false);
  const visible = items.filter(
    (item) =>
      (!filter || item.type === filter - 1) &&
      (!liked || favorites.includes(item.id)) &&
      item.name.join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <section className="page">
      <div className="pageTitle">
        <h1>
          {t("הארון שלי", "My closet")} <small>{items.length}</small>
        </h1>
        <button className="primary" onClick={() => open("add")}>
          <Plus />
          {t("הוספת פריט", "Add item")}
        </button>
      </div>
      <div className="search">
        <label>
          <Search />
          <input
            aria-label={t("חיפוש בארון", "Search your closet")}
            type="search"
            value={query}
            placeholder={t("חיפוש בארון", "Search your closet")}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <Circle
          label={t("מועדפים בלבד", "Favorites only")}
          active={liked}
          extra={liked ? "liked" : ""}
          click={() => showLiked(!liked)}
        >
          <Heart fill={liked ? "currentColor" : "none"} />
        </Circle>
      </div>
      <Tabs
        labels={[t("הכול", "All"), ...categories.map(tr)]}
        value={filter}
        change={setFilter}
      />
      <div className="grid">
        {visible
          .slice()
          .reverse()
          .map(({ id, name, type }) => (
            <article className="card" key={id}>
              <button onClick={() => detail(id)}>
                <span className={"tile tint" + (id % 5)}>
                  <Product id={id} />
                </span>
                <strong>{tr(name)}</strong>
                <small>{tr(categories[type])}</small>
              </button>
              <Love
                what={tr(name)}
                active={favorites.includes(id)}
                click={() => favorite(toggle(favorites, id))}
              />
            </article>
          ))}
      </div>
      {!visible.length && (
        <div className="blank">
          {t("לא נמצאו פריטים מתאימים", "No matching items")}
          <button
            className="plain"
            onClick={() => {
              setFilter(0);
              search("");
              showLiked(false);
            }}
          >
            {t("איפוס הסינון", "Clear filters")}
          </button>
        </div>
      )}
    </section>
  );
}
function Builder() {
  const {
    t,
    tr,
    edit,
    setEdit,
    items,
    locks,
    lock,
    isSaved,
    saveLook,
    plans,
    wear,
    setDay,
    open,
    detail,
    message,
  } = useApp();
  const worn = plans[0]?.worn && keyOf(plans[0].ids) === keyOf(edit);
  function remix() {
    const options = looks.map(({ ids }) => ids);
    const unlocked = edit
      .map((_, i) => i)
      .filter((i) => !locks.includes(edit[i]));
    const start = options.findIndex((ids) =>
      unlocked.every((i) => ids[i] === edit[i]),
    );
    for (let n = 1; n <= options.length; n++) {
      const candidate = options[(start + n) % options.length];
      const next = edit.map((id, i) =>
        locks.includes(id) || locks.includes(candidate[i])
          ? id
          : (candidate[i] ?? id),
      );
      if (new Set(next).size === next.length && keyOf(next) !== keyOf(edit)) {
        setEdit(next);
        return;
      }
    }
    message(
      t(
        "כדי ליצור שילוב אחר יש לשחרר נעילה",
        "Unlock an item to try another mix",
      ),
    );
  }
  return (
    <div className="builder">
      <div className="canvas">
        <Flatlay ids={edit} />
        <Love
          active={isSaved(edit)}
          click={() => saveLook(edit)}
          what={t("הלוק שלי", "My look")}
        />
        <button className="secondary" onClick={remix}>
          <Shuffle />
          {t("שילוב אחר", "Remix")}
        </button>
      </div>
      <div className="selection">
        <h2>{t("הפריטים בלוק", "In this look")}</h2>
        <p>
          {t(
            "נעלו פריטים שתרצו להשאיר ונסו שילוב אחר.",
            "Lock your keepers and try a new mix.",
          )}
        </p>
        {edit.map((id) => (
          <div className="row" key={id}>
            <button className="rowName" onClick={() => detail(id)}>
              <Product id={id} />
              {tr(items[id].name)}
            </button>
            <Circle
              label={t("נעילה · ", "Lock · ") + tr(items[id].name)}
              click={() => lock(toggle(locks, id))}
              active={locks.includes(id)}
            >
              {locks.includes(id) ? <Lock /> : <LockOpen />}
            </Circle>
            <Circle
              label={t("החלפה · ", "Swap · ") + tr(items[id].name)}
              click={() => {
                detail(id);
                open("swap");
              }}
            >
              <ArrowRightLeft />
            </Circle>
          </div>
        ))}
        <div className="actions">
          <button
            className="primary"
            disabled={worn}
            onClick={() => wear(edit)}
          >
            <Check />
            {worn
              ? t("נרשם ביומן", "Worn today")
              : t("אלבש היום", "Wear today")}
          </button>
          <button
            className="secondary"
            onClick={() => {
              setDay(1);
              open("schedule");
            }}
          >
            <CalendarPlus />
            {t("תכנון ביומן", "Schedule")}
          </button>
        </div>
      </div>
    </div>
  );
}
export function Style() {
  const { t, tab, setTab, saved, saveLook, build, title, boards } = useApp();
  return (
    <section className="page">
      <h1>{t("הסטייל שלי", "My style")}</h1>
      <Tabs
        labels={[
          t("יצירת לוק", "Builder"),
          t("שמורים", "Saved"),
          t("השראה", "Inspiration"),
        ]}
        value={tab}
        change={setTab}
      />
      {tab === 0 ? (
        <Builder />
      ) : tab === 2 ? (
        <Inspiration />
      ) : (
        <>
          {!saved.length && !boards.length && (
            <div className="blank">
              <Heart />
              {t(
                "לוקים ותמונות שסימנת בלב יופיעו כאן",
                "Looks and photos you heart will appear here",
              )}
              <button className="primary" onClick={() => setTab(2)}>
                {t("לגלריית ההשראה", "Explore inspiration")}
              </button>
            </div>
          )}
          {saved.length > 0 && (
            <div className="saved">
              {saved.map((ids, i) => (
                <article key={i}>
                  <button onClick={() => build(ids)}>
                    <span className="savedArt">
                      <Flatlay ids={ids} />
                    </span>
                    <strong>{title(ids)}</strong>
                  </button>
                  <Love what={title(ids)} click={() => saveLook(ids)} active />
                </article>
              ))}
            </div>
          )}
          {boards.length > 0 && (
            <>
              <h2 className="sub">{t("השראות שמורות", "Saved inspiration")}</h2>
              <Inspiration onlySaved />
            </>
          )}
        </>
      )}
    </section>
  );
}
export function Calendar() {
  const { t, day, date, setDay, plans, setPlans, build, title, open, plan } =
    useApp();
  const entry = plans[day];
  const start = Math.floor(day / 7) * 7;
  return (
    <section className="page">
      <h1>{t("יומן הלבוש", "Outfit planner")}</h1>
      <div className="weekHead">
        <Circle
          label={t("שבוע קודם", "Previous week")}
          click={() => setDay(day - 7)}
        >
          <ChevronRight className="flip" />
        </Circle>
        <h2>{date(day, { month: "long", year: "numeric" })}</h2>
        <Circle
          label={t("שבוע הבא", "Next week")}
          click={() => setDay(day + 7)}
        >
          <ChevronLeft className="flip" />
        </Circle>
        <button className="plain" onClick={() => setDay(0)}>
          {t("היום", "Today")}
        </button>
      </div>
      <div className="week">
        {Array.from({ length: 7 }, (_, i) => start + i).map((d) => (
          <button key={d} onClick={() => setDay(d)} aria-pressed={d === day}>
            {date(d, { weekday: "short" })}
            <strong>{date(d, { day: "numeric" })}</strong>
            <span className={plans[d] ? "marked" : ""} />
          </button>
        ))}
      </div>
      <div className="dayPanel">
        {entry && <Flatlay ids={entry.ids} />}
        <div>
          <p>{date(day)}</p>
          <h2>
            {entry
              ? entry.event || title(entry.ids)
              : t("עדיין אין לוק ליום הזה", "No look for this day yet")}
          </h2>
          {entry && (
            <p>
              {entry.worn ? t("נלבש", "Worn") : t("מתוכנן", "Planned")} ·{" "}
              {entry.ids.length} {t("פריטים", "items")}
            </p>
          )}
          <div className="actions">
            <button className="primary" onClick={() => open("schedule")}>
              <CalendarPlus />
              {entry
                ? t("עריכת התכנון", "Edit plan")
                : t("בחירת לוק", "Pick a look")}
            </button>
            {entry && day <= 0 && !entry.worn && (
              <button
                className="secondary"
                onClick={() => plan(entry.ids, day, entry.event, true)}
              >
                <Check />
                {t("לבשתי", "Worn")}
              </button>
            )}
            {entry && (
              <Circle
                label={t("הסרה מהיומן", "Remove plan")}
                click={() => {
                  const updated = { ...plans };
                  delete updated[day];
                  setPlans(updated);
                }}
              >
                <Trash2 />
              </Circle>
            )}
          </div>
          {entry && (
            <button className="plain" onClick={() => build(entry.ids)}>
              {t("פתיחה בסטיילינג", "Open in builder")}{" "}
              <ArrowLeft className="flip" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
export function Trips() {
  const { t, tr, date, packed, pack, items, build } = useApp();
  const ids = [...new Set(holiday.flatMap((i) => looks[i].ids))];
  return (
    <section className="page">
      <h1>{t("נסיעות", "Trips")}</h1>
      <div className="tripSummary">
        <div>
          <span>
            <Plane />
            {t("נסיעה לדוגמה · 3 ימים", "Sample trip · 3 days")}
          </span>
          <h2>{t("סוף שבוע ברומא", "A weekend in Rome")}</h2>
          <p>
            {date(7, { day: "numeric", month: "short" })} –{" "}
            {date(9, { day: "numeric", month: "short" })} ·{" "}
            {t("ללא תחזית", "Forecast unavailable")}
          </p>
        </div>
        <div>
          <b>
            {packed.length} / {ids.length} {t("פריטים נארזו", "items packed")}
          </b>
          <progress max={ids.length} value={packed.length} />
        </div>
      </div>
      <div className="itinerary">
        <div>
          <h2>{t("לוקים לדרך", "Daily looks")}</h2>
          {holiday.map((i, d) => (
            <button
              className="daily"
              key={i}
              onClick={() => build(looks[i].ids)}
            >
              <Flatlay ids={looks[i].ids} />
              <span>
                {date(d + 7, { weekday: "long" })}
                <strong>{tr(looks[i].name)}</strong>
              </span>
              <ArrowLeft className="flip" />
            </button>
          ))}
        </div>
        <div>
          <h2>{t("רשימת אריזה", "Packing list")}</h2>
          {ids.map((id) => (
            <label className="row" key={id}>
              <input
                type="checkbox"
                checked={packed.includes(id)}
                onChange={() => pack(toggle(packed, id))}
              />
              <Product id={id} />
              {tr(items[id].name)}
            </label>
          ))}
        </div>
      </div>
    </section>
  );
}
