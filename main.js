import * as THREE from "three";

const TILE = 32;
const COLS = 40;
const ROWS = 30;
const GRASS = 0, ROAD = 1, WALL = 2;

const grid = [];
for (let y = 0; y < ROWS; y++) {
  grid[y] = [];
  for (let x = 0; x < COLS; x++) {
    let t = GRASS;
    if (x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1) t = WALL;
    else if ((x >= 19 && x <= 20) || (y >= 14 && y <= 15)) t = ROAD;
    grid[y][x] = t;
  }
}

const worldX = (tx) => tx * TILE + TILE / 2;
const worldY = (ty) => -(ty * TILE + TILE / 2);

const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1a1a);
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 1000);
camera.position.z = 10;

const tileColors = [0x3d6b34, 0x8a7a5a, 0x4a4a4a];
const tiles = new THREE.InstancedMesh(
  new THREE.PlaneGeometry(TILE, TILE),
  new THREE.MeshBasicMaterial(),
  COLS * ROWS
);
const dummy = new THREE.Object3D();
const color = new THREE.Color();
let i = 0;
for (let y = 0; y < ROWS; y++) {
  for (let x = 0; x < COLS; x++) {
    dummy.position.set(worldX(x), worldY(y), 0);
    dummy.updateMatrix();
    tiles.setMatrixAt(i, dummy.matrix);
    tiles.setColorAt(i, color.setHex(tileColors[grid[y][x]]));
    i++;
  }
}
scene.add(tiles);

const npcs = [
  { name: "Market",     tx: 8,  ty: 8,  color: 0xc9a24a, text: "Potions restocked. Ammo is 10 gold each." },
  { name: "Crafting",   tx: 30, ty: 20, color: 0x9a9a9a, text: "Bring 3 iron ore and 1 wood to craft a sword." },
  { name: "Quests",     tx: 28, ty: 7,  color: 0x6a9a5a, text: "Clear 10 mobs in the Danger Zone for 200 XP." },
  { name: "Teleporter", tx: 37, ty: 14, color: 0xd9b86a, text: "Danger Zone recommended power: 150." },
];
for (const npc of npcs) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshBasicMaterial({ color: npc.color })
  );
  mesh.position.set(worldX(npc.tx), worldY(npc.ty), 1);
  scene.add(mesh);
  npc.mesh = mesh;
}

const player = new THREE.Mesh(
  new THREE.PlaneGeometry(22, 22),
  new THREE.MeshBasicMaterial({ color: 0x3f6fa8 })
);
player.position.set(worldX(20), worldY(22), 2);
scene.add(player);

function walkable(wx, wy) {
  const tx = Math.floor(wx / TILE);
  const ty = Math.floor(-wy / TILE);
  if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return false;
  return grid[ty][tx] !== WALL;
}
function canStand(wx, wy) {
  const h = 9;
  return walkable(wx - h, wy - h) && walkable(wx + h, wy - h) &&
         walkable(wx - h, wy + h) && walkable(wx + h, wy + h);
}

const keys = {};
window.addEventListener("keydown", (e) => (keys[e.key.toLowerCase()] = true));
window.addEventListener("keyup", (e) => (keys[e.key.toLowerCase()] = false));

const joy = { active: false, id: null, ox: 0, oy: 0, dx: 0, dy: 0 };
const canvas = renderer.domElement;
canvas.addEventListener("pointerdown", (e) => {
  if (e.clientX < window.innerWidth / 2 && !joy.active) {
    Object.assign(joy, { active: true, id: e.pointerId, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 });
  }
});
canvas.addEventListener("pointermove", (e) => {
  if (joy.active && e.pointerId === joy.id) {
    const max = 60;
    let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy;
    const len = Math.hypot(dx, dy) || 1;
    const k = Math.min(len, max) / len;
    joy.dx = (dx * k) / max;
    joy.dy = (dy * k) / max;
  }
});
const endJoy = (e) => {
  if (e.pointerId === joy.id) Object.assign(joy, { active: false, dx: 0, dy: 0 });
};
canvas.addEventListener("pointerup", endJoy);
canvas.addEventListener("pointercancel", endJoy);

const talkBtn = document.getElementById("talk");
const dialog = document.getElementById("dialog");
const dialogText = document.getElementById("dialog-text");
let nearNpc = null;
talkBtn.addEventListener("click", () => {
  if (!nearNpc) return;
  dialogText.textContent = `${nearNpc.name}: ${nearNpc.text}`;
  dialog.style.display = "block";
});
document.getElementById("close").addEventListener("click", () => (dialog.style.display = "none"));

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  const viewH = 300;
  const aspect = window.innerWidth / window.innerHeight;
  camera.left = (-viewH * aspect) / 2;
  camera.right = (viewH * aspect) / 2;
  camera.top = viewH / 2;
  camera.bottom = -viewH / 2;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);
resize();

let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;

  let vx = (keys["d"] || keys["arrowright"] ? 1 : 0) - (keys["a"] || keys["arrowleft"] ? 1 : 0);
  let vy = (keys["s"] || keys["arrowdown"] ? 1 : 0) - (keys["w"] || keys["arrowup"] ? 1 : 0);
  if (joy.active) { vx = joy.dx; vy = joy.dy; }

  const len = Math.hypot(vx, vy);
  if (len > 1) { vx /= len; vy /= len; }

  const speed = 120 * dt;
  const nx = player.position.x + vx * speed;
  if (canStand(nx, player.position.y)) player.position.x = nx;
  const ny = player.position.y - vy * speed;
  if (canStand(player.position.x, ny)) player.position.y = ny;

  camera.position.set(player.position.x, player.position.y, 10);

  nearNpc = null;
  for (const npc of npcs) {
    const d = Math.hypot(npc.mesh.position.x - player.position.x, npc.mesh.position.y - player.position.y);
    if (d < 40) { nearNpc = npc; break; }
  }
  talkBtn.style.display = nearNpc ? "block" : "none";
  if (!nearNpc) dialog.style.display = "none";

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
