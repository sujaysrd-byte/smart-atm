import gsap from "gsap";

/** Chapter heights in screens. The page and the timeline both read these, so they stay in step. */
export const CHAPTERS = { hero: 1.2, cartridges: 1.8, greedy: 2.2, best: 2, table: 3.4, city: 3.4 } as const;

export type SceneName = "machine" | "table" | "city";
export const SCENES: readonly SceneName[] = ["machine", "table", "city"];
export const BACKDROP = { hero: "#cfc6f2", cartridges: "#b9e2ee", greedy: "#fbcf73", stuck: "#f49b7d", best: "#c4e6d8", table: "#242359", city: "#d3d8f0" };

export interface View { px: number; py: number; pz: number; tx: number; ty: number; tz: number; side: number }
export const VIEWS = {
  hero: { px: -3.6, py: 3.5, pz: 13.2, tx: 0, ty: 2.7, tz: 0, side: 0.2 },
  cartridges: { px: -3.3, py: 4.7, pz: 8.2, tx: 0, ty: 1.75, tz: 0.7, side: 0.2 },
  front: { px: -1.7, py: 3.6, pz: 12.6, tx: 0, ty: 2.75, tz: 0.6, side: 0.13 },
  tableHigh: { px: 0.4, py: 16.2, pz: 9.6, tx: -0.5, ty: 0, tz: 0, side: 0.225 },
  tableLow: { px: 5.4, py: 11.4, pz: 14, tx: -0.5, ty: 0.3, tz: 0, side: 0.225 },
  cityWide: { px: -3, py: 19, pz: 24, tx: 0, ty: 0.4, tz: 0, side: 0.22 },
  cityUrgent: { px: 3.4, py: 11.5, pz: 21.5, tx: 0.6, ty: 0.8, tz: 0.6, side: 0.22 },
  cityRoute: { px: -1.5, py: 21.5, pz: 19.5, tx: 0, ty: 0.2, tz: 0, side: 0.22 },
  atmLive: { px: 2.6, py: 3.4, pz: 13, tx: 0, ty: 2.7, tz: 0.4, side: -0.22 },
  cityLive: { px: 2, py: 19.5, pz: 21, tx: 0, ty: 0.3, tz: 0, side: 0.22 },
} satisfies Record<string, View>;

export const storyState = {
  ...VIEWS.hero,
  scene: 0, opacity: 1, door: 0, drawers: 0, swirl: 0, big: 0, a: 0, b: 0, c: 0, alarm: 0, rows: 0, trace: 0, drive: 0, route: 0, screen: 0,
};

/** One scrubbed timeline. Times are screens scrolled from the top of the page. */
export function buildStory(story: HTMLElement, backdrop: HTMLElement): gsap.core.Timeline {
  const start = { cartridges: 1.2, greedy: 3, best: 5.2, table: 7.2, city: 10.6 }, total = 14;
  const s = storyState;
  const tl = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: story, start: "top top", end: "bottom top", scrub: true } });
  const look = (view: View, at: number, duration: number) => tl.to(s, { ...view, duration, ease: "sine.inOut" }, at);
  const colour = (value: string, at: number, duration = 0.45) => tl.to(backdrop, { backgroundColor: value, duration }, at);
  const swapScene = (index: number, at: number, view: View) => tl
    .to(s, { opacity: 0, duration: 0.22 }, at).set(s, { scene: index, ...view }, at + 0.23).to(s, { opacity: 1, duration: 0.25 }, at + 0.28);

  tl.set(backdrop, { backgroundColor: BACKDROP.hero }, 0);
  tl.to(s, { swirl: 1, duration: 1.35 }, 0.2).to(s, { door: 1, duration: 0.7 }, 0.3).to(s, { drawers: 1, duration: 0.8 }, 0.75);
  look(VIEWS.cartridges, 0.35, 1.1);
  colour(BACKDROP.cartridges, 0.6);

  look(VIEWS.front, 2.2, 0.8);
  colour(BACKDROP.greedy, 2.4);
  tl.set(s, { screen: 1 }, 2.5).to(s, { big: 1, duration: 0.45 }, start.greedy + 0.1).set(s, { screen: 2 }, start.greedy + 0.5);
  colour(BACKDROP.stuck, start.greedy + 0.55, 0.25);
  tl.to(s, { alarm: 1, duration: 0.4 }, start.greedy + 0.6).set(s, { screen: 3 }, start.greedy + 0.95).to(s, { big: 0, duration: 0.45 }, 4.5);

  colour(BACKDROP.best, 4.65);
  tl.set(s, { screen: 1 }, 4.9);
  (["a", "b", "c"] as const).forEach((note, i) => tl.to(s, { [note]: 1, duration: 0.36 }, start.best - 0.05 + i * 0.2));
  tl.set(s, { screen: 4 }, start.best + 0.65);

  colour(BACKDROP.table, 6.45, 0.4);
  swapScene(1, 6.45, VIEWS.tableHigh);
  tl.to(s, { rows: 1, duration: 0.45 }, start.table - 0.1).to(s, { rows: 4, duration: 0.9 }, start.table + 0.95).to(s, { trace: 3, duration: 0.5 }, start.table + 1.85);
  look(VIEWS.tableLow, start.table + 0.7, 1.1);

  colour(BACKDROP.city, 9.95, 0.4);
  swapScene(2, 9.95, VIEWS.cityWide);
  look(VIEWS.cityUrgent, start.city - 0.1, 0.55);
  look(VIEWS.cityRoute, start.city + 0.65, 0.4);
  tl.set(s, { route: 1 }, start.city + 0.8).to(s, { drive: 1, duration: 0.6 }, start.city + 0.9)
    .set(s, { route: 2, drive: 0 }, start.city + 1.6).to(s, { drive: 1, duration: 0.65 }, start.city + 1.7);

  // Text steps inside the pinned chapters.
  story.querySelectorAll<HTMLElement>("[data-from]").forEach((step) => {
    const from = Number(step.dataset.from), to = Number(step.dataset.to);
    if (!step.matches("[data-first]")) tl.fromTo(step, { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.12 }, from);
    if (!step.matches("[data-last]")) tl.to(step, { opacity: 0, y: -26, duration: 0.12 }, to - 0.13);
  });
  tl.set({}, {}, total);
  return tl;
}
