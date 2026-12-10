# Gate Squad — Claude 작업 메모

- 사용자는 게임 개발이 처음이다. 변경할 때마다 무엇을 왜 바꿨는지 쉬운 한국어로 짧게 설명한다.
- 빌드 도구 없이 순수 HTML + JS(Canvas). 외부 라이브러리 추가 전에 먼저 물어본다.
- 파일 구성: `src/game.js` (규칙: CONFIG, 스테이지, update, 손맛 효과), `src/render.js` (화면 그리기), `src/sound.js` (효과음, `sfx.이름()` 으로 호출). 빌드 없이 script 태그 순서(sound → game → render)로 불러온다. 한국어 주석을 유지한다.
- 난이도는 `CONFIG`, `ZOMBIE_TYPES`, `PROP_TYPES`, `buildStage()` 로 조절한다. 밸런스를 바꾸면 봇으로 여러 번 자동 플레이해서 스테이지별 승률을 확인한다 (목표: 잘하는 플레이는 4스테이지까지 안정적, 보통 플레이는 1스테이지 약 90%에서 점점 하락).
- 손맛 효과(파티클, 번쩍임, 글자 연출)는 `updateEffects()` 에서 돌리고 게임 규칙에 영향을 주지 않게 한다.
- 게임 규칙(update)은 위에서 내려다본 평면 좌표 (x, y) 로 계산하고, 그릴 때만 `project()` 로 원근 화면 좌표로 바꾼다. 3D 느낌을 조절할 때는 `CAMERA` 값과 그리기 코드만 고치고 규칙 코드는 건드리지 않는다.
- 그림은 `assets/images/` 에서 파일명으로 불러오고, 없으면 도형으로 대체하는 방식을 유지한다. 새 그림을 쓰면 `assets/images/README.md` 목록도 갱신한다.
- 기능 하나를 끝낼 때마다 커밋을 제안한다. `docs/ROADMAP.md` 체크박스도 갱신한다.
- 다른 상용 게임의 이름, 캐릭터, 그림을 그대로 쓰지 않는다 (오리지널 게임).
- 실행: `python3 -m http.server 8000` 후 http://localhost:8000
