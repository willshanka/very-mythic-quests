import OBR from "@owlbear-rodeo/sdk";
import type {
  JournalState,
  NewQuestNotification,
  PlayerInfo,
  Quest,
  QuestTab
} from "../types";

export const METADATA_PREFIX = "com.quest-journal";
export const TABS_KEY = `${METADATA_PREFIX}/tabs`;
export const TAB_QUESTS_PREFIX = `${METADATA_PREFIX}/tab/`;
export const BROADCAST_CHANNEL = `${METADATA_PREFIX}/new-quest`;
export const MODAL_ID = `${METADATA_PREFIX}/modal`;

const LOCAL_STORAGE_KEY = "obr_quest_journal_local_state_v1";
const LOCAL_BROADCAST_EVENT = "obr-quest-journal-local-toast";

export function uid(prefix = "id"): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function isOBRContext(): boolean {
  return OBR.isAvailable;
}

const DEMO_TABS: QuestTab[] = [
  {
    id: "tab_party",
    name: "Елдаріон",
    assignedPlayerId: "demo_player_1",
    assignedPlayerName: "Олег",
    isPublic: true,
    order: 0
  },
  {
    id: "tab_secret",
    name: "Ліра",
    assignedPlayerId: "demo_player_2",
    assignedPlayerName: "Марія",
    isPublic: false,
    order: 1
  }
];

const DEMO_QUESTS: Record<string, Quest[]> = {
  tab_party: [
    {
      id: "q_1",
      title: "Таємниця Срібного Гаю",
      description:
        "Старійшина просить з'ясувати, чому стародавній кельтський вівтар у центрі лісу перестав світитися на повню.",
      status: "active",
      createdAt: Date.now() - 86400000 * 2,
      updatedAt: Date.now() - 3600000,
      steps: [
        {
          id: "s_1",
          title: "Поговорити з травницею Мірою",
          description: "Вона мешкає на північній околиці села й бачила дивні вогні.",
          completed: true,
          createdAt: Date.now() - 86400000 * 2
        },
        {
          id: "s_2",
          title: "Знайти три уламки рунного каменя",
          description: "Ймовірно сховані в печерах поблизу водоспаду.",
          completed: false,
          createdAt: Date.now() - 3600000 * 5
        }
      ]
    },
    {
      id: "q_2",
      title: "Повернути амулет коваля",
      description: "Бандити забрали сімейну реліквію під час нападу на караван.",
      status: "completed",
      createdAt: Date.now() - 86400000 * 5,
      updatedAt: Date.now() - 86400000,
      steps: [
        {
          id: "s_3",
          title: "Знешкодити табір розбійників",
          description: "Табір знайдено біля старого мосту.",
          completed: true,
          createdAt: Date.now() - 86400000 * 4
        }
      ]
    }
  ],
  tab_secret: [
    {
      id: "q_3",
      title: "Лист із минулого",
      description: "Загадкова печатка на конверті належить ордену, що зник десять років тому.",
      status: "active",
      createdAt: Date.now() - 86400000,
      updatedAt: Date.now() - 7200000,
      steps: [
        {
          id: "s_4",
          title: "Розшифрувати підпис чорнилом",
          description: "Потрібен алхімік або магічне світло.",
          completed: false,
          createdAt: Date.now() - 86400000
        }
      ]
    }
  ]
};

function readLocalState(): JournalState {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as JournalState;
  } catch {
    // ignore corrupted local preview data
  }
  const initial: JournalState = { tabs: DEMO_TABS, questsByTab: DEMO_QUESTS };
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(initial));
  return initial;
}

function writeLocalState(state: JournalState): void {
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  window.dispatchEvent(new Event("storage"));
}

function parseMetadataToState(metadata: Record<string, unknown>): JournalState {
  const rawTabs = metadata[TABS_KEY];
  const tabs: QuestTab[] = Array.isArray(rawTabs)
    ? [...(rawTabs as QuestTab[])].sort((a, b) => a.order - b.order)
    : [];

  const questsByTab: Record<string, Quest[]> = {};
  for (const tab of tabs) {
    const key = `${TAB_QUESTS_PREFIX}${tab.id}`;
    const rawQuests = metadata[key];
    questsByTab[tab.id] = Array.isArray(rawQuests) ? (rawQuests as Quest[]) : [];
  }

  return { tabs, questsByTab };
}

export async function waitForReady(): Promise<boolean> {
  if (!isOBRContext()) return false;
  return new Promise((resolve) => {
    OBR.onReady(() => resolve(true));
  });
}

export async function getCurrentPlayer(): Promise<PlayerInfo> {
  if (!isOBRContext()) {
    return {
      id: "demo_gm",
      name: "Майстер (локальний перегляд)",
      role: "GM",
      color: "#4f7777"
    };
  }
  const [id, name, role, color] = await Promise.all([
    OBR.player.getId(),
    OBR.player.getName(),
    OBR.player.getRole(),
    OBR.player.getColor()
  ]);
  return { id, name, role, color };
}

export async function getRoomPlayers(): Promise<PlayerInfo[]> {
  if (!isOBRContext()) {
    return [
      { id: "demo_gm", name: "Майстер", role: "GM", color: "#4f7777" },
      { id: "demo_player_1", name: "Олег", role: "PLAYER", color: "#7fa19a" },
      { id: "demo_player_2", name: "Марія", role: "PLAYER", color: "#c4ab7d" }
    ];
  }
  const [self, party] = await Promise.all([
    getCurrentPlayer(),
    OBR.party.getPlayers()
  ]);
  const mapped: PlayerInfo[] = party.map((p) => ({
    id: p.id,
    name: p.name,
    role: p.role,
    color: p.color
  }));
  if (!mapped.some((p) => p.id === self.id)) {
    mapped.unshift(self);
  }
  return mapped;
}

export async function loadJournalState(): Promise<JournalState> {
  if (!isOBRContext()) {
    return readLocalState();
  }
  const metadata = await OBR.room.getMetadata();
  return parseMetadataToState(metadata);
}

export function subscribeJournalState(callback: (state: JournalState) => void): () => void {
  if (!isOBRContext()) {
    const handler = () => callback(readLocalState());
    window.addEventListener("storage", handler);
    return () => window.removeEventListener("storage", handler);
  }
  return OBR.room.onMetadataChange((metadata) => {
    callback(parseMetadataToState(metadata));
  });
}

export function subscribeParty(callback: (players: PlayerInfo[]) => void): () => void {
  if (!isOBRContext()) return () => {};
  return OBR.party.onChange(async () => {
    const players = await getRoomPlayers();
    callback(players);
  });
}

export async function saveTabs(tabs: QuestTab[]): Promise<void> {
  const ordered = tabs.map((t, index) => ({ ...t, order: index }));
  if (!isOBRContext()) {
    const state = readLocalState();
    writeLocalState({ ...state, tabs: ordered });
    return;
  }
  await OBR.room.setMetadata({ [TABS_KEY]: ordered });
}

export async function saveTabQuests(tabId: string, quests: Quest[]): Promise<void> {
  if (!isOBRContext()) {
    const state = readLocalState();
    writeLocalState({
      ...state,
      questsByTab: { ...state.questsByTab, [tabId]: quests }
    });
    return;
  }
  await OBR.room.setMetadata({ [`${TAB_QUESTS_PREFIX}${tabId}`]: quests });
}

export async function deleteTabWithQuests(tabId: string, remainingTabs: QuestTab[]): Promise<void> {
  const ordered = remainingTabs.map((t, index) => ({ ...t, order: index }));
  if (!isOBRContext()) {
    const state = readLocalState();
    const nextQuests = { ...state.questsByTab };
    delete nextQuests[tabId];
    writeLocalState({ tabs: ordered, questsByTab: nextQuests });
    return;
  }
  await OBR.room.setMetadata({
    [TABS_KEY]: ordered,
    [`${TAB_QUESTS_PREFIX}${tabId}`]: undefined
  });
}

export async function broadcastNewQuest(payload: Omit<NewQuestNotification, "id" | "timestamp">): Promise<void> {
  const message: NewQuestNotification = {
    ...payload,
    id: uid("notif"),
    timestamp: Date.now()
  };

  if (!isOBRContext()) {
    window.dispatchEvent(new CustomEvent(LOCAL_BROADCAST_EVENT, { detail: message }));
    return;
  }

  await OBR.broadcast.sendMessage(BROADCAST_CHANNEL, message, {
    destination: "ALL"
  });
  await OBR.notification.show(`Новий квест: ${message.tabName}`, "INFO");
}

export function subscribeNewQuestNotifications(
  callback: (notification: NewQuestNotification) => void
): () => void {
  if (!isOBRContext()) {
    const handler = (event: Event) => {
      const custom = event as CustomEvent<NewQuestNotification>;
      if (custom.detail) callback(custom.detail);
    };
    window.addEventListener(LOCAL_BROADCAST_EVENT, handler);
    return () => window.removeEventListener(LOCAL_BROADCAST_EVENT, handler);
  }
  return OBR.broadcast.onMessage(BROADCAST_CHANNEL, (event) => {
    const data = event.data as NewQuestNotification | undefined;
    if (data && typeof data.tabName === "string") {
      callback(data);
    }
  });
}

export async function openFullJournalModal(): Promise<void> {
  if (!isOBRContext()) {
    window.open("/very-mythic-quests/modal.html", "_blank", "width=1120,height=760");
    return;
  }
  await OBR.modal.open({
    id: MODAL_ID,
    url: "/very-mythic-quests/modal.html",
    height: 760,
    width: 1120
  });
}

export async function closeFullJournalModal(): Promise<void> {
  if (!isOBRContext()) {
    window.close();
    return;
  }
  await OBR.modal.close(MODAL_ID);
}
