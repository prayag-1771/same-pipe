// The chlorine strip in the page: the visitor takes one photo of the strip beside its colour chart,
// and presses three spots in it. The photo stays in the browser. The reading is in core/strip.js.
import { colourAt, readStrip } from "../core/strip.js";
import { stripPhoto } from "./strip-photo.js";
import { WORDS } from "./words.js";

const $ = (id) => document.getElementById(id);
const SPOTS = ["pad", "zero", "some"];
/** Photos are made this wide at most, which is plenty for three flat colours. */
const WIDEST = 900;

export class StripTest {
  constructor(page) {
    this.page = page;
    this.canvas = $("strip-photo");
    this.pen = this.canvas.getContext("2d", { willReadFrequently: true });
    this.clear();
    $("strip-open").addEventListener("click", () => {
      this.clear();
      $("strip").showModal();
    });
    $("strip-close").addEventListener("click", () => $("strip").close());
    $("strip-file").addEventListener("change", (event) => this.open(event.target.files[0]));
    $("strip-sample").addEventListener("click", () => this.sample());
    $("strip-again").addEventListener("click", () => {
      this.spots = [];
      this.render();
    });
    $("strip-count").addEventListener("click", () => {
      const { level } = this.result;
      $("strip").close();
      this.page.countStrip(level);
    });
    this.canvas.addEventListener("click", (event) => {
      const box = this.canvas.getBoundingClientRect();
      this.press({ x: ((event.clientX - box.left) / box.width) * this.canvas.width, y: ((event.clientY - box.top) / box.height) * this.canvas.height });
    });
    this.canvas.addEventListener("keydown", (event) => this.steer(event));
  }

  clear() {
    Object.assign(this, { picture: null, spots: [], cross: null, madeUp: false, failed: false });
    $("strip-file").value = "";
    this.render();
  }

  async open(file) {
    if (!file) {
      return;
    }
    this.clear();
    try {
      const bitmap = await createImageBitmap(file);
      const size = Math.min(1, WIDEST / bitmap.width);
      [this.canvas.width, this.canvas.height] = [bitmap.width, bitmap.height].map((n) => Math.max(1, Math.round(n * size)));
      this.pen.drawImage(bitmap, 0, 0, this.canvas.width, this.canvas.height);
      this.picture = this.pen.getImageData(0, 0, this.canvas.width, this.canvas.height);
    } catch {
      this.failed = true;
    }
    this.render();
  }

  /** A drawn photo of water without chlorine, in yellow light, with the three spots already pressed. */
  sample() {
    this.clear();
    const photo = stripPhoto({ chlorine: 0.04, light: [0.95, 0.86, 0.7], shadow: 0.25, noise: 7 });
    [this.canvas.width, this.canvas.height] = [photo.width, photo.height];
    this.picture = new ImageData(photo.data, photo.width, photo.height);
    this.madeUp = true;
    this.spots = SPOTS.map((name) => photo.spots[name]);
    this.render();
  }

  press(spot) {
    if (this.picture && this.spots.length < SPOTS.length) {
      this.cross = null;
      this.spots.push(spot);
      this.render();
    }
  }

  /** The same with the keyboard: the arrows move a cross, Enter presses there. */
  steer(event) {
    const { width, height } = this.canvas;
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!this.picture || this.spots.length === SPOTS.length || !(by || event.key === "Enter")) {
      return;
    }
    event.preventDefault();
    const at = this.cross ?? { x: width / 2, y: height / 2 };
    if (by) {
      this.cross = { x: Math.max(0, Math.min(width, at.x + by[0] * width * 0.02)), y: Math.max(0, Math.min(height, at.y + by[1] * width * 0.02)) };
      this.render();
    } else {
      this.press(at);
    }
  }

  get result() {
    if (this.spots.length < SPOTS.length) {
      return null;
    }
    const radius = Math.max(4, this.canvas.width * 0.014);
    return readStrip(Object.fromEntries(SPOTS.map((name, i) => [name, colourAt(this.picture, this.spots[i], radius)])));
  }

  render() {
    const w = WORDS[this.page.language];
    const { result } = this;
    $("strip-stage").hidden = !this.picture;
    $("strip-ask").textContent = this.failed ? w.stripFailed : !this.picture ? "" : result ? (this.madeUp ? w.stripMadeUp : "") : `${this.spots.length + 1}/3 ${w.stripPress[SPOTS[this.spots.length]]}`;
    $("strip-again").hidden = !this.spots.length;
    $("strip-result").hidden = !result;
    if (result) {
      $("strip-result").dataset.level = { none: "careful", ok: "none" }[result.level] ?? "";
      $("strip-says").textContent = w.stripSays[result.level][0];
      $("strip-means").textContent = w.stripSays[result.level][1];
      $("strip-count").hidden = !["none", "ok"].includes(result.level);
    }
    if (this.picture) {
      this.mark();
    }
  }

  /** The photo with a numbered ring round each spot. */
  mark() {
    const { pen } = this;
    const size = Math.max(11, this.canvas.width * 0.032);
    pen.putImageData(this.picture, 0, 0);
    pen.lineWidth = size / 4;
    this.spots.forEach(({ x, y }, i) => {
      for (const [colour, wide] of [["#fff", 1.12], ["#22604a", 0.86]]) {
        pen.strokeStyle = colour;
        pen.beginPath();
        pen.arc(x, y, size * wide, 0, Math.PI * 2);
        pen.stroke();
      }
      pen.fillStyle = "#22604a";
      pen.beginPath();
      pen.arc(x + size, y - size, size * 0.72, 0, Math.PI * 2);
      pen.fill();
      pen.fillStyle = "#fff";
      pen.font = `600 ${size}px Inter, sans-serif`;
      pen.textAlign = "center";
      pen.textBaseline = "middle";
      pen.fillText(String(i + 1), x + size, y - size * 0.96);
    });
    if (this.cross) {
      pen.strokeStyle = "#22604a";
      pen.beginPath();
      pen.moveTo(this.cross.x - size, this.cross.y);
      pen.lineTo(this.cross.x + size, this.cross.y);
      pen.moveTo(this.cross.x, this.cross.y - size);
      pen.lineTo(this.cross.x, this.cross.y + size);
      pen.stroke();
    }
  }
}
