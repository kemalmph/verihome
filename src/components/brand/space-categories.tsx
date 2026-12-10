import type { StringKey } from "@/lib/i18n/strings";

/**
 * The four kinds of space, as the homepage shows them (owner, 7 Dec 2026):
 * photo, icon and name. Shared with /for-operators, whose "space models"
 * section shows the same cards (owner, 10 Dec 2026) but keeps its own
 * description per card, written from the operator's side — so each page
 * supplies its own `desc` by `key`.
 */
export type SpaceCategoryKey = "cowork" | "hub" | "live" | "res";

export const SPACE_CATEGORIES: {
  key: SpaceCategoryKey;
  title: StringKey;
  img: string;
  alt: StringKey;
  icon: React.ReactNode;
}[] = [
  {
    key: "cowork",
    title: "eco.cat.cowork.t",
    img: "/images/home/eco-coworking.jpg",
    alt: "eco.cat.cowork.a",
    icon: <><path d="m24 5 19 10-19 10L5 15 24 5Z" /><path d="m5 24 19 10 19-10M5 33l19 10 19-10" /></>,
  },
  {
    key: "hub",
    title: "eco.cat.hub.t",
    img: "/images/home/model-creative-hub.jpg",
    alt: "eco.cat.hub.a",
    icon: <><circle cx="17" cy="15" r="7" /><path d="M4 40v-3a12 12 0 0 1 24 0v3M32 9a7 7 0 0 1 0 13M34 28a10 10 0 0 1 10 10v2" /></>,
  },
  {
    key: "live",
    title: "eco.cat.live.t",
    img: "/images/home/eco-coliving.webp",
    alt: "eco.cat.live.a",
    icon: <><path d="M5 22h38v20H5zM9 22V9h30v13M5 31h38M13 42v-7M35 42v-7" /><path d="M15 15h18" /></>,
  },
  {
    key: "res",
    title: "eco.cat.res.t",
    img: "/images/home/eco-residence.webp",
    alt: "eco.cat.res.a",
    icon: <path d="M5 42V19h15v23M20 42V7h14v35M34 42V14h9v28M10 25h5M10 32h5M25 14h4M25 22h4M25 30h4M25 37h4M38 21h1M38 29h1M38 36h1" />,
  },
];
