/**
 * Step 09: Declarative NPC & Quest Blueprints (Zero Engine Hardcoding).
 * Adding a new quest or ambient vignette NPC in future regions only requires
 * appending an entry here — NpcManager, QuestSystem, Compass, and WorldMap pick it up automatically.
 */

export const AMBIENT_NPC_DEFS = [
  {
    id: 'npc_angler',
    name: '강변 낚시꾼',
    role: '강변 주민',
    x: 64,
    z: 330,
    yaw: Math.PI * 0.48,
    pose: 'sitting',
    prop: 'fishing_rod',
    colors: { cloak: 0x3b6878, hat: 0x9c8256, tunic: 0x5c6d75 },
    lines: [
      '강 건너 동쪽 언덕엔 방패 든 약탈자들이 진을 쳤고, 서남쪽 안개 연못가엔 슬라임이 꽤 불어났더군.',
      '서두를 것 없네. 잠깐 강물 소리를 들으며 숨을 고르고 떠나게나.',
    ],
  },
  {
    id: 'npc_traveler',
    name: '초원 나그네',
    role: '선배 모험가',
    x: -166,
    z: -124,
    yaw: -1.8,
    pose: 'sitting',
    prop: 'backpack',
    colors: { cloak: 0x5a6e4c, hat: 0x6e543e, tunic: 0x82735e },
    lines: [
      '방패 약탈자는 정면에서 평타만 치면 방패로 튕겨내더군.',
      '창을 뒤로 빼는 선딜 때 옆으로 돌아 등 뒤를 잡거나, 단층의 심판(Q)으로 방패를 부수면 훨씬 수월해!',
    ],
  },
  {
    id: 'npc_painter',
    name: '유적지 스케치 화가',
    role: '방랑 화가',
    x: 238,
    z: -88,
    yaw: 2.35,
    pose: 'standing',
    prop: 'easel',
    colors: { cloak: 0x7c4e66, hat: 0x453b4a, tunic: 0xd6cfc2 },
    lines: [
      '유적 한가운데 떠 있는 돌기둥 수호자 좀 보게… 가까이 가면 양팔로 땅을 내려찍고 빛 구체를 쏘더군.',
      '난 여기서 붓질만 할 테니, 안으로 들어갈 땐 바닥의 붉은 원형 장판을 꼭 보고 피하게나.',
    ],
  },
  {
    id: 'npc_sentry',
    name: '북부 경계 파수꾼',
    role: '성채 경비병',
    x: 29,
    z: -482,
    yaw: 0.4,
    pose: 'standing',
    prop: 'spear',
    colors: { cloak: 0x3b495c, hat: 0x6d7782, tunic: 0x525e6b },
    lines: [
      '이 너머가 "절벽의 수호자"가 지키는 북부 성채다.',
      '화톳불에서 체력을 채우고 스킬 돌파와 월드 등급을 점검한 뒤 도전하는 편이 안전할 거다.',
    ],
  },
];

/**
 * 5 Declarative Adventure Quests linking Bonfires, Step 08 Ecological Clusters, and Boss:
 * Supported objective types:
 *  - { type: 'LIGHT_BONFIRE', bonfireId, label, targetPos: [x, z] }
 *  - { type: 'CLEAR_CLUSTER', targetEncounterId?, targetArchetype?, targetArea?: {x,z,radius}, required, label, targetPos: [x, z] }
 *  - { type: 'RETRIEVE_ITEM', itemId, itemName, itemPos: [x, z], label, targetPos: [x, z] }
 */
export const QUEST_DEFS = [
  {
    id: 'quest_pond_slimes',
    title: '안개 연못가 정찰',
    npc: {
      id: 'npc_captain',
      name: '경비대장',
      role: '강변 마을 경비대',
      x: 5.5,
      z: 317.5,
      yaw: -0.6,
      colors: { cloak: 0x365173, hat: 0xc29e53, tunic: 0x4b5c6e },
    },
    dialogue: {
      offer: [
        '모험가! 서남쪽 "안개 얕은 연못" 쪽으로 정찰을 나가 주겠나?',
        '연못가 입구의 꺼진 화톳불을 점화하고, 연못가 슬라임 4마리를 정리해 주면 넉넉히 보답하겠네.',
      ],
      inProgress: [
        '안개 얕은 연못은 여기서 서남쪽 길을 따라가면 바로 나온다네.',
        '입구 화톳불에 불을 붙이고 슬라임 4마리를 토벌한 뒤 돌아오게나.',
      ],
      ready: [
        '훌륭하군! 연못가 화톳불까지 켜 두었으니 이제 언제든 빠르게 오갈 수 있겠어.',
        '약속한 보수일세. 연못가 쪽에 약초꾼도 도움이 필요하다니 들러 보게나.',
      ],
      completed: [
        '덕분에 서남쪽 통로가 한결 안전해졌네. 동쪽 야영지와 북쪽 언덕도 잘 부탁하네.',
      ],
    },
    objectives: [
      {
        id: 'obj_light_pond_bonfire',
        type: 'LIGHT_BONFIRE',
        bonfireId: 'bonfire_misty_pond',
        label: '안개 연못가 화톳불 점화',
        targetPos: [-245, 190],
      },
      {
        id: 'obj_kill_pond_slimes',
        type: 'CLEAR_CLUSTER',
        targetEncounterId: 'enc_shallow_pond_slimes',
        targetArchetype: 'slime',
        targetArea: { x: -290, z: 140, radius: 130 },
        required: 4,
        label: '연못가 슬라임 토벌',
        targetPos: [-288, 145],
      },
    ],
    rewards: {
      xp: 180,
      sp: 1,
      drops: { turbidCrystal: 10 },
    },
  },
  {
    id: 'quest_herb_bundle',
    title: '잃어버린 약초 꾸러미',
    npc: {
      id: 'npc_herbalist',
      name: '약초꾼',
      role: '연못가 채집가',
      x: -240,
      z: 192,
      yaw: -1.1,
      colors: { cloak: 0x4b7556, hat: 0xa68c5b, tunic: 0x6f8266 },
    },
    dialogue: {
      offer: [
        '아이고, 마침 잘 오셨어요! 연못 서쪽 언덕에서 약초를 캐다가 초원 들개 무리에게 쫓겨 꾸러미를 두고 왔지 뭐예요.',
        '들개 소굴 한가운데 떨어진 "잃어버린 약초 꾸러미"만 회수해 주시면 모아 둔 결정을 드릴게요!',
      ],
      inProgress: [
        '연못에서 바로 서쪽 언덕(-410, 145 부근)에 들개들이 몰려 있어요.',
        '빛나는 약초 꾸러미를 챙겨서 무사히 돌아와 주세요!',
      ],
      ready: [
        '어머, 정말 찾아오셨군요! 들개들이 워낙 빨라서 걱정했는데 대단하세요.',
        '감사의 표시로 경험치와 탁한 결정을 드릴게요!',
      ],
      completed: [
        '덕분에 오늘 몫 약초는 든든하네요. 강 건너 동부 초원 야영지 쪽도 꼭 가 보세요!',
      ],
    },
    objectives: [
      {
        id: 'obj_retrieve_herbs',
        type: 'RETRIEVE_ITEM',
        itemId: 'quest_item_herbs',
        itemName: '잃어버린 약초 꾸러미',
        itemPos: [-410, 145],
        label: '잃어버린 약초 꾸러미 회수',
        targetPos: [-410, 145],
      },
    ],
    rewards: {
      xp: 220,
      sp: 1,
      drops: { turbidCrystal: 15 },
    },
  },
  {
    id: 'quest_east_hill_raiders',
    title: '동부 언덕 약탈자 소탕',
    npc: {
      id: 'npc_scout',
      name: '정찰병',
      role: '동부 전선 정찰대',
      x: 244,
      z: 202,
      yaw: 0.4,
      colors: { cloak: 0x7d4c3b, hat: 0x52463d, tunic: 0x63574c },
    },
    dialogue: {
      offer: [
        '동부 초원 야영지 북쪽 언덕에 방패 약탈자를 앞세운 전술 무리가 진지를 세웠네.',
        '그 언덕 군락의 약탈자 5명을 소탕해 주면 보급로가 열릴 걸세. 맡아 주겠나?',
      ],
      inProgress: [
        '북쪽 언덕(250, 70 부근)에 방패 약탈자와 샤먼이 함께 포진해 있네.',
        '전면 방패를 피해 측면이나 스킬로 5명을 모두 제압하고 보고하게!',
      ],
      ready: [
        '깔끔한 돌파였어! 방패 약탈자 진영이 무너지니 동부 언덕이 훤해졌군.',
        '약탈자의 표식과 보수를 챙기게. 북쪽 강변 고대 유적의 조사원도 사람을 찾고 있더군.',
      ],
      completed: [
        '동부 고원은 이제 꽤 잠잠해졌네. 좋은 모험 되게나!',
      ],
    },
    objectives: [
      {
        id: 'obj_kill_east_hill',
        type: 'CLEAR_CLUSTER',
        targetEncounterId: 'cluster_east_hill_vanguard',
        targetArea: { x: 250, z: 70, radius: 110 },
        required: 5,
        label: '동부 언덕 약탈자 군락 토벌',
        targetPos: [250, 70],
      },
    ],
    rewards: {
      xp: 280,
      sp: 1,
      drops: { raiderMark: 15 },
    },
  },
  {
    id: 'quest_ruins_tablet',
    title: '고대 비석 조각 회수',
    npc: {
      id: 'npc_researcher',
      name: '조사원',
      role: '고대 유적 학회',
      x: 249,
      z: -95,
      yaw: 2.2,
      colors: { cloak: 0x4b5b7a, hat: 0x323d52, tunic: 0xc2b9a7 },
    },
    dialogue: {
      offer: [
        '강변 고대 유적 한가운데에 "유적 파수꾼"이 깨어나 발굴이 중단되었습니다.',
        '유적 파수꾼 1기를 제압하고 안쪽에 떨어진 "고대 비석 조각"을 회수해 주실 수 있을까요?',
      ],
      inProgress: [
        '유적 파수꾼은 원형 강타와 에너지 구체를 번갈아 사용합니다.',
        '파수꾼 1기를 쓰러뜨리고 유적 중앙의 빛나는 비석 조각을 챙겨 와 주세요.',
      ],
      ready: [
        '놀랍습니다! 비석 조각이 온전한 상태로 돌아왔군요. 이 문양은 북부 성채의 빛기둥과 이어집니다.',
        '약속드린 약탈자의 표식과 연구 사례금을 드리겠습니다!',
      ],
      completed: [
        '유적 연구가 큰 진전을 이루었습니다. 바람개비 언덕의 늙은 사냥꾼도 만나 보시길 권합니다.',
      ],
    },
    objectives: [
      {
        id: 'obj_kill_ruin_construct',
        type: 'CLEAR_CLUSTER',
        targetEncounterId: 'enc_riverside_ruins',
        targetArchetype: 'ruin_construct',
        required: 1,
        label: '강변 유적 파수꾼 처치',
        targetPos: [290, -116],
      },
      {
        id: 'obj_retrieve_tablet',
        type: 'RETRIEVE_ITEM',
        itemId: 'quest_item_tablet',
        itemName: '고대 비석 조각',
        itemPos: [292, -124],
        label: '고대 비석 조각 회수',
        targetPos: [292, -124],
      },
    ],
    rewards: {
      xp: 360,
      sp: 1,
      drops: { raiderMark: 25 },
    },
  },
  {
    id: 'quest_north_boss',
    title: '절벽의 수호자 토벌',
    npc: {
      id: 'npc_hunter',
      name: '늙은 사냥꾼',
      role: '바람개비 언덕 수호자',
      x: -176,
      z: -124,
      yaw: 0.9,
      colors: { cloak: 0x5c3e3e, hat: 0x3b2c2a, tunic: 0x59524c },
    },
    dialogue: {
      offer: [
        '저 북쪽 하늘로 솟은 빛기둥이 보이나? 북부 강변 성채엔 "절벽의 수호자"가 버티고 있지.',
        '성채 입구 화톳불을 점화하고, 절벽의 수호자를 쓰러뜨려 주게. 아껴 둔 거인의 핵을 내어 주겠네.',
      ],
      inProgress: [
        '북부 성채는 바람개비 언덕에서 북동쪽 길을 따라 올라가면 닿는다네.',
        '입구 화톳불부터 점화해 두고, 수호자의 대검 선딜을 잘 보고 구르게나.',
      ],
      ready: [
        '허허, 정말 절벽의 수호자를 꺾고 돌아왔군! 동부 들판에 새로운 전설이 태어났어.',
        '여기 대량 경험치와 거인의 핵 2개일세. 이제 월드 등급을 올려 더 깊은 도전을 즐겨 보게!',
      ],
      completed: [
        '그대의 검이라면 어떤 대륙 끝자락도 뚫어낼 수 있을 걸세.',
      ],
    },
    objectives: [
      {
        id: 'obj_light_north_bonfire',
        type: 'LIGHT_BONFIRE',
        bonfireId: 'bonfire_north_town',
        label: '북부 성채 입구 화톳불 점화',
        targetPos: [24, -484],
      },
      {
        id: 'obj_kill_north_boss',
        type: 'CLEAR_CLUSTER',
        targetEncounterId: 'north_cliff_boss',
        targetArchetype: 'boss_warden',
        required: 1,
        label: '절벽의 수호자 토벌',
        targetPos: [40, -526],
      },
    ],
    rewards: {
      xp: 650,
      sp: 2,
      drops: { giantCore: 2 },
    },
  },
];
