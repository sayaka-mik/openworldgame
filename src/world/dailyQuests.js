/**
 * Step 14 — Daily Repeatable Quest Blueprints (Central River Town Loop)
 *
 * 3 Town Resident NPCs stationed in the expanded Central River Town square.
 * Every in-game Day (via Bed Sleep or natural dawn rollover), each NPC rotates
 * deterministically through their daily quest pool (zero Math.random()!).
 *
 * Completing all 3 daily quests on a given Day grants the Daily All-Clear Bonus:
 *   +250 XP & 파괴 방지권 (Protection Scroll) x1 (persisted for Step 16+).
 */

export const DAILY_ALL_CLEAR_REWARD = {
  xp: 250,
  sp: 1,
  drops: { protectionScroll: 1, enhanceStone: 5 },
};

export const DAILY_NPC_DEFS = [
  {
    id: 'npc_daily_guard',
    name: '경비 부대장 로안',
    role: '마을 일일 의뢰 · 치안',
    x: 6.5,
    z: 340,
    yaw: -0.95,
    pose: 'standing',
    prop: 'spear',
    colors: { cloak: 0x2f5f78, hat: 0xc29e53, tunic: 0x435a6b },
    pool: [
      {
        id: 'daily_guard_slimes',
        title: '[일일] 연못가 슬라임 정비',
        dialogue: {
          offer: [
            '좋은 아침이네! 오늘 치안 보고에 따르면 안개 연못가와 들판에 슬라임이 또 불어났다더군.',
            '슬라임 4마리만 정리해 주면 오늘 일당과 탁한 결정을 바로 챙겨 주겠네!',
          ],
          inProgress: [
            '들판이나 서남쪽 연못가에서 슬라임 4마리를 토벌하고 돌아오게나.',
          ],
          ready: [
            '역시 빠르군! 오늘도 마을 남쪽 길이 한결 안전해졌어. 여기 오늘 보수일세!',
          ],
          completed: [
            '오늘 치안 임무는 완벽했네. 내일 아침에 또 부탁할 일이 생길 걸세!',
          ],
        },
        objectives: [
          {
            id: 'obj_daily_slimes',
            type: 'CLEAR_CLUSTER',
            targetArchetype: 'slime',
            required: 4,
            label: '슬라임 토벌',
            targetPos: [-288, 145],
          },
        ],
        rewards: { xp: 140, drops: { turbidCrystal: 6 } },
      },
      {
        id: 'daily_guard_hounds',
        title: '[일일] 초원 들개 무리 추적',
        dialogue: {
          offer: [
            '오늘 새벽에 초원 들개 떼가 마을 외곽까지 내려왔다가 흩어졌네.',
            '들판의 초원 들개 3마리를 쫓아내 주면 치안 보상을 지급하겠네.',
          ],
          inProgress: [
            '초원 들개는 빠르게 달려드니 구르기로 피한 뒤 반격하게. 3마리만 정리해 주게!',
          ],
          ready: [
            '든든하군! 상인들이 안심하고 다리를 건널 수 있겠어. 수고했네!',
          ],
          completed: [
            '오늘 들개 토벌은 끝났네. 밤이 되면 여관 침대에서 푹 쉬고 내일 또 보세!',
          ],
        },
        objectives: [
          {
            id: 'obj_daily_hounds',
            type: 'CLEAR_CLUSTER',
            targetArchetype: 'feral_hound',
            required: 3,
            label: '초원 들개 토벌',
            targetPos: [-125, 190],
          },
        ],
        rewards: { xp: 160, drops: { turbidCrystal: 7 } },
      },
      {
        id: 'daily_guard_raiders',
        title: '[일일] 동부 약탈자 경계 순찰',
        dialogue: {
          offer: [
            '동부 다리 건너편에서 약탈자들이 기웃거린다는 제보가 들어왔네.',
            '약탈자(근접·방패·샤먼 무관) 4명을 제압하고 돌아와 주겠나?',
          ],
          inProgress: [
            '강 건너 동부 들판에서 약탈자 4명을 소탕하고 보고해 주게.',
          ],
          ready: [
            '깔끔하군! 약탈자들이 당분간 마을 근처엔 얼씬도 못 하겠어.',
          ],
          completed: [
            '오늘 순찰 임무 완료일세. 내일 아침에 새 의뢰를 걸어 두지!',
          ],
        },
        objectives: [
          {
            id: 'obj_daily_raiders',
            type: 'CLEAR_CLUSTER',
            targetArchetypes: ['raider', 'shield_raider', 'shaman'],
            required: 4,
            label: '약탈자 세력 소탕',
            targetPos: [250, 185],
          },
        ],
        rewards: { xp: 180, drops: { raiderMark: 6 } },
      },
    ],
  },
  {
    id: 'npc_daily_smith',
    name: '대장장이 브람',
    role: '마을 일일 의뢰 · 대장간',
    x: 13.5,
    z: 356,
    yaw: -1.65,
    pose: 'standing',
    colors: { cloak: 0x6b3d2e, hat: 0x3b312d, tunic: 0x4f4640 },
    pool: [
      {
        id: 'daily_smith_any_hunt',
        title: '[일일] 모루용 마력 파편 조달',
        dialogue: {
          offer: [
            '어이, 모험가! 오늘 화덕 불이 아주 좋은데 담금질할 마력 파편이 똑 떨어졌어.',
            '들판에서 몬스터 5마리만 잡아 파편을 모아다 주면 표식과 경험치를 두둑이 챙겨 주지!',
          ],
          inProgress: [
            '종류는 상관없어! 동부 들판 어디서든 몬스터 5마리를 처치하고 돌아와 줘.',
          ],
          ready: [
            '오호, 아주 쓸 만한 파편이군! 덕분에 오늘 망치질이 신나겠어. 보수 챙겨 가!',
          ],
          completed: [
            '오늘 대장간 납품은 끝났어. 내일 또 들러 달라고!',
          ],
        },
        objectives: [
          {
            id: 'obj_daily_smith_any',
            type: 'CLEAR_CLUSTER',
            required: 5,
            label: '들판 몬스터 토벌',
            targetPos: [145, 290],
          },
        ],
        rewards: { xp: 165, drops: { raiderMark: 5, turbidCrystal: 4 } },
      },
      {
        id: 'daily_smith_shield',
        title: '[일일] 약탈자 철방패 회수',
        dialogue: {
          offer: [
            '방패 약탈자들이 들고 다니는 철판이 의외로 단단해서 녹여 쓰기 딱 좋더군.',
            '방패 약탈자 2명을 쓰러뜨리고 쓸 만한 철판을 구해다 주겠나?',
          ],
          inProgress: [
            '동부 초원 야영지나 언덕 군락에 방패 약탈자가 있어. 2명만 제압해 줘!',
          ],
          ready: [
            '크으, 묵직한 철판이군! 약속한 보수랑 강화 재료 여기 있어!',
          ],
          completed: [
            '오늘 강철은 충분해. 밤에 여관에서 푹 쉬고 내일 또 보자고!',
          ],
        },
        objectives: [
          {
            id: 'obj_daily_smith_shield',
            type: 'CLEAR_CLUSTER',
            targetArchetype: 'shield_raider',
            required: 2,
            label: '방패 약탈자 제압',
            targetPos: [268, 184],
          },
        ],
        rewards: { xp: 200, drops: { raiderMark: 8 } },
      },
      {
        id: 'daily_smith_shaman',
        title: '[일일] 샤먼의 마력 지팡이 해체',
        dialogue: {
          offer: [
            '약탈자 샤먼의 지팡이 끝에 박힌 원석이 대장간 불씨를 오래 살려 주거든.',
            '샤먼 2명만 정리하고 돌아와 주면 넉넉히 사례하겠네!',
          ],
          inProgress: [
            '동부 언덕이나 야영지 주변에서 샤먼 2명을 쓰러뜨리고 돌아와 줘.',
          ],
          ready: [
            '훌륭해! 이 불씨면 밤새 화덕이 꺼지지 않겠군. 여기 보수일세!',
          ],
          completed: [
            '오늘 주문은 전부 끝났어. 내일 아침에 또 일거리를 준비해 둘게!',
          ],
        },
        objectives: [
          {
            id: 'obj_daily_smith_shaman',
            type: 'CLEAR_CLUSTER',
            targetArchetype: 'shaman',
            required: 2,
            label: '약탈자 샤먼 처치',
            targetPos: [282, 188],
          },
        ],
        rewards: { xp: 190, drops: { raiderMark: 7 } },
      },
    ],
  },
  {
    id: 'npc_daily_innkeeper',
    name: '여관주인 미라',
    role: '마을 일일 의뢰 · 강변 여관',
    x: -10.5,
    z: 348,
    yaw: 1.4,
    pose: 'standing',
    colors: { cloak: 0x8f4e5c, hat: 0xd9c298, tunic: 0xdfd4c0 },
    pool: [
      {
        id: 'daily_inn_supply_crate',
        title: '[일일] 강변 다리 보급 상자 회수',
        dialogue: {
          offer: [
            '어서 오세요! 오늘 아침 납품 마차가 중부 강변 다리 입구 근처에 식자재 상자를 두고 갔지 뭐예요.',
            '다리 앞길에 놓인 "여관 식자재 상자"만 가져다 주시면 따뜻한 감사 보수를 드릴게요!',
          ],
          inProgress: [
            '동쪽 강변 다리 입구(54, 315 부근)에 빛나는 식자재 상자가 놓여 있어요.',
          ],
          ready: [
            '와, 무사히 가져다 주셨군요! 덕분에 오늘 저녁 수프가 아주 맛있겠어요. 밤엔 꼭 여관 침대에서 푹 쉬세요!',
          ],
          completed: [
            '오늘 식자재는 넉넉해요. 피곤하시면 바로 옆 여관 침대에서 하룻밤 쉬고 가세요!',
          ],
        },
        objectives: [
          {
            id: 'obj_daily_supply_crate',
            type: 'RETRIEVE_ITEM',
            itemId: 'daily_item_bridge_supply',
            itemName: '여관 식자재 상자',
            itemPos: [54, 315],
            label: '여관 식자재 상자 회수',
            targetPos: [54, 315],
          },
        ],
        rewards: { xp: 130, drops: { turbidCrystal: 6 } },
      },
      {
        id: 'daily_inn_flower_bundle',
        title: '[일일] 서쪽 들길 허브 채집',
        dialogue: {
          offer: [
            '여관 손님들께 내어드릴 허브차가 똑 떨어졌어요.',
            '마을 서쪽 들길(-82, 286 부근)에 핀 "아침 이슬 허브"를 따다 주실 수 있을까요?',
          ],
          inProgress: [
            '서쪽 들길(-82, 286 부근)에 반짝이는 아침 이슬 허브가 있을 거예요!',
          ],
          ready: [
            '향기가 너무 좋아요! 고마워요, 모험가님. 오늘도 멋진 하루 보내세요!',
          ],
          completed: [
            '향긋한 차가 준비되어 있답니다. 밤이 오면 여관 침대에서 편히 주무세요!',
          ],
        },
        objectives: [
          {
            id: 'obj_daily_herb_bundle',
            type: 'RETRIEVE_ITEM',
            itemId: 'daily_item_dew_herb',
            itemName: '아침 이슬 허브',
            itemPos: [-82, 286],
            label: '아침 이슬 허브 채집',
            targetPos: [-82, 286],
          },
        ],
        rewards: { xp: 135, drops: { turbidCrystal: 6 } },
      },
      {
        id: 'daily_inn_lantern_oil',
        title: '[일일] 북쪽 갈림길 등불 기름통 회수',
        dialogue: {
          offer: [
            '밤에 마을 가로등을 밝힐 등불 기름통이 북쪽 도로변에 떨어져 있대요.',
            '북쪽 길목(-28, 224 부근)에서 "등불 기름통"을 챙겨 와 주시면 보답할게요!',
          ],
          inProgress: [
            '마을 북쪽 큰길(-28, 224 부근)에서 빛나는 등불 기름통을 회수해 와 주세요.',
          ],
          ready: [
            '덕분에 오늘 밤도 마을 가로등이 따뜻하게 빛나겠어요! 정말 고마워요.',
          ],
          completed: [
            '오늘 등불 기름은 충분해요. 내일 아침에도 잘 부탁드려요!',
          ],
        },
        objectives: [
          {
            id: 'obj_daily_lantern_oil',
            type: 'RETRIEVE_ITEM',
            itemId: 'daily_item_lantern_oil',
            itemName: '등불 기름통',
            itemPos: [-28, 224],
            label: '등불 기름통 회수',
            targetPos: [-28, 224],
          },
        ],
        rewards: { xp: 145, drops: { turbidCrystal: 7 } },
      },
    ],
  },
];

/**
 * Deterministically picks the 3 active daily quests for a given in-game Day (1-indexed).
 */
export function getDailyQuestsForDay(day = 1) {
  const idx = Math.max(0, Math.floor(day) - 1);
  return DAILY_NPC_DEFS.map((npcDef) => {
    const picked = npcDef.pool[idx % npcDef.pool.length];
    return {
      ...picked,
      isDaily: true,
      npc: {
        id: npcDef.id,
        name: npcDef.name,
        role: npcDef.role,
        x: npcDef.x,
        z: npcDef.z,
        yaw: npcDef.yaw,
        pose: npcDef.pose,
        prop: npcDef.prop,
        colors: npcDef.colors,
      },
    };
  });
}
