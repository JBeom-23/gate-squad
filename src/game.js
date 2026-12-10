// =============================================================
//  Gate Squad — 게이트 러너 슈팅 게임 (v0.5, 원근 카메라 + 손맛 효과)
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
//   6-2. 손맛 효과 (파티클, 번쩍임)
//   8. 게임 루프
//
//  다른 파일
//   - src/render.js : 화면 그리기 (7번. 원근 카메라로 3D 느낌)
//   - src/sound.js  : 효과음 (sfx.shoot() 처럼 부른다)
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
  zombieMinExtraSpeed: 15, // 좀비마다 다가오는 속도가 다르다 (가장 느린 좀비)
  zombieMaxExtraSpeed: 70, //                               (가장 빠른 좀비)
  zombieSway: 14,          // 좀비가 좌우로 비틀거리는 최대 폭 (크게 하면 많이 흔들린다)
  bossExtraSpeed: 10,      // 보스가 도로보다 더 빨리 다가오는 속도
  bossFightY: 230,         // 보스가 여기까지 오면 '보스전' 시작: 천천히 다가온다
  bossFightSpeed: 28,      // 보스전 중 보스가 다가오는 속도 (작을수록 싸울 시간이 길다)
  bossFightSeconds: 6,     // 보스 체력 = 기본 체력 + (분대 화력 × 이 시간). 크게 하면 보스가 오래 버틴다
  spawnAhead: 900,         // 이만큼 먼 곳에서 미리 등장시킨다 (멀리서 다가오는 게 보이도록)
  soldierGap: 17,          // 병사 사이 가로 간격
  maxDrawnSoldiers: 60,    // 화면에 그리는 병사 최대 수 (성능용)
  maxWeaponLevel: 5,       // 총 최대 레벨
  statueCrashLoss: 3,      // 석상을 못 부수고 부딪히면 잃는 병사 수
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
  statue: 'assets/images/statue.png',
};
const IMAGES = {};
const FLASH_IMAGES = {}; // 같은 그림의 '하얀 실루엣' — 총에 맞는 순간 덮어 그려서 번쩍이게 한다
for (const [name, src] of Object.entries(IMAGE_FILES)) {
  const img = new Image();
  img.onload = () => {
    IMAGES[name] = img;
    if (name !== 'road') FLASH_IMAGES[name] = makeWhiteCopy(img);
  };
  img.src = src;
}

function makeWhiteCopy(img) {
  const copy = document.createElement('canvas');
  copy.width = img.width;
  copy.height = img.height;
  const c = copy.getContext('2d');
  c.drawImage(img, 0, 0);
  c.globalCompositeOperation = 'source-in'; // 그림이 있는 부분만 흰색으로 칠한다
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, copy.width, copy.height);
  return copy;
}

// ---------------------------------------------------------------
// 3. 게임 상태
// ---------------------------------------------------------------
let state = 'ready';   // 'ready' | 'playing' | 'win' | 'lose'
let stage = 1;
let squad, zombies, bullets, gates, statues, texts, events, distance, fireTimer, roadOffset, shake;
let weaponLevel, time, strayTimer;
let particles, muzzles, countPop, countPopColor, shownCount; // 손맛 효과용

function resetStage() {
  squad = { x: W / 2, targetX: W / 2, count: CONFIG.startSoldiers };
  zombies = [];
  bullets = [];
  gates = [];
  statues = [];    // 부수면 총이 강해지는 석상
  texts = [];      // "+10" 같은 떠오르는 글자
  events = buildStage(stage);
  distance = 0;
  fireTimer = 0;
  roadOffset = 0;
  shake = 0;
  weaponLevel = 1; // 총 레벨 (스테이지마다 1부터 다시 시작)
  time = 0;        // 스테이지 시작 후 흐른 시간 (초)
  strayTimer = 2;  // 다음 '떠돌이 좀비'가 나올 때까지 남은 시간
  particles = [];  // 튀는 조각들
  muzzles = [];    // 총구 불꽃
  countPop = 0;    // 병사 수 글자가 커지는 정도 (0~1)
  countPopColor = '#ffffff';
  shownCount = squad.count;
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
    // 두 라운드마다 석상 하나 (좀비 무리와 다음 게이트 사이)
    if (i % 2 === 0) list.push({ at: d + 210, type: 'statue', hp: 12 + i * 5 + stageNum * 6 });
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

// 좀비 한 마리 만들기. 좀비마다 속도와 비틀거림이 달라서 제각각 다가온다.
// ahead: 원래 등장 지점보다 얼마나 더 먼 곳에 만들지 (빠른 좀비일수록 더 멀리 놓아야 도착 시간이 같다)
function makeZombie(hp, ahead, spread) {
  const extraSpeed = randInt(CONFIG.zombieMinExtraSpeed, CONFIG.zombieMaxExtraSpeed);
  const speedRatio = (CONFIG.scrollSpeed + extraSpeed) / CONFIG.scrollSpeed;
  const baseX = randInt(CONFIG.roadLeft + 20, CONFIG.roadRight - 20);
  return {
    x: baseX,
    baseX,                                   // 비틀거림의 중심 위치
    y: -20 - Math.random() * spread - ahead * speedRatio,
    r: 16,
    hp,
    maxHp: hp,
    boss: false,
    extraSpeed,
    swayAmp: Math.random() * CONFIG.zombieSway,   // 좌우로 얼마나 크게
    swaySpeed: 0.5 + Math.random() * 0.8,         // 얼마나 빨리
    swayPhase: Math.random() * Math.PI * 2,       // 어느 타이밍에
  };
}

function spawnEvent(ev, ahead) {
  if (ev.type === 'gates') {
    const pair = makeGatePair();
    pair.y -= ahead;
    gates.push(pair);
  } else if (ev.type === 'wave') {
    for (let i = 0; i < ev.amount; i++) zombies.push(makeZombie(ev.hp, ahead, 380));
  } else if (ev.type === 'statue') {
    const side = Math.random() < 0.5 ? -1 : 1; // 왼쪽 차선 또는 오른쪽 차선
    statues.push({ x: W / 2 + side * 75, y: -60 - ahead, r: 24, hp: ev.hp, maxHp: ev.hp, flash: 0 });
  } else if (ev.type === 'boss') {
    const bossAhead = ahead * (CONFIG.scrollSpeed + CONFIG.bossExtraSpeed) / CONFIG.scrollSpeed;
    zombies.push({ x: W / 2, y: -80 - bossAhead, r: 48, hp: ev.hp, maxHp: ev.hp, baseHp: ev.hp, boss: true, engaged: false, extraSpeed: CONFIG.bossExtraSpeed });
  }
}

// ---------------------------------------------------------------
// 5. 입력
// ---------------------------------------------------------------
const keys = {};
window.addEventListener('keydown', (e) => {
  keys[e.key] = true;
  if (e.key === ' ' || e.key === 'Enter') onTap();
  if (e.key === 'm' || e.key === 'M') sfx.toggleMute();
});
window.addEventListener('keyup', (e) => { keys[e.key] = false; });

function toCanvasX(clientX) {
  const rect = canvas.getBoundingClientRect();
  return ((clientX - rect.left) / rect.width) * W;
}
// 왼쪽 아래 소리 버튼의 위치
const MUTE_BUTTON = { x: 10, y: H - 48, size: 36 };

canvas.addEventListener('pointerdown', (e) => {
  const rect = canvas.getBoundingClientRect();
  const x = toCanvasX(e.clientX);
  const y = ((e.clientY - rect.top) / rect.height) * H;
  sfx.unlock(); // 브라우저는 화면을 한 번 눌러야 소리를 허락한다
  const b = MUTE_BUTTON;
  if (x >= b.x && x <= b.x + b.size && y >= b.y && y <= b.y + b.size) {
    sfx.toggleMute();
    return;
  }
  squad && (squad.targetX = x);
  onTap();
});
canvas.addEventListener('pointermove', (e) => {
  if (state === 'playing') squad.targetX = toCanvasX(e.clientX);
});

function onTap() {
  sfx.unlock();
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
  time += dt;
  roadOffset = (roadOffset + fall) % 80;

  // 이벤트 등장 — 도착할 시점보다 spawnAhead 만큼 일찍, 그만큼 먼 곳에 만든다
  while (events.length && events[0].at - CONFIG.spawnAhead <= distance) {
    const ev = events.shift();
    spawnEvent(ev, ev.at - distance);
  }

  // 무리와 별개로, 가끔 한 마리씩 랜덤한 때에 나타나는 '떠돌이 좀비' (보스 등장 전까지)
  strayTimer -= dt;
  if (strayTimer <= 0 && events.length > 0) {
    strayTimer = 0.7 + Math.random() * 1.8;
    zombies.push(makeZombie(1 + Math.floor(stage / 2), CONFIG.spawnAhead, 0));
  }

  // 분대 이동 (키보드 우선, 아니면 마우스/터치 위치로 부드럽게 따라감)
  if (keys.ArrowLeft || keys.a) squad.targetX = squad.x - CONFIG.squadMoveSpeed * dt * 3;
  if (keys.ArrowRight || keys.d) squad.targetX = squad.x + CONFIG.squadMoveSpeed * dt * 3;
  const half = squadWidth() / 2 + 4; // 분대가 도로 밖으로 나가지 않게
  squad.targetX = Math.max(CONFIG.roadLeft + half, Math.min(CONFIG.roadRight - half, squad.targetX));
  squad.x += (squad.targetX - squad.x) * Math.min(1, dt * 10);

  // 사격: 병사가 많을수록 더 자주, 더 세게 쏜다
  fireTimer -= dt;
  const damage = bulletDamage();
  while (fireTimer <= 0) {
    fireTimer += 1 / shotsPerSecond();
    const spread = squadWidth() / 2;
    const x = squad.x + (Math.random() * 2 - 1) * spread;
    bullets.push({ x, y: CONFIG.squadY - 20, damage });
    if (muzzles.length < 12) muzzles.push({ x, life: 0.06 }); // 총구 불꽃
    sfx.shoot(weaponLevel);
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
      addText(`${chosen.op}${chosen.value}`, squad.x, CONFIG.squadY - 50, isGoodGate(chosen) ? '#5dff8a' : '#ff6b6b', 46);
      if (squad.count < before) {
        shake = 6;
        sfx.gateBad();
      } else {
        sfx.gateGood();
      }
    }
  }

  // 석상: 도로와 함께 다가온다. 총으로 부수면 총 업그레이드, 못 부수고 부딪히면 병사를 잃는다
  for (const st of statues) {
    st.y += fall;
    st.flash = Math.max(0, st.flash - dt);
    for (const b of bullets) {
      if (b.dead) continue;
      const dx = b.x - st.x, dy = b.y - st.y;
      if (dx * dx + dy * dy < st.r * st.r) {
        b.dead = true;
        st.hp -= b.damage;
        st.flash = 0.08; // 맞으면 잠깐 하얗게 번쩍
        spark(b.x, st.y, 40);
        sfx.statueHit();
      }
    }
    if (st.hp <= 0) {
      st.gone = true;
      burst(st.x, st.y, STONE_COLORS, 22, 190, 40); // 돌 조각이 사방으로 튄다
      shake = Math.max(shake, 5);
      sfx.upgrade();
      if (weaponLevel < CONFIG.maxWeaponLevel) {
        weaponLevel += 1;
        addText(`총 Lv.${weaponLevel}!`, st.x, st.y, '#ffd34d');
      } else {
        squad.count += 5; // 이미 최대 레벨이면 병사를 대신 준다
        addText('+5', st.x, st.y, '#5dff8a');
      }
    } else if (st.y + st.r > CONFIG.squadY - 15 && Math.abs(st.x - squad.x) < squadWidth() / 2 + st.r) {
      st.gone = true;
      squad.count -= CONFIG.statueCrashLoss;
      addText(`-${CONFIG.statueCrashLoss}`, squad.x, CONFIG.squadY - 50, '#ff6b6b');
      burst(st.x, st.y, STONE_COLORS, 14, 150, 40);
      shake = 6;
      sfx.hurt();
    }
  }

  // 좀비 이동 & 충돌
  for (const z of zombies) {
    if (z.boss) {
      // 사정거리에 들어오는 순간, 지금 분대 화력에 맞춰 보스 체력을 정한다.
      // (병사를 아무리 많이 모아도 보스가 순식간에 죽지 않게)
      if (!z.engaged && z.y >= -70) {
        z.engaged = true;
        z.maxHp = Math.round(z.baseHp + shotsPerSecond() * bulletDamage() * CONFIG.bossFightSeconds);
        z.hp = z.maxHp;
        addText('BOSS!', W / 2, CONFIG.squadY - 160, '#ff6b6b', 52);
        sfx.bossAppear();
      }
      // 가까이 오면 천천히 다가오며 싸운다
      const fighting = z.y >= CONFIG.bossFightY;
      z.y += (fighting ? CONFIG.bossFightSpeed : CONFIG.scrollSpeed + z.extraSpeed) * dt;
    } else {
      z.y += (CONFIG.scrollSpeed + z.extraSpeed) * dt;
    }
    if (!z.boss) {
      // 좌우로 비틀거리며 다가온다 (도로 밖으로는 나가지 않게)
      const sway = Math.sin(time * z.swaySpeed + z.swayPhase) * z.swayAmp;
      z.x = Math.max(CONFIG.roadLeft + 12, Math.min(CONFIG.roadRight - 12, z.baseX + sway));
    }

    // 총알에 맞았나?
    z.flash = Math.max(0, (z.flash || 0) - dt);
    for (const b of bullets) {
      if (b.dead) continue;
      const dx = b.x - z.x, dy = b.y - z.y;
      if (dx * dx + dy * dy < z.r * z.r) {
        b.dead = true;
        z.hp -= b.damage;
        z.flash = 0.09;            // 맞는 순간 하얗게 번쩍
        if (!z.boss) z.y -= 1.5;   // 살짝 뒤로 밀린다
        spark(b.x, z.y, z.r * 1.6);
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
        sfx.hurt();
      }
    }

    // 쓰러지는 순간: 조각이 튀고 소리가 난다
    if (z.hp <= 0 && !z.dead) {
      z.dead = true;
      if (z.boss) {
        burst(z.x, z.y, BOSS_COLORS, 70, 330, 70);
        shake = 18;
        sfx.bossDown();
      } else {
        burst(z.x, z.y, ZOMBIE_COLORS, 9, 150, 22);
        sfx.zombieDie();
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
  statues = statues.filter((st) => !st.gone && st.y < H + 60);

  if (squad.count <= 0) {
    squad.count = 0;
    state = 'lose';
    sfx.gameOver();
  }
}

// ---------------------------------------------------------------
// 6-2. 손맛 효과 — 규칙에는 영향이 없고 보는 맛만 더한다.
//      게임이 끝난 뒤에도 폭발이 이어지도록 update 와 따로 매 프레임 돌린다.
// ---------------------------------------------------------------
const ZOMBIE_COLORS = ['#6fbf4a', '#4e8f33', '#8fd45f', '#7a5a8c'];
const BOSS_COLORS = ['#a46bd6', '#7d2bd1', '#c9a0ff', '#3a3340', '#ffd34d'];
const STONE_COLORS = ['#aab3bd', '#8b949e', '#6f7883', '#d5dbe1'];

// 조각 여러 개를 (x, y) 에서 사방으로 튀긴다. power: 튀는 세기, height: 시작 높이
function burst(x, y, colors, amount, power, height) {
  for (let i = 0; i < amount && particles.length < 320; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = power * (0.3 + Math.random() * 0.7);
    particles.push({
      x, y,
      h: height * (0.3 + Math.random() * 0.7),   // 땅에서의 높이
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed * 0.6,
      vh: power * (0.6 + Math.random() * 0.9),   // 위로 솟는 속도
      size: 3 + Math.random() * 4,
      color: colors[Math.floor(Math.random() * colors.length)],
      life: 0.5 + Math.random() * 0.5,
      maxLife: 1,
    });
  }
}

// 총알이 맞은 자리에 튀는 작은 불똥
function spark(x, y, height) {
  if (particles.length > 260) return;
  particles.push({
    x, y,
    h: height * (0.5 + Math.random() * 0.4),
    vx: (Math.random() - 0.5) * 120,
    vy: 40 + Math.random() * 60,
    vh: 60 + Math.random() * 80,
    size: 2.5,
    color: '#fff3b0',
    life: 0.18,
    maxLife: 0.18,
  });
}

function updateEffects(dt) {
  const fall = state === 'playing' ? CONFIG.scrollSpeed * dt : 0; // 조각도 도로와 함께 뒤로 흘러간다
  shake = Math.max(0, shake - dt * 20);

  for (const p of particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt + fall;
    p.vh -= 620 * dt;            // 중력
    p.h += p.vh * dt;
    if (p.h < 0) {               // 땅에 닿으면 살짝 튀고 느려진다
      p.h = 0;
      p.vh *= -0.35;
      p.vx *= 0.6;
      p.vy *= 0.6;
    }
    p.life -= dt;
  }
  particles = particles.filter((p) => p.life > 0);

  for (const m of muzzles) m.life -= dt;
  muzzles = muzzles.filter((m) => m.life > 0);

  for (const t of texts) { t.y -= 40 * dt; t.life -= dt; }
  texts = texts.filter((t) => t.life > 0);

  // 병사 수가 바뀌면 숫자가 커졌다가 돌아온다 (늘면 초록, 줄면 빨강)
  if (squad.count !== shownCount) {
    countPopColor = squad.count > shownCount ? '#5dff8a' : '#ff6b6b';
    countPop = 1;
    shownCount = squad.count;
  }
  countPop = Math.max(0, countPop - dt * 3.5);
}

// 분대 화력: 병사가 많을수록, 총 레벨이 높을수록 더 자주, 더 세게 쏜다
function shotsPerSecond() {
  return (6 + Math.min(squad.count, 40) * 0.6) * (1 + 0.15 * (weaponLevel - 1));
}
function bulletDamage() {
  return weaponLevel + Math.floor(squad.count / 40);
}

function addText(text, x, y, color, size = 30) {
  texts.push({ text, x, y, color, size, life: 1 });
}

// 병사 수에 따라 분대가 차지하는 폭
function squadWidth() {
  const shown = Math.min(squad.count, CONFIG.maxDrawnSoldiers);
  return Math.min(8, Math.max(1, shown)) * CONFIG.soldierGap;
}

// ---------------------------------------------------------------
// 8. 게임 루프 — 1초에 약 60번 update → draw 반복
// ---------------------------------------------------------------
let lastTime = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000); // 탭 전환 후 큰 점프 방지
  lastTime = now;
  update(dt);
  updateEffects(dt);
  draw();
  requestAnimationFrame(loop);
}

resetStage();
// 모든 파일(render.js 포함)이 준비된 뒤에 게임 루프를 시작한다
window.addEventListener('load', () => requestAnimationFrame(loop));
