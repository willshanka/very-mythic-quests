export type QuestStatus = "active" | "completed" | "failed";

export interface QuestStep {
  id: string;
  title: string;
  description: string;
  completed: boolean;
  createdAt: number;
}

export interface Quest {
  id: string;
  title: string;
  description: string;
  status: QuestStatus;
  steps: QuestStep[];
  createdAt: number;
  updatedAt: number;
}

export interface QuestTab {
  id: string;
  name: string;
  assignedPlayerId: string | null;
  assignedPlayerName: string | null;
  isPublic: boolean;
  order: number;
}

export interface PlayerInfo {
  id: string;
  name: string;
  role: "GM" | "PLAYER";
  color: string;
}

export interface NewQuestNotification {
  id: string;
  tabName: string;
  questTitle: string;
  senderName: string;
  timestamp: number;
}

export interface JournalState {
  tabs: QuestTab[];
  questsByTab: Record<string, Quest[]>;
}
