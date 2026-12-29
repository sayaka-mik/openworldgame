# AGENTS.md — Open-World 3D Adventure (Three.js)

이 문서는 이 프로젝트에서 작업하는 모든 AI 에이전트와 개발자가 따라야 하는 **설계 규약, 아키텍처, 구현 로드맵, 검증 기준**을 정의한다.
초기 프로토타입의 기준 명세는 [need.md](need.md)를 따르며, 모든 설계는 **"처음부터 수평으로 아주 큰 맵까지 확장 가능한 수작업 설계 오픈월드"**를 전제로 한다.

---

## 1. 프로젝트 비전 및 핵심 기둥 (Core Pillars)

1. **목적은 '모험(Adventure)'이다**
   - 단순한 전투 아레나나 무작위 생성 필드가 아니라, *저 멀리 보이는 랜드마크를 향해 길을 찾고, 지형의 고저차와 적의 배치를 읽고, 거점을 돌파해 보상을 얻는 탐험 경험*을 최우선으로 한다.
2. **3-레이어 월드 컴파일러 — 거시 도면(감독관) + 결정론적 지형/PCG(알고리즘)**
   - 비결정적 `Math.random()` 산포를 금지하되, 대형 맵에서 LLM이 개별 나무·바위·언덕 좌표를 수동 열거하며 밀도를 연산하는 것도 금지한다.
   - **Layer 1 (Macro Blueprint — LLM/인간 감독관)**: 강줄기(Spline), 도로(Spline), 다리, 바이옴 구역, 그리고 `250~400u` 간격으로 떨어진 희소 핵심 POI 좌표만 선언한다.
   - **Layer 2 (Deterministic Terrain Synthesizer — 엔진)**: 고정 시드 기반 긴 파장 구릉 노이즈 + 강 자동 굴착/수면 + 도로 자동 평탄화 + POI 평지 패드를 자동 생성한다.
   - **Layer 3 (Low-Density Biome PCG — 엔진 `InstancedMesh`)**: 경사·도로/강/POI 회피 반경·군락 마스크 규칙에 따라 드문드문한 숲 군락과 바위를 청크 단위로 자동 배치한다.
3. **수평 확장성 & 플로팅 오리진 (Horizontal Expansion & Floating Origin)**
   - 월드는 `160 × 160` 청크 스트리밍(`5×5` 활성 윈도우) + **플로팅 오리진(Floating Origin)**으로 구성하여 `6,000u ~ 20,000u+` 대륙 규모에서도 GPU float32 떨림 없이 60 FPS를 유지한다.
4. **가독성 중심 로우폴리 비주얼**
   - 외부 3D 모델(GLB/OBJ)이나 텍스처 대신 **Three.js 프리미티브 + Flat Shading + 단색 팔레트 + 지수 안개(`FogExp2`)**로 공간 구조, 고도, 적의 동작을 선명하게 드러낸다.
5. **스킬 사이클 & 돌파 파밍 성장 루프**
   - 상세 명세는 [docs/성장개편명세.md](docs/성장개편명세.md)를 따른다.
   - 고정된 쾌적한 조작감 위에서 캐릭터 자동 레벨업(Lv.1~90), 스킬 3종 + 궁극기 1종 쿨타임/에너지 사이클, 드랍템 돌파 락(Rank 0~3), 월드 등급(+1) 스케일링을 즐기는 액션 RPG 구조를 유지한다.

---

## 2. 절대 금지 및 필수 규칙 (Non-Negotiable Rules)

- **배치에 `Math.random()` 사용 금지**: 적, 랜드마크, 지형 구역, 상자, 야영지, 길의 위치 결정에 `Math.random()`을 절대 사용하지 않는다. (피격 파티클 흩어짐, idle 흔들림 위상 등 순수 미세 연출에만 예외 허용)
- **외부 무거운 에셋 금지**: GLB, FBX, 이미지 텍스처, 풀/건물 고밀도 장식 파일을 도입하지 않는다. 모든 시각 요소는 프리미티브 도형 조합과 `MeshStandardMaterial({ flatShading: true })`로 구성한다.
- **엔진과 월드 데이터의 엄격한 분리**: `src/engine/` 및 `src/gameplay/` 내부에 특정 구역 좌표(예: `z > 40`, `spawnSlime(0, 40)`)를 하드코딩하지 않는다. 모든 맵·조우·보상은 `src/world/regions/` 데이터로 선언한다.
- **지형 높이 단일 진실 공급원 (Single Source of Truth)**: 지형 메시 정점, 플레이어 발 접지, 적, 화톳불, 상자, 프롭의 Y좌표는 모두 동일한 `terrain.getHeight(x, z)`를 사용한다. 공중에 뜨거나 땅에 파묻히는 오브젝트를 남기지 않는다.
- **전투 텔레그래프 및 타격감 필수**: 모든 적은 계층형 피벗 리깅과 4단계 공격 FSM(`CHASE -> WINDUP -> ACTIVE -> RECOVERY`)을 따르며, 피격/타격 시 `50ms` 히트스톱·카메라 미세 진동·넉백·흰색 점멸을 반드시 적용한다.

---

## 3. 기술 스택 및 디렉터리 구조

### 실행 환경
- **Zero-Build Native ES Modules**: `index.html` + `<script type="module">` + `importmap`으로 Three.js(ESM CDN)를 로드한다.
- 로컬 정적 서버(`python3 -m http.server 8000` 등)만으로 즉시 실행·테스트할 수 있도록 유지한다.
- 추후 번들러(Vite 등)로 전환할 때도 호환되도록 상대 경로 ESM import 규칙을 일관되게 지킨다.

### 표준 디렉터리 구조
```text
/
├── index.html                   # 엔트리 HTML (importmap + HUD/모달 컨테이너)
├── styles.css                   # 미니멀 HUD, 구역 배너, 스탯창, 디버그 오버레이 스타일
├── need.md                      # Phase 1 프로토타입 원본 명세 (수정하지 않음)
├── AGENTS.md                    # 본 규약 문서
└── src/
    ├── main.js                  # 씬/렌더러/라이트/안개 초기화, 메인 루프, 상태 조율
    ├── config/
    │   ├── constants.js         # REGION_SIZE=160, 전투/물리/성장 상수 테이블
    │   └── palettes.js          # 바이옴별 단색 팔레트 및 FogExp2 설정
    ├── engine/
    │   ├── terrain.js           # 합성형 스탬프/스플라인 높이 함수, 노멀, 경사 판정, 청크 메시 생성
    │   ├── regionManager.js     # 리전 그리드 로딩/언로딩, 인접 블렌딩, 원경 Vista 프록시 관리
    │   ├── collision.js         # 경사 제한(절벽 차단), 원형/AABB 장애물 충돌 처리
    │   ├── camera.js            # 3인칭 추적/회전 카메라, 미세 진동(shake)
    │   ├── vfx.js               # 히트스톱(50ms), 피격 흰색 점멸, 바닥 공격 장판, 타격 파티클
    │   └── saveSystem.js        # localStorage 기반 스탯/화톳불/상자/보스 상태 저장
    ├── gameplay/
    │   ├── player.js            # 이동(WASD), 약공격(LMB), 구르기(Space/0.3s 무적), 물약(Q), 상호작용(E)
    │   ├── stats.js             # VIT/END/STR/DEX 성장 계산 및 능력치 즉시 반영
    │   ├── enemyBase.js         # 계층형 Object3D(어깨/무기 피벗) + 공통 FSM + 리시(Leash)
    │   ├── enemies/
    │   │   ├── slime.js         # 슬라임 아키타입
    │   │   ├── raider.js        # 근접 몹 아키타입
    │   │   ├── shaman.js        # 원거리/지원 샤먼 아키타입
    │   │   └── bossWarden.js    # 북쪽 절벽 엘리트 보스 아키타입
    │   └── interactables.js     # 화톳불(회복/리스폰/스탯창), 보상 상자, 관문/숏컷
    ├── world/
    │   ├── regionSchema.js      # 리전 블루프린트 규격 정의 및 유효성 검증
    │   ├── worldRegistry.js     # 전체 리전 등록부 (수평 확장 시 여기에 등록)
    │   ├── propFactory.js       # 프리미티브 조합 프롭/랜드마크 생성기 (InstancedMesh 우선)
    │   └── regions/
    │       └── region_0_0.js    # [Phase 1] 시작 리전 (need.md 4개 구역)
    └── ui/
        ├── hud.js               # HP/스태미나/물약/XP, 구역 진입 배너, 나침반/상호작용 프롬프트
        ├── statModal.js         # 화톳불 E키 스탯창 UI
        └── debugOverlay.js      # F3 토글: 좌표(x,y,z), 리전(rx,rz), 구역명, FPS, 경계 앵커 표시
```

---

## 4. 수평 확장형 월드 설계 규약 (World & Region Contract)

### 4.1 좌표계 및 리전 그리드
- **좌표계 (Three.js 표준 오른손 좌표계)**:
  - `+X`: 동쪽(East) / `-X`: 서쪽(West)
  - `+Z`: 남쪽(South) / `-Z`: 북쪽(North)
  - `+Y`: 고도(Up)
- **리전 크기**: `REGION_SIZE = 160` (반경 `80`).
- **리전 인덱스 `(rx, rz)`**:
  - 리전 중심 월드 좌표: `(cx, cz) = (rx * 160, rz * 160)`
  - 리전 커버 범위: `x ∈ [cx - 80, cx + 80]`, `z ∈ [cz - 80, cz + 80]`
  - Phase 1의 `need.md` 맵 전체가 곧 **Region `(0, 0)`**이다.

### 4.2 합성형 지형 프리미티브 (Composable Terrain Stamps)
전역 `if/else`나 무작위 노이즈 함수 대신, 각 리전이 **선언적 지형 피처 배열(`terrainFeatures`)**을 보유한다. `terrain.getHeight(x, z)`는 해당 좌표에 영향을 주는 리전들의 스탬프만 합성해 고도를 계산한다.

지원해야 할 핵심 지형 피처 타입:
- `hill` / `plateau`: `{ type: 'hill', x, z, radius, flatRadius, height, falloff }` — 완만한 언덕, 야영지 고원
- `basin` / `pond`: `{ type: 'basin', x, z, radius, depth, waterLevel }` — 저지대 샘물, 호수(수면 평면 자동 생성)
- `ramp` / `cliffPath`: `{ type: 'ramp', from: [x1, z1], to: [x2, z2], width, startY, endY, wallSteepness }` — 좁은 절벽 오르막, 산길 (동선 유도 + 자연스러운 경사 제한)
- `ridge` / `wall`: `{ type: 'ridge', points: [[x, z], ...], width, height }` — 보이지 않는 벽 대신 시선과 경로를 제어하는 암벽/능선
- `road` / `trail`: `{ type: 'road', points: [[x, z], ...], width, color }` — 주변 지형을 완만히 다듬고 정점 컬러로 길의 흐름을 표시

**경계 심리스 블렌딩 규칙**:
- 각 리전은 동·서·남·북 4변에 `anchors: { north, east, south, west }`를 선언한다(통로 중심 좌표, 경계 고도 `y`, 통로 폭, 연결 유형 `open | pass | bridge | gate | cliff`).
- 리전 경계(`±80`) 인접 구간(폭 ~16유닛)은 인접 리전의 경계 앵커 고도와 부드럽게 보간(smoothstep)되어 단차나 메시 찢어짐이 생기지 않게 한다.

### 4.3 리전 블루프린트 표준 스키마 (`region_<rx>_<rz>.js`)
```js
export const region_0_0 = {
  id: 'dawn_basin',
  coord: [0, 0],
  name: '여명의 분지',
  palette: 'dawnMeadow',       // src/config/palettes.js 키
  baseHeight: 0,
  anchors: {
    north: { offset: 0, y: 12, width: 14, type: 'boss_gate' }, // -> region (0, -1)
    east:  { offset: 0, y: 2,  width: 16, type: 'open' },      // -> region (1, 0)
    south: { offset: 0, y: 0,  width: 16, type: 'open' },      // -> region (0, 1)
    west:  { offset: 0, y: 0,  width: 16, type: 'pass' },      // -> region (-1, 0)
  },
  terrainFeatures: [ /* hill, basin, ramp, ridge, road */ ],
  zones: [ /* { id, name, x, z, radius } — 진입 배너/HUD용 */ ],
  landmarks: [ /* { id, type, x, z, scale, vistaProxy: true } */ ],
  encounters: [ /* { id, zoneId, leashRadius, enemies: [{ archetype, x, z, yaw }], rewardChestId } */ ],
  interactables: [ /* bonfire, chest, gate, loreStone */ ],
  props: [ /* 의도적으로 배치된 바위/기둥/나무/울타리 (좌표 명시) */ ],
};
```
*(리전 내부 좌표는 리전 로컬 좌표 또는 월드 좌표 중 하나로 통일하되, `regionSchema.js`에서 로컬→월드 변환을 일괄 처리하는 방식을 권장한다. 로컬 좌표를 쓰면 리전을 복사/재배치하기 쉽다.)*

### 4.4 모험 밀도 & 레벨 디자인 원칙 (저밀도 광활한 오픈월드 기준)
1. **시선 유도 (Sightlines & Vista Proxy)**: 넓은 들판에서 200~600u 떨어진 대형 랜드마크(풍차, 빛기둥, 첨탑, 북부 관문 등)가 `vistaProxy: true`로 항상 보여야 한다.
2. **저밀도 여백 예산 (Low-Density Spacing Budget)**: 대형 필드에서는 기존 `40u` 고밀도 규칙을 금지한다. 적 거점과 주요 POI는 **`240 ~ 420u` 간격**으로 듬성듬성 배치해, 이동 중 1~2분간 광활한 구릉·강·드문드문한 숲과 BGM을 즐기는 여백을 보장한다.
3. **생태·전술형 조우**: 각 희소 거점은 지형(언덕, 강변 유적, 연못, 다리)과 보상을 묶어 설계한다.
4. **자연 지형 게이팅 & 2D 지도(`M`)**: 경사 한계각(41°)으로 절벽을 차단하고, `M`키 2D 도면 지도로 대륙 축척·강/길·POI 위치·발견한 화톳불 빠른 이동을 제공한다.
5. **공간 연동 BGM (`src/engine/audio.js`)**: 광활한 초원 탐색 시 기본 탐험 BGM을 재생하고, 연못/샘물 등 특정 분위기 구역 진입 시 2~3초간 부드럽게 크로스페이드한다.

---

## 5. 전투·조작·성장 기준 명세

### 5.1 플레이어 조작 및 액션
| 입력 | 동작 | 규칙 |
| :--- | :--- | :--- |
| `W / A / S / D` | 이동 | 카메라 수평 방향 기준 이동, 지형 경사 추종 |
| `Space` | 점프 | 수직 점프 및 중력 착지 |
| `마우스` | 카메라 회전 | 캔버스 클릭 시 Pointer Lock 진입, ESC/모달 시 자동 해제 |
| `좌클릭 (LMB)` | 일반 공격 | 인근 적 타겟 우선 자동 조준, 전방 아크 판정, 적중 시 궁극기 에너지 +6 |
| `우클릭 (RMB)` | 구르기 | 스태미나 소모, **0.3초 무적(i-frames)**, 이동 방향 회피 |
| `E` | 스킬 숏컷 | 성장 메뉴에서 액티브 3종 중 1개를 `E`에 등록해 즉시 발동 |
| `1 / 2` | 보조 액티브 스킬 | `E`에 등록되지 않은 나머지 액티브 스킬 2종 자동 배치 |
| `Q` | 궁극기 | 단층의 심판 (에너지 100 소모, 제자리 내려찍기 방사형 균열 광역 폭딜 + 80ms 히트스톱) |
| `F` | 성장 메뉴 / 상호작용 | 평상시: 스킬 성장·돌파·월드등급 모달 / 화톳불 앞: 회복·리스폰·워프 / 상자 앞: 개봉 |
| `M` | 2D 월드 지도 | 대륙 축척 지도 및 발견한 화톳불 빠른 이동(워프) |
| `F3` | 디버그 HUD | 좌표 `(x, y, z)`, 청크/오리진, 구역명, WL/Rank/에너지, BGM, FPS 토글 |

### 5.2 적 계층 리깅 & 텔레그래프 FSM
- **계층형 모델**: 모든 적은 `root -> body -> shoulderPivot -> arm -> weaponPivot -> weaponMesh` (슬라임 등 비인간형도 `root -> bodyPivot` 스쿼시/스트레치 계층) 구조를 갖춘다.
- **필수 공격 FSM**:
  1. `IDLE / GUARD`: 지정 좌표·방향 대기, 인지 반경 내 플레이어 포착 시 `CHASE` 전환.
  2. `CHASE`: 플레이어 추적 (리시 반경 이탈 시 원래 거점으로 `RETURN`).
  3. `WINDUP (선딜)`: 무기 피벗 들어올림 + 몸체/무기 붉은 발광(`emissive`) + 바닥 공격 범위 장판(원형/부채꼴/직선) 선명하게 표시.
  4. `ACTIVE (판정)`: 무기 휘두름(또는 투사체/충격파 발사) + 플레이어 무적 여부 검사 후 피해 적용.
  5. `RECOVERY (후딜)`: 공격 후 빈틈(플레이어 반격 기회).
- **타격 피드백 (Juice)**:
  - 적중 시 **`50ms` 히트스톱**(전투 시뮬레이션 일시 정지)
  - **카메라 미세 진동** (강도에 따라 약공격/보스 강공격 차등)
  - **적 넉백** 및 **흰색 피격 점멸**(`100~120ms`)

### 5.3 성장 루프 (스킬 사이클 & 돌파 파밍 — [docs/성장개편명세.md](docs/성장개편명세.md))
- **자동 레벨업 (Lv.1~90)**: 경험치 획득 시 자동 상승 (`필요 XP = floor(180 * Lv^1.9)`), `MaxHP = 100 + (Lv-1)*25`, `BaseATK = 20 + (Lv-1)*5`. 이속/공속/리치/스태미나(100)/무적(0.3s)은 상수 고정.
- **스킬 성장 & 돌파 락**: 화톳불(`E`) 모달에서 경험치로 4종 스킬(Lv.1~10, Lv.4/Lv.7 해금)을 강화하며 무료 초기화 가능. 드랍템(`탁한 결정 / 약탈자의 표식 / 거인의 핵`)과 누적 처치 수로 Rank 0→3 돌파.
- **적 레벨 스케일링 & 월드 등급**: 적마다 `level` 보유(`HP * (1+(Lv-1)*0.35)`, `ATK * (1+(Lv-1)*0.22)`). 월드 등급 +1마다 모든 적 레벨 +5, XP 및 드랍량 +50% 증가.

---

## 6. 단계별 구현 로드맵 (Implementation Roadmap)

### Phase 1 — Vertical Slice: 코어 엔진 + Region `(0, 0)` (최우선)
- 합성형 지형 엔진(`terrain.js`), 리전 매니저(`regionManager.js`), 리전 스키마(`regionSchema.js`)의 확장 가능한 뼈대를 먼저 구축한다.
- `src/world/regions/region_0_0.js`에 [need.md](need.md)의 4개 구역을 정확히 구현한다:
  1. **중앙 `(0, 0)`**: 안전지대 화톳불 (레벨업 / 회복 / 리스폰)
  2. **남쪽 `(0, +40)`**: 저지대 샘물(푸른 평면) — 슬라임 3마리 거점
  3. **동쪽 `(+45, 0)`**: 완만한 언덕 야영지 — 근접몹 2 + 샤먼 1 + 보상 상자
  4. **북쪽 `(0, -60)`**: 좁은 절벽 오르막 — 엘리트 보스 1 + 대형 랜드마크(하늘로 솟은 빛기둥)
  - *확장 대비*: 서쪽 `(-X)`과 외곽 4변에는 추후 인접 리전으로 이어질 경계 앵커와 자연스러운 관문/이정표 프롭을 배치해 허전함을 막는다.
- 플레이어 전투/구르기/물약/상호작용, 적 4종(슬라임·근접·샤먼·보스), 타격감(50ms 히트스톱 등), 스탯창 UI, 구역 배너, F3 디버그 오버레이를 완성한다.

### Phase 2 — Horizontal Expansion Verification (수평 확장 실전 검증)
- 거리 기반 `3×3` 리전 스트리밍(로드/언로드), 원경 `vistaProxy` 영구 가시화, 리전 경계 고도 블렌딩을 완성한다.
- `InstancedMesh` 기반 프롭 렌더링 최적화를 적용한다.
- 코어 엔진 수정 없이 신규 리전(예: `region_-1_0.js` 서쪽 폐허 숲 또는 `region_1_0.js` 동쪽 바람 언덕) 1~2개를 추가해 **심리스 연결과 확장 파이프라인**을 검증한다.

### Phase 3 — Adventure Depth (대규모 월드 모험 루프)
- 발견한 화톳불 간 빠른 이동(Fast Travel) 및 월드 구역 도감/미니 나침반.
- 리전 간 숏컷(잠긴 문/다리), 탐험 보상(무기 형태/특성, 물약 최대치 강화, 유물), `localStorage` 영속화 고도화.
- 바이옴별 팔레트·안개 색상의 리전 간 부드러운 전환(Lerp).

---

## 7. 에이전트 작업 절차 및 완료 기준 (Definition of Done)

### 새 리전(Region) 추가 시 작업 순서
1. **설계 먼저 (Design-Before-Code)**: 코드 작성 전 아래 5가지를 짧게 정리한다.
   - 리전 테마/바이옴 팔레트 및 인접 리전과의 `anchors` 정합성(좌표·고도·통로 폭)
   - 핵심 랜드마크(근/중/원경, `vistaProxy` 지정)
   - 주요 동선(길/오르막/능선)과 3개 이상의 관심 지점(POI)
   - 각 거점의 적 조합·전술 배치·보상
2. **데이터 작성**: `src/world/regions/region_<rx>_<rz>.js` 작성 후 `worldRegistry.js`에 등록.
3. **경계 및 접지 검증**: 인접 리전 경계 단차와 모든 엔티티의 지형 접지를 확인.

### 매 턴 구현 완료 체크리스트
- [ ] 브라우저 실행 시 콘솔 에러/경고(미정의 참조, NaN 좌표 등)가 0건인가?
- [ ] `Math.random()`이 맵/적/오브젝트 배치에 혼입되지 않았는가?
- [ ] 엔진 코드에 특정 리전 좌표가 하드코딩되지 않았는가?
- [ ] 모든 프롭·화톳불·상자·적이 `terrain.getHeight(x, z)`에 정확히 접지되어 있는가?
- [ ] 플레이어가 의도된 모든 동선(언덕, 좁은 절벽 오르막, 리전 경계 통로)을 막힘없이 이동할 수 있는가?
- [ ] 적 공격의 4단계 텔레그래프(무기 거상 + 붉은 발광 + 바닥 장판)와 타격 피드백(50ms 히트스톱, 진동, 넉백, 흰색 점멸)이 명확히 작동하는가?
- [ ] `F3` 디버그 오버레이에서 현재 좌표, 리전 인덱스, 구역명이 정확히 표시되는가?
