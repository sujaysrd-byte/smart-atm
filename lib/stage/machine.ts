import * as THREE from "three";
import { FONT, INK, NOTE_COLOURS, NOTE_VALUES, PORCELAIN, box, canvasTexture, clamp01, label, mesh, mix, noteGeometry, noteTexture, paint, smooth } from "./paint";

export interface MachineState {
  door: number; // 0 shut, 1 open
  drawers: number; // 0 inside, 1 pulled out
  swirl: number; // 0 notes float around the ATM, 1 all of them are in the cartridges
  big: number; // the ₹500 note, 0 in its cartridge, 1 held up
  small: [number, number, number]; // the three ₹200 notes
  alarm: number; // shakes the empty ₹100 cartridge
}
export interface Screen { title: string; value: string; note: string; tone: "idle" | "good" | "bad" }

const SWIRL_PER_KIND = 8;
const DRAWER_Y = [2.02, 1.52, 1.02, 0.52];
const SLOT = new THREE.Vector3(0, 2.83, 1.35);
const LIVE_NOTES = 12;
const dummy = new THREE.Object3D();

/** Printed on both sides, so a note seen from behind still reads the right way round. */
function noteMaterial(kind: number) {
  const material = new THREE.MeshStandardMaterial({ map: noteTexture(kind), side: THREE.DoubleSide, roughness: 0.62 });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>",
      "diffuseColor *= texture2D(map, gl_FrontFacing ? vMapUv : vec2(1.0 - vMapUv.x, vMapUv.y));");
  };
  return material;
}

export class Machine {
  readonly group = new THREE.Group();
  readonly live: THREE.Mesh[] = [];
  private readonly hinge = new THREE.Group();
  private readonly drawers: THREE.Group[] = [];
  private readonly swirl: THREE.InstancedMesh[] = [];
  private readonly big: THREE.Mesh;
  private readonly small: THREE.Mesh[];
  private readonly noteMaterials: THREE.Material[];
  private readonly screenCanvas: CanvasRenderingContext2D;
  private readonly screenTexture: THREE.CanvasTexture;
  private shown = "";

  constructor() {
    const white = paint(PORCELAIN, 0.32), ink = paint(INK, 0.38, 0.1), dark = paint("#100f2c", 0.7);
    const metal = paint("#b9bccb", 0.28, 0.8);
    const add = (...parts: THREE.Object3D[]) => this.group.add(...parts);

    // Lower cabinet, open at the front so the cartridges can slide out.
    add(mesh(box(0.16, 2.5, 1.9), white, -1.32, 1.25), mesh(box(0.16, 2.5, 1.9), white, 1.32, 1.25),
      mesh(box(2.7, 2.5, 0.14), dark, 0, 1.25, -0.86), mesh(box(2.8, 0.16, 1.9), ink, 0, 0.08), mesh(box(2.8, 0.14, 1.9), white, 0, 2.45));

    // Head, screen, shelf and keypad.
    add(mesh(box(2.8, 2.3, 1.5, 0.2), white, 0, 3.62, -0.2));
    const face = new THREE.Group();
    face.position.set(0, 3.78, 0.56);
    face.rotation.x = -0.14;
    face.add(mesh(box(2.4, 1.5, 0.14, 0.12), ink));
    const texture = canvasTexture(1024, 600, () => {});
    this.screenTexture = texture;
    this.screenCanvas = (texture.image as HTMLCanvasElement).getContext("2d")!;
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(2.14, 1.254), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
    glass.position.z = 0.075;
    face.add(glass);
    add(face);
    add(mesh(box(2.8, 0.2, 1.05, 0.09), ink, 0, 2.6, 0.72));
    const keys = new THREE.InstancedMesh(box(0.15, 0.06, 0.13, 0.025), paint("#ffffff", 0.4), 12);
    for (let i = 0; i < 12; i++) {
      dummy.position.set(0.55 + (i % 3) * 0.21, 2.72, 0.62 + Math.floor(i / 3) * 0.17);
      dummy.updateMatrix();
      keys.setMatrixAt(i, dummy.matrix);
    }
    keys.castShadow = true;
    add(keys, mesh(box(1.15, 0.06, 0.34, 0.03), metal, -0.45, 2.72, 0.98), mesh(box(1.0, 0.03, 0.1, 0.01), dark, -0.45, 2.76, 0.98));

    // Sign on top.
    add(mesh(box(2.8, 0.52, 1.1, 0.16), paint(NOTE_COLOURS[1], 0.4), 0, 5.0, -0.1));
    const sign = label("Smart ATM", { height: 0.42, weight: 800 });
    sign.position.set(0, 4.99, 0.46);
    add(sign);

    // Door, hinged on the left.
    this.hinge.position.set(-1.32, 1.3, 0.98);
    this.hinge.add(mesh(box(2.64, 2.3, 0.12, 0.08), white, 1.32, 0, 0), mesh(box(0.1, 0.62, 0.12, 0.05), ink, 2.38, 0, 0.1));
    const stripes = [0, 1, 2, 3].map((i) => mesh(box(0.34, 0.34, 0.03, 0.015), paint(NOTE_COLOURS[i]), 0.42 + i * 0.44, -0.72, 0.065));
    this.hinge.add(...stripes);
    add(this.hinge);

    // Cartridges.
    this.noteMaterials = NOTE_COLOURS.map((_, i) => noteMaterial(i));
    NOTE_COLOURS.forEach((colour, i) => {
      const drawer = new THREE.Group(), skin = paint(colour, 0.42);
      drawer.add(mesh(box(2.2, 0.06, 1.3, 0.02), skin, 0, -0.17), mesh(box(0.06, 0.36, 1.3, 0.02), skin, -1.08), mesh(box(0.06, 0.36, 1.3, 0.02), skin, 1.08),
        mesh(box(2.24, 0.4, 0.08, 0.03), skin, 0, 0, 0.66));
      const tag = label("₹" + NOTE_VALUES[i], { height: 0.36, weight: 800 });
      tag.position.set(-0.62, 0, 0.705);
      drawer.add(tag);
      drawer.position.y = DRAWER_Y[i];
      this.drawers.push(drawer);
      add(drawer);
    });

    const shape = noteGeometry();
    const hold = (kind: number) => { const n = mesh(shape, this.noteMaterials[kind]); add(n); return n; };
    this.big = hold(0);
    this.small = [hold(1), hold(1), hold(1)];
    for (let i = 0; i < LIVE_NOTES; i++) { const n = hold(0); n.visible = false; this.live.push(n); }

    this.noteMaterials.forEach((material) => {
      const notes = new THREE.InstancedMesh(shape, material, SWIRL_PER_KIND);
      notes.frustumCulled = false;
      notes.castShadow = true;
      this.swirl.push(notes);
      add(notes);
    });
  }

  screen({ title, value, note, tone }: Screen) {
    const key = title + value + note + tone;
    if (key === this.shown) return;
    this.shown = key;
    const c = this.screenCanvas;
    c.fillStyle = { idle: "#dfe9fb", good: "#c9f0dc", bad: "#ffd9cc" }[tone];
    c.fillRect(0, 0, 1024, 600);
    c.fillStyle = INK;
    c.font = `600 62px ${FONT}`;
    c.fillText(title, 64, 122);
    c.font = `800 ${value.length > 8 ? 130 : 200}px ${FONT}`;
    c.fillText(value, 56, 350);
    c.font = `500 58px ${FONT}`;
    c.fillText(note, 64, 500);
    this.screenTexture.needsUpdate = true;
  }

  update(s: MachineState, time: number) {
    this.hinge.rotation.y = -smooth(s.door) * 1.68;
    this.drawers.forEach((d, i) => {
      const out = smooth(s.drawers * 1.6 - i * 0.12);
      d.position.z = out * (0.62 + i * 0.28);
      d.position.x = i === 2 ? Math.sin(s.alarm * 40) * 0.05 * Math.sin(clamp01(s.alarm) * Math.PI) : 0;
    });
    this.updateSwirl(s, time);
    this.hold(this.big, 0, s.big, 2.05, 3.3);
    this.small.forEach((n, i) => this.hold(n, 1, s.small[i], 2 + (i - 1) * 0.16, 2.5 + i * 0.74, i));
  }

  /** Lifts one note from its cartridge to a spot in front of the ATM. */
  private hold(note: THREE.Mesh, drawer: number, t: number, x: number, y: number, stack = 0) {
    const from = this.drawers[drawer].position, e = smooth(t), arc = Math.sin(e * Math.PI);
    note.position.set(mix(from.x, x, e), mix(from.y - 0.1 + stack * 0.05, y, e), mix(from.z + 0.05, 2.35 + stack * 0.12, e) + arc * 0.9);
    note.rotation.set(mix(-Math.PI / 2, -0.08, e), arc * 0.35, mix(0, (stack - 1) * 0.07, e));
    note.visible = this.drawers[drawer].position.z > 0.02 || t > 0;
  }

  private updateSwirl(s: MachineState, time: number) {
    this.swirl.forEach((notes, kind) => {
      notes.visible = s.swirl < 1;
      if (!notes.visible) return;
      const into = this.drawers[kind].position;
      for (let i = 0; i < SWIRL_PER_KIND; i++) {
        const n = kind + i * 4, seed = n * 2.399;
        const e = smooth(s.swirl * 1.7 - (n / 32) * 0.7);
        const angle = seed + time * 0.1 + e * 2.4, radius = 2.7 + ((n * 7) % 11) * 0.2;
        dummy.position.set(
          mix(Math.cos(angle) * radius * (Math.cos(angle) < 0 ? 0.66 : 1), into.x, e), // closer in on the side with the headline
          mix(0.7 + ((n * 5) % 32) * 0.165 + Math.sin(time * 0.5 + seed) * 0.16, into.y, e),
          mix(Math.sin(angle) * radius * 0.9, into.z, e));
        dummy.rotation.set(mix(Math.sin(seed) * 0.7 + time * 0.16, -Math.PI / 2, e), mix(angle * 0.6, 0, e), mix(Math.cos(seed) * 0.6, 0, e));
        dummy.scale.setScalar(e > 0.97 ? 0.0001 : mix(0.82, 1, e));
        dummy.updateMatrix();
        notes.setMatrixAt(i, dummy.matrix);
      }
      notes.instanceMatrix.needsUpdate = true;
    });
  }

  /** Places live note `i` of `count` along its way out of the slot, t from 0 to 1. */
  poseLive(i: number, count: number, kind: number, t: number) {
    const note = this.live[i], e = smooth(t), spread = i - (count - 1) / 2;
    note.material = this.noteMaterials[kind];
    note.visible = t > 0;
    const step = Math.min(0.5, 2.3 / Math.max(1, count - 1)); // a cascade, so every value stays readable
    note.position.set(mix(-0.45, (i % 2 ? 0.16 : -0.1), e), mix(SLOT.y, 1.45 - spread * step, e) + Math.sin(e * Math.PI) * 0.8, mix(0.95, 2.1 + i * 0.05, e));
    note.rotation.set(mix(-Math.PI / 2, -0.12, e), 0, (i % 2 ? -0.05 : 0.04) * e);
  }

  hideLive() { this.live.forEach((n) => { n.visible = false; }); }
}
