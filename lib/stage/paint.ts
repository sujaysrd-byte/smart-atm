import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export const FONT = '"Anek Latin Variable", sans-serif';
export const INK = "#1b1a45";
export const PORCELAIN = "#f6f5fb";
export const NOTE_COLOURS = ["#87908a", "#f5a623", "#9c8fdb", "#2fa9c9"] as const; // ₹500, ₹200, ₹100, ₹50
export const NOTE_VALUES = [500, 200, 100, 50] as const;

export function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** An invented note design: a wave lattice, a rosette and a large value. Not a copy of real currency. */
export function noteTexture(kind: number) {
  const colour = NOTE_COLOURS[kind], value = "₹" + NOTE_VALUES[kind];
  return canvasTexture(768, 338, (c) => {
    c.fillStyle = colour;
    c.fillRect(0, 0, 768, 338);
    c.fillStyle = "rgba(255,255,255,.34)";
    c.fillRect(20, 20, 728, 298);
    c.lineWidth = 1.4;
    c.strokeStyle = colour;
    for (let k = 0; k < 26; k++) {
      c.beginPath();
      for (let x = 20; x <= 748; x += 6) {
        const y = 169 + Math.sin(x / 58 + k * 0.24) * (22 + k * 4.6) * Math.cos(x / 240);
        if (x === 20) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.stroke();
    }
    c.save();
    c.translate(590, 169);
    c.fillStyle = "rgba(255,255,255,.8)";
    c.beginPath(); c.arc(0, 0, 112, 0, 7); c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 1.3;
    for (let k = 0; k < 30; k++) { c.rotate(Math.PI / 15); c.beginPath(); c.ellipse(0, 46, 24, 56, 0, 0, 7); c.stroke(); }
    c.restore();
    c.fillStyle = INK;
    c.font = `800 176px ${FONT}`;
    c.textBaseline = "middle";
    c.fillText(value, 48, 186);
  });
}

export function noteGeometry() {
  const g = new THREE.PlaneGeometry(1.5, 0.66, 14, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / 1.5 + 0.5) * Math.PI) * 0.07);
  g.computeVertexNormals();
  return g;
}

export const box = (w: number, h: number, d: number, r = 0.08) => new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2, h / 2, d / 2));

export const paint = (color: THREE.ColorRepresentation, roughness = 0.45, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

export function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}

export interface LabelOptions { color?: string; background?: string; height?: number; weight?: number }

/** Text on a transparent plane, `height` world units tall. */
export function label(text: string, { color = INK, background, height = 0.4, weight = 700 }: LabelOptions = {}) {
  const probe = document.createElement("canvas").getContext("2d")!;
  probe.font = `${weight} 84px ${FONT}`;
  const pad = background ? 34 : 8;
  const w = Math.ceil(probe.measureText(text).width) + pad * 2, h = 128;
  const texture = canvasTexture(w, h, (c) => {
    if (background) { c.fillStyle = background; c.beginPath(); c.roundRect(0, 0, w, h, 40); c.fill(); }
    c.font = `${weight} 84px ${FONT}`;
    c.fillStyle = color;
    c.textBaseline = "middle";
    c.fillText(text, pad, h / 2 + 8);
  });
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false });
  return new THREE.Mesh(new THREE.PlaneGeometry((height * w) / h, height), material);
}

export const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
export const smooth = (n: number) => { const t = clamp01(n); return t * t * (3 - 2 * t); };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
