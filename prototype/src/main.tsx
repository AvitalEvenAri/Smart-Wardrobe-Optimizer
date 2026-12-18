import { createRoot } from "react-dom/client";
import { useRef } from "react";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CloudSun,
  House,
  Palette,
  Plane,
  Plus,
  Shirt,
  SlidersHorizontal,
  Sparkles,
  WandSparkles,
} from "lucide-react";
import { cities, keyOf, looks, type Page } from "./data";
import { Demo, useApp, useDemo } from "./state";
import {
  Logo,
  Sun,
  Flatlay,
  Circle,
  Love,
  Editorial,
  ImageFilter,
  Inspiration,
} from "./visuals";
import { Closet, Style, Calendar, Trips } from "./pages";
import { Sheet } from "./sheets";
import "./style.css";
import "./views.css";
import "./responsive.css";

function Navigation() {
  const { t, go, open, page, theme } = useApp();
  const links = [
    ["today", House, t("היום", "Today")],
    ["closet", Shirt, t("הארון שלי", "Closet")],
    ["style", WandSparkles, t("סטיילינג", "Styling")],
    ["calendar", CalendarDays, t("יומן", "Planner")],
    ["trips", Plane, t("נסיעות", "Trips")],
  ] as const;
  const nav = (mobile: boolean) => (
    <nav className={mobile ? "mobileNav" : "desktopNav"}>
      {links.map(([key, Icon, label], i) => (
        <div key={key}>
          {mobile && i === 2 && (
            <button
              className="mobileAdd"
              aria-label={t("הוספה", "Add")}
              onClick={() => open("add")}
            >
              <Plus />
            </button>
          )}
          <button
            onClick={() => go(key)}
            aria-current={page === key ? "page" : undefined}
          >
            <Icon />
            {mobile && key === "closet" ? t("ארון", "Closet") : label}
          </button>
        </div>
      ))}
    </nav>
  );
  return (
    <>
      <header>
        <div className="container bar">
          <button onClick={() => go("today")} aria-label="Forma">
            <Logo />
          </button>
          {nav(false)}
          <div className="tools">
            <button className="primary add" onClick={() => open("add")}>
              <Plus />
              {t("הוספת פריט", "Add item")}
            </button>
            <button
              className="themeButton"
              onClick={() => open("design")}
              aria-label={t("בחירת עיצוב", "Choose design")}
              title={t("בחירת עיצוב", "Choose design")}
            >
              <Palette />
              <span>{theme}</span>
            </button>
            <button
              className="avatar"
              onClick={() => open("profile")}
              aria-label={t("פרופיל והגדרות", "Profile and settings")}
            >
              <Editorial i={2} />
            </button>
          </div>
        </div>
      </header>
      {nav(true)}
    </>
  );
}

function Weather() {
  const { tr, city, open, t } = useApp();
  return (
    <button
      className="weather"
      title={t("מזג אוויר לדוגמה", "Sample weather")}
      aria-label={
        t("מזג אוויר לדוגמה · ", "Sample weather · ") +
        tr(cities[city]) +
        " " +
        [24, 20, 22][city] +
        "°C"
      }
      onClick={() => open("weather")}
    >
      <CloudSun size={28} />
      <strong dir="ltr">{[24, 20, 22][city]}°</strong>
      <i />
      <span>{tr(cities[city])}</span>
    </button>
  );
}

function Hero() {
  const {
    t,
    tr,
    lang,
    index,
    setIndex,
    isSaved,
    saveLook,
    build,
    plans,
    wear,
    open,
  } = useApp();
  const { ids, name, note } = looks[index];
  const start = useRef([0, 0]);
  const step = (delta: number) =>
    setIndex((index + delta + looks.length) % looks.length);
  const worn = plans[0]?.worn && keyOf(plans[0].ids) === keyOf(ids);
  return (
    <section
      aria-label={t("הלוק של היום", "Look of the day")}
      className={"hero look" + index}
      onTouchStart={(e) => {
        const { clientX, clientY } = e.touches[0];
        start.current = [clientX, clientY];
      }}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - start.current[0];
        if (
          Math.abs(dx) > 65 &&
          Math.abs(dx) >
            1.6 * Math.abs(e.changedTouches[0].clientY - start.current[1])
        )
          step(Math.sign(dx) * (lang ? -1 : 1));
      }}
    >
      <div className="story">
        <button className="eyebrow" onClick={() => open("why")}>
          <Sparkles />
          {t("הלוק של היום", "Look of the day")}
        </button>
        <div className="storyText" key={index} aria-live="polite">
          <h2>
            {tr(name)}
            <svg aria-hidden viewBox="0 0 200 20" fill="none">
              <path
                d="M4 13Q86 -1 196 9Q101 6 31 17"
                stroke="currentColor"
                strokeWidth="5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </h2>
          <p>{tr(note)}</p>
        </div>
        <div className="actions">
          <button className="primary" disabled={worn} onClick={() => wear(ids)}>
            <Check />
            {worn
              ? t("נרשם ביומן", "Worn today")
              : t("אלבש היום", "Wear today")}
          </button>
          <button className="secondary" onClick={() => build(ids)}>
            <SlidersHorizontal />
            {t("עריכת הלוק", "Edit look")}
          </button>
        </div>
        <div className="pager">
          <Circle label={t("לוק קודם", "Previous look")} click={() => step(-1)}>
            <ChevronRight />
          </Circle>
          <div className="dots">
            {looks.map((l, i) => (
              <button
                key={i}
                aria-label={tr(l.name)}
                aria-current={i === index ? "true" : undefined}
                onClick={() => setIndex(i)}
              />
            ))}
          </div>
          <Circle label={t("לוק הבא", "Next look")} click={() => step(1)}>
            <ChevronLeft />
          </Circle>
        </div>
      </div>
      <div className="showcase" key={index}>
        <Flatlay ids={ids} interactive />
      </div>
      <Love click={() => saveLook(ids)} active={isSaved(ids)} what={tr(name)} />
    </section>
  );
}
function Home() {
  const { t, date, go } = useApp();
  return (
    <div className="home">
      <div className="greeting">
        <div>
          <h1>
            {t("בוקר טוב, מאיה", "Good morning, Maya")} <Sun />
          </h1>
          <p>{date(0)}</p>
        </div>
        <Weather />
      </div>
      <Hero />
      <div className="sectionTitle">
        <h2>{t("השראה בשבילך", "Style inspiration")}</h2>
        <button onClick={() => go("style", 2)}>
          {t("לכל ההשראות", "View all")}
          <ArrowLeft className="flip" />
        </button>
      </div>
      <Inspiration />
    </div>
  );
}
const pages: Record<Page, () => React.JSX.Element> = {
  today: Home,
  closet: Closet,
  style: Style,
  calendar: Calendar,
  trips: Trips,
};
function App() {
  const demo = useDemo();
  const View = pages[demo.page];
  return (
    <Demo.Provider value={demo}>
      <ImageFilter />
      <Navigation />
      <main className="container">
        <View />
      </main>
      <footer className="container">
        <span>
          {demo.t(
            "אבטיפוס · נתוני דוגמה בלבד · רענון מאפס שינויים",
            "Prototype · Sample data · Reload to reset",
          )}
        </span>
        <button onClick={() => demo.setLang(1 - demo.lang)}>
          {demo.t("English", "עברית")}
        </button>
      </footer>
      {demo.modal && <Sheet />}
      {demo.toast && (
        <div className="toast" role="status">
          <Check />
          {demo.toast}
        </div>
      )}
    </Demo.Provider>
  );
}
createRoot(document.getElementById("root")!).render(
  document.documentElement.hasAttribute("data-live") ? (
    <WardrobeApp />
  ) : (
    <App />
  ),
);
import { WardrobeApp } from "./wardrobe";
import "./wardrobe.css";
