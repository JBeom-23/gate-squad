# Gate Squad

게이트를 골라 병사를 늘리고, 몰려오는 좀비와 보스를 쓰러뜨리는 웹 게임.
HTML + JavaScript(Canvas)만 사용해서, 설치할 것 없이 브라우저에서 바로 돌아갑니다.

## 실행 방법

터미널에서 이 폴더로 이동한 뒤:

```bash
python3 -m http.server 8000
```

브라우저에서 http://localhost:8000 열기.
(VS Code를 쓴다면 "Live Server" 확장으로 index.html 을 열어도 됩니다.)

**조작**: 마우스/터치로 좌우 드래그, 또는 ← → 키 / A D 키. 시작·재시작은 클릭 또는 스페이스. 소리 켜기/끄기는 왼쪽 아래 버튼 또는 M 키.

## 폴더 구조

```
gate-squad/
├── index.html          # 웹페이지 (캔버스 하나)
├── src/game.js         # 게임 규칙: 설정값, 스테이지, 좀비, 충돌 (주석 많음)
├── src/render.js       # 화면 그리기 (원근 카메라)
├── src/sound.js        # 효과음 (소리 파일 없이 코드로 만든다)
├── assets/
│   ├── images/         # 일러스트 — 필요한 목록은 assets/images/README.md
│   └── sounds/         # 효과음/배경음 (예정)
└── docs/
    ├── ROADMAP.md      # 다음에 무엇을 만들지
    └── GIT_GUIDE.md    # git/GitHub 사용법
```

## 다음 할 일

[docs/ROADMAP.md](docs/ROADMAP.md) 참고.
