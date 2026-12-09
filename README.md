# Aragon Lab

여러 서비스의 방문자를 **하나의 허브와 하나의 구독 리스트**로 모으고, 반복 작업(상태 점검·쇼츠 소재·뉴스레터 초안·주간 리포트)을 GitHub Actions로 돌리는 저장소입니다.

```
site/                 허브 사이트 (Vercel 정적 배포)
  projects.json       ★ 모든 작품·기관 사례·수익화 스위치를 여기서 관리
  widget/aragon.js    각 서비스에 붙이는 공통 위젯 (구독 + 다른 작품 보기)
api/subscribe.js      구독 API → Google Sheets 로 저장 (서버·DB 없음)
tools/subscribe-sheet.gs  Google Apps Script (구독자 시트 + 주간 집계)
automation/           자동화 스크립트
.github/workflows/    매일·매주 자동 실행
scripts/project.mjs   작품·기관 사례 켜기/끄기/추가/삭제
study/                스터디 노트: 덱 내용(decks/*.mjs) → site/study/ 슬라이드 + 해설 영상
```

## 1. 설치·확인 (5분)

```bash
npm ci
npm test
npm run dev        # http://localhost:4173 허브 미리보기
```

## 2. 기관 사례·작품 켜고 끄기

PSEA·국민안전교육진흥회(sef.kr)·FDA Korea 는 `section: "client"` 로 들어 있습니다. 숨기면 허브에서 사라지고 데이터는 남습니다. 모두 숨기면 "구축 사례" 메뉴도 자동으로 사라집니다.

```bash
npm run project -- list
npm run project -- hide psea
npm run project -- show psea
npm run project -- add-client acme "에이크미" "사내 포털 구축" https://acme.example
npm run project -- remove acme
```

`site/projects.json` 을 직접 고쳐도 됩니다(`"visible": false`). 커밋하면 Vercel 이 다시 배포합니다.

## 3. 허브 배포 (Vercel)

1. 배포됨: https://aragon-lab.vercel.app (Vercel 팀 0xaragon90s-projects, 프로젝트 aragon-lab). 운영 주소만 공개, 미리보기 주소는 Vercel 로그인 보호.
2. 구독 저장소 만들기: `tools/subscribe-sheet.gs` 상단 안내대로 Google 시트 + Apps Script 웹앱을 배포합니다.
3. Vercel 환경 변수
   | 이름 | 값 |
   |---|---|
   | `SUBSCRIBE_WEBHOOK_URL` | Apps Script 웹앱 URL |
   | `SUBSCRIBE_SHARED_SECRET` | 임의의 긴 문자열 (Apps Script 속성과 같게) |
   | `ALLOWED_ORIGINS` | (선택) 위젯을 붙일 도메인. 기본: `*.vercel.app, hex-aragon.github.io, sef.kr` |
4. `site/projects.json` 의 `studio.youtube`, `studio.kakaoChannel` 에 주소를 넣으면 버튼이 나타납니다.

## 4. 각 서비스에 위젯 붙이기

`</body>` 바로 앞에 한 줄:

```html
<script src="https://aragon-lab.vercel.app/widget/aragon.js" charset="utf-8" data-service="seoye" data-topic="hanja" defer></script>
```

| 서비스 | data-service | data-topic |
|---|---|---|
| 먹빛 | seoye | hanja |
| 삼경 운세마을 | saju | fortune |
| CueTalk | cuetalk | english |
| 게임들 | (projects.json id) | game |
| 개발자 포털 | stateroot 등 | dev |

옵션: `data-mode="subscribe"`(구독만) · `"works"`(작품만), `data-target="#footer"`(넣을 위치), `data-theme="dark"`.
앱인토스 안에서는 외부 링크·외부 수집 정책이 따로 있으니 위젯을 끄고 배포하세요 → [docs/apps-in-toss.md](docs/apps-in-toss.md)

## 5. 자동화 (GitHub Actions)

| 워크플로 | 언제 (KST) | 하는 일 | 필요한 설정 |
|---|---|---|---|
| `ci` | 푸시마다 | 테스트 | 없음 |
| `uptime` | 매일 09:17 | 서비스 주소 점검, 실패 시 이슈 열기·복구 시 닫기 | 없음 |
| `daily-content` | 매일 05:23 | 오늘의 한자·띠별 운세 쇼츠(PNG·MP4·메타데이터) 생성 → 비공개 업로드 | 변수 `HUB_URL`, 비밀 `YT_CLIENT_ID` `YT_CLIENT_SECRET` `YT_REFRESH_TOKEN`(없으면 아티팩트만) |
| `game-clips` | 화·금 03:41 | 게임 자동 플레이 녹화 → 9:16 클립 | 없음 |
| `newsletter` | 일 19:07 | RSS 수집 → Claude 요약 초안 → Draft PR | 비밀 `ANTHROPIC_API_KEY`(없으면 원문 목록만) |
| `weekly-report` | 월 08:13 | 유튜브·구독자·서비스 상태 리포트 이슈 + `data/metrics.csv` 누적 | 비밀 `YT_API_KEY` `SUBSCRIBE_STATS_URL` `SUBSCRIBE_SHARED_SECRET`, 변수 `YT_CHANNEL_ID` |

**사람이 하는 일 (하루 20분):** 비공개로 올라온 쇼츠를 YouTube 스튜디오에서 보고 목소리·자막 한 줄을 넣어 예약 공개, 장애 이슈 처리, 일요일 초안 PR 확인 후 발송.

유튜브 refresh token 발급(내 PC에서 한 번):

```bash
YT_CLIENT_ID=... YT_CLIENT_SECRET=... npm run youtube:auth
```

주의
- 감사를 받지 않은 YouTube API 프로젝트로 올린 영상은 비공개로 잠길 수 있습니다. 그래서 이 저장소는 처음부터 **비공개 업로드 → 스튜디오에서 공개**로 설계했습니다. 업로드 1회에 일일 할당량 약 1,600 단위(기본 10,000)를 씁니다.
- 유튜브는 대량 반복 생성 콘텐츠를 수익화 대상에서 제외합니다. 자동 생성 영상을 그대로 매일 공개하지 말고, 사람의 편집·목소리를 더하세요.
- 쇼츠 문구 데이터(`automation/content/*.json`)는 샘플입니다. 먹빛·삼경의 실제 데이터로 바꾸세요. BGM 은 저작권 무료 음원만 `automation/content/bgm.mp3` 로 넣으세요(깃에는 올라가지 않음).
- 비밀값은 GitHub Secrets / Vercel 환경 변수에만 두고 코드·이슈에 적지 마세요.

## 6. 수익화 스위치

`site/projects.json` → `"monetization": { "enabled": false }`. 면책 결정과 사업자등록 이후 `true` 로 바꾸면 허브의 "함께 일하기(외주·교육 문의)" 영역이 열립니다. 테스트가 `false` 를 확인하므로, 바꿀 때 `test/core.test.mjs` 의 해당 줄도 함께 고치세요(실수로 켜지는 것을 막는 장치). 자세한 체크리스트: [docs/monetization-switch.md](docs/monetization-switch.md)

## 7. 스터디 노트 (슬라이드 + 해설 영상)

세미나·교육 자료를 짧은 슬라이드와 장별 해설로 정리해 `허브주소/study/` 에 올립니다. 현재 덱: Web 3.0의 이해.

| 할 일 | 명령 |
|---|---|
| 덱 내용 고치기 | `study/decks/<id>.mjs` 수정 (장마다 `note` = 해설·내레이션) |
| 슬라이드 다시 만들기 | `npm run study:build` → `site/study/` (커밋하면 Vercel에 반영) |
| 해설 영상 만들기 | `npm run study:video` (한 덱만: `-- --id web3`) → `out/study/<id>/` |

- 영상 출력: `<id>.mp4`(1920×1080, 화면 자막 포함) · `<id>.srt`(유튜브 자막 업로드용) · `<id>-script.md`(녹음 대본 + 유튜브 챕터).
- 직접 목소리를 입히려면 `-- --clean` 으로 자막 없는 영상을 만들고, 대본을 읽어 녹음한 뒤 편집기에서 합치세요. 배경음은 `-- --bgm 파일.mp3`.
- 휴대폰에서는 자동으로 읽기 모드(세로 스크롤 + 해설 펼침), PDF 버튼으로 한 장씩 저장할 수 있습니다.
- 남의 자료를 정리한 덱은 출처를 표지에 밝히고, 원문 문장·이미지를 그대로 옮기지 않습니다. 공개 전에 주최 측 공개 범위를 확인하세요.
- `npm test` 가 덱 형식, 해설 유무, `site/study/` 빌드가 최신인지 확인합니다.
