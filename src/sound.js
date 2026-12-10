// =============================================================
//  효과음 — 소리 파일 없이 코드로 직접 만든다 (Web Audio)
//
//  게임 코드에서는 sfx.shoot(), sfx.zombieDie() 처럼 부르기만 하면 된다.
//  소리를 바꾸고 싶으면 아래 숫자(주파수 Hz, 길이 초, 크기)를 고치면 된다.
//   - 주파수가 높을수록 높은 소리
//   - type: 'sine' 부드러움 / 'triangle' 맑음 / 'square' 게임기 느낌 / 'sawtooth' 거침
// =============================================================

const sfx = (() => {
  let audio = null;                                   // 브라우저의 소리 장치
  let muted = localStorage.getItem('muted') === '1';  // 음소거 여부 (다음에 와도 기억)
  const lastPlayed = {};                              // 소리별 마지막 재생 시각 (너무 자주 울리지 않게)

  // 브라우저는 사용자가 화면을 한 번 누른 뒤에야 소리를 허락한다 → 첫 탭에서 부른다
  function unlock() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!audio && AudioContext) audio = new AudioContext();
    if (audio && audio.state === 'suspended') audio.resume();
  }

  // 같은 소리가 minGap 초 안에 또 울리려 하면 건너뛴다
  function ready(name, minGap) {
    if (muted || !audio || audio.state !== 'running') return false;
    const now = audio.currentTime;
    if (now - (lastPlayed[name] ?? -1) < minGap) return false;
    lastPlayed[name] = now;
    return true;
  }

  // 음 하나: from Hz 에서 to Hz 로 미끄러지며 dur 초 동안 울리고 사라진다
  function tone({ from, to = from, dur, type = 'square', vol = 0.08, delay = 0 }) {
    const start = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + dur);
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain).connect(audio.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  // 잡음: '퍽', '쾅' 같은 타격음. cutoff 가 낮을수록 둔탁하다
  function noise({ dur, vol = 0.1, cutoff = 1200, delay = 0 }) {
    const start = audio.currentTime + delay;
    const length = Math.floor(audio.sampleRate * dur);
    const buffer = audio.createBuffer(1, length, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const source = audio.createBufferSource();
    source.buffer = buffer;
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, start);
    const gain = audio.createGain();
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    source.connect(filter).connect(gain).connect(audio.destination);
    source.start(start);
  }

  return {
    unlock,
    isMuted: () => muted,
    toggleMute() {
      muted = !muted;
      localStorage.setItem('muted', muted ? '1' : '0');
    },

    // 총 쏘는 소리 (총 레벨이 오르면 조금 더 높은 소리)
    shoot(level = 1) {
      if (!ready('shoot', 0.09)) return;
      tone({ from: 700 + level * 90, to: 320, dur: 0.05, type: 'square', vol: 0.025 });
    },
    // 좀비가 쓰러지는 소리
    zombieDie() {
      if (!ready('zombieDie', 0.05)) return;
      noise({ dur: 0.12, vol: 0.12, cutoff: 900 });
      tone({ from: 240, to: 70, dur: 0.12, type: 'sine', vol: 0.1 });
    },
    // 석상에 총알이 맞는 소리
    statueHit() {
      if (!ready('statueHit', 0.07)) return;
      tone({ from: 1300, to: 900, dur: 0.03, type: 'triangle', vol: 0.05 });
    },
    // 좋은 게이트: 올라가는 두 음
    gateGood() {
      if (!ready('gate', 0.1)) return;
      tone({ from: 660, dur: 0.1, type: 'triangle', vol: 0.12 });
      tone({ from: 990, dur: 0.16, type: 'triangle', vol: 0.12, delay: 0.08 });
    },
    // 나쁜 게이트: 내려가는 거친 음
    gateBad() {
      if (!ready('gate', 0.1)) return;
      tone({ from: 260, to: 110, dur: 0.28, type: 'sawtooth', vol: 0.1 });
    },
    // 총 업그레이드: 올라가는 네 음
    upgrade() {
      if (!ready('upgrade', 0.2)) return;
      noise({ dur: 0.25, vol: 0.14, cutoff: 1800 }); // 석상이 부서지는 소리
      [523, 659, 784, 1047].forEach((hz, i) => tone({ from: hz, dur: 0.14, type: 'triangle', vol: 0.12, delay: 0.05 + i * 0.07 }));
    },
    // 드럼통 폭발
    explosion() {
      if (!ready('explosion', 0.15)) return;
      noise({ dur: 0.5, vol: 0.28, cutoff: 600 });
      tone({ from: 140, to: 35, dur: 0.45, type: 'sine', vol: 0.22 });
    },
    // 상자: 연사 강화 (쭉 올라가는 소리)
    powerUp() {
      if (!ready('powerUp', 0.2)) return;
      noise({ dur: 0.15, vol: 0.1, cutoff: 1500 }); // 상자가 부서지는 소리
      tone({ from: 300, to: 1400, dur: 0.3, type: 'square', vol: 0.07, delay: 0.04 });
    },
    // 병사를 잃었을 때
    hurt() {
      if (!ready('hurt', 0.12)) return;
      noise({ dur: 0.15, vol: 0.14, cutoff: 500 });
      tone({ from: 180, to: 70, dur: 0.18, type: 'square', vol: 0.08 });
    },
    // 보스 등장
    bossAppear() {
      if (!ready('bossAppear', 1)) return;
      tone({ from: 110, to: 55, dur: 0.7, type: 'sawtooth', vol: 0.12 });
      tone({ from: 116, to: 58, dur: 0.7, type: 'sawtooth', vol: 0.08 });
    },
    // 보스 처치: 큰 폭발 + 승리 음
    bossDown() {
      if (!ready('bossDown', 1)) return;
      noise({ dur: 0.9, vol: 0.25, cutoff: 700 });
      tone({ from: 160, to: 40, dur: 0.8, type: 'sine', vol: 0.2 });
      [523, 659, 784, 1047, 1319].forEach((hz, i) => tone({ from: hz, dur: 0.22, type: 'triangle', vol: 0.12, delay: 0.5 + i * 0.11 }));
    },
    // 게임 오버: 내려가는 세 음
    gameOver() {
      if (!ready('gameOver', 1)) return;
      [392, 330, 220].forEach((hz, i) => tone({ from: hz, to: hz * 0.94, dur: 0.3, type: 'square', vol: 0.09, delay: i * 0.22 }));
    },
  };
})();
