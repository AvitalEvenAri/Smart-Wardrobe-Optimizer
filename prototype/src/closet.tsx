import { Shirt, Footprints, ShoppingBag, Glasses } from "lucide-react";
export const groups = {
  Top: ["חולצות", "Tops"],
  Bottom: ["מכנסיים וחצאיות", "Bottoms"],
  Dress: ["שמלות", "Dresses"],
  Outerwear: ["שכבות", "Outerwear"],
  Footwear: ["נעליים", "Footwear"],
  Bag: ["תיקים", "Bags"],
  Accessory: ["אביזרים", "Accessories"],
  Activewear: ["ספורט", "Activewear"],
  Swimwear: ["בגדי ים", "Swimwear"],
  Other: ["אחר", "Other"],
};
export const statuses = {
  available: ["זמין", "Available"],
  laundry: ["בכביסה", "Laundry"],
  unavailable: ["לא זמין", "Unavailable"],
};
export type Fields = {
  name: string;
  color: string;
  category: keyof typeof groups;
  secondary_color: string;
  pattern: string;
  style_tag: string;
  season: string;
  material: string;
  subcategory: string;
  status: keyof typeof statuses;
  favorite: boolean;
  weather: number | null;
  formal_level: number | null;
  volume: number | null;
};
export type Item = Fields & {
  id: string;
  photo_version: string | null;
  legacy_usage_count: number;
  price_minor: number | null;
  currency: string;
};
export const blank: Fields = {
  name: "",
  color: "",
  category: "Top",
  secondary_color: "",
  pattern: "",
  style_tag: "",
  season: "",
  material: "",
  subcategory: "",
  status: "available",
  favorite: false,
  weather: null,
  formal_level: null,
  volume: null,
};
export function fields(row: Item): Fields {
  return Object.fromEntries(
    Object.keys(blank).map((k) => [k, row[k as keyof Fields]]),
  ) as Fields;
}
const root = "/api/v1/";
export const session = { account: "" };
export async function api<T>(
  path: string,
  method = "GET",
  body?: object,
): Promise<T> {
  const multi = body instanceof FormData;
  const response = await fetch(root + path, {
    method,
    headers: {
      "X-Forma": "1",
      ...(session.account ? { "X-Account": session.account } : {}),
      ...(!multi && body ? { "Content-Type": "application/json" } : {}),
    },
    body: multi ? body : JSON.stringify(body),
  });
  if (!response.ok) throw response.status;
  return response.status === 204 ? (undefined as T) : response.json();
}
export function Picture({
  item,
  full = false,
}: {
  item: Item;
  full?: boolean;
}) {
  const Icon =
    item.category === "Footwear"
      ? Footprints
      : item.category === "Bag"
        ? ShoppingBag
        : item.category === "Accessory"
          ? Glasses
          : Shirt;
  return item.photo_version ? (
    <img
      loading="lazy"
      src={
        root +
        "items/" +
        item.id +
        "/photo?thumb=" +
        !full +
        "&v=" +
        item.photo_version
      }
      alt={item.name}
    />
  ) : (
    <Icon className="placeholder" />
  );
}
