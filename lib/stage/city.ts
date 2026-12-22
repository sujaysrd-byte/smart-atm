import * as THREE from "three";
import { ATMS, NODES, ROADS, type Route } from "../network";
import { INK, NOTE_COLOURS, PORCELAIN, box, label, mesh, paint, smooth } from "./paint";

const SPOTS: readonly [number, number][] = [[-5.2, 0.4], [0, -3.1], [-1.9, 2.7], [3.6, 3.5], [5.2, -1.3]]; // V0, A1..A4
const TANK = 1.7;
const BUILDINGS = 190;

const at = (node: number, y = 0) => new THREE.Vector3(SPOTS[node][0], y, SPOTS[node][1]);
const nearRoad = (p: THREE.Vector3) => ROADS.some((r) => {
  const line = new THREE.Line3(at(r.u), at(r.v));
  return line.closestPointToPoint(p, true, new THREE.Vector3()).distanceTo(p) < 0.78;
}) || SPOTS.some((_, i) => at(i).distanceTo(p) < 1.35);

export class City {
  readonly group = new THREE.Group();
  private readonly fills: THREE.Mesh[] = [];
  private readonly tags: THREE.Mesh[] = [];
  private readonly levelTags: (THREE.Mesh | null)[] = [null, null, null, null];
  private readonly roads: { id: string; line: THREE.Mesh; barrier: THREE.Mesh; tag: THREE.Mesh }[] = [];
  private readonly van = new THREE.Group();
  private levels = [0.18, 0.64, 0.1, 0.22];
  private path: number[] = [];

  constructor() {
    const ground = mesh(new THREE.CircleGeometry(13, 72), paint("#cfd3e6", 0.95), 0, -0.06, 0);
    ground.rotation.x = -Math.PI / 2;
    ground.castShadow = false;
    this.group.add(ground);
    this.addBuildings();
    for (const road of ROADS) this.addRoad(road);
    this.addVault();
    ATMS.forEach((_, i) => this.addAtm(i));
    this.addVan();
    this.setLevels(this.levels);
  }

  private addBuildings() {
    const blocks = new THREE.InstancedMesh(box(1, 1, 1, 0.05), paint("#ffffff", 0.8), BUILDINGS);
    const dummy = new THREE.Object3D(), tint = new THREE.Color();
    let placed = 0;
    for (let i = 1; placed < BUILDINGS && i < 3000; i++) {
      const radius = Math.sqrt((i * 0.7548777) % 1) * 12.2, angle = ((i * 0.5698403) % 1) * Math.PI * 2;
      dummy.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      if (nearRoad(dummy.position)) continue;
      const h = 0.25 + ((i * 37) % 17) / 17 * (0.5 + radius * 0.07);
      dummy.scale.set(0.45 + ((i * 13) % 7) * 0.05, h, 0.45 + ((i * 11) % 7) * 0.05);
      dummy.position.y = h / 2 - 0.06;
      dummy.updateMatrix();
      blocks.setMatrixAt(placed, dummy.matrix);
      blocks.setColorAt(placed, tint.set(["#e6e8f4", "#dcdff0", "#eeeef8", "#d5d0ee"][i % 4]));
      placed++;
    }
    blocks.count = placed;
    blocks.castShadow = blocks.receiveShadow = true;
    this.group.add(blocks);
  }

  private addRoad({ id, u, v, cost }: (typeof ROADS)[number]) {
    const a = at(u), b = at(v), middle = a.clone().lerp(b, 0.5), length = a.distanceTo(b);
    const strip = (width: number, y: number, color: string) => {
      const m = mesh(new THREE.BoxGeometry(length, 0.03, width), paint(color, 0.8), middle.x, y, middle.z);
      m.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
      m.castShadow = false;
      return m;
    };
    const line = strip(0.24, 0.02, "#ffffff"), base = strip(0.62, -0.02, "#7f83a8");
    const barrier = mesh(box(0.24, 0.5, 0.95, 0.05), paint("#e2542f"), middle.x, 0.25, middle.z);
    barrier.rotation.y = line.rotation.y;
    barrier.visible = false;
    const tag = label(String(cost), { background: "#ffffff", height: 0.62, weight: 800 });
    tag.position.set(middle.x, 0.85, middle.z);
    this.tags.push(tag);
    this.roads.push({ id, line, barrier, tag });
    this.group.add(base, line, barrier, tag);
  }

  private addVault() {
    const p = at(0), vault = new THREE.Group();
    const door = mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.16, 40), paint(NOTE_COLOURS[1], 0.35, 0.2), 0, 0.75, 0.68);
    door.rotation.x = Math.PI / 2;
    const wheel = mesh(new THREE.TorusGeometry(0.24, 0.045, 10, 30), paint(PORCELAIN), 0, 0.75, 0.8);
    vault.add(mesh(box(1.6, 1.5, 1.3, 0.14), paint(INK, 0.4), 0, 0.72), door, wheel);
    vault.position.copy(p);
    const tag = label("Vault", { color: "#ffffff", background: INK, height: 0.74 });
    tag.position.set(p.x, 2.15, p.z);
    this.tags.push(tag);
    this.group.add(vault, tag);
  }

  private addAtm(i: number) {
    const p = at(i + 1);
    const base = mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.16, 40), paint(INK, 0.4), p.x, 0.06, p.z);
    const fill = mesh(new THREE.CylinderGeometry(0.42, 0.42, 1, 40), paint(NOTE_COLOURS[1], 0.4), p.x, 0, p.z);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, TANK, 40, 1, true),
      new THREE.MeshStandardMaterial({ color: "#ffffff", transparent: true, opacity: 0.32, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false }));
    glass.position.set(p.x, 0.14 + TANK / 2, p.z);
    const cap = mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.1, 40), paint(PORCELAIN), p.x, 0.19 + TANK, p.z);
    this.fills.push(fill);
    this.group.add(base, fill, glass, cap);
  }

  private addVan() {
    this.van.add(mesh(box(0.92, 0.52, 0.52, 0.08), paint(PORCELAIN, 0.35), -0.12, 0.42), mesh(box(0.36, 0.38, 0.5, 0.1), paint(NOTE_COLOURS[1], 0.4), 0.5, 0.34),
      mesh(box(0.94, 0.12, 0.54, 0.02), paint(INK), -0.12, 0.34));
    const wheel = new THREE.CylinderGeometry(0.12, 0.12, 0.58, 20), rubber = paint("#15143a", 0.8);
    for (const x of [-0.38, 0.4]) { const w = mesh(wheel, rubber, x, 0.13); w.rotation.x = Math.PI / 2; this.van.add(w); }
    this.van.scale.setScalar(1.15);
    this.group.add(this.van);
  }

  setLevels(levels: number[]) {
    this.levels = levels;
    levels.forEach((level, i) => {
      this.fillTo(i, level);
      const text = `${ATMS[i].area} ${Math.round(level * 100)}%`, old = this.levelTags[i];
      if (old?.userData.text === text) return;
      if (old) {
        this.group.remove(old);
        this.tags.splice(this.tags.indexOf(old), 1);
        const m = old.material as THREE.MeshBasicMaterial;
        m.map?.dispose(); m.dispose(); old.geometry.dispose();
      }
      const tag = label(text, { color: "#ffffff", background: INK, height: 0.74 });
      tag.userData.text = text;
      tag.position.set(SPOTS[i + 1][0], 2.6, SPOTS[i + 1][1]);
      this.levelTags[i] = tag;
      this.tags.push(tag);
      this.group.add(tag);
    });
  }

  private fillTo(i: number, level: number) {
    const h = Math.max(0.02, level * TANK), fill = this.fills[i];
    fill.scale.y = h;
    fill.position.y = 0.14 + h / 2;
    (fill.material as THREE.MeshStandardMaterial).color.set(level < 0.25 ? "#ee6b45" : NOTE_COLOURS[3]);
  }

  setClosed(ids: readonly string[]) {
    for (const road of this.roads) { road.barrier.visible = ids.includes(road.id); road.tag.visible = !road.barrier.visible; }
  }

  /** Colours the roads of a route. The van drives along the same path. */
  setRoute(route: Pick<Route, "path"> | null, colour = "#ff7a1a") {
    this.path = route?.path ?? [];
    const used = new Set(this.path.slice(1).map((node, i) => [NODES[this.path[i]], NODES[node]].sort().join("-")));
    for (const road of this.roads) {
      const on = used.has(road.id.split("-").sort().join("-"));
      (road.line.material as THREE.MeshStandardMaterial).color.set(on ? colour : "#ffffff");
      road.line.scale.z = on ? 1.9 : 1;
      road.line.scale.y = on ? 2.4 : 1;
    }
  }

  update(drive: number, camera: THREE.Camera) {
    for (const tag of this.tags) tag.quaternion.copy(camera.quaternion);
    const points = this.path.length > 1 ? this.path.map((n) => at(n)) : [at(0), at(2)];
    const lengths = points.slice(1).map((p, i) => p.distanceTo(points[i]));
    let left = smooth(drive) * lengths.reduce((a, b) => a + b, 0), i = 0;
    while (i < lengths.length - 1 && left > lengths[i]) left -= lengths[i++];
    const a = points[i], b = points[i + 1];
    this.van.position.lerpVectors(a, b, Math.min(1, left / lengths[i]));
    this.van.position.y = 0.05;
    const heading = -Math.atan2(b.z - a.z, b.x - a.x), turn = heading - this.van.rotation.y;
    this.van.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * 0.22;
    this.van.visible = drive > 0.001;
  }
}
