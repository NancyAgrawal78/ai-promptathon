import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  BellOff,
  CalendarClock,
  Check,
  CheckCheck,
  CheckCircle2,
  Info,
  Loader2,
  X,
} from 'lucide-react';
import {
  AppNotification,
  NotificationPreferences,
  NotificationType,
  PushConfigStatus,
  RoleMode,
} from '../types/volunteer';

export type NotificationFilterTab = 'all' | 'unread' | 'updates';

interface NotificationCenterProps {
  isOpen: boolean;
  roleMode: RoleMode;
  notifications: AppNotification[];
  unreadCount: number;
  preferences: NotificationPreferences;
  pushConfig: PushConfigStatus;
  isPushSubscribed: boolean;
  onClose: () => void;
  onMarkRead: (notificationId: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onViewOpportunity: (opportunityId: string, notification?: AppNotification) => Promise<void>;
  onToggleOneHourReminder: (enabled: boolean) => Promise<void>;
  onToggleBrowserPush: () => Promise<void>;
}

function formatNotificationTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;

  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin >= 0 && diffMin < 1) return 'Just now';
  if (diffMin >= 1 && diffMin < 60) return `${diffMin}m ago`;

  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function getNotificationIcon(type: NotificationType) {
  switch (type) {
    case 'event_update':
      return {
        Icon: Info,
        wrapper: 'bg-purple-50 text-purple-700 border-purple-200',
        label: 'Event Update',
      };
    case 'event_cancelled':
    case 'registration_cancelled':
    case 'attendance_absent':
      return {
        Icon: AlertTriangle,
        wrapper: 'bg-amber-50 text-amber-700 border-amber-200',
        label: type === 'event_cancelled' ? 'Event Cancelled' : 'Notice',
      };
    case 'reminder_24h':
    case 'reminder_event_day':
    case 'reminder_1h':
      return {
        Icon: CalendarClock,
        wrapper: 'bg-blue-50 text-blue-700 border-blue-200',
        label:
          type === 'reminder_24h'
            ? '24h Reminder'
            : type === 'reminder_event_day'
              ? 'Event Day'
              : '1h Reminder',
      };
    case 'attendance_approved':
    case 'registration_confirmed':
      return {
        Icon: CheckCircle2,
        wrapper: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        label: type === 'attendance_approved' ? 'Attendance' : 'Confirmed',
      };
    case 'registration_waitlisted':
    default:
      return {
        Icon: Bell,
        wrapper: 'bg-slate-100 text-slate-700 border-slate-200',
        label: 'Waitlist',
      };
  }
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  isOpen,
  roleMode,
  notifications,
  unreadCount,
  preferences,
  pushConfig,
  isPushSubscribed,
  onClose,
  onMarkRead,
  onMarkAllRead,
  onViewOpportunity,
  onToggleOneHourReminder,
  onToggleBrowserPush,
}) => {
  const [activeFilter, setActiveFilter] = useState<NotificationFilterTab>('all');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const eventUpdatesCount = useMemo(
    () =>
      notifications.filter(
        (n) => n.type === 'event_update' || n.type === 'event_cancelled'
      ).length,
    [notifications]
  );

  const filteredNotifications = useMemo(() => {
    if (activeFilter === 'unread') {
      return notifications.filter((n) => !n.isRead);
    }
    if (activeFilter === 'updates') {
      return notifications.filter(
        (n) => n.type === 'event_update' || n.type === 'event_cancelled'
      );
    }
    return notifications;
  }, [notifications, activeFilter]);

  if (!isOpen) return null;

  const browserSupportsPush =
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window;

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setActionError(null);
    setBusyAction(key);
    try {
      await fn();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update notification.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notification-center-title"
    >
      <div
        className="fixed inset-0 bg-slate-900/35 backdrop-blur-xs"
        onClick={onClose}
      />

      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <Bell className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2
                  id="notification-center-title"
                  className="font-display text-base font-bold text-slate-900"
                >
                  Notifications
                </h2>
                {unreadCount > 0 && (
                  <span className="rounded-md bg-blue-600 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white tabular-nums">
                    {unreadCount} unread
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                {roleMode === 'student'
                  ? 'Event updates, reminders & signup alerts'
                  : 'Organizer workspace alerts'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Filter Bar + Mark All Read */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-2.5">
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-0.5">
            {(
              [
                { id: 'all', label: `All (${notifications.length})` },
                { id: 'unread', label: `Unread (${unreadCount})` },
                { id: 'updates', label: `Event Updates (${eventUpdatesCount})` },
              ] as { id: NotificationFilterTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveFilter(tab.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeFilter === tab.id
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={unreadCount === 0 || busyAction === 'mark-all'}
            onClick={() => runAction('mark-all', onMarkAllRead)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-800 disabled:cursor-not-allowed disabled:text-slate-400 whitespace-nowrap"
          >
            {busyAction === 'mark-all' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Mark all read</span>
          </button>
        </div>

        {/* Reminder & Push Settings Strip (Student Mode) */}
        {roleMode === 'student' && (
          <div className="border-b border-slate-200 bg-white px-5 py-3 space-y-2.5">
            <label className="flex items-center justify-between gap-3 text-xs">
              <div>
                <span className="font-semibold text-slate-800">
                  1-hour-before reminders
                </span>
                <p className="text-[11px] text-slate-500">
                  Added alongside automatic 24h and event-day alerts in event timezone.
                </p>
              </div>
              <input
                type="checkbox"
                checked={preferences.includeOneHourReminder}
                disabled={busyAction === 'pref-1h'}
                onChange={(e) =>
                  runAction('pref-1h', () => onToggleOneHourReminder(e.target.checked))
                }
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
            </label>

            <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2.5 text-xs">
              <div className="min-w-0">
                <span className="font-semibold text-slate-800">Browser Push Alerts</span>
                <p className="text-[11px] text-slate-500">
                  {!browserSupportsPush
                    ? 'Push API unavailable in this browser. In-app notifications remain active.'
                    : !pushConfig.pushConfigured
                      ? 'VAPID server keys not configured in .env. In-app alerts active.'
                      : isPushSubscribed
                        ? 'Subscribed for background browser push notifications.'
                        : 'Optional: enable desktop/mobile push notifications.'}
                </p>
              </div>
              {browserSupportsPush && pushConfig.pushConfigured ? (
                <button
                  type="button"
                  disabled={busyAction === 'push'}
                  onClick={() => runAction('push', onToggleBrowserPush)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                    isPushSubscribed
                      ? 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      : 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'
                  }`}
                >
                  {busyAction === 'push' ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : isPushSubscribed ? (
                    <BellOff className="h-3 w-3" />
                  ) : (
                    <Bell className="h-3 w-3" />
                  )}
                  <span>{isPushSubscribed ? 'Disable Push' : 'Enable Push'}</span>
                </button>
              ) : (
                <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500 whitespace-nowrap shrink-0">
                  In-App Active
                </span>
              )}
            </div>
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="mx-5 mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            {actionError}
          </div>
        )}

        {/* Notifications List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {filteredNotifications.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                <Bell className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-3 font-display text-sm font-semibold text-slate-900">
                {activeFilter === 'unread'
                  ? 'You are all caught up'
                  : activeFilter === 'updates'
                    ? 'No event updates yet'
                    : 'No notifications yet'}
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                {activeFilter === 'unread'
                  ? 'All notifications have been marked as read.'
                  : 'Schedule updates, reminders, and registration alerts will appear here.'}
              </p>
            </div>
          ) : (
            filteredNotifications.map((notification) => {
              const meta = getNotificationIcon(notification.type);
              const IconComponent = meta.Icon;

              return (
                <article
                  key={notification.id}
                  className={`px-5 py-4 transition-colors ${
                    notification.isRead ? 'bg-white' : 'bg-blue-50/40'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${meta.wrapper}`}
                    >
                      <IconComponent className="h-4 w-4" aria-hidden="true" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-500">
                          {meta.label}
                          {notification.opportunityTitle ? ` · ${notification.opportunityTitle}` : ''}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[11px] text-slate-400 tabular-nums">
                            {formatNotificationTime(notification.createdAt)}
                          </span>
                          {!notification.isRead && (
                            <span
                              className="h-2 w-2 rounded-full bg-blue-600"
                              title="Unread notification"
                            />
                          )}
                        </div>
                      </div>

                      <h3 className="mt-1 text-sm font-semibold leading-snug text-slate-900">
                        {notification.title}
                      </h3>

                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {notification.message}
                      </p>

                      <div className="mt-2.5 flex flex-wrap items-center gap-3">
                        {notification.opportunityId !== 'platform-verification' && (
                          <button
                            type="button"
                            onClick={() =>
                              runAction(`view-${notification.id}`, () =>
                                onViewOpportunity(notification.opportunityId, notification)
                              )
                            }
                            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-800"
                          >
                            <span>View Opportunity</span>
                            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}

                        {!notification.isRead && (
                          <button
                            type="button"
                            disabled={busyAction === `read-${notification.id}`}
                            onClick={() =>
                              runAction(`read-${notification.id}`, () =>
                                onMarkRead(notification.id)
                              )
                            }
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 disabled:opacity-50"
                          >
                            {busyAction === `read-${notification.id}` ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Check className="h-3 w-3" aria-hidden="true" />
                            )}
                            <span>Mark as read</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
};
