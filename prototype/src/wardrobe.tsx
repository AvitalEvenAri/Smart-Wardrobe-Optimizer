import { Install, sessionChanged } from "./install";
import { useState, useEffect, useRef } from "react";
import {
  Camera,
  Plus,
  ImagePlus,
  Heart,
  LogOut,
  Sun,
  Moon,
  Search,
  Trash2,
  X,
  Upload,
  Check,
} from "lucide-react";
import { Logo, Editorial, ImageFilter } from "./visuals";

import { Shirt } from "lucide-react";
import {
  groups,
  statuses,
  type Fields,
  type Item,
  blank,
  fields,
  api,
  Picture,
  session,
} from "./closet";
import { Stylist } from "./stylist";
import { CropEditor } from "./crop";
import { Recognition, type PendingPhoto } from "./recognition";
function Preview({ file }: { file: File }) {
  const [url, set] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(file);
    set(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return <img src={url} alt="" />;
}
type Mode = "add" | "edit" | "import" | "delete" | "removePhoto";
export function WardrobeApp() {
  const [lang, language] = useState(
    localStorage.getItem("lang") === "en" ? 1 : 0,
  );
  const [dark, night] = useState(localStorage.getItem("dark") === "true");
  const t = (he: string, en: string) => (lang ? en : he);
  const [logged, login] = useState(false),
    [register, signup] = useState(false);
  const [styling, start] = useState<string | null>(null);
  const [items, set] = useState<Item[]>([]);
  const [busy, wait] = useState(true),
    [error, warn] = useState("");
  const [mode, show] = useState<Mode | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, select] = useState<Item>();
  const [draft, change] = useState(blank);
  const [files, queue] = useState<PendingPhoto[]>([]);
  const [auto, automate] = useState(false);
  const [cropping, crop] = useState(false);
  const suggested = useRef<Partial<Fields>>({});
  const chosenCategory = useRef(false);
  function replacePhotos(next: PendingPhoto[]) {
    const copy = { ...draft };
    for (const key of Object.keys(suggested.current) as (keyof Fields)[]) {
      if (
        copy[key] === suggested.current[key] &&
        !(key === "category" && chosenCategory.current)
      )
        Object.assign(copy, { [key]: blank[key] });
    }
    suggested.current = {};
    change(copy);
    queue(next);
  }
  function fill(patch: Partial<Fields>) {
    const next = { ...patch, name: patch.name || patch.subcategory || "" };
    const copy = { ...draft };
    for (const key of Object.keys(next) as (keyof Fields)[]) {
      if (
        (key === "category" && chosenCategory.current) ||
        copy[key] !== blank[key]
      )
        continue;
      Object.assign(copy, { [key]: next[key] });
      Object.assign(suggested.current, { [key]: next[key] });
    }
    change(copy);
  }
  function advance(remaining: PendingPhoto[]) {
    const patch = remaining[0]?.suggestion;
    suggested.current = patch
      ? { ...patch, name: patch.name || patch.subcategory || "" }
      : {};
    chosenCategory.current = false;
    queue(remaining);
    change({
      ...blank,
      ...patch,
      name: patch?.name || patch?.subcategory || "",
    });
    dialog.current?.scrollTo(0, 0);
  }
  const [summary, report] = useState<{
    new: number;
    duplicate_names: number;
    existing: number;
  }>();
  const [query, search] = useState(""),
    [cat, filter] = useState(""),
    [status, availability] = useState(""),
    [fav, favorites] = useState(false),
    [order, sort] = useState("new");
  const [notice, say] = useState("");
  function clear() {
    search("");
    filter("");
    availability("");
    favorites(false);
  }
  function close() {
    crop(false);
    suggested.current = {};
    chosenCategory.current = false;
    show(null);
    warn("");
    queue([]);
    select(undefined);
    report(undefined);
    change(blank);
  }
  function edit(item: Item) {
    select(item);
    change(fields(item));
    show("edit");
  }
  useEffect(() => {
    document.documentElement.dir = lang ? "ltr" : "rtl";
    document.documentElement.lang = lang ? "en" : "he";
    document.documentElement.dataset.theme = "Soft";
    document.documentElement.classList.toggle("night", dark);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute(
        "content",
        getComputedStyle(document.documentElement)
          .getPropertyValue("--page")
          .trim(),
      );
    localStorage.setItem("lang", lang ? "en" : "he");
    localStorage.setItem("dark", String(dark));
  }, [dark, lang]);
  useEffect(() => {
    if (mode) dialog.current?.showModal();
    else dialog.current?.close();
  }, [mode]);
  useEffect(() => {
    const timer = setTimeout(() => say(""), 3500);
    return () => clearTimeout(timer);
  }, [notice]);
  async function run(task: () => Promise<void>) {
    wait(true);
    warn("");
    try {
      await task();
    } catch (e) {
      if (e === 401) session.account = "";
      if (e === 401 && logged) {
        close();
        login(false);
        start(null);
        set([]);
        clear();
      }
      warn(
        e === 401
          ? logged
            ? t("החיבור הסתיים, יש להיכנס שוב", "Session ended. Sign in again")
            : t("פרטי הכניסה שגויים", "Invalid credentials")
          : e === 403
            ? t(
                "הגישה נדחתה. בדקו את קוד ההרשמה ואת כתובת האתר.",
                "Access denied. Check the registration code and site address.",
              )
            : e === 409
              ? t(
                  "השם תפוס או שקיימים נתונים סותרים",
                  "Name taken or conflicting records",
                )
              : e === 413
                ? t("הקובץ גדול מדי", "File too large")
                : e === 429
                  ? t("נסו שוב בעוד דקה", "Try again in a minute")
                  : e === 422
                    ? t(
                        "בדקו את השדות ואת סוג הקובץ",
                        "Check the fields and file format",
                      )
                    : t(
                        "הפעולה נכשלה. נסו שוב.",
                        "Could not complete this action. Try again.",
                      ),
      );
    } finally {
      wait(false);
    }
  }
  async function load() {
    session.account = (await api<{ id: string }>("me")).id;
    automate(localStorage.getItem("forma-photo-fill") === "true");
    const rows: Item[] = [];
    do {
      const page = await api<Item[]>("items?limit=100&offset=" + rows.length);
      rows.push(...page);
      if (page.length < 100) break;
    } while (true);
    set(rows);
    login(true);
  }
  useEffect(() => {
    void run(async () => {
      try {
        await load();
      } catch (e) {
        if (e !== 401) throw e;
      }
    });
  }, []);
  function save() {
    void run(async () => {
      const id = selected?.id;
      const path = id ? "items/" + id : "items";
      let updated: Item;
      if (files.length) {
        const data = new FormData();
        data.set("photo", files[0]);
        data.set("fields", JSON.stringify(draft));
        updated = await api(
          id ? path + "/photo" : path + "/with-photo",
          id ? "PUT" : "POST",
          data,
        );
      } else updated = await api(path, id ? "PUT" : "POST", draft);
      set(
        id
          ? items.map((i) => (i.id === id ? updated : i))
          : [updated, ...items],
      );
      if (!id) clear();
      if (files.length > 1) {
        advance(files.slice(1));
      } else {
        close();
        say(t("נשמר בארון", "Saved to closet"));
      }
    });
  }
  function transfer() {
    void run(async () => {
      const data = new FormData();
      data.set("source", files[0]);
      const result = await api<NonNullable<typeof summary>>(
        "imports/legacy?confirm=" + !!summary,
        "POST",
        data,
      );
      if (summary) {
        await load();
        clear();
        close();
        say(t("פריטים שנוספו", "Items imported") + " · " + result.new);
      } else report(result);
    });
  }
  const availableCount = items.filter((i) => i.status === "available").length;
  const visible = items.filter(
    (i) =>
      (!cat || cat === i.category) &&
      (!status || status === i.status) &&
      (!fav || i.favorite) &&
      [
        i.name,
        i.color,
        i.subcategory,
        i.secondary_color,
        i.pattern,
        i.style_tag,
        i.season,
        i.material,
        ...groups[i.category],
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
  );
  if (order === "name") visible.sort((a, b) => a.name.localeCompare(b.name));
  if (order === "worn")
    visible.sort((a, b) => b.legacy_usage_count - a.legacy_usage_count);
  if (order === "old") visible.reverse();
  const problem = error && <p role="alert">{error}</p>;
  const label = (key: keyof typeof groups) => groups[key][lang];
  const options = Object.keys(groups).map((k) => (
    <option key={k} value={k}>
      {label(k as keyof typeof groups)}
    </option>
  ));
  const stateOptions = Object.entries(statuses).map(([k, v]) => (
    <option key={k} value={k}>
      {v[lang]}
    </option>
  ));
  return (
    <div className="real">
      <ImageFilter />
      <header>
        <div className="container bar">
          <Logo />
          <div className="tools">
            <Install lang={lang} />
            <button onClick={() => language(1 - lang)}>
              {t("English", "עברית")}
            </button>
            <button
              aria-label={t("מצב תצוגה", "Change theme")}
              onClick={() => night(!dark)}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            {logged && (
              <button
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await api("session", "DELETE");
                    sessionChanged();
                    location.reload();
                  })
                }
              >
                <LogOut />
                {t("יציאה", "Sign out")}
              </button>
            )}
          </div>
        </div>
      </header>
      <main className="container">
        {!logged ? (
          <section className="gate">
            <div className="fashion" dir="ltr">
              <Editorial i={0} />
              <Editorial i={2} />
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                void run(async () => {
                  await api(register ? "register" : "login", "POST", {
                    ...Object.fromEntries(data),
                    locale: lang ? "en" : "he",
                  });
                  sessionChanged();
                  await load();
                });
              }}
            >
              <h1>{t("הארון האישי שלך", "Your own closet")}</h1>
              <p>
                {register
                  ? t("יצירת חשבון חדש", "Create an account")
                  : t("כניסה לחשבון האישי", "Sign in to your closet")}
              </p>
              <label>
                {t("שם משתמש", "Username")}
                <input
                  required
                  name="username"
                  autoComplete="username"
                  minLength={3}
                  maxLength={48}
                />
              </label>
              <label>
                {t("סיסמה", "Password")}
                <input
                  required
                  name="password"
                  type="password"
                  minLength={10}
                  maxLength={128}
                  autoComplete={register ? "new-password" : "current-password"}
                />
              </label>
              {register &&
                document.documentElement.hasAttribute("data-invite") && (
                  <label>
                    {t("קוד הרשמה פרטי", "Private registration code")}
                    <input
                      type="password"
                      name="invite"
                      required
                      autoComplete="off"
                      maxLength={256}
                    />
                  </label>
                )}
              {register && (
                <p>
                  {t(
                    "שם בן 3 תווים לפחות ללא רווחים וסיסמה בת 10 תווים לפחות.",
                    "At least 3 characters without spaces for your username and 10 for your password.",
                  )}
                </p>
              )}
              {problem}
              <button className="primary" disabled={busy}>
                {register
                  ? t("יצירת חשבון", "Create account")
                  : t("כניסה", "Sign in")}
              </button>
              <button
                className="plain"
                type="button"
                onClick={() => {
                  signup(!register);
                  warn("");
                }}
              >
                {register
                  ? t("כבר יש לי חשבון", "Back to sign in")
                  : t("הרשמה", "Register")}
              </button>
              <a href="/demo">{t("התנסות בארון לדוגמה", "Explore demo")}</a>
            </form>
          </section>
        ) : styling !== null ? (
          <>
            {problem}
            <Stylist
              {...{ items, lang, busy, run }}
              updateItem={(row) =>
                set((current) =>
                  current.map((v) => (v.id === row.id ? row : v)),
                )
              }
              initial={styling}
              back={() => {
                warn("");
                start(null);
              }}
            />
          </>
        ) : (
          <>
            <section className="welcome">
              <div className="closetSummary">
                <h1>{t("הארון שלי", "My closet")}</h1>
                <p>
                  {items.length === 1
                    ? t("פריט אחד", "1 item")
                    : items.length + " " + t("פריטים", "items")}{" "}
                  ·{" "}
                  {availableCount === 1
                    ? t("אחד זמין", "1 available")
                    : availableCount + " " + t("זמינים", "available")}
                </p>
              </div>
              <div className="actions">
                <button
                  className="secondary"
                  onClick={() => {
                    warn("");
                    start("");
                  }}
                >
                  {t("סטיילינג אישי", "Style studio")}
                </button>
                <button
                  className="primary"
                  onClick={() => {
                    warn("");
                    show("add");
                  }}
                >
                  <Plus />
                  {t("הוספת פריט", "Add item")}
                </button>
                <button
                  className="secondary"
                  onClick={() => {
                    warn("");
                    show("import");
                  }}
                >
                  <Upload />
                  {t("ייבוא", "Import")}
                </button>
                <a
                  className="secondary export"
                  href="/api/v1/export"
                  download="forma-closet.zip"
                >
                  {t("הורדת עותק אישי", "Download archive")}
                </a>
              </div>
              <div aria-hidden className="decoration" dir="ltr">
                <span
                  className="product extras"
                  style={{ backgroundPosition: "0 100%" }}
                />
                <span
                  className="product basics"
                  style={{ backgroundPosition: "100% 0" }}
                />
                <span
                  className="product basics"
                  style={{ backgroundPosition: "0 100%" }}
                />
              </div>
            </section>
            <div className="personalNav shortcuts">
              {[
                ["dna", t("היכרות · הסגנון שלי", "Meet your Style DNA")],
                ["chat", t("שיחה עם הסטייליסטית", "Stylist chat")],
                ["shop", t("לפני שקונים", "Before you buy")],
                ["inspiration", t("השראה", "Inspiration")],
                ["travel", t("תכנון נסיעה", "Travel planner")],
                ["calendar", t("יומן ותכנון", "Calendar")],
                ["insights", t("תובנות", "Insights")],
              ].map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => {
                    warn("");
                    start("#" + key);
                    window.scrollTo(0, 0);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            {!mode && problem}
            {!!items.length && (
              <>
                <div className="filters">
                  <label>
                    <Search />
                    <input
                      type="search"
                      placeholder={t(
                        "חיפוש לפי שם, צבע או סוג",
                        "Search name, color or type",
                      )}
                      value={query}
                      onChange={(e) => search(e.target.value)}
                    />
                  </label>
                  <select
                    aria-label={t("זמינות", "Availability")}
                    value={status}
                    onChange={(e) => availability(e.target.value)}
                  >
                    <option value="">{t("כל המצבים", "All statuses")}</option>
                    {stateOptions}
                  </select>
                  <select
                    aria-label={t("מיון", "Sort")}
                    value={order}
                    onChange={(e) => sort(e.target.value)}
                  >
                    <option value="new">{t("החדשים תחילה", "Newest")}</option>
                    <option value="old">{t("הישנים תחילה", "Oldest")}</option>
                    <option value="name">{t("לפי שם", "Name")}</option>
                    <option value="worn">{t("שימושי עבר", "Past use")}</option>
                  </select>
                  <button
                    aria-label={t("מועדפים", "Favorites")}
                    className="circle"
                    aria-pressed={fav}
                    onClick={() => favorites(!fav)}
                  >
                    <Heart fill={fav ? "currentColor" : "none"} />
                  </button>
                </div>
                <div className="chips">
                  {["", ...Object.keys(groups)].map((k) => (
                    <button
                      key={k}
                      aria-pressed={cat === k}
                      onClick={() => filter(k)}
                    >
                      {k ? label(k as keyof typeof groups) : t("הכול", "All")}
                    </button>
                  ))}
                </div>
              </>
            )}
            {!visible.length && (
              <section className="blank">
                <Shirt />
                <h2>
                  {items.length
                    ? t("אין התאמה", "No matches")
                    : t("נתחיל בבגד אהוב", "Start with a favorite")}
                </h2>
                {items.length ? (
                  <button className="plain" onClick={clear}>
                    {t("ניקוי מסננים", "Clear filters")}
                  </button>
                ) : (
                  <p>
                    {t(
                      "אפשר לצלם, לבחור תמונות או לייבא ארון קיים מקובץ JSON.",
                      "Take a photo, choose from your gallery or import a JSON wardrobe.",
                    )}
                  </p>
                )}
              </section>
            )}
            <div className="grid">
              {visible.map((i) => (
                <article className="card" key={i.id}>
                  <button onClick={() => edit(i)}>
                    <span className={"tile tint" + (parseInt(i.id[0], 16) % 5)}>
                      <Picture item={i} />
                    </span>
                    <strong>{i.name}</strong>
                    <small>
                      {[
                        i.subcategory || label(i.category),
                        i.color,
                        statuses[i.status][lang],
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </button>
                  <button
                    className="circle love"
                    aria-label={t("מועדף ", "Favorite ") + i.name}
                    aria-pressed={i.favorite}
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        const row = await api<Item>("items/" + i.id, "PUT", {
                          ...fields(i),
                          favorite: !i.favorite,
                        });
                        set(items.map((v) => (v.id === i.id ? row : v)));
                      })
                    }
                  >
                    <Heart fill={i.favorite ? "currentColor" : "none"} />
                  </button>
                </article>
              ))}
            </div>
          </>
        )}
      </main>
      <dialog
        ref={dialog}
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) cropping ? crop(false) : close();
        }}
      >
        <div className="sheet">
          <div className="sheetTitle">
            <h2>
              {cropping
                ? t("חיתוך תמונה", "Crop photo")
                : mode === "import"
                  ? t("ייבוא ארון", "Import wardrobe")
                  : selected
                    ? t("עריכת פריט", "Edit item")
                    : t("הוספת פריט", "Add item")}
            </h2>
            <button
              className="circle"
              disabled={busy}
              onClick={() => (cropping ? crop(false) : close())}
              aria-label={t("סגירה", "Close")}
            >
              <X />
            </button>
          </div>
          {mode === "import" ? (
            <>
              <p>
                {t(
                  "בחרי את קובץ הארון המקורי. הכפילויות לפי שם נשמרות. פריטים זהים שכבר יובאו יישארו ללא שינוי.",
                  "Choose your original JSON file. Same-name items stay separate. Identical imports are skipped.",
                )}
              </p>
              <input
                type="file"
                accept=".json"
                disabled={busy}
                onChange={(e) => {
                  queue(Array.from(e.target.files || []));
                  report(undefined);
                  warn("");
                }}
              />
              {summary && (
                <p>
                  {t("חדשים", "New")} {summary.new} · {t("קיימים", "Existing")}{" "}
                  {summary.existing} · {t("שמות חוזרים", "Repeated names")}{" "}
                  {summary.duplicate_names}
                </p>
              )}
              <button
                className="primary"
                disabled={busy || !files.length || summary?.new === 0}
                onClick={transfer}
              >
                {summary
                  ? t("אישור ייבוא", "Confirm import")
                  : t("בדיקת הקובץ", "Preview import")}
              </button>
            </>
          ) : mode === "delete" || mode === "removePhoto" ? (
            <>
              <p>
                {mode === "delete"
                  ? t(
                      "למחוק לצמיתות את הפריט והתמונה?",
                      "Permanently delete item and photo?",
                    )
                  : t("להסיר את התמונה בלבד?", "Remove photo only?")}
              </p>
              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const updated = await api<Item>(
                      "items/" +
                        selected!.id +
                        (mode === "removePhoto" ? "/photo" : ""),
                      "DELETE",
                    );
                    set(
                      updated
                        ? items.map((i) => (i.id === updated.id ? updated : i))
                        : items.filter((i) => i.id !== selected!.id),
                    );
                    close();
                  })
                }
              >
                {t("אישור מחיקה", "Confirm deletion")}
              </button>
              <button className="plain" onClick={() => show("edit")}>
                {t("ביטול", "Cancel")}
              </button>
            </>
          ) : (
            mode && (
              <>
                {cropping && files[0] && (
                  <CropEditor
                    file={files[0]}
                    lang={lang}
                    cancel={() => crop(false)}
                    done={(photo) => {
                      replacePhotos([photo, ...files.slice(1)]);
                      crop(false);
                    }}
                  />
                )}
                <form
                  hidden={cropping}
                  onSubmit={(e) => {
                    e.preventDefault();
                    save();
                  }}
                >
                  <fieldset disabled={busy}>
                    {files.length > 0 || selected?.photo_version ? (
                      <div className="portrait">
                        {files.length ? (
                          <Preview file={files[0]} />
                        ) : (
                          <Picture item={selected!} full />
                        )}
                        <div className="photoTools">
                          {files.length > 0 && (
                            <button
                              type="button"
                              className="secondary"
                              onClick={() => {
                                crop(true);
                                dialog.current?.scrollTo(0, 0);
                              }}
                            >
                              {t("חיתוך תמונה", "Crop photo")}
                            </button>
                          )}
                          <button
                            type="button"
                            className="plain"
                            onClick={() =>
                              files.length
                                ? files.length > 1
                                  ? advance(files.slice(1))
                                  : replacePhotos([])
                                : show("removePhoto")
                            }
                          >
                            {t("הסרת תמונה", "Remove photo")}
                          </button>
                        </div>
                      </div>
                    ) : null}
                    {files[0] && (
                      <Recognition
                        batch={
                          selected
                            ? undefined
                            : (crops) => advance([...crops, ...files.slice(1)])
                        }
                        file={files[0]}
                        auto={auto && !selected}
                        suggest={selected ? undefined : fill}
                        {...{ run, lang, items }}
                        apply={(patch, photo) => {
                          if (!selected) fill(patch);
                          else
                            change({
                              ...draft,
                              ...patch,
                              name: draft.name || patch.subcategory || "",
                            });
                          if (photo) queue([photo, ...files.slice(1)]);
                        }}
                      />
                    )}
                    {!selected && (
                      <>
                        <label className="autoPhoto">
                          <input
                            type="checkbox"
                            checked={auto}
                            onChange={(e) => {
                              automate(e.target.checked);
                              localStorage.setItem(
                                "forma-photo-fill",
                                String(e.target.checked),
                              );
                            }}
                          />
                          {t("מילוי אוטומטי מתמונה", "Auto-fill from photo")}
                        </label>
                        <small className="autoHint">
                          {t(
                            "בהפעלה, התמונה נשלחת לשרת Forma לזיהוי מיד עם הבחירה. לחיתוך פרטי כבו לפני בחירת תמונה. הבחירה נשמרת במכשיר.",
                            "When enabled, photos are sent to Forma for analysis on selection. Turn off before picking to crop privately. Remembered on this device.",
                          )}
                        </small>
                      </>
                    )}
                    <div className="picker">
                      {[false, true].map((camera) => (
                        <label key={String(camera)}>
                          {camera ? <Camera /> : <ImagePlus />}
                          {camera
                            ? t("צילום", "Camera")
                            : t("גלריה", "Gallery")}
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            capture={camera ? "environment" : undefined}
                            multiple={!camera && !selected}
                            onChange={(e) => {
                              const input = Array.from(e.target.files || []);
                              if (input.length) replacePhotos(input);
                              e.target.value = "";
                            }}
                          />
                        </label>
                      ))}
                    </div>
                    <p className="hint">
                      {files.length > 1
                        ? files.length +
                          t(
                            " תמונות בתור, פריט אחד לכל תמונה",
                            " photos queued, one item per photo",
                          )
                        : t(
                            "אפשר גם בלי תמונה · עד 12MB · JPG, PNG, WebP",
                            "Photo optional · 12MB max · JPG, PNG, WebP",
                          )}
                    </p>
                    <label>
                      {t("שם הפריט", "Item name")}
                      <input
                        required
                        maxLength={160}
                        value={draft.name}
                        onChange={(e) =>
                          change({ ...draft, name: e.target.value })
                        }
                      />
                    </label>
                    <div className="pairs">
                      <label>
                        {t("קטגוריה", "Category")}
                        <select
                          value={draft.category}
                          onChange={(e) => {
                            chosenCategory.current = true;
                            change({
                              ...draft,
                              category: e.target.value as Fields["category"],
                            });
                          }}
                        >
                          {options}
                        </select>
                      </label>
                      <label>
                        {t("תת־קטגוריה", "Subcategory")}
                        <input
                          maxLength={60}
                          value={draft.subcategory}
                          onChange={(e) =>
                            change({ ...draft, subcategory: e.target.value })
                          }
                        />
                      </label>
                      <label>
                        {t("צבע", "Color")}
                        <input
                          maxLength={80}
                          value={draft.color}
                          onChange={(e) =>
                            change({ ...draft, color: e.target.value })
                          }
                        />
                      </label>
                      <label>
                        {t("מצב", "Status")}
                        <select
                          value={draft.status}
                          onChange={(e) =>
                            change({
                              ...draft,
                              status: e.target.value as Fields["status"],
                            })
                          }
                        >
                          {stateOptions}
                        </select>
                      </label>
                      {(["weather", "formal_level"] as const).map((k) => (
                        <label key={k}>
                          {k === "weather"
                            ? t("מזג אוויר · קר עד חם", "Weather · cold to hot")
                            : t("רשמיות", "Formality")}
                          <select
                            value={draft[k] ?? ""}
                            onChange={(e) =>
                              change({
                                ...draft,
                                [k]: Number(e.target.value) || null,
                              })
                            }
                          >
                            <option value="">—</option>
                            {[1, 2, 3, 4, 5].map((n) => (
                              <option key={n}>{n}</option>
                            ))}
                          </select>
                        </label>
                      ))}
                    </div>
                    <details
                      className="attributes"
                      open={
                        !!(
                          draft.secondary_color ||
                          draft.pattern ||
                          draft.season ||
                          draft.style_tag
                        )
                      }
                    >
                      <summary>
                        {t(
                          "צבע נוסף, דוגמה, סגנון, עונה ובד",
                          "Second color, pattern, style, season and fabric",
                        )}
                      </summary>
                      <div className="pairs">
                        {(
                          [
                            "secondary_color",
                            "pattern",
                            "style_tag",
                            "season",
                            "material",
                          ] as const
                        ).map((k, n) => (
                          <label key={k}>
                            {
                              [
                                t("צבע נוסף", "Second color"),
                                t("דוגמה", "Pattern"),
                                t("סגנון", "Style"),
                                t("עונה", "Season"),
                                t("בד לפי התווית", "Fabric from label"),
                              ][n]
                            }
                            <input
                              value={draft[k]}
                              maxLength={60}
                              onChange={(e) =>
                                change({ ...draft, [k]: e.target.value })
                              }
                            />
                          </label>
                        ))}
                      </div>
                    </details>
                    <label className="worn">
                      <input
                        type="checkbox"
                        checked={draft.favorite}
                        onChange={(e) =>
                          change({ ...draft, favorite: e.target.checked })
                        }
                      />
                      {t("מועדף", "Favorite")}
                    </label>
                    <button disabled={!draft.name.trim()} className="primary">
                      <Check />
                      {files.length > 1
                        ? t("שמירה והמשך", "Save & next")
                        : t("שמירה", "Save")}
                    </button>
                    {selected?.status === "available" && (
                      <button
                        type="button"
                        className="secondary"
                        disabled={
                          files.length > 0 ||
                          JSON.stringify(fields(selected)) !==
                            JSON.stringify(draft)
                        }
                        onClick={() => {
                          start(selected.id);
                          close();
                        }}
                      >
                        {t("לוק עם הפריט הזה", "Style this item")}
                      </button>
                    )}
                    {selected && (
                      <button
                        type="button"
                        className="plain"
                        onClick={() => show("delete")}
                      >
                        <Trash2 />
                        {t("מחיקת פריט", "Delete item")}
                      </button>
                    )}
                  </fieldset>
                </form>
              </>
            )
          )}
          {problem}
          {busy && <progress />}
        </div>
      </dialog>
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </div>
  );
}
