import { createContext, useContext, useEffect, useState } from "react";
import {
  dayAt,
  looks,
  samples,
  keyOf,
  toggle,
  type Page,
  type Pair,
  type Plan,
  type Theme,
} from "./data";

type Sheet =
  | "design"
  | "profile"
  | "add"
  | "item"
  | "inspire"
  | "schedule"
  | "weather"
  | "swap"
  | "why";
export function useDemo() {
  const query = new URLSearchParams(location.search);
  const [lang, setLang] = useState(query.get("lang") === "en" ? 1 : 0);
  const [theme, setTheme] = useState<Theme>(
    query.get("theme") === "Studio"
      ? "Studio"
      : query.get("theme") === "Bold"
        ? "Bold"
        : "Soft",
  );
  const [dark, setDark] = useState(false);
  const [page, setPage] = useState<Page>("today");
  const [modal, open] = useState<Sheet | null>(null);
  const [items, setItems] = useState(samples);
  const [item, selectItem] = useState(0);
  const [index, setIndex] = useState(0);
  const [edit, setEdit] = useState(looks[0].ids);
  const [locks, lock] = useState<number[]>([]);
  const [saved, save] = useState<number[][]>([]);
  const [inspo, setInspo] = useState(1);
  const [boards, board] = useState<number[]>([]);
  const [favorites, favorite] = useState<number[]>([]);
  const [tab, setTab] = useState(0);
  const [plans, setPlans] = useState<Record<number, Plan>>({
    1: { ids: looks[1].ids, event: "", worn: false },
  });
  const [day, setDay] = useState(0);
  const [packed, pack] = useState<number[]>([]);
  const [city, setCity] = useState(0);
  const [toast, message] = useState("");
  const t = (he: string, en: string) => (lang ? en : he);
  const tr = (text: Pair) => text[lang];
  const date = (
    offset: number,
    options: Intl.DateTimeFormatOptions = {
      weekday: "long",
      day: "numeric",
      month: "long",
    },
  ) => dayAt(offset).toLocaleDateString(t("he-IL", "en-US"), options);
  const title = (ids: number[]) =>
    tr(
      looks.find((l) => keyOf(l.ids) === keyOf(ids))?.name ?? [
        "הלוק שלי",
        "My look",
      ],
    );
  const isSaved = (ids: number[]) => saved.some((s) => keyOf(s) === keyOf(ids));
  function saveLook(ids: number[]) {
    const exists = isSaved(ids);
    save(
      exists ? saved.filter((s) => keyOf(s) !== keyOf(ids)) : [ids, ...saved],
    );
    message(
      exists
        ? t("הוסר מהלוקים השמורים", "Removed from saved looks")
        : t("נוסף ללוקים השמורים", "Added to saved looks"),
    );
  }
  function go(p: Page, section = 0) {
    open(null);
    setPage(p);
    setTab(section);
    window.scrollTo(0, 0);
  }
  function build(ids: number[], fixed: number[] = []) {
    setEdit(ids);
    lock(fixed);
    go("style");
  }
  function startWith(id: number) {
    const match = looks.find((l) => l.ids.includes(id));
    const type = items[id].type;
    const base = looks[0].ids;
    const ids =
      match?.ids ??
      (base.some((i) => items[i].type === type)
        ? base.map((i) => (items[i].type === type ? id : i))
        : [...base, id]);
    build(ids, [id]);
  }
  function detail(id: number) {
    selectItem(id);
    open("item");
  }
  function inspire(i: number) {
    setInspo(i);
    open("inspire");
  }
  function plan(ids: number[], offset: number, event: string, worn: boolean) {
    setPlans({ ...plans, [offset]: { ids, event, worn } });
    open(null);
    message(
      worn
        ? t("הלבישה נרשמה ביומן", "Wear recorded in planner")
        : t("הלוק נוסף ליומן", "Outfit added to planner"),
    );
  }
  function wear(ids: number[]) {
    if (plans[0] && keyOf(plans[0].ids) !== keyOf(ids)) {
      setDay(0);
      open("schedule");
      return;
    }
    plan(ids, 0, plans[0]?.event ?? "", true);
  }
  function flipBoard(id: number) {
    board(toggle(boards, id));
  }
  useEffect(() => {
    document.documentElement.dir = lang ? "ltr" : "rtl";
    document.documentElement.lang = lang ? "en" : "he";
    document.documentElement.classList.toggle("night", dark);
    document.documentElement.dataset.theme = theme;
  }, [lang, dark, theme]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => message(""), 2600);
    return () => clearTimeout(timer);
  }, [toast]);
  return {
    lang,
    setLang,
    t,
    tr,
    theme,
    setTheme,
    dark,
    setDark,
    page,
    go,
    modal,
    open,
    items,
    setItems,
    item,
    detail,
    index,
    setIndex,
    edit,
    setEdit,
    locks,
    lock,
    saved,
    saveLook,
    isSaved,
    inspo,
    inspire,
    boards,
    flipBoard,
    favorites,
    favorite,
    tab,
    setTab,
    plans,
    setPlans,
    day,
    setDay,
    plan,
    wear,
    packed,
    pack,
    city,
    setCity,
    toast,
    message,
    date,
    title,
    build,
    startWith,
  };
}
export const Demo = createContext<ReturnType<typeof useDemo> | null>(null);
export const useApp = () => useContext(Demo)!;
