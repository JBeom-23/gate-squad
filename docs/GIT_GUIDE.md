# git / GitHub 사용 가이드

## 개념 3줄 요약
- **git**: 내 컴퓨터에서 파일의 "저장 시점(커밋)"을 기록하는 도구. 게임의 세이브 포인트 같은 것.
- **커밋(commit)**: 세이브 포인트 하나. "좀비 파티클 추가" 처럼 메시지를 붙여 저장.
- **GitHub**: 그 세이브 기록을 인터넷에 올려두는 곳. 백업 + 다른 컴퓨터에서 이어서 작업 + 게임 공개(GitHub Pages).

## 매일 쓰는 명령어 (이것만 알면 됨)

```bash
git status                 # 무엇이 바뀌었는지 보기
git add .                  # 바뀐 파일 전부 커밋 준비
git commit -m "보스 체력바 추가"   # 세이브 포인트 만들기
git log --oneline          # 지금까지 커밋 목록
git push                   # GitHub에 올리기 (연결한 뒤부터)
```

Claude에게 **"지금까지 한 거 커밋해줘"** 라고 말해도 됩니다.

## 망쳤을 때

```bash
git restore src/game.js    # 마지막 커밋 이후 바꾼 내용 버리기 (되돌릴 수 없음, 주의)
git log --oneline          # 돌아가고 싶은 커밋 찾기
```
겁나면 Claude에게 "어제 버전으로 돌려줘"라고 말하고, 무엇을 할지 먼저 설명해 달라고 하세요.

## GitHub에 처음 연결하기 (한 번만)

1. https://github.com 가입
2. 오른쪽 위 **+** → **New repository** → 이름 `gate-squad`, **README 추가 체크 해제** → Create
3. 화면에 나오는 주소(`https://github.com/내아이디/gate-squad.git`)를 복사해서:

```bash
git remote add origin https://github.com/내아이디/gate-squad.git
git push -u origin main
```

4. 비밀번호를 물으면 GitHub 비밀번호가 아니라 **Personal Access Token**이 필요합니다.
   더 쉬운 방법: GitHub CLI 설치 후 로그인 → `brew install gh` → `gh auth login`

## 게임을 인터넷에 공개하기 (GitHub Pages)

GitHub 저장소 → **Settings** → **Pages** → Branch: `main`, 폴더 `/ (root)` → Save.
1~2분 뒤 `https://내아이디.github.io/gate-squad/` 에서 누구나 플레이 가능!
(저장소가 public 이어야 무료로 됩니다.)
