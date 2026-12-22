import * as THREE from "three";
import { NOTE_COLOURS, box, label, mesh, mix, paint, smooth } from "./paint";

// best[] for ₹600 with one ₹500 and three ₹200, one row per bundle (slide 11, checked by the engine tests).
const ROWS = [
  [0, -1, -1, -1, -1, -1, -1],
  [0, -1, -1, -1, -1, 1, -1],
  [0, -1, 1, -1, -1, 1, -1],
  [0, -1, 1, -1, 2, 1, 3],
];
const ROW_NAMES = ["Start", "1 × ₹500", "1 × ₹200", "2 × ₹200"];
const TRACE = [[3, 6], [2, 2], [0, 0]]; // ₹600, then ₹200, then ₹0
const GAP = 1.12, BASE = 0.16, STEP = 0.42;

export class Table {
  readonly group = new THREE.Group();
  private readonly cells: { tile: THREE.Mesh; text: THREE.Mesh | null; row: number; col: number; height: number }[] = [];
  private readonly rowNames: THREE.Mesh[] = [];
  private readonly glow = new THREE.Color("#ffd166");

  constructor() {
    const shape = box(1, 1, 1, 0.07);
    const place = (m: THREE.Mesh, col: number, row: number) => { m.position.set((col - 3) * GAP, 0, (row - 1.5) * GAP); return m; };
    ROWS.forEach((values, row) => {
      const name = place(label(ROW_NAMES[row], { color: "#ffffff", height: 0.46, weight: 600 }), -1.35, row);
      name.rotation.x = -Math.PI / 2;
      this.rowNames.push(name);
      this.group.add(name);
      values.forEach((value, col) => {
        const changed = row > 0 && value !== ROWS[row - 1][col];
        const colour = value < 0 ? "#34336b" : changed ? NOTE_COLOURS[row === 1 ? 0 : 1] : "#e9e7f7";
        const tile = place(mesh(shape, paint(colour, 0.5)), col, row);
        const text = value < 0 ? null : place(label(String(value), { height: 0.62, weight: 800 }), col, row);
        if (text) { text.rotation.x = -Math.PI / 2; this.group.add(text); }
        this.group.add(tile);
        this.cells.push({ tile, text, row, col, height: BASE + Math.max(0, value) * STEP });
      });
    });
    for (let col = 0; col <= 6; col++) {
      const head = place(label("₹" + col * 100, { color: "#ffffff", height: 0.4, weight: 600 }), col, -0.95);
      head.rotation.x = -Math.PI / 2;
      this.group.add(head);
    }
  }

  /** `filled` runs from 0 to 4 rows, `trace` from 0 to 3 cells. */
  update(filled: number, trace: number) {
    this.rowNames.forEach((name, row) => { (name.material as THREE.Material).opacity = smooth(filled - row + 0.2); });
    for (const { tile, text, row, col, height } of this.cells) {
      const e = smooth((filled - row) * 1.7 - col * 0.1);
      const step = TRACE.findIndex(([r, c]) => r === row && c === col);
      const lit = step < 0 ? 0 : smooth(trace - step);
      const h = Math.max(0.001, mix(0, height, e)) + lit * 0.35;
      tile.visible = e > 0;
      tile.scale.set(1, h, 1);
      tile.position.y = h / 2 - (1 - e) * 0.6;
      const skin = tile.material as THREE.MeshStandardMaterial;
      skin.emissive = this.glow;
      skin.emissiveIntensity = lit * 0.75;
      if (text) { text.visible = e > 0.6; text.position.y = tile.position.y + h / 2 + 0.012; }
    }
  }
}
