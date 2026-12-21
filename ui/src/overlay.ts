import { API } from "./api";
import { cropRect, masksIn, type Point, type Rect } from "./crop";
import { blob } from "./pet-art";
import { readPet } from "./pet-settings";

type Tauri = {
  core: { invoke<T>(cmd: string): Promise<T> };
  event: { emit(name: string, payload: string): Promise<void>; listen(name: string, cb: (e: { payload: string }) => void): Promise<unknown> };
  window: { getCurrentWindow(): { label: string } };
};
const tauri = (window as unknown as { __TAURI__: Tauri }).__TAURI__;
const { invoke } = tauri.core;
const me = tauri.window.getCurrentWindow().label;
const canvas = document.querySelector("canvas")!;
const ctx = canvas.getContext("2d")!;
const size = document.getElementById("size")!;
const hint = document.getElementById("hint")!;
const bar = document.getElementById("bar")!;
const eraser = document.getElementById("eraser")!;
const undo = document.getElementById("undo") as HTMLButtonElement;
const notice = document.getElementById("notice")!;
const noticeText = document.getElementById("notice-text")!;
document.getElementById("notice-pet")!.innerHTML = blob("eaty", readPet().looks.eaty);

let done = false;
const finish = () => {
  done = true;
  invoke("finish_snip");
};

const raw = await invoke<ArrayBuffer>("frozen_image");
const [fw, fh] = new Uint32Array(raw, 0, 2);
const img = await createImageBitmap(new ImageData(new Uint8ClampedArray(raw, 8), fw, fh));
canvas.width = img.width;
canvas.height = img.height;
// Image pixels per CSS pixel; covers any DPI without asking the OS.
const scale = () => img.width / window.innerWidth;

const dragRect = (a: Point, b: Point): Rect => {
  const s = scale();
  return { x: Math.min(a.x, b.x) * s, y: Math.min(a.y, b.y) * s, w: Math.abs(a.x - b.x) * s, h: Math.abs(a.y - b.y) * s };
};

function draw(sel?: Rect | null, erasing?: Rect) {
  ctx.drawImage(img, 0, 0);
  ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (!sel) return;
  const { x, y, w, h } = sel;
  const s = scale();
  ctx.drawImage(img, x, y, w, h, x, y, w, h);
  ctx.fillStyle = "#000";
  for (const m of erasing ? [...masks, erasing] : masks) ctx.fillRect(m.x, m.y, m.w, m.h);
  ctx.strokeStyle = "#2f6fde";
  ctx.lineWidth = 2 * s;
  ctx.strokeRect(x - s, y - s, w + 2 * s, h + 2 * s);
}
draw();

let start: Point | null = null;
let picked: ReturnType<typeof cropRect> = null;
let masks: Rect[] = [];
let erasing = false;
const setErasing = (on: boolean) => {
  erasing = on;
  eraser.setAttribute("aria-pressed", String(on));
};
const setMasks = (next: Rect[]) => {
  masks = next;
  undo.hidden = !masks.length;
  draw(picked);
  placeControls();
};
const hideControls = () => {
  bar.hidden = notice.hidden = true;
};

const GAP = 8;
/** Bar and notice go under the selection, or the notice above it, so neither hides what may need erasing. */
function placeControls() {
  if (!picked) return hideControls();
  const appearing = notice.hidden;
  const line = masks.length ? "개인정보를 안담찌!" : "민감한 개인정보 안담찌!";
  const changed = noticeText.textContent !== line;
  noticeText.textContent = line;
  bar.hidden = notice.hidden = false;
  const s = scale();
  const top = picked.y / s, right = (picked.x + picked.w) / s, bottom = (picked.y + picked.h) / s;
  const leftOf = (el: HTMLElement) => Math.max(GAP, Math.min(right, window.innerWidth - GAP) - el.offsetWidth);
  const barTop = bottom + GAP + bar.offsetHeight + GAP > window.innerHeight ? bottom - bar.offsetHeight - GAP : bottom + GAP;
  bar.style.left = `${leftOf(bar)}px`;
  bar.style.top = `${barTop}px`;
  let x = leftOf(notice), y = barTop + bar.offsetHeight + GAP;
  if (y + notice.offsetHeight > window.innerHeight) {
    y = top - notice.offsetHeight - GAP;
    if (y < 0) {
      x = Math.max(GAP, leftOf(bar) - notice.offsetWidth - GAP);
      y = barTop + bar.offsetHeight - notice.offsetHeight;
    }
  }
  notice.style.left = `${x}px`;
  notice.style.top = `${y}px`;
  if ((appearing || changed) && !matchMedia("(prefers-reduced-motion: reduce)").matches)
    noticeText.animate([{ opacity: 0, transform: "scale(.7)" }, { opacity: 1, transform: "none" }], { duration: 320, easing: "cubic-bezier(.34,1.56,.64,1)" });
}
canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || done) return;
  canvas.setPointerCapture(e.pointerId);
  start = { x: e.clientX, y: e.clientY };
  if (erasing && picked) return;
  picked = null;
  masks = [];
  undo.hidden = true;
  setErasing(false);
  hideControls();
  tauri.event.emit("snip-select", me);
});
// One selection across all monitors: starting a drag elsewhere clears this one.
tauri.event.listen("snip-select", ({ payload }) => {
  if (payload === me || done) return;
  start = picked = null;
  masks = [];
  setErasing(false);
  hideControls();
  size.hidden = true;
  draw();
});
canvas.addEventListener("pointermove", (e) => {
  if (!start) return;
  const p = { x: e.clientX, y: e.clientY };
  if (erasing && picked) return draw(picked, dragRect(start, p));
  draw(dragRect(start, p));
  const r = cropRect(start, p, scale(), img.width, img.height);
  size.hidden = !r;
  if (r) {
    size.textContent = `${r.w} × ${r.h}`;
    size.style.left = `${Math.min(start.x, p.x)}px`;
    size.style.top = `${Math.max(0, Math.min(start.y, p.y) - 26)}px`;
  }
});
canvas.addEventListener("pointerup", (e) => {
  if (!start) return;
  const end = { x: e.clientX, y: e.clientY };
  const from = start;
  start = null;
  if (erasing && picked) {
    const box = cropRect(from, end, scale(), img.width, img.height);
    const kept = box ? masksIn([box], picked) : [];
    return setMasks(kept.length ? [...masks, box!] : masks);
  }
  picked = cropRect(from, end, scale(), img.width, img.height);
  if (!picked) {
    draw();
    size.hidden = true;
    return;
  }
  placeControls();
});

async function submit() {
  if (!picked || done) return;
  const r = picked;
  done = true;
  hideControls();
  const out = new OffscreenCanvas(r.w, r.h);
  const g = out.getContext("2d")!;
  g.drawImage(img, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
  g.fillStyle = "#000";
  for (const m of masksIn(masks, r)) g.fillRect(m.x, m.y, m.w, m.h);
  const body = await out.convertToBlob({ type: "image/png" });
  const res = await fetch(`${API}/api/captures`, { method: "POST", headers: { "Content-Type": "image/png" }, body }).catch(() => null);
  if (res?.ok) return finish();
  hint.textContent = `저장 실패: ${res ? await res.text() : "로컬 서버에 연결할 수 없음"}`;
}
document.getElementById("ok")!.addEventListener("click", submit);
eraser.addEventListener("click", () => setErasing(!erasing));
undo.addEventListener("click", () => setMasks(masks.slice(0, -1)));
document.getElementById("cancel")!.addEventListener("click", finish);
document.getElementById("abort")!.addEventListener("click", finish);
canvas.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  finish();
});
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") finish();
  if (e.key === "Enter") submit();
  if (e.key.toLowerCase() === "z" && (e.ctrlKey || e.metaKey) && masks.length) setMasks(masks.slice(0, -1));
});
