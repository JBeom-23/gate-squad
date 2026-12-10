// =============================================================
//  Gate Squad — 게이트 러너 슈팅 게임 (v0.3, 원근 카메라)
//
//  게임 규칙
//   - 좌우로 움직여 분대(병사 무리)를 조종한다.
//   - 게이트(+, -, ×, ÷)를 통과하면 병사 수가 바뀐다.
//   - 병사들은 자동으로 총을 쏴서 좀비를 막는다.
//   - 마지막 보스를 쓰러뜨리면 스테이지 클리어!
//
//  구조 (위에서 아래 순서)
//   1. 설정값 (CONFIG)      ← 난이도/속도 조절은 여기서
//   2. 이미지 불러오기       ← assets/images 에 그림을 넣으면 자동 적용
//   3. 게임 상태
//   4. 스테이지 만들기
//   5. 입력 (마우스/터치/키보드)
//   6. update: 매 프레임 게임 규칙 계산
//   7. draw:   매 프레임 화면 그리기 (원근 카메라로 3D 느낌)
//   8. 게임 루프
// =============================================================

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;

// ---------------------------------------------------------------
// 1. 설정값
// ---------------------------------------------------------------
const CONFIG = {
  roadLeft: 60,            // 도로 왼쪽 끝 x (road.png 의 아스팔트 시작 위치에 맞춤)
  roadRight: W - 60,       // 도로 오른쪽 끝 x
  scrollSpeed: 110,        // 화면이 내려오는 속도 (픽셀/초)
  squadY: H - 130,         // 분대가 서 있는 y 위치
  squadMoveSpeed: 420,     // 키보드로 움직일 때 속도
  bulletSpeed: 560,        // 총알 속도
  startSoldiers: 5,        // 시작 병사 수
  zombieExtraSpeed: 35,    // 좀비가 도로보다 더 빨리 다가오는 속도
  bossExtraSpeed: 10,      // 보스가 도로보다 더 빨리 다가오는 속도
  spawnAhead: 900,         // 이만큼 먼 곳에서 미리 등장시킨다 (멀리서 다가오는 게 보이도록)
  soldierGap: 17,          // 병사 사이 가로 간격
  maxDrawnSoldiers: 60,    // 화면에 그리는 병사 최대 수 (성능용)
};

// ---------------------------------------------------------------
// 2. 이미지 불러오기
//   파일이 없으면 도형(원/사각형)으로 대신 그린다.
//   그림이 준비되면 같은 이름으로 assets/images 에 넣기만 하면 된다.
// ---------------------------------------------------------------
const IMAGE_FILES = {
  soldier: 'assets/images/soldier.png',
  zombie: 'assets/images/zombie.png',
  boss: 'assets/images/boss.png',
  road: 'assets/images/road.png',
};
const IMAGES = {};
for (const [name, src] of Object.entries(IMAGE_FILES)) {
  const img = new Image();
  img.onload = () => { IMAGES[name] = img; };
  img.src = src;
}

// ---------------------------------------------------------------
// 3. 게임 상태
// ---------------------------------------------------------------
let state = 'ready';   // 'ready' | 'playing' | 'win' | 'lose'
let stage = 1;
let squad, zombies, bullets, gates, texts, events, distance, fireTimer, roadOffset, shake;

function resetStage() {
  squad = { x: W / 2, targetX: W / 2, count: CONFIG.startSoldiers };
  zombies = [];
  bullets = [];
  gates = [];
  texts = [];      // "+10" 같은 떠오르는 글자
  events = buildStage(stage);
  distance = 0;
  fireTimer = 0;
  roadOffset = 0;
  shake = 0;
}

// ---------------------------------------------------------------
// 4. 스테이지 만들기
//   거리(at)에 도달하면 이벤트(게이트, 좀비 무리, 보스)가 등장한다.
// ---------------------------------------------------------------
function buildStage(stageNum) {
  const list = [];
  let d = 200;
  const rounds = 5 + stageNum;
  for (let i = 0; i < rounds; i++) {
    list.push({ at: d, type: 'gates' });
    d += 320;
    list.push({ at: d, type: 'wave', amount: 5 + i * 2 + stageNum * 3, hp: 1 + Math.floor((i + stageNum) / 2) });
    d += 420;
  }
  list.push({ at: d + 150, type: 'boss', hp: 120 + stageNum * 120 });
  return list;
}

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// 좋은 게이트 하나 + 랜덤 게이트 하나 (어느 쪽이 좋은지는 랜덤)
function makeGatePair() {
  const good = [
    { op: '+', value: randInt(5, 20) },
    { op: '×', value: 2 },
    { op: '×', value: 3 },
  ];
  const any = [
    { op: '+', value: randInt(2, 10) },
    { op: '-', value: randInt(3, 15) },
    { op: '÷', value: 2 },
    { op: '×', value: 2 },
  ];
  const a = good[randInt(0, good.length - 1)];
  const b = any[randInt(0, any.length - 1)];
  const goodOnLeft = Math.random() < 0.5;
  return { y: -60, left: goodOnLeft ? a : b, right: goodOnLeft ? b : a, used: false };
}

function applyGate(count, gate) {
  switch (gate.op) {
    case '+': return count + gate.value;
    case '-': return count - gate.value;
    case '×': return count * gate.value;
    case '÷': return Math.floor(count / gate.value);
  }
  return count;
}

function isGoodGate(gate) {
  return gate.op === '+' || gate.op === '×';
}

// ahead: 원래 등장 지점보다 얼마나 더 먼 곳에 만들지.
// 좀비는 도로보다 빨리 다가오므로 그만큼 더 멀리 놓아야 도착 시간이 변하지 않는다.
function spawnEvent(ev, ahead) {
  const zombieAhead = ahead * (CONFIG.scrollSpeed + CONFIG.zombieExtraSpeed) / CONFIG.scrollSpeed;
  const bossAhead = ahead * (CONFIG.scrollSpeed + CONFIG.bossExtraSpeed) / CONFIG.scrollSpeed;
  if (ev.type === 'gates') {
    const pair = makeGatePair();
    pair.y -= ahead;
    gates.push(pair);
  } else if (ev.type === 'wave') {
    for (let i = 0; i < ev.amount; i++) {
      zombies.push({
        x: randInt(CONFIG.roadLeft + 15, CONFIG.roadRight - 15),
        y: -20 - Math.random() * 260 - zombieAhead,
        r: 16,
        hp: ev.hp,
        maxHp: ev.hp,
        boss: false,
      });
    }
  } else if (ev.type === 'boss') {
    zombies.push({ x: W / 2, y: -80 - bossAhead, r: 48, hp: ev.hp, maxHp: ev.hp, boss: true });
  }
}

// ---------------------------------------------------------------
// 5. 입력
// ---------------------------------------------------------------
const keys = {};
window.addEventListener('keydown', (e) => {
  keys[e.key] = true;
  if (e.key === ' ' || e.key === 'Enter') onTap();
});
window.addEventListener('keyup', (e) => { keys[e.key] = false; });

function toCanvasX(clientX) {
  const rect = canvas.getBoundingClientRect();
  return ((clientX - rect.left) / rect.width) * W;
}
canvas.addEventListener('pointerdown', (e) => {
  squad && (squad.targetX = toCanvasX(e.clientX));
  onTap();
});
canvas.addEventListener('pointermove', (e) => {
  if (state === 'playing') squad.targetX = toCanvasX(e.clientX);
});

function onTap() {
  if (state === 'ready') {
    state = 'playing';
  } else if (state === 'win') {
    stage += 1;
    resetStage();
    state = 'playing';
  } else if (state === 'lose') {
    resetStage();
    state = 'playing';
  }
}

// ---------------------------------------------------------------
// 6. update — 게임 규칙 계산 (dt = 지난 프레임 이후 흐른 초)
// ---------------------------------------------------------------
function update(dt) {
  if (state !== 'playing') return;

  const fall = CONFIG.scrollSpeed * dt;
  distance += fall;
  roadOffset = (roadOffset + fall) % 80;
  shake = Math.max(0, shake - dt * 20);

  // 이벤트 등장 — 도착할 시점보다 spawnAhead 만큼 일찍, 그만큼 먼 곳에 만든다
  while (events.length && events[0].at - CONFIG.spawnAhead <= distance) {
    const ev = events.shift();
    spawnEvent(ev, ev.at - distance);
  }

  // 분대 이동 (키보드 우선, 아니면 마우스/터치 위치로 부드럽게 따라감)
  if (keys.ArrowLeft || keys.a) squad.targetX = squad.x - CONFIG.squadMoveSpeed * dt * 3;
  if (keys.ArrowRight || keys.d) squad.targetX = squad.x + CONFIG.squadMoveSpeed * dt * 3;
  const half = squadWidth() / 2 + 4; // 분대가 도로 밖으로 나가지 않게
  squad.targetX = Math.max(CONFIG.roadLeft + half, Math.min(CONFIG.roadRight - half, squad.targetX));
  squad.x += (squad.targetX - squad.x) * Math.min(1, dt * 10);

  // 사격: 병사가 많을수록 더 자주, 더 세게 쏜다
  fireTimer -= dt;
  const shotsPerSecond = 6 + Math.min(squad.count, 40) * 0.6;
  const damage = 1 + Math.floor(squad.count / 40);
  while (fireTimer <= 0) {
    fireTimer += 1 / shotsPerSecond;
    const spread = squadWidth() / 2;
    bullets.push({ x: squad.x + (Math.random() * 2 - 1) * spread, y: CONFIG.squadY - 20, damage });
  }

  // 총알 이동
  for (const b of bullets) b.y -= CONFIG.bulletSpeed * dt;

  // 게이트 이동 & 통과 판정
  for (const g of gates) {
    g.y += fall;
    if (!g.used && g.y >= CONFIG.squadY - 20) {
      g.used = true;
      const chosen = squad.x < W / 2 ? g.left : g.right;
      const before = squad.count;
      squad.count = Math.max(0, applyGate(squad.count, chosen));
      addText(`${chosen.op}${chosen.value}`, squad.x, CONFIG.squadY - 50, isGoodGate(chosen) ? '#5dff8a' : '#ff6b6b');
      if (squad.count < before) shake = 6;
    }
  }

  // 좀비 이동 & 충돌
  for (const z of zombies) {
    z.y += (CONFIG.scrollSpeed + (z.boss ? CONFIG.bossExtraSpeed : CONFIG.zombieExtraSpeed)) * dt;

    // 총알에 맞았나?
    for (const b of bullets) {
      if (b.dead) continue;
      const dx = b.x - z.x, dy = b.y - z.y;
      if (dx * dx + dy * dy < z.r * z.r) {
        b.dead = true;
        z.hp -= b.damage;
      }
    }

    // 분대에 닿았나?
    if (z.hp > 0 && z.y + z.r > CONFIG.squadY - 15 && Math.abs(z.x - squad.x) < squadWidth() / 2 + z.r) {
      if (z.boss) {
        squad.count = 0; // 보스에게 닿으면 전멸
      } else {
        squad.count -= Math.ceil(z.hp);
        z.hp = 0;
        shake = 5;
      }
    }
  }

  // 보스 처치 확인
  const boss = zombies.find((z) => z.boss);
  if (boss && boss.hp <= 0) {
    addText('BOSS DOWN!', W / 2, CONFIG.squadY - 120, '#ffd34d');
    state = 'win';
  }

  // 정리: 죽은 것/화면 밖 제거
  bullets = bullets.filter((b) => !b.dead && b.y > -20);
  zombies = zombies.filter((z) => z.hp > 0 && z.y < H + 60);
  gates = gates.filter((g) => g.y < H + 60);
  for (const t of texts) { t.y -= 40 * dt; t.life -= dt; }
  texts = texts.filter((t) => t.life > 0);

  if (squad.count <= 0) {
    squad.count = 0;
    state = 'lose';
  }
}

function addText(text, x, y, color) {
  texts.push({ text, x, y, color, life: 1 });
}

// 병사 수에 따라 분대가 차지하는 폭
function squadWidth() {
  const shown = Math.min(squad.count, CONFIG.maxDrawnSoldiers);
  return Math.min(8, Math.max(1, shown)) * CONFIG.soldierGap;
}

// ---------------------------------------------------------------
// 7. draw — 화면 그리기 (3D 느낌의 원근 카메라)
//
//   게임 규칙(update)은 여전히 "위에서 내려다본 평면" 좌표 (x, y) 로 계산한다.
//   그릴 때만 project() 로 좌표를 바꿔서, 멀리 있는 것은 작게/위쪽에,
//   가까이 있는 것은 크게/아래쪽에 그린다. 그래서 규칙 코드는 건드릴 필요가 없다.
// ---------------------------------------------------------------
const CAMERA = {
  horizonY: 170,          // 지평선의 화면 y
  squadScreenY: H - 190,  // 분대 맨 앞줄이 보이는 화면 y
  distance: 430,          // 카메라가 분대 뒤로 떨어진 거리 (작을수록 원근이 강해진다)
};

// 평면 좌표 (x, y) → 화면 좌표. s 는 크기 배율 (분대 위치에서 1, 멀수록 작아짐)
function project(x, y) {
  const depth = CONFIG.squadY - y + CAMERA.distance; // 카메라에서 떨어진 거리
  if (depth < 30) return null;                        // 카메라 뒤로 지나감
  const s = CAMERA.distance / depth;
  return {
    x: W / 2 + (x - W / 2) * s,
    y: CAMERA.horizonY + (CAMERA.squadScreenY - CAMERA.horizonY) * s,
    s,
  };
}

// 아주 먼 것은 투명하게 시작해서 다가올수록 또렷해진다 (갑자기 튀어나오지 않게)
function fadeFor(s) {
  return Math.max(0, Math.min(1, (s - 0.15) / 0.1));
}

function draw() {
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);

  drawSky();
  drawGround();

  // 먼 것부터 그려야 가까운 것이 앞을 가린다 → y 순서로 정렬해서 그린다
  const items = [];
  for (const g of gates) items.push({ y: g.y, draw: () => drawGatePair(g) });
  for (const z of zombies) items.push({ y: z.y, draw: () => drawZombie(z) });
  for (const b of bullets) items.push({ y: b.y, draw: () => drawBullet(b) });
  addLampPosts(items);
  addSoldiers(items);
  items.sort((a, b) => a.y - b.y);
  for (const item of items) item.draw();

  drawFog();

  const front = project(squad.x, CONFIG.squadY);
  drawLabel(String(squad.count), front.x, front.y - 64, 22, '#ffffff');

  for (const t of texts) {
    const p = project(t.x, t.y);
    if (!p) continue;
    ctx.globalAlpha = Math.max(0, t.life);
    drawLabel(t.text, p.x, p.y - 80 * p.s, 30 * p.s, t.color);
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  drawHud();
  if (state === 'ready') drawOverlay('GATE SQUAD', '탭(클릭)해서 시작');
  if (state === 'win') drawOverlay(`STAGE ${stage} CLEAR!`, '탭해서 다음 스테이지');
  if (state === 'lose') drawOverlay('GAME OVER', '탭해서 다시 도전');
}

// 하늘과 멀리 보이는 도시 실루엣 [x, 폭, 높이]
const SKYLINE = [
  [0, 30, 34], [34, 22, 58], [60, 34, 40], [98, 18, 72], [120, 30, 46], [154, 24, 30],
  [182, 20, 64], [206, 36, 38], [246, 22, 80], [272, 30, 50], [306, 20, 36], [330, 28, 62],
  [362, 24, 42], [390, 30, 54],
];
function drawSky() {
  const hz = CAMERA.horizonY;
  const sky = ctx.createLinearGradient(0, 0, 0, hz);
  sky.addColorStop(0, '#6db7e8');
  sky.addColorStop(1, '#e3f1f7');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, hz + 1);
  ctx.fillStyle = '#a9c3d4';
  for (const [x, w, h] of SKYLINE) ctx.fillRect(x, hz - h, w, h + 1);
}

// 땅과 도로. 화면의 가로줄 하나하나마다 "이 줄은 얼마나 먼 곳인가"를 계산해서
// 도로 그림의 해당 줄을 알맞은 폭으로 그린다 → 도로가 지평선으로 모이는 원근이 생긴다.
function drawGround() {
  const hz = CAMERA.horizonY;
  const rows = CAMERA.squadScreenY - hz;
  ctx.fillStyle = '#73a736'; // 풀밭
  ctx.fillRect(0, hz, W, H - hz);

  if (IMAGES.road) {
    const img = IMAGES.road;
    const tileH = img.height * (W / img.width); // 그림 한 장이 덮는 평면 길이
    const pxPerUnit = img.height / tileH;
    for (let sy = hz + 20; sy < H; sy++) {
      const s = (sy - hz) / rows;
      const sNext = (sy + 1 - hz) / rows;
      const y = CONFIG.squadY + CAMERA.distance - CAMERA.distance / s;   // 이 줄의 평면 y
      const span = CAMERA.distance / s - CAMERA.distance / sNext;        // 이 줄이 덮는 평면 길이
      const srcH = Math.min(img.height, Math.max(1, span * pxPerUnit));
      const v = (((y - distance) % tileH) + tileH) % tileH;
      const srcY = Math.min(v * pxPerUnit, img.height - srcH);
      ctx.drawImage(img, 0, srcY, img.width, srcH, W / 2 - (W / 2) * s, sy, W * s, 1.5);
    }
  } else {
    const far = project(0, -6000), near = project(0, CONFIG.squadY + 290);
    const halfRoad = (CONFIG.roadRight - CONFIG.roadLeft) / 2;
    ctx.fillStyle = '#4a4f5c';
    ctx.beginPath();
    ctx.moveTo(W / 2 - halfRoad * far.s, far.y);
    ctx.lineTo(W / 2 + halfRoad * far.s, far.y);
    ctx.lineTo(W / 2 + halfRoad * near.s, near.y);
    ctx.lineTo(W / 2 - halfRoad * near.s, near.y);
    ctx.fill();
  }

  // 가운데 점선 (달리는 느낌을 준다)
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  for (let y = roadOffset - 80 * 32; y < CONFIG.squadY + 250; y += 80) {
    const a = project(W / 2, y), b = project(W / 2, y + 40);
    if (!a || !b) continue;
    ctx.beginPath();
    ctx.moveTo(a.x - 3 * a.s, a.y);
    ctx.lineTo(a.x + 3 * a.s, a.y);
    ctx.lineTo(b.x + 3 * b.s, b.y);
    ctx.lineTo(b.x - 3 * b.s, b.y);
    ctx.fill();
  }
}

// 지평선 근처를 뿌옇게 덮는 안개 — 먼 곳이 자연스럽게 사라져 보인다
function drawFog() {
  const hz = CAMERA.horizonY;
  const fog = ctx.createLinearGradient(0, hz - 4, 0, hz + 110);
  fog.addColorStop(0, 'rgba(227,241,247,1)');
  fog.addColorStop(1, 'rgba(227,241,247,0)');
  ctx.fillStyle = fog;
  ctx.fillRect(0, hz - 4, W, 114);
}

// 길가 가로등 — 옆으로 지나가면서 속도감과 깊이감을 준다
function addLampPosts(items) {
  const gap = 260;
  for (let y = (distance % gap) - gap * 9; y < CONFIG.squadY + 250; y += gap) {
    items.push({ y, draw: () => { drawLampPost(CONFIG.roadLeft - 26, y, 1); drawLampPost(CONFIG.roadRight + 26, y, -1); } });
  }
}

function drawLampPost(x, y, dir) {
  const p = project(x, y);
  if (!p) return;
  const s = p.s;
  ctx.globalAlpha = fadeFor(s);
  drawShadow(p.x, p.y, 7 * s);
  ctx.fillStyle = '#3b4252';
  ctx.fillRect(p.x - 2 * s, p.y - 120 * s, 4 * s, 120 * s);          // 기둥
  ctx.fillRect(p.x - 2 * s, p.y - 120 * s, dir * 20 * s, 4 * s);     // 팔
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(p.x + dir * 12 * s - 4 * s, p.y - 116 * s, 8 * s, 4 * s); // 등
  ctx.globalAlpha = 1;
}

function drawShadow(x, y, radius) {
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(x, y, radius, radius * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawGatePair(g) {
  drawGate(g.left, CONFIG.roadLeft, W / 2, g);
  drawGate(g.right, W / 2, CONFIG.roadRight, g);
}

// 게이트는 도로 위에 세워진 반투명 패널로 그린다
function drawGate(gate, x0, x1, g) {
  const a = project(x0, g.y), b = project(x1, g.y);
  if (!a || !b) return;
  const s = a.s;
  const h = 95 * s, top = a.y - h, w = b.x - a.x;
  const good = isGoodGate(gate);
  const fade = fadeFor(s) * (g.used ? 0.25 : 1);

  const glass = ctx.createLinearGradient(0, top, 0, a.y);
  glass.addColorStop(0, good ? '#7fc0ff' : '#ff9a9a');
  glass.addColorStop(1, good ? '#1f6fe0' : '#e02626');
  ctx.globalAlpha = fade * 0.72;
  ctx.fillStyle = glass;
  ctx.fillRect(a.x + 3 * s, top, w - 6 * s, h);

  ctx.globalAlpha = fade;
  ctx.fillStyle = good ? '#d6ebff' : '#ffd9d9';
  ctx.fillRect(a.x + 3 * s, top, w - 6 * s, 5 * s);   // 윗테두리
  ctx.fillStyle = '#eef2f7';
  ctx.fillRect(a.x, top, 5 * s, h);                    // 왼쪽 기둥
  ctx.fillRect(b.x - 5 * s, top, 5 * s, h);            // 오른쪽 기둥
  drawLabel(`${gate.op}${gate.value}`, a.x + w / 2, top + h / 2, 36 * s, '#ffffff');
  ctx.globalAlpha = 1;
}

function drawZombie(z) {
  const p = project(z.x, z.y);
  if (!p) return;
  const s = p.s;
  const key = z.boss ? 'boss' : 'zombie';
  const height = z.r * (z.boss ? 2.9 : 3.3) * s;
  ctx.globalAlpha = fadeFor(s);
  drawShadow(p.x, p.y, z.r * 1.1 * s);
  if (IMAGES[key]) {
    drawStanding(IMAGES[key], p.x, p.y + z.r * 0.2 * s, height);
  } else {
    ctx.fillStyle = z.boss ? '#7d2bd1' : '#6fbf4a';
    ctx.beginPath();
    ctx.arc(p.x, p.y - z.r * s, z.r * s, 0, Math.PI * 2);
    ctx.fill();
  }
  // 체력바
  if (z.boss || z.maxHp > 1) {
    const w = z.r * 2 * s;
    const top = p.y - (IMAGES[key] ? height : z.r * 2 * s) - 9 * s;
    const barH = Math.max(2, 5 * s);
    ctx.fillStyle = '#000';
    ctx.fillRect(p.x - w / 2, top, w, barH);
    ctx.fillStyle = '#ff4d4d';
    ctx.fillRect(p.x - w / 2, top, w * (z.hp / z.maxHp), barH);
  }
  ctx.globalAlpha = 1;
}

function drawBullet(b) {
  const head = project(b.x, b.y), tail = project(b.x, b.y + 24);
  if (!head || !tail) return;
  const lift = 26; // 총구 높이만큼 땅에서 띄운다
  ctx.strokeStyle = '#ffe680';
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.2, 3.5 * head.s);
  ctx.beginPath();
  ctx.moveTo(tail.x, tail.y - lift * tail.s);
  ctx.lineTo(head.x, head.y - lift * head.s);
  ctx.stroke();
}

function addSoldiers(items) {
  const shown = Math.min(squad.count, CONFIG.maxDrawnSoldiers);
  const perRow = 8;
  for (let i = 0; i < shown; i++) {
    const row = Math.floor(i / perRow);
    const inRow = Math.min(perRow, shown - row * perRow);
    const col = i % perRow;
    const x = squad.x + (col - (inRow - 1) / 2) * CONFIG.soldierGap;
    const y = CONFIG.squadY + row * 13;
    items.push({ y, draw: () => drawSoldier(x, y) });
  }
}

function drawSoldier(x, y) {
  const p = project(x, y);
  if (!p) return;
  const s = p.s;
  drawShadow(p.x, p.y, 8 * s);
  if (IMAGES.soldier) {
    drawStanding(IMAGES.soldier, p.x, p.y + 3 * s, 46 * s);
  } else {
    ctx.fillStyle = '#2f6fdf';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 8 * s, 7 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2c79b';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 17 * s, 4 * s, 0, Math.PI * 2);
    ctx.fill();
  }
}

// 그림을 발이 (x, footY) 에 닿게 세워서, 원래 비율을 유지하며 높이 height 로 그린다
function drawStanding(img, x, footY, height) {
  const width = height * (img.width / img.height);
  ctx.drawImage(img, x - width / 2, footY - height, width, height);
}

function drawHud() {
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(0, 0, W, 40);
  ctx.textAlign = 'left';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillStyle = '#fff';
  ctx.fillText(`STAGE ${stage}`, 12, 27);
  ctx.textAlign = 'right';
  ctx.fillText(`병사 ${squad.count}`, W - 12, 27);
}

function drawOverlay(title, sub) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, 0, W, H);
  drawLabel(title, W / 2, H / 2 - 20, 40, '#ffd34d');
  drawLabel(sub, W / 2, H / 2 + 30, 20, '#ffffff');
}

function drawLabel(text, x, y, size, color) {
  if (size < 4) return; // 너무 멀어서 읽을 수 없는 글자는 생략
  ctx.font = `bold ${size}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1.5, size / 7);
  ctx.strokeStyle = 'rgba(0,0,0,0.7)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.textBaseline = 'alphabetic';
}

// ---------------------------------------------------------------
// 8. 게임 루프 — 1초에 약 60번 update → draw 반복
// ---------------------------------------------------------------
let lastTime = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000); // 탭 전환 후 큰 점프 방지
  lastTime = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

resetStage();
requestAnimationFrame(loop);
