// =============================================================
//  화면 그리기 — game.js 의 게임 상태를 읽어서 캔버스에 그린다.
//  (여기서는 게임 규칙을 바꾸지 않는다. 보이는 모습만 담당한다.)
// =============================================================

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
  for (const st of statues) items.push({ y: st.y, draw: () => drawStatue(st) });
  for (const b of bullets) items.push({ y: b.y, draw: () => drawBullet(b) });
  addLampPosts(items);
  addSoldiers(items);
  items.sort((a, b) => a.y - b.y);
  for (const item of items) item.draw();

  drawMuzzles();
  drawParticles();
  drawFog();

  // 병사 수: 바뀌는 순간 커지면서 색이 변한다
  const front = project(squad.x, CONFIG.squadY);
  drawLabel(String(squad.count), front.x, front.y - 64, 22 * (1 + 0.7 * countPop), countPop > 0.05 ? countPopColor : '#ffffff');

  // 떠오르는 글자: 처음에 '팡' 하고 커졌다가 제 크기로 돌아온다
  for (const t of texts) {
    const p = project(t.x, t.y);
    if (!p) continue;
    const age = 1 - t.life;
    const pop = age < 0.1 ? 0.5 + age * 11 : Math.max(1, 1.6 - (age - 0.1) * 3);
    ctx.globalAlpha = Math.min(1, t.life * 2.5);
    drawLabel(t.text, p.x, p.y - 80 * p.s, t.size * p.s * pop, t.color);
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  drawHud();
  if (state === 'ready') drawOverlay('GATE SQUAD', '탭(클릭)해서 시작');
  if (state === 'win') drawOverlay(`STAGE ${stage} CLEAR!`, '탭해서 다음 스테이지');
  if (state === 'lose') drawOverlay('GAME OVER', '탭해서 다시 도전');
  drawMuteButton();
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

function drawParticles() {
  for (const pt of particles) {
    const p = project(pt.x, pt.y);
    if (!p) continue;
    const size = pt.size * p.s;
    ctx.globalAlpha = Math.min(1, (pt.life / pt.maxLife) * 2);
    ctx.fillStyle = pt.color;
    ctx.fillRect(p.x - size / 2, p.y - pt.h * p.s - size / 2, size, size);
  }
  ctx.globalAlpha = 1;
}

// 총구 불꽃: 총알이 나가는 순간 아주 잠깐 반짝인다
function drawMuzzles() {
  for (const m of muzzles) {
    const p = project(m.x, CONFIG.squadY - 6);
    if (!p) continue;
    ctx.globalAlpha = Math.min(1, m.life / 0.06);
    ctx.fillStyle = '#fff6c2';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 44 * p.s, 5 * p.s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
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
    if (z.flash > 0 && FLASH_IMAGES[key]) { // 맞는 순간 하얀 실루엣을 덮어 그린다
      ctx.globalAlpha = fadeFor(s) * 0.8;
      drawStanding(FLASH_IMAGES[key], p.x, p.y + z.r * 0.2 * s, height);
      ctx.globalAlpha = fadeFor(s);
    }
  } else {
    ctx.fillStyle = z.boss ? '#7d2bd1' : '#6fbf4a';
    ctx.beginPath();
    ctx.arc(p.x, p.y - z.r * s, z.r * s, 0, Math.PI * 2);
    ctx.fill();
  }
  // 체력바
  if (z.boss ? z.engaged : z.maxHp > 1) {
    const w = z.r * 2 * s;
    const top = p.y - (IMAGES[key] ? height : z.r * 2 * s) - 9 * s;
    const barH = Math.max(2, 5 * s);
    ctx.fillStyle = '#000';
    ctx.fillRect(p.x - w / 2, top, w, barH);
    ctx.fillStyle = '#ff4d4d';
    ctx.fillRect(p.x - w / 2, top, w * (z.hp / z.maxHp), barH);
    // 보스는 남은 체력을 숫자로도 보여 준다
    if (z.boss) drawLabel(String(Math.ceil(z.hp)), p.x, top - 12 * s, 18 * s, '#ffffff');
  }
  ctx.globalAlpha = 1;
}

// 석상: statue.png 가 있으면 그 그림을, 없으면 코드로 돌 조각상을 그린다
function drawStatue(st) {
  const p = project(st.x, st.y);
  if (!p) return;
  const s = p.s;
  const height = 84 * s;
  ctx.globalAlpha = fadeFor(s);
  drawShadow(p.x, p.y, st.r * 1.2 * s);
  if (IMAGES.statue) {
    drawStanding(IMAGES.statue, p.x, p.y + 4 * s, height);
  } else {
    const u = s; // 1 단위 = 분대 위치에서 1픽셀
    ctx.fillStyle = '#6f7883';                                   // 받침대
    ctx.fillRect(p.x - 22 * u, p.y - 22 * u, 44 * u, 22 * u);
    ctx.fillStyle = '#aab3bd';
    ctx.fillRect(p.x - 24 * u, p.y - 26 * u, 48 * u, 6 * u);
    ctx.fillStyle = '#8b949e';                                   // 몸통
    ctx.beginPath();
    ctx.moveTo(p.x - 17 * u, p.y - 26 * u);
    ctx.lineTo(p.x - 12 * u, p.y - 58 * u);
    ctx.lineTo(p.x + 12 * u, p.y - 58 * u);
    ctx.lineTo(p.x + 17 * u, p.y - 26 * u);
    ctx.fill();
    ctx.fillStyle = '#aab3bd';                                   // 머리
    ctx.beginPath();
    ctx.arc(p.x, p.y - 68 * u, 11 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.18)';                          // 오른쪽 절반을 어둡게 → 입체감
    ctx.fillRect(p.x, p.y - 80 * u, 24 * u, 80 * u);
  }
  if (st.flash > 0) { // 맞는 순간 하얗게 번쩍
    if (FLASH_IMAGES.statue) {
      ctx.globalAlpha = fadeFor(s) * 0.8;
      drawStanding(FLASH_IMAGES.statue, p.x, p.y + 4 * s, height);
      ctx.globalAlpha = fadeFor(s);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(p.x - 24 * s, p.y - height, 48 * s, height);
    }
  }
  // 남은 체력과 "부수면 총이 강해진다"는 표시
  drawLabel('총 UP', p.x, p.y - height - 30 * s, 15 * s, '#ffd34d');
  drawLabel(String(Math.ceil(st.hp)), p.x, p.y - height - 12 * s, 22 * s, '#ffffff');
  ctx.globalAlpha = 1;
}

const BULLET_COLORS = ['#ffe680', '#ffae42', '#7df9ff', '#c9a0ff', '#ff7ad9'];
function drawBullet(b) {
  const head = project(b.x, b.y), tail = project(b.x, b.y + 24);
  if (!head || !tail) return;
  const lift = 26; // 총구 높이만큼 땅에서 띄운다
  ctx.strokeStyle = BULLET_COLORS[weaponLevel - 1] || BULLET_COLORS[0]; // 총 레벨마다 색이 다르다
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.2, (3 + weaponLevel * 0.7) * head.s);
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
  ctx.textAlign = 'center';
  ctx.fillStyle = BULLET_COLORS[weaponLevel - 1];
  ctx.fillText(`총 Lv.${weaponLevel}`, W / 2, 27);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#fff';
  ctx.fillText(`병사 ${squad.count}`, W - 12, 27);

  // 보스가 등장하면 화면 위쪽에 큰 체력바와 남은 체력 숫자를 보여 준다
  const boss = zombies.find((z) => z.boss && z.engaged);
  if (boss) {
    const x = 16, y = 48, w = W - 32, h = 22;
    const ratio = Math.max(0, boss.hp / boss.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = '#4a1111';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = ratio > 0.3 ? '#e53935' : '#ff7043'; // 얼마 안 남으면 색이 바뀐다
    ctx.fillRect(x, y, w * ratio, h);
    drawLabel(`BOSS  ${Math.ceil(Math.max(0, boss.hp))} / ${boss.maxHp}`, W / 2, y + h / 2 + 1, 14, '#ffffff');
  }
}

// 왼쪽 아래 소리 켜기/끄기 버튼 (M 키로도 된다)
function drawMuteButton() {
  const b = MUTE_BUTTON;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.arc(b.x + b.size / 2, b.y + b.size / 2, b.size / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '18px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(sfx.isMuted() ? '🔇' : '🔊', b.x + b.size / 2, b.y + b.size / 2 + 1);
  ctx.textBaseline = 'alphabetic';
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
