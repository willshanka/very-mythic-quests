import React, { useEffect, useMemo, useRef, useState } from "react";
import { CelticDivider, CornerKnot } from "./components/CelticOrnaments";
import { NotificationToast } from "./components/NotificationToast";
import {
  getCurrentPlayer,
  loadJournalState,
  openFullJournalModal,
  saveTabQuests,
  subscribeJournalState,
  subscribeNewQuestNotifications,
  waitForReady
} from "./lib/obrStorage";
import { canEditTab, canViewTab } from "./lib/permissions";
import type {
  JournalState,
  NewQuestNotification,
  PlayerInfo,
  Quest,
  QuestTab
} from "./types";

const STATUS_LABELS: Record<Quest["status"], string> = {
  active: "Активний",
  completed: "Виконаний",
  failed: "Провалений"
};

export const App: React.FC = () => {
  const [player, setPlayer] = useState<PlayerInfo | null>(null);
  const [state, setState] = useState<JournalState>({ tabs: [], questsByTab: {} });
  const [hideCompleted, setHideCompleted] = useState(false);
  const [expandedQuestIds, setExpandedQuestIds] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<NewQuestNotification | null>(null);
  const toastTimer = useRef<number | null>(null);

  useEffect(() => {
    let unsubState: (() => void) | undefined;
    let unsubNotif: (() => void) | undefined;

    (async () => {
      await waitForReady();
      const [me, initial] = await Promise.all([getCurrentPlayer(), loadJournalState()]);
      setPlayer(me);
      setState(initial);

      unsubState = subscribeJournalState(setState);
      unsubNotif = subscribeNewQuestNotifications((notif) => {
        setToast(notif);
        if (toastTimer.current) window.clearTimeout(toastTimer.current);
        toastTimer.current = window.setTimeout(() => setToast(null), 5500);
      });
    })();

    return () => {
      unsubState?.();
      unsubNotif?.();
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const visibleEntries = useMemo(() => {
    const entries: Array<{ tab: QuestTab; quest: Quest }> = [];
    for (const tab of state.tabs) {
      if (!canViewTab(tab, player)) continue;
      const quests = state.questsByTab[tab.id] ?? [];
      for (const quest of quests) {
        if (hideCompleted && quest.status === "completed") continue;
        entries.push({ tab, quest });
      }
    }
    return entries;
  }, [state, player, hideCompleted]);

  const toggleExpand = (questId: string) => {
    setExpandedQuestIds((prev) => ({ ...prev, [questId]: !prev[questId] }));
  };

  const handleToggleStep = async (tab: QuestTab, questId: string, stepId: string) => {
    if (!canEditTab(tab, player)) return;
    const list = state.questsByTab[tab.id] ?? [];
    const next = list.map((q) => {
      if (q.id !== questId) return q;
      return {
        ...q,
        updatedAt: Date.now(),
        steps: q.steps.map((s) =>
          s.id === stepId ? { ...s, completed: !s.completed } : s
        )
      };
    });
    await saveTabQuests(tab.id, next);
  };

  return (
    <div className="parchment-shell popover-container">
      <CornerKnot position="tl" />
      <CornerKnot position="tr" />
      <CornerKnot position="bl" />
      <CornerKnot position="br" />

      <NotificationToast notification={toast} onDismiss={() => setToast(null)} />

      <header className="popover-header">
        <h1 className="brand-title">Меню квестів</h1>
        <span className="role-chip">{player?.role === "GM" ? "Майстер" : "Гравець"}</span>
      </header>

      <CelticDivider />

      <div className="popover-controls">
        <label className="toggle-label">
          <input
            type="checkbox"
            checked={hideCompleted}
            onChange={(e) => setHideCompleted(e.target.checked)}
          />
          Сховати виконані
        </label>
        <span>{visibleEntries.length} шт.</span>
      </div>

      <div className="popover-list">
        {visibleEntries.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-title">Поки що порожньо</div>
            <div className="empty-state-text">
              Відкрийте повний журнал, щоб створити вкладки або додати квести.
            </div>
          </div>
        ) : (
          visibleEntries.map(({ tab, quest }) => {
            const isExpanded = Boolean(expandedQuestIds[quest.id]);
            const editable = canEditTab(tab, player);
            const doneCount = quest.steps.filter((s) => s.completed).length;

            return (
              <div key={`${tab.id}-${quest.id}`} className="compact-quest-card">
                <button
                  type="button"
                  className="compact-quest-head"
                  onClick={() => toggleExpand(quest.id)}
                >
                  <div className="compact-quest-title-wrap">
                    <span
                      className={`compact-quest-title ${
                        quest.status === "completed"
                          ? "is-completed"
                          : quest.status === "failed"
                            ? "is-failed"
                            : ""
                      }`}
                    >
                      {isExpanded ? "▾" : "▸"} {quest.title}
                    </span>
                    <span className="compact-quest-tab">
                      {tab.name}
                      {quest.steps.length > 0 ? ` • ${doneCount}/${quest.steps.length}` : ""}
                    </span>
                  </div>
                  <span className={`status-pill status-${quest.status}`}>
                    {STATUS_LABELS[quest.status]}
                  </span>
                </button>

                {isExpanded && (
                  <div className="compact-steps">
                    {quest.steps.length === 0 ? (
                      <div className="empty-state-text">Кроків ще не додано.</div>
                    ) : (
                      quest.steps.map((step) => (
                        <label
                          key={step.id}
                          className={`compact-step-item ${step.completed ? "done" : ""}`}
                        >
                          <input
                            type="checkbox"
                            checked={step.completed}
                            disabled={!editable}
                            onChange={() => handleToggleStep(tab, quest.id, step.id)}
                          />
                          <span>{step.title}</span>
                        </label>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <footer className="popover-footer">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => void openFullJournalModal()}
        >
          Відкрити повний журнал
        </button>
      </footer>
    </div>
  );
};

export default App;
