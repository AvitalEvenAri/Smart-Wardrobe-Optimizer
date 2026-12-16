import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  ChevronLeft,
  ImagePlus,
  Lock,
  Moon,
  Plus,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import {
  categories,
  cities,
  dayAt,
  keyOf,
  looks,
  toggle,
  type Theme,
} from "./data";
import { useApp } from "./state";
import { Circle, Editorial, Flatlay, Product } from "./visuals";

const directions: Theme[] = ["Studio", "Soft", "Bold"];
function Design() {
  const { t, theme, setTheme, open } = useApp();
  return (
    <div className="options">
      {directions.map((v, i) => (
        <button
          key={v}
          className="option"
          aria-pressed={theme === v}
          onClick={() => {
            setTheme(v);
            open(null);
          }}
        >
          <span className={"mini " + v}>
            <span>Aa</span>
            <Flatlay ids={looks[0].ids} />
          </span>
          <span>
            <b dir="ltr">Forma {v}</b>
            <small>
              {
                [
                  t("קולאז׳ חופשי על לילך", "Lilac & freeform collage"),
                  t("גוונים רכים וקווים עגולים", "Pastels & soft curves"),
                  t("צבע עז וטיפוגרפיה גרפית", "Graphic type & high contrast"),
                ][i]
              }
            </small>
          </span>
          {theme === v && <Check />}
        </button>
      ))}
    </div>
  );
}
function Profile() {
  const {
    t,
    dark,
    setDark,
    lang,
    setLang,
    open,
    favorites,
    saved,
    plans,
    items,
  } = useApp();
  return (
    <>
      <div className="profile">
        <Editorial i={2} />
        <h2>{t("מאיה", "Maya")}</h2>
        <p>{t("פרופיל לדוגמה", "Sample profile")}</p>
      </div>
      <div className="stats">
        {[
          items.length,
          saved.length,
          favorites.length,
          Object.values(plans).filter((p) => p.worn).length,
        ].map((n, i) => (
          <div key={i}>
            <strong>{n}</strong>
            {
              [
                t("פריטים", "Items"),
                t("לוקים", "Looks"),
                t("מועדפים", "Favorites"),
                t("לבישות", "Wears"),
              ][i]
            }
          </div>
        ))}
      </div>
      <div className="chips">
        {["עברית", "English"].map((v, i) => (
          <button key={i} aria-pressed={lang === i} onClick={() => setLang(i)}>
            {v}
          </button>
        ))}
      </div>
      <button className="setting" onClick={() => setDark(!dark)}>
        {dark ? <Sun /> : <Moon />}
        {dark
          ? t("מעבר למצב בהיר", "Light mode")
          : t("מעבר למצב כהה", "Dark mode")}
      </button>
      <button className="setting" onClick={() => open("design")}>
        <Sparkles />
        {t("בחירת עיצוב", "Choose design")}
      </button>
      <p className="hint">
        {t(
          "זהו אבטיפוס של Forma. כל השינויים נשמרים רק בלשונית ונמחקים ברענון.",
          "Forma prototype. Changes stay in this tab and reset when you reload.",
        )}
      </p>
    </>
  );
}
function Add() {
  const { t, tr, items, setItems, go, message } = useApp();
  const [image, setImage] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState(0);
  const [error, setError] = useState(false);
  const preview = useRef("");
  function pick(file?: File) {
    if (!file) return;
    setError(false);
    if (preview.current) URL.revokeObjectURL(preview.current);
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
      file.size > 12 * 1024 * 1024
    ) {
      setImage("");
      setError(true);
      return;
    }
    preview.current = URL.createObjectURL(file);
    setImage(preview.current);
  }
  useEffect(
    () => () => {
      if (preview.current) URL.revokeObjectURL(preview.current);
    },
    [],
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        preview.current = "";
        setItems([
          ...items,
          { id: items.length, type, name: [name.trim(), name.trim()], image },
        ]);
        go("closet");
        message(t("הפריט נוסף לארון ההדגמה", "Added to demo closet"));
      }}
    >
      {image && (
        <img
          className="preview"
          src={image}
          alt={t("תצוגה מקדימה", "Preview")}
          onError={() => {
            setError(true);
            setImage("");
          }}
        />
      )}
      <div className="picker">
        {[false, true].map((camera) => (
          <label key={String(camera)}>
            {camera ? <Camera /> : <ImagePlus />}
            {camera ? t("מצלמה", "Camera") : t("בחירת תמונה", "Choose photo")}
            <input
              type="file"
              capture={camera ? "environment" : undefined}
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => pick(e.target.files?.[0])}
            />
          </label>
        ))}
      </div>
      {error && (
        <p role="alert">
          {t(
            "יש לבחור תמונת JPG, PNG או WebP עד 12MB",
            "Choose a JPG, PNG or WebP image up to 12MB",
          )}
        </p>
      )}
      <p className="hint">
        {t(
          "התמונה נשארת בלשונית בלבד. בדמו אפשר גם להוסיף ידנית ללא תמונה.",
          "Photos stay in this tab only. You can also add an item without a photo.",
        )}
      </p>
      <label>
        {t("שם הפריט", "Item name")}
        <input
          required
          maxLength={56}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("למשל, ג׳ינס בהיר", "e.g. Light jeans")}
        />
      </label>
      <label>
        {t("קטגוריה", "Category")}
        <select value={type} onChange={(e) => setType(+e.target.value)}>
          {categories.map((c, i) => (
            <option value={i} key={i}>
              {tr(c)}
            </option>
          ))}
        </select>
      </label>
      <button className="primary" disabled={!name.trim()}>
        <Plus />
        {t("הוספה לארון", "Add to closet")}
      </button>
    </form>
  );
}
function Item() {
  const { t, tr, items, item, startWith, favorites, favorite } = useApp();
  const { name, type } = items[item];
  return (
    <div className="center">
      <div className={"tile tint" + (item % 5)}>
        <Product id={item} />
      </div>
      <h2>{tr(name)}</h2>
      <p>{tr(categories[type])}</p>
      <button className="primary" onClick={() => startWith(item)}>
        <Lock />
        {t("יצירת לוק עם הפריט", "Build around this item")}
      </button>
      <button
        className="plain"
        onClick={() => favorite(toggle(favorites, item))}
      >
        {favorites.includes(item)
          ? t("הסרה מהמועדפים", "Unfavorite")
          : t("הוספה למועדפים", "Add to favorites")}
      </button>
    </div>
  );
}
function Swap() {
  const { t, tr, items, item, locks, setEdit, edit, open } = useApp();
  const candidates = items.filter(
    (i) => i.type === items[item].type && !edit.includes(i.id),
  );
  if (locks.includes(item))
    return (
      <p>
        {t(
          "יש לפתוח את הנעילה כדי להחליף את הפריט.",
          "Unlock this piece before swapping it.",
        )}
      </p>
    );
  if (!candidates.length)
    return (
      <p>
        {t(
          "אין פריט נוסף בקטגוריה הזאת בארון.",
          "No other items in this category yet.",
        )}
      </p>
    );
  return (
    <div>
      {candidates.map((i) => (
        <button
          className="option"
          key={i.id}
          onClick={() => {
            setEdit(edit.map((id) => (id === item ? i.id : id)));
            open(null);
          }}
        >
          <Product id={i.id} />
          <b>{tr(i.name)}</b>
          <ChevronLeft className="flip" />
        </button>
      ))}
    </div>
  );
}
function Schedule() {
  const { t, day, date, edit, saved, plans, plan, page, index, title } =
    useApp();
  const [offset, setOffset] = useState(
    page === "calendar" ? day : page === "today" ? 0 : day,
  );
  const [chosen, choose] = useState(
    page === "today"
      ? looks[index].ids
      : page === "calendar"
        ? (plans[day]?.ids ?? edit)
        : edit,
  );
  const [event, setEvent] = useState(plans[offset]?.event ?? "");
  const [worn, setWorn] = useState(
    offset <= 0 && (page !== "calendar" || !!plans[offset]?.worn),
  );
  const options = [
    ...new Map(
      [
        chosen,
        edit,
        ...(plans[day] ? [plans[day].ids] : []),
        ...saved,
        ...looks.map((l) => l.ids),
      ].map((ids) => [keyOf(ids), ids]),
    ).values(),
  ];
  function dateKey(n: number) {
    const d = dayAt(n);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        plan(chosen, offset, event.trim(), worn);
      }}
    >
      <label>
        {t("תאריך", "Date")}
        <input
          type="date"
          required
          value={new Date(dateKey(offset)).toISOString().slice(0, 10)}
          onChange={(e) => {
            if (!Number.isFinite(e.target.valueAsNumber)) return;
            const d = (e.target.valueAsNumber - dateKey(0)) / 86400000;
            setOffset(d);
            setEvent(plans[d]?.event ?? "");
            setWorn(d <= 0 && !!plans[d]?.worn);
          }}
        />
      </label>
      <label>
        {t("אירוע (לא חובה)", "Occasion (optional)")}
        <input
          maxLength={64}
          value={event}
          onChange={(e) => setEvent(e.target.value)}
        />
      </label>
      <div className="lineup">
        {options.map((ids) => (
          <button
            type="button"
            key={keyOf(ids)}
            aria-pressed={keyOf(chosen) === keyOf(ids)}
            onClick={() => choose(ids)}
          >
            <Flatlay ids={ids} />
            {title(ids)}
          </button>
        ))}
      </div>
      {offset <= 0 && (
        <label className="worn">
          <input
            type="checkbox"
            checked={worn}
            onChange={() => setWorn(!worn)}
          />
          {t("לבשתי את הלוק", "I wore this look")}
        </label>
      )}
      <p className="hint">
        {plans[offset]
          ? t(
              "השמירה תחליף את הלוק בתאריך הזה.",
              "Saving replaces the existing entry for this date.",
            )
          : date(offset)}
      </p>
      <button className="primary">
        <Check />
        {t("שמירה ביומן", "Save to planner")}
      </button>
    </form>
  );
}
function Inspire() {
  const { t, tr, inspo, build } = useApp();
  return (
    <div className="center">
      <div className="compare">
        <Editorial i={inspo - 1} />
        <Flatlay ids={looks[inspo].ids} />
      </div>
      <h2>{tr(looks[inspo].name)}</h2>
      <p>
        {t(
          "פרשנות לדוגמה מתוך הארון, בהשראת ",
          "A sample closet interpretation inspired by ",
        )}
        {
          [
            t("השכבות והג׳ינס", "tailoring with denim"),
            t("הניגוד בין נייבי לשמנת", "navy and cream contrast"),
            t("השילוב בין קרדיגן אדום לסאטן", "red knits with satin"),
            t(
              "הקווים הנקיים. במקום השמלה השחורה בחרנו בסיס בהיר",
              "clean lines. A light base stands in for the black dress",
            ),
          ][inspo - 1]
        }
        .
      </p>
      <button className="primary" onClick={() => build(looks[inspo].ids)}>
        <Sparkles />
        {t("פתיחה בסטיילינג", "Open in builder")}
      </button>
    </div>
  );
}
function Weather() {
  const { t, tr, city, setCity, open } = useApp();
  return (
    <>
      <p>
        {t(
          "מזג האוויר להמחשה בלבד. בחירת עיר משנה את התצוגה, ללא גישה למיקום או לתחזית חיה.",
          "Sample conditions only. Changing the city updates the display without location access or a live forecast.",
        )}
      </p>
      {cities.map((c, i) => (
        <button
          key={i}
          className="option"
          aria-pressed={city === i}
          onClick={() => {
            setCity(i);
            open(null);
          }}
        >
          {tr(c)}
          <b dir="ltr">{[24, 20, 22][i]}°C</b>
        </button>
      ))}
    </>
  );
}
function Why() {
  const { t, tr, items, index, detail } = useApp();
  return (
    <>
      <p>
        {t(
          "לוק לדוגמה מתוך הארון. לחיצה על פריט תפתח את הפרטים שלו.",
          "A sample outfit from your closet. Select any piece to see its details.",
        )}
      </p>
      {looks[index].ids.map((i) => (
        <button key={i} className="row rowName" onClick={() => detail(i)}>
          <Product id={i} />
          {tr(items[i].name)}
        </button>
      ))}
    </>
  );
}
export function Sheet() {
  const { modal, t, open } = useApp();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, [modal]);
  if (!modal) return null;
  const [title, Content] = (
    {
      design: [t("בחירת עיצוב", "Choose design"), Design],
      profile: [t("הגדרות", "Settings"), Profile],
      add: [t("הוספת פריט", "Add item"), Add],
      item: [t("פרטי הפריט", "Item details"), Item],
      inspire: [t("מההשראה לארון", "From inspiration to closet"), Inspire],
      swap: [t("החלפת פריט", "Swap item"), Swap],
      weather: [t("מזג אוויר לדוגמה", "Sample weather"), Weather],
      schedule: [t("תכנון הלוק", "Plan a look"), Schedule],
      why: [t("הלוק של היום", "Look of the day"), Why],
    } as const
  )[modal];
  return (
    <dialog
      ref={dialog}
      aria-labelledby="sheet-title"
      onCancel={() => open(null)}
      onClick={(e) => {
        if (e.target === dialog.current) open(null);
      }}
    >
      <div className="sheet">
        <div className="sheetTitle">
          <h2 id="sheet-title">{title}</h2>
          <Circle label={t("סגירה", "Close")} click={() => open(null)}>
            <X />
          </Circle>
        </div>
        <Content />
      </div>
    </dialog>
  );
}
