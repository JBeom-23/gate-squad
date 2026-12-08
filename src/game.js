// =============================================================
//  Gate Squad — 게이트 러너 슈팅 게임 (프로토타입 v0.1)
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
//   7. draw:   매 프레임 화면 그리기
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

function spawnEvent(ev) {
  if (ev.type === 'gates') {
    gates.push(makeGatePair());
  } else if (ev.type === 'wave') {
    for (let i = 0; i < ev.amount; i++) {
      zombies.push({
        x: randInt(CONFIG.roadLeft + 15, CONFIG.roadRight - 15),
        y: -20 - Math.random() * 260,
        r: 16,
        hp: ev.hp,
        maxHp: ev.hp,
        boss: false,
      });
    }
  } else if (ev.type === 'boss') {
    zombies.push({ x: W / 2, y: -80, r: 48, hp: ev.hp, maxHp: ev.hp, boss: true });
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

  // 이벤트 등장
  while (events.length && events[0].at <= distance) {
    spawnEvent(events.shift());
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
    z.y += (CONFIG.scrollSpeed + (z.boss ? 10 : 35)) * dt;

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
    addText('BOSS DOWN!', W / 2, H / 2, '#ffd34d');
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
// 7. draw — 화면 그리기
// ---------------------------------------------------------------
function draw() {
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);

  drawRoad();
  gates.forEach(drawGatePair);
  zombies.forEach(drawZombie);

  ctx.fillStyle = '#ffe680';
  for (const b of bullets) ctx.fillRect(b.x - 2, b.y - 6, 4, 10);

  drawSquad();

  for (const t of texts) {
    ctx.globalAlpha = Math.max(0, t.life);
    drawLabel(t.text, t.x, t.y, 28, t.color);
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  drawHud();
  if (state === 'ready') drawOverlay('GATE SQUAD', '탭(클릭)해서 시작');
  if (state === 'win') drawOverlay(`STAGE ${stage} CLEAR!`, '탭해서 다음 스테이지');
  if (state === 'lose') drawOverlay('GAME OVER', '탭해서 다시 도전');
}

function drawRoad() {
  ctx.fillStyle = '#5b7a3a'; // 풀밭
  ctx.fillRect(0, 0, W, H);
  if (IMAGES.road) {
    const h = IMAGES.road.height * (W / IMAGES.road.width);
    // 1픽셀씩 겹쳐 그려서 타일 사이에 실금이 보이지 않게 한다
    for (let y = (distance % h) - h; y < H; y += h) ctx.drawImage(IMAGES.road, 0, Math.floor(y), W, Math.ceil(h) + 1);
  } else {
    ctx.fillStyle = '#4a4f5c';
    ctx.fillRect(CONFIG.roadLeft, 0, CONFIG.roadRight - CONFIG.roadLeft, H);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; // 가운데 점선 (달리는 느낌을 준다)
  for (let y = roadOffset - 80; y < H; y += 80) ctx.fillRect(W / 2 - 3, y, 6, 40);
}

function drawGatePair(g) {
  const half = (CONFIG.roadRight - CONFIG.roadLeft) / 2;
  drawGate(g.left, CONFIG.roadLeft, g.y, half, g.used);
  drawGate(g.right, CONFIG.roadLeft + half, g.y, half, g.used);
}

function drawGate(gate, x, y, w, used) {
  const good = isGoodGate(gate);
  ctx.globalAlpha = used ? 0.25 : 0.75;
  ctx.fillStyle = good ? '#2f8cff' : '#ff3b3b';
  ctx.fillRect(x + 4, y - 30, w - 8, 60);
  ctx.globalAlpha = 1;
  drawLabel(`${gate.op}${gate.value}`, x + w / 2, y, 30, '#ffffff');
}

function drawZombie(z) {
  const key = z.boss ? 'boss' : 'zombie';
  if (IMAGES[key]) {
    drawSprite(IMAGES[key], z.x, z.y, z.r * (z.boss ? 2.6 : 3));
  } else {
    ctx.fillStyle = z.boss ? '#7d2bd1' : '#6fbf4a';
    ctx.beginPath();
    ctx.arc(z.x, z.y, z.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // 체력바
  if (z.boss || z.maxHp > 1) {
    const w = z.r * 2;
    const top = z.y - z.r * (IMAGES[key] ? 1.5 : 1) - 10; // 그림은 원보다 키가 커서 더 위에 표시
    ctx.fillStyle = '#000';
    ctx.fillRect(z.x - w / 2, top, w, 5);
    ctx.fillStyle = '#ff4d4d';
    ctx.fillRect(z.x - w / 2, top, w * (z.hp / z.maxHp), 5);
  }
}

function drawSquad() {
  const shown = Math.min(squad.count, CONFIG.maxDrawnSoldiers);
  const perRow = 8;
  for (let i = 0; i < shown; i++) {
    const row = Math.floor(i / perRow);
    const inRow = Math.min(perRow, shown - row * perRow);
    const col = i % perRow;
    const x = squad.x + (col - (inRow - 1) / 2) * CONFIG.soldierGap;
    const y = CONFIG.squadY + row * 13;
    if (IMAGES.soldier) {
      drawSprite(IMAGES.soldier, x, y, 44);
    } else {
      ctx.fillStyle = '#2f6fdf';
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2c79b';
      ctx.beginPath();
      ctx.arc(x, y - 5, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  drawLabel(String(squad.count), squad.x, CONFIG.squadY - 40, 22, '#ffffff');
}

// 그림을 (cx, cy) 가운데에, 원래 비율을 유지하면서 높이 height 로 그린다
function drawSprite(img, cx, cy, height) {
  const width = height * (img.width / img.height);
  ctx.drawImage(img, cx - width / 2, cy - height / 2, width, height);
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
  ctx.font = `bold ${size}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4;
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
