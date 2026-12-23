import type { PlayerInfo, QuestTab } from "../types";

export function isGM(player: PlayerInfo | null): boolean {
  return player?.role === "GM";
}

export function canCreateOrDeleteTab(player: PlayerInfo | null): boolean {
  return isGM(player);
}

export function canViewTab(tab: QuestTab, player: PlayerInfo | null): boolean {
  if (!player) return false;
  if (isGM(player)) return true;
  if (tab.assignedPlayerId && tab.assignedPlayerId === player.id) return true;
  return tab.isPublic;
}

export function canEditTab(tab: QuestTab, player: PlayerInfo | null): boolean {
  if (!player) return false;
  if (isGM(player)) return true;
  return Boolean(tab.assignedPlayerId && tab.assignedPlayerId === player.id);
}

export function canTogglePrivacy(tab: QuestTab, player: PlayerInfo | null): boolean {
  return canEditTab(tab, player);
}
