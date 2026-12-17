// All content is fictional. No production wardrobe, weather or account is read.
export type Pair = [string, string];
export type Theme = "Studio" | "Soft" | "Bold";
export type Page = "today" | "closet" | "style" | "calendar" | "trips";
export type Item = { id: number; name: Pair; type: number; image?: string };
export const categories: Pair[] = [
  ["חולצות", "Tops"],
  ["מכנסיים וחצאיות", "Bottoms"],
  ["נעליים", "Shoes"],
  ["תיקים", "Bags"],
  ["אביזרים", "Accessories"],
  ["שכבות", "Layers"],
];
const pieces: [string, string, number][] = [
  ["חולצת פסים תכולה", "Blue striped shirt", 0],
  ["גופיית ריב לבנה", "White rib tank", 0],
  ["ג׳ינס בגזרה רחבה", "Wide-leg jeans", 1],
  ["תיק כתף חום", "Espresso shoulder bag", 3],
  ["סניקרס רטרו", "Retro trainers", 2],
  ["משקפי שמש אובליים", "Oval sunglasses", 4],
  ["בלייזר קאמל", "Camel blazer", 5],
  ["חולצת ספורט נייבי", "Navy jersey", 0],
  ["מכנסיים בגוון שמנת", "Ivory trousers", 1],
  ["קרדיגן אדום", "Cherry cardigan", 5],
  ["חצאית סאטן", "Satin midi skirt", 1],
  ["מוקסינים חומים", "Brown loafers", 2],
];
export const samples: Item[] = pieces.map(([he, en, type], id) => ({
  id,
  name: [he, en],
  type,
}));
export type Look = { name: Pair; note: Pair; ids: number[] };
export const looks: Look[] = [
  {
    name: ["קז׳ואל עירוני", "City casual"],
    note: [
      "חולצת פסים קלילה וג׳ינס רחב ליום שמשי בעיר. הסניקרס ישמרו על הנוחות עד הערב.",
      "Breezy stripes and relaxed denim for a sunny day in the city. Retro trainers keep it easy till evening.",
    ],
    ids: [0, 2, 4, 3, 5],
  },
  {
    name: ["בוקר בפגישה", "Office hours"],
    note: [
      "בלייזר בגוון חם מעל גופייה לבנה. אפשר להוריד שכבה כשיוצאים להפסקת צהריים.",
      "A warm camel blazer over a white tank. Lose a layer for a sunny lunch break.",
    ],
    ids: [1, 2, 11, 6, 5],
  },
  {
    name: ["קצב של סופ״ש", "Weekend pace"],
    note: [
      "חולצת ספורט בגזרה משוחררת ומכנסיים בהירים. נוח לרכיבה או לסיבוב בשוק.",
      "A relaxed jersey and easy ivory trousers for a bike ride or a stroll through the market.",
    ],
    ids: [7, 8, 4, 3, 5],
  },
  {
    name: ["נגיעה של אדום", "Cherry hour"],
    note: [
      "סאטן רך וקרדיגן בצבע דובדבן לקפה של אחר הצהריים שנמשך אל תוך הערב.",
      "Soft satin and a cherry cardigan for an afternoon coffee that turns into dinner.",
    ],
    ids: [1, 10, 11, 9, 3],
  },
  {
    name: ["קווים נקיים", "Clean lines"],
    note: [
      "בסיס בהיר ואביזרים כהים בהשראת מראה מונוכרומטי. המכנסיים הרחבים מוסיפים תנועה.",
      "Light layers with dark accents echo a monochrome silhouette. Wide legs bring movement.",
    ],
    ids: [1, 8, 11, 3, 5],
  },
];
export const cities: Pair[] = [
  ["תל אביב", "Tel Aviv"],
  ["ירושלים", "Jerusalem"],
  ["חיפה", "Haifa"],
];
export const holiday = [1, 2, 3];
export type Plan = { ids: number[]; event: string; worn: boolean };
export function dayAt(offset: number) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return d;
}
export const keyOf = (ids: number[]) =>
  [...ids].sort((a, b) => a - b).join("-");
export const toggle = <T>(list: T[], value: T) =>
  list.includes(value) ? list.filter((i) => i !== value) : [...list, value];
