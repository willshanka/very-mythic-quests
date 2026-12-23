import React from "react";
import type { NewQuestNotification } from "../types";

interface NotificationToastProps {
  notification: NewQuestNotification | null;
  onDismiss: () => void;
}

export const NotificationToast: React.FC<NotificationToastProps> = ({
  notification,
  onDismiss
}) => {
  if (!notification) return null;

  return (
    <div className="quest-toast" role="status" aria-live="polite">
      <div className="quest-toast-badge" aria-hidden="true">
        !
      </div>
      <div className="quest-toast-body">
        <div className="quest-toast-title">Новий квест: {notification.tabName}</div>
        {notification.questTitle && (
          <div className="quest-toast-sub">{notification.questTitle}</div>
        )}
      </div>
      <button
        type="button"
        className="quest-toast-close"
        onClick={onDismiss}
        aria-label="Закрити сповіщення"
      >
        ×
      </button>
    </div>
  );
};
