import React, { useEffect, useMemo, useRef, useState } from "react";
import { CelticDivider, CornerKnot } from "./components/CelticOrnaments";
import { NotificationToast } from "./components/NotificationToast";
import {
  broadcastNewQuest,
  closeFullJournalModal,
  deleteTabWithQuests,
  getCurrentPlayer,
  getRoomPlayers,
  loadJournalState,
  saveTabQuests,
  saveTabs,
  subscribeJournalState,
  subscribeNewQuestNotifications,
  subscribeParty,
  uid,
  waitForReady
} from "./lib/obrStorage";
import {
  canCreateOrDeleteTab,
  canEditTab,
  canTogglePrivacy,
  canViewTab
} from "./lib/permissions";
import type {
  JournalState,
  NewQuestNotification,
  PlayerInfo,
  Quest,
  QuestStatus,
  QuestStep,
  QuestTab
} from "./types";

const STATUS_LABELS: Record<QuestStatus, string> = {
  active: "Активний",
  completed: "Виконаний",
  failed: "Провалений"
};

export const ModalApp: React.FC = () => {
  const [player, setPlayer] = useState<PlayerInfo | null>(null);
  const [players, setPlayers] = useState<PlayerInfo[]>([]);
  const [state, setState] = useState<JournalState>({ tabs: [], questsByTab: {} });

  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [selectedQuestId, setSelectedQuestId] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [hideCompleted, setHideCompleted] = useState(false);
  const [debugMode, setDebugMode] = useState(false);

  // Forms
  const [showNewTabForm, setShowNewTabForm] = useState(false);
  const [newTabName, setNewTabName] = useState("");
  const [newTabPlayerId, setNewTabPlayerId] = useState<string>("");

  const [newQuestTitle, setNewQuestTitle] = useState("");
  const [newQuestDesc, setNewQuestDesc] = useState("");

  const [newStepTitle, setNewStepTitle] = useState("");
  const [newStepDesc, setNewStepDesc] = useState("");

  const [editingStepId, setEditingStepId] = useState<string | null>(null);
  const [editStepTitle, setEditStepTitle] = useState("");
  const [editStepDesc, setEditStepDesc] = useState("");

  const [toast, setToast] = useState<NewQuestNotification | null>(null);
  const toastTimer = useRef<number | null>(null);

  useEffect(() => {
    let unsubState: (() => void) | undefined;
    let unsubParty: (() => void) | undefined;
    let unsubNotif: (() => void) | undefined;

    (async () => {
      await waitForReady();
      const [me, party, initial] = await Promise.all([
        getCurrentPlayer(),
        getRoomPlayers(),
        loadJournalState()
      ]);
      setPlayer(me);
      setPlayers(party);
      setState(initial);

      unsubState = subscribeJournalState(setState);
      unsubParty = subscribeParty(setPlayers);
      unsubNotif = subscribeNewQuestNotifications((notif) => {
        setToast(notif);
        if (toastTimer.current) window.clearTimeout(toastTimer.current);
        toastTimer.current = window.setTimeout(() => setToast(null), 5500);
      });
    })();

    return () => {
      unsubState?.();
      unsubParty?.();
      unsubNotif?.();
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const visibleTabs = useMemo(
    () => state.tabs.filter((tab) => canViewTab(tab, player)),
    [state.tabs, player]
  );

  useEffect(() => {
    if (visibleTabs.length === 0) {
      setActiveTabId(null);
      return;
    }
    if (!activeTabId || !visibleTabs.some((t) => t.id === activeTabId)) {
      setActiveTabId(visibleTabs[0].id);
    }
  }, [visibleTabs, activeTabId]);

  const activeTab: QuestTab | null = useMemo(
    () => visibleTabs.find((t) => t.id === activeTabId) ?? null,
    [visibleTabs, activeTabId]
  );

  const canManageTabs = canCreateOrDeleteTab(player);
  const canEditActiveTab = activeTab ? canEditTab(activeTab, player) : false;
  const canToggleActivePrivacy = activeTab ? canTogglePrivacy(activeTab, player) : false;

  // Automatically drop debugMode when switching to a read-only tab
  useEffect(() => {
    if (!canEditActiveTab && debugMode) {
      setDebugMode(false);
    }
  }, [canEditActiveTab, debugMode]);

  const activeQuests = useMemo(() => {
    if (!activeTab) return [];
    const raw = state.questsByTab[activeTab.id] ?? [];
    const needle = searchQuery.trim().toLowerCase();
    return raw.filter((q) => {
      if (hideCompleted && q.status === "completed") return false;
      if (!needle) return true;
      return (
        q.title.toLowerCase().includes(needle) ||
        q.description.toLowerCase().includes(needle) ||
        q.steps.some(
          (s) =>
            s.title.toLowerCase().includes(needle) ||
            s.description.toLowerCase().includes(needle)
        )
      );
    });
  }, [activeTab, state.questsByTab, hideCompleted, searchQuery]);

  useEffect(() => {
    if (activeQuests.length === 0) {
      setSelectedQuestId(null);
      return;
    }
    if (!selectedQuestId || !activeQuests.some((q) => q.id === selectedQuestId)) {
      setSelectedQuestId(activeQuests[0].id);
    }
  }, [activeQuests, selectedQuestId]);

  const selectedQuest = useMemo(
    () => activeQuests.find((q) => q.id === selectedQuestId) ?? null,
    [activeQuests, selectedQuestId]
  );

  const nonGmPlayers = useMemo(
    () => players.filter((p) => p.role !== "GM"),
    [players]
  );

  // ---- Tab handlers ----
  const handleCreateTab = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageTabs) return;
    const trimmed = newTabName.trim();
    if (!trimmed) return;

    const assigned = players.find((p) => p.id === newTabPlayerId) ?? null;
    const newTab: QuestTab = {
      id: uid("tab"),
      name: trimmed,
      assignedPlayerId: assigned ? assigned.id : null,
      assignedPlayerName: assigned ? assigned.name : null,
      isPublic: false,
      order: state.tabs.length
    };
    await saveTabs([...state.tabs, newTab]);
    setActiveTabId(newTab.id);
    setNewTabName("");
    setNewTabPlayerId("");
    setShowNewTabForm(false);
  };

  const handleRenameTab = async (tab: QuestTab, nextName: string) => {
    if (!canManageTabs) return;
    const updated = state.tabs.map((t) =>
      t.id === tab.id ? { ...t, name: nextName } : t
    );
    await saveTabs(updated);
  };

  const handleAssignPlayer = async (tab: QuestTab, nextPlayerId: string) => {
    if (!canManageTabs) return;
    const assigned = players.find((p) => p.id === nextPlayerId) ?? null;
    const updated = state.tabs.map((t) =>
      t.id === tab.id
        ? {
            ...t,
            assignedPlayerId: assigned ? assigned.id : null,
            assignedPlayerName: assigned ? assigned.name : null
          }
        : t
    );
    await saveTabs(updated);
  };

  const handleTogglePrivacy = async (tab: QuestTab) => {
    if (!canTogglePrivacy(tab, player)) return;
    const updated = state.tabs.map((t) =>
      t.id === tab.id ? { ...t, isPublic: !t.isPublic } : t
    );
    await saveTabs(updated);
  };

  const handleDeleteTab = async (tab: QuestTab) => {
    if (!canManageTabs) return;
    if (!window.confirm(`Видалити вкладку «${tab.name}» та всі її квести?`)) return;
    const remaining = state.tabs.filter((t) => t.id !== tab.id);
    await deleteTabWithQuests(tab.id, remaining);
    setActiveTabId(remaining[0]?.id ?? null);
  };

  // ---- Quest handlers ----
  const handleAddQuest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTab || !canEditActiveTab) return;
    const title = newQuestTitle.trim();
    if (!title) return;

    const now = Date.now();
    const quest: Quest = {
      id: uid("quest"),
      title,
      description: newQuestDesc.trim(),
      status: "active",
      steps: [],
      createdAt: now,
      updatedAt: now
    };
    const existing = state.questsByTab[activeTab.id] ?? [];
    await saveTabQuests(activeTab.id, [quest, ...existing]);
    setSelectedQuestId(quest.id);
    setNewQuestTitle("");
    setNewQuestDesc("");

    // Notify everyone in the room
    await broadcastNewQuest({
      tabName: activeTab.name,
      questTitle: quest.title,
      senderName: player?.name ?? "Невідомий"
    });
  };

  const updateQuest = async (questId: string, updater: (q: Quest) => Quest) => {
    if (!activeTab || !canEditActiveTab) return;
    const existing = state.questsByTab[activeTab.id] ?? [];
    const next = existing.map((q) => (q.id === questId ? updater(q) : q));
    await saveTabQuests(activeTab.id, next);
  };

  const handleDeleteQuest = async (quest: Quest) => {
    if (!activeTab || !canEditActiveTab) return;
    if (!window.confirm(`Видалити квест «${quest.title}»?`)) return;
    const existing = state.questsByTab[activeTab.id] ?? [];
    const next = existing.filter((q) => q.id !== quest.id);
    await saveTabQuests(activeTab.id, next);
  };

  // ---- Step handlers ----
  const handleAddStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedQuest || !canEditActiveTab) return;
    const title = newStepTitle.trim();
    if (!title) return;

    const step: QuestStep = {
      id: uid("step"),
      title,
      description: newStepDesc.trim(),
      completed: false,
      createdAt: Date.now()
    };
    await updateQuest(selectedQuest.id, (q) => ({
      ...q,
      updatedAt: Date.now(),
      steps: [...q.steps, step]
    }));
    setNewStepTitle("");
    setNewStepDesc("");
  };

  const handleToggleStep = async (stepId: string) => {
    if (!selectedQuest || !canEditActiveTab) return;
    await updateQuest(selectedQuest.id, (q) => ({
      ...q,
      updatedAt: Date.now(),
      steps: q.steps.map((s) =>
        s.id === stepId ? { ...s, completed: !s.completed } : s
      )
    }));
  };

  const startEditStep = (step: QuestStep) => {
    setEditingStepId(step.id);
    setEditStepTitle(step.title);
    setEditStepDesc(step.description);
  };

  const handleSaveStepEdit = async (stepId: string) => {
    if (!selectedQuest || !canEditActiveTab) return;
    const title = editStepTitle.trim();
    if (!title) return;
    await updateQuest(selectedQuest.id, (q) => ({
      ...q,
      updatedAt: Date.now(),
      steps: q.steps.map((s) =>
        s.id === stepId ? { ...s, title, description: editStepDesc.trim() } : s
      )
    }));
    setEditingStepId(null);
  };

  const handleDeleteStep = async (stepId: string) => {
    if (!selectedQuest || !canEditActiveTab) return;
    await updateQuest(selectedQuest.id, (q) => ({
      ...q,
      updatedAt: Date.now(),
      steps: q.steps.filter((s) => s.id !== stepId)
    }));
  };

  const isRecent = (timestamp: number) => Date.now() - timestamp < 1000 * 60 * 60 * 4;

  return (
    <div className="parchment-shell modal-container">
      <CornerKnot position="tl" />
      <CornerKnot position="tr" />
      <CornerKnot position="bl" />
      <CornerKnot position="br" />

      <NotificationToast notification={toast} onDismiss={() => setToast(null)} />

      {/* Header */}
      <header className="modal-header">
        <div className="modal-title-group">
          <h1 className="modal-title">Журнал квестів</h1>
          <span className="role-chip">
            {player?.role === "GM" ? "Режим Майстра" : player?.name ?? "Гравець"}
          </span>
        </div>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => void closeFullJournalModal()}
        >
          Закрити ✕
        </button>
      </header>

      {/* Top character tabs */}
      <nav className="tabs-bar" aria-label="Вкладки персонажів">
        {visibleTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`tab-btn ${tab.id === activeTabId ? "active" : ""}`}
            onClick={() => setActiveTabId(tab.id)}
          >
            <span>{tab.name}</span>
            {!tab.isPublic && (
              <span className="tab-badge" title="Приватна вкладка">
                🔒
              </span>
            )}
          </button>
        ))}

        {canManageTabs && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setShowNewTabForm((v) => !v)}
          >
            {showNewTabForm ? "Скасувати" : "+ Вкладка"}
          </button>
        )}
      </nav>

      {/* New tab inline form (GM only) */}
      {showNewTabForm && canManageTabs && (
        <form className="debug-tab-settings" onSubmit={(e) => void handleCreateTab(e)}>
          <div className="debug-field">
            <label htmlFor="new-tab-name">Назва / ім'я персонажа:</label>
            <input
              id="new-tab-name"
              type="text"
              className="field-input"
              placeholder="Напр., Арагорн"
              value={newTabName}
              onChange={(e) => setNewTabName(e.target.value)}
              required
            />
          </div>
          <div className="debug-field">
            <label htmlFor="new-tab-player">Призначити гравця:</label>
            <select
              id="new-tab-player"
              className="field-select"
              value={newTabPlayerId}
              onChange={(e) => setNewTabPlayerId(e.target.value)}
            >
              <option value="">Лише Майстер</option>
              {nonGmPlayers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="btn btn-primary btn-sm">
            Створити вкладку
          </button>
        </form>
      )}

      <CelticDivider />

      {/* Toolbar */}
      <div className="toolbar-strip">
        <div className="toolbar-left">
          <input
            type="search"
            className="field-input search-input"
            placeholder="Пошук квестів або кроків..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <label className="toggle-label">
            <input
              type="checkbox"
              checked={hideCompleted}
              onChange={(e) => setHideCompleted(e.target.checked)}
            />
            Сховати виконані
          </label>
        </div>

        <div className="toolbar-right">
          {canEditActiveTab && (
            <label className="switch-wrap">
              <input
                type="checkbox"
                checked={debugMode}
                onChange={(e) => setDebugMode(e.target.checked)}
              />
              <span className="switch-track" />
              <span>Режим відладки</span>
            </label>
          )}
        </div>
      </div>

      {/* Tab Debug Settings */}
      {debugMode && activeTab && (
        <div className="debug-tab-settings">
          {canManageTabs && (
            <>
              <div className="debug-field">
                <label htmlFor="tab-rename">Вкладка:</label>
                <input
                  id="tab-rename"
                  type="text"
                  className="field-input"
                  value={activeTab.name}
                  onChange={(e) => void handleRenameTab(activeTab, e.target.value)}
                />
              </div>

              <div className="debug-field">
                <label htmlFor="tab-assign">Власник:</label>
                <select
                  id="tab-assign"
                  className="field-select"
                  value={activeTab.assignedPlayerId ?? ""}
                  onChange={(e) => void handleAssignPlayer(activeTab, e.target.value)}
                >
                  <option value="">Лише Майстер</option>
                  {nonGmPlayers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                  {activeTab.assignedPlayerId &&
                    !nonGmPlayers.some((p) => p.id === activeTab.assignedPlayerId) && (
                      <option value={activeTab.assignedPlayerId}>
                        {activeTab.assignedPlayerName ?? "Офлайн гравець"}
                      </option>
                    )}
                </select>
              </div>
            </>
          )}

          {canToggleActivePrivacy && (
            <label className="switch-wrap">
              <input
                type="checkbox"
                checked={activeTab.isPublic}
                onChange={() => void handleTogglePrivacy(activeTab)}
              />
              <span className="switch-track" />
              <span>Зробити видимим для всіх</span>
            </label>
          )}

          {canManageTabs && (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => void handleDeleteTab(activeTab)}
            >
              Видалити вкладку
            </button>
          )}
        </div>
      )}

      {/* Main two-pane BG3-style layout */}
      {!activeTab ? (
        <div className="empty-state">
          <div className="empty-state-title">Немає доступних вкладок</div>
          <div className="empty-state-text">
            {canManageTabs
              ? "Натисніть «+ Вкладка», щоб створити першу вкладку для персонажа."
              : "Майстер ще не відкрив вам доступ до жодної вкладки квестів."}
          </div>
        </div>
      ) : (
        <div className="journal-grid">
          {/* Left column: Quest List */}
          <aside className="journal-sidebar">
            {debugMode && canEditActiveTab && (
              <form className="add-box" onSubmit={(e) => void handleAddQuest(e)}>
                <input
                  type="text"
                  className="field-input"
                  placeholder="Назва нового квесту..."
                  value={newQuestTitle}
                  onChange={(e) => setNewQuestTitle(e.target.value)}
                  required
                />
                <textarea
                  className="field-textarea"
                  placeholder="Короткий опис квесту (необов'язково)..."
                  value={newQuestDesc}
                  onChange={(e) => setNewQuestDesc(e.target.value)}
                />
                <button type="submit" className="btn btn-primary btn-sm">
                  + Додати квест
                </button>
              </form>
            )}

            <div className="sidebar-list">
              {activeQuests.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-state-title">Квестів немає</div>
                  <div className="empty-state-text">
                    {canEditActiveTab
                      ? "Увімкніть «Режим відладки», щоб додати перший квест."
                      : "У цій вкладці ще немає видимих квестів."}
                  </div>
                </div>
              ) : (
                activeQuests.map((quest) => (
                  <button
                    key={quest.id}
                    type="button"
                    className={`quest-list-item ${
                      quest.id === selectedQuestId ? "selected" : ""
                    }`}
                    onClick={() => setSelectedQuestId(quest.id)}
                  >
                    <span
                      className={`quest-item-title ${
                        quest.status === "completed"
                          ? "completed"
                          : quest.status === "failed"
                            ? "failed"
                            : ""
                      }`}
                    >
                      {quest.title}
                    </span>
                    <span className="quest-item-meta">
                      {quest.status === "active" && isRecent(quest.updatedAt) && (
                        <span className="quest-alert-mark" title="Нещодавно оновлено">
                          !
                        </span>
                      )}
                      <span className={`status-pill status-${quest.status}`}>
                        {quest.status === "active"
                          ? "•"
                          : quest.status === "completed"
                            ? "✓"
                            : "✕"}
                      </span>
                    </span>
                  </button>
                ))
              )}
            </div>
          </aside>

          {/* Right column: Selected Quest Details */}
          <section className="journal-detail">
            {!selectedQuest ? (
              <div className="empty-state">
                <div className="empty-state-title">Оберіть квест</div>
                <div className="empty-state-text">
                  Клацніть на квест у списку зліва, щоб переглянути його опис та кроки.
                </div>
              </div>
            ) : (
              <>
                <div className="detail-header">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {debugMode && canEditActiveTab ? (
                      <input
                        type="text"
                        className="field-input"
                        style={{
                          fontFamily: "var(--font-display)",
                          fontSize: "19px",
                          fontWeight: 700
                        }}
                        value={selectedQuest.title}
                        onChange={(e) =>
                          void updateQuest(selectedQuest.id, (q) => ({
                            ...q,
                            title: e.target.value,
                            updatedAt: Date.now()
                          }))
                        }
                      />
                    ) : (
                      <h2 className="detail-title">{selectedQuest.title}</h2>
                    )}
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    {canEditActiveTab ? (
                      <select
                        className="field-select"
                        style={{ width: "auto" }}
                        value={selectedQuest.status}
                        onChange={(e) =>
                          void updateQuest(selectedQuest.id, (q) => ({
                            ...q,
                            status: e.target.value as QuestStatus,
                            updatedAt: Date.now()
                          }))
                        }
                      >
                        <option value="active">Активний</option>
                        <option value="completed">Виконаний</option>
                        <option value="failed">Провалений</option>
                      </select>
                    ) : (
                      <span className={`status-pill status-${selectedQuest.status}`}>
                        {STATUS_LABELS[selectedQuest.status]}
                      </span>
                    )}

                    {debugMode && canEditActiveTab && (
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => void handleDeleteQuest(selectedQuest)}
                      >
                        Видалити
                      </button>
                    )}
                  </div>
                </div>

                {debugMode && canEditActiveTab ? (
                  <textarea
                    className="field-textarea"
                    placeholder="Опис квесту..."
                    value={selectedQuest.description}
                    onChange={(e) =>
                      void updateQuest(selectedQuest.id, (q) => ({
                        ...q,
                        description: e.target.value,
                        updatedAt: Date.now()
                      }))
                    }
                  />
                ) : selectedQuest.description ? (
                  <p className="detail-description">{selectedQuest.description}</p>
                ) : (
                  <p className="detail-description" style={{ color: "var(--ink-soft)" }}>
                    Опис ще не додано.
                  </p>
                )}

                <CelticDivider />

                <div className="steps-section">
                  <h3 className="steps-heading">
                    Наступні кроки ({selectedQuest.steps.filter((s) => s.completed).length}/
                    {selectedQuest.steps.length})
                  </h3>

                  {selectedQuest.steps.length === 0 ? (
                    <div className="empty-state-text">
                      Кроків виконання ще не додано.
                    </div>
                  ) : (
                    selectedQuest.steps.map((step) => {
                      const isEditing = editingStepId === step.id && debugMode && canEditActiveTab;
                      return (
                        <div
                          key={step.id}
                          className={`step-card ${step.completed ? "completed" : ""}`}
                        >
                          <input
                            type="checkbox"
                            className="step-checkbox"
                            checked={step.completed}
                            disabled={!canEditActiveTab}
                            onChange={() => void handleToggleStep(step.id)}
                          />

                          <div className="step-content">
                            {isEditing ? (
                              <>
                                <input
                                  type="text"
                                  className="field-input"
                                  value={editStepTitle}
                                  onChange={(e) => setEditStepTitle(e.target.value)}
                                />
                                <textarea
                                  className="field-textarea"
                                  placeholder="Опис кроку..."
                                  value={editStepDesc}
                                  onChange={(e) => setEditStepDesc(e.target.value)}
                                />
                                <div style={{ display: "flex", gap: 6 }}>
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    onClick={() => void handleSaveStepEdit(step.id)}
                                  >
                                    Зберегти
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-sm"
                                    onClick={() => setEditingStepId(null)}
                                  >
                                    Скасувати
                                  </button>
                                </div>
                              </>
                            ) : (
                              <>
                                <div className="step-title">{step.title}</div>
                                {step.description && (
                                  <div className="step-desc">{step.description}</div>
                                )}
                              </>
                            )}
                          </div>

                          {debugMode && canEditActiveTab && !isEditing && (
                            <div style={{ display: "flex", gap: 4 }}>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                title="Редагувати крок"
                                onClick={() => startEditStep(step)}
                              >
                                ✎
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                title="Видалити крок"
                                onClick={() => void handleDeleteStep(step.id)}
                              >
                                ✕
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}

                  {debugMode && canEditActiveTab && (
                    <form className="add-box" onSubmit={(e) => void handleAddStep(e)}>
                      <input
                        type="text"
                        className="field-input"
                        placeholder="Новий крок..."
                        value={newStepTitle}
                        onChange={(e) => setNewStepTitle(e.target.value)}
                        required
                      />
                      <textarea
                        className="field-textarea"
                        placeholder="Опис кроку (необов'язково)..."
                        value={newStepDesc}
                        onChange={(e) => setNewStepDesc(e.target.value)}
                      />
                      <button type="submit" className="btn btn-primary btn-sm">
                        + Додати крок
                      </button>
                    </form>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

export default ModalApp;
