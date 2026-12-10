# 필요한 일러스트 목록

이 폴더에 **아래 파일 이름 그대로** PNG를 넣으면 게임이 자동으로 그림을 사용합니다.
파일이 없으면 지금처럼 동그라미/사각형으로 그려지니, 그림이 없어도 개발은 계속할 수 있어요.

> ⚠️ 다른 게임(라스트워 등)의 캐릭터·광고 이미지를 캡처해서 쓰면 저작권 문제가 생깁니다.
> 직접 그리거나, AI 이미지 생성, 무료 에셋(아래 링크)을 사용하세요.

## 1단계 — 지금 바로 코드에 연결되어 있는 것 (필수 4종 + 석상)

| 파일 이름 | 무엇 | 권장 크기 | 메모 |
|---|---|---|---|
| `soldier.png` | 아군 병사 1명 (위에서 본 / 뒷모습) | 64×80 px | 배경 투명. 총을 위쪽으로 겨눈 모습 |
| `zombie.png` | 일반 좀비 | 64×64 px | 배경 투명. 정면(아래쪽을 바라봄) |
| `boss.png` | 보스 좀비 | 256×256 px | 배경 투명. 크고 위협적으로 |
| `road.png` | 세로로 반복되는 도로 배경 | 420×740 px | **위아래가 이어지도록(seamless)** 그려야 스크롤이 자연스러움 |
| `statue.png` | 부수면 총이 강해지는 석상 (선택) | 128×192 px | 배경 투명. 정면, 받침대 위에 선 돌 조각상. 없으면 코드로 그린 회색 석상이 나옴 |
| `zombie_fast.png` | 빠른 좀비 (선택) | 64×64 px | 배경 투명. 없으면 zombie.png 에 붉은색을 입혀서 씀 |
| `zombie_tank.png` | 단단한 좀비 (선택) | 128×128 px | 배경 투명. 없으면 zombie.png 에 푸른색을 입혀서 크게 씀 |
| `barrel.png` | 폭발하는 드럼통 (선택) | 96×128 px | 배경 투명. 없으면 코드로 그린 빨간 드럼통 |
| `crate.png` | 연사 강화 상자 (선택) | 128×128 px | 배경 투명. 없으면 코드로 그린 나무 상자 |

## 2단계 — 게임을 예쁘게 만들 때 추가할 것

| 파일 이름 (예정) | 무엇 |
|---|---|
| `gate_blue.png` / `gate_red.png` | 좋은/나쁜 게이트 패널 (반투명 유리 느낌) |
| `bullet.png` | 총알 (작은 노란 빛줄기) |
| `muzzle_flash.png` | 총구 화염 |
| `explosion_*.png` | 폭발 애니메이션 프레임 (스프라이트 시트) |

## 3단계 — 출시 느낌 낼 때

| 파일 이름 (예정) | 무엇 |
|---|---|
| `logo.png` | 게임 로고 (타이틀 화면) |
| `icon_512.png` | 앱/웹 아이콘 |
| `ui_button.png` | 버튼 배경 |
| `title_bg.png` | 타이틀 화면 배경 |

## 그림을 구하는 방법

1. **무료 에셋** — [Kenney.nl](https://kenney.nl/assets) (CC0, 출처 표기 없이 사용 가능), [OpenGameArt](https://opengameart.org) (라이선스 확인 필요), [itch.io 무료 에셋](https://itch.io/game-assets/free)
2. **AI 이미지 생성** — "top-down cartoon soldier sprite, transparent background, mobile game style" 같은 프롬프트로 만든 뒤 배경 제거
3. **직접 그리기** — Aseprite, Procreate, Figma 등. 작은 크기라 단순한 그림도 충분히 예뻐요

## 소리 (assets/sounds)

`shoot.mp3`, `gate_good.mp3`, `gate_bad.mp3`, `zombie_die.mp3`, `boss.mp3`, `bgm.mp3` — 나중에 단계에서 추가 예정
