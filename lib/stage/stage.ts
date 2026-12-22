import gsap from "gsap";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { ATMS, cashIn } from "../network";
import { bridge } from "./bridge";
import { City } from "./city";
import { Machine, type Screen } from "./machine";
import { SCENES, VIEWS, storyState, type SceneName, type View } from "./story";
import { Table } from "./table";

export type Mode = "story" | "atm" | "city";

const STORY_SCREENS: readonly Screen[] = [
  { title: "Welcome", value: "₹", note: "Scroll to open", tone: "idle" },
  { title: "Withdraw", value: "₹600", note: "Checking the cartridges", tone: "idle" },
  { title: "Still to pay", value: "₹100", note: "Looking for a ₹100 note", tone: "bad" },
  { title: "Sorry", value: "No cash", note: "Cannot pay ₹600", tone: "bad" },
  { title: "Take your cash", value: "₹600", note: "3 notes", tone: "good" },
];
const STORY_ROUTES = [null, { path: [0, 1, 4] }, { path: [0, 2, 1, 4] }] as const; // BFS, then Dijkstra
const START_LEVELS = ATMS.map((a) => cashIn(a.start) / cashIn(a.full));
const MAX_PIXEL_RATIO = 1.75, SLOW_FRAME_MS = 26, SAMPLE_FRAMES = 50;

export class Stage {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 120);
  private readonly machine = new Machine();
  private readonly table = new Table();
  private readonly city = new City();
  private readonly pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  private readonly still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private readonly live = { opacity: 1, drive: 0 };
  private mode: Mode = "story";
  private narrow = false;
  private width = 1;
  private height = 1;
  private shownRoute: unknown = undefined;
  private slow = 0;
  private frames = 0;
  private swap: gsap.core.Timeline | null = null;
  private pay: gsap.core.Timeline | null = null;
  paused = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    const pmrem = new THREE.PMREMGenerator(this.renderer), room = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(room, 0.04).texture;
    this.scene.environmentIntensity = 0.62;
    pmrem.dispose();

    const sun = new THREE.DirectionalLight("#fff4e2", 2.3);
    sun.position.set(-6, 13, 9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 34 });
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 5;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ color: "#1b1a45", opacity: 0.2 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.machine.group.add(floor);
    this.scene.add(sun, this.machine.group, this.table.group, this.city.group);

    addEventListener("resize", this.resize);
    addEventListener("pointermove", this.move, { passive: true });
    this.resize();
  }

  /** Prepares the later scenes while the first one is already on screen, so scrolling into them does not stutter. */
  async warm() {
    const target = new THREE.WebGLRenderTarget(4, 4);
    for (const group of [this.table.group, this.city.group]) {
      group.visible = true;
      await this.renderer.compileAsync(group, this.camera, this.scene);
      group.traverse((o) => {
        const material = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
        if (material?.map) this.renderer.initTexture(material.map);
      });
      // One draw to a tiny target uploads the geometry and shadow shaders.
      this.show(group === this.table.group ? "table" : "city");
      this.renderer.setRenderTarget(target);
      this.renderer.render(this.scene, this.camera);
      this.renderer.setRenderTarget(null);
      await new Promise((next) => setTimeout(next, 60));
    }
    target.dispose();
  }

  private readonly resize = () => {
    this.width = innerWidth;
    this.height = this.canvas.clientHeight || innerHeight;
    this.narrow = this.width < 900;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.slow ? 1 : MAX_PIXEL_RATIO));
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    // Keep the same width in view on tall screens.
    const base = Math.tan(THREE.MathUtils.degToRad(16));
    this.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.min(base * 2.2, base * Math.max(1, 1.02 / this.camera.aspect))));
  };

  private readonly move = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    this.pointer.x = e.clientX / this.width - 0.5;
    this.pointer.y = e.clientY / this.height - 0.5;
  };

  private show(name: SceneName) {
    this.machine.group.visible = name === "machine";
    this.table.group.visible = name === "table";
    this.city.group.visible = name === "city";
  }

  private look(v: View, notes = 0) {
    const p = this.pointer;
    p.sx += (p.x - p.sx) * 0.05;
    p.sy += (p.y - p.sy) * 0.05;
    const sway = this.still ? 0 : 1;
    const aside = this.narrow ? notes * 0.75 : 0; // keeps notes held beside the ATM on a phone screen
    this.camera.position.set(v.px + aside + p.sx * 1.5 * sway, v.py - p.sy * 0.9 * sway, v.pz);
    this.camera.lookAt(v.tx + aside, v.ty, v.tz);
    const x = this.narrow ? 0 : -v.side * this.width, y = this.narrow ? 0.22 * this.height : 0;
    this.camera.setViewOffset(this.width, this.height, x, y, this.width, this.height);
  }

  readonly render = (seconds: number, deltaMs: number) => {
    if (this.paused) return;
    this.watchSpeed(deltaMs);
    const time = this.still ? 0 : seconds;
    if (this.mode === "story") this.renderStory(time); else this.renderLive(time);
    this.renderer.render(this.scene, this.camera);
  };

  private renderStory(time: number) {
    const s = storyState, name = SCENES[Math.round(s.scene)];
    this.show(name);
    this.look(s, Math.max(s.big, s.a));
    this.canvas.style.opacity = s.opacity.toFixed(3);
    if (name === "machine") {
      this.machine.hideLive();
      this.machine.screen(STORY_SCREENS[Math.round(s.screen)]);
      this.machine.update({ ...s, small: [s.a, s.b, s.c] }, time);
    } else if (name === "table") {
      this.table.update(s.rows, s.trace);
      this.table.group.position.y = Math.sin(time * 0.7) * 0.05;
    } else {
      this.useRoute(STORY_ROUTES[Math.round(s.route)], s.route === 1 ? "#8d92bd" : "#ff7a1a");
      this.city.setLevels(START_LEVELS);
      this.city.setClosed([]);
      this.city.update(s.drive, this.camera);
    }
  }

  private renderLive(time: number) {
    this.canvas.style.opacity = this.live.opacity.toFixed(3);
    if (this.mode === "atm") {
      this.show("machine");
      this.look(VIEWS.atmLive);
      this.machine.screen(bridge.screen);
      this.machine.update({ door: 0, drawers: 0, swirl: 1, big: 0, small: [0, 0, 0], alarm: 0 }, time);
    } else {
      this.show("city");
      this.look(VIEWS.cityLive);
      this.useRoute(bridge.route, "#ff7a1a");
      this.city.setLevels(bridge.levels ?? START_LEVELS);
      this.city.setClosed(bridge.closed);
      this.city.update(Math.max(0.002, this.live.drive), this.camera);
    }
  }

  private useRoute(route: { readonly path: readonly number[] } | null, colour: string) {
    if (route === this.shownRoute) return;
    this.shownRoute = route;
    this.city.setRoute(route && { path: [...route.path] }, colour);
  }

  /** Drops the resolution once if the device cannot keep up. */
  private watchSpeed(ms: number) {
    if (this.slow || ms > 200) return;
    this.frames = ms > SLOW_FRAME_MS ? this.frames + 1 : Math.max(0, this.frames - 1);
    if (this.frames > SAMPLE_FRAMES) { this.slow = 1; this.resize(); }
  }

  go(mode: Mode) {
    this.swap?.kill(); // a scene change that has not happened yet must not happen later
    if (mode === "story") { this.mode = mode; return; }
    if (this.mode === "story") { this.live.opacity = 0; this.mode = mode; }
    if (mode === this.mode) { this.swap = gsap.timeline().to(this.live, { opacity: 1, duration: 0.45 }); return; }
    this.swap = gsap.timeline().to(this.live, { opacity: 0, duration: 0.22 }).add(() => { this.mode = mode; this.live.drive = 0; }).to(this.live, { opacity: 1, duration: 0.45 });
  }

  /** Sends the paid notes out of the slot. `counts` follows ₹500, ₹200, ₹100, ₹50. */
  payOut(counts: readonly number[]) {
    this.clearNotes();
    const kinds = counts.flatMap((n, kind) => Array<number>(n).fill(kind)).slice(0, this.machine.live.length);
    const step = this.still ? 0 : 0.13;
    this.pay = gsap.timeline();
    kinds.forEach((kind, i) => {
      const at = { t: 0 };
      this.pay!.to(at, {
        t: 1, duration: this.still ? 0.01 : 0.95, ease: "power2.out",
        onUpdate: () => this.machine.poseLive(i, kinds.length, kind, at.t),
      }, i * step);
    });
  }

  clearNotes() { this.pay?.kill(); this.pay = null; this.machine.hideLive(); }

  /** Drives the van along the current route. */
  drive(): Promise<void> {
    return new Promise((done) => {
      gsap.killTweensOf(this.live, "drive");
      gsap.fromTo(this.live, { drive: 0 }, { drive: 1, duration: this.still ? 0.01 : 2.4, ease: "none", onComplete: done, onInterrupt: done });
    });
  }

  dispose() {
    removeEventListener("resize", this.resize);
    removeEventListener("pointermove", this.move);
    this.clearNotes();
    this.swap?.kill();
    gsap.killTweensOf(this.live);
    this.renderer.dispose();
  }
}
