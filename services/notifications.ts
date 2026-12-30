// services/notifications.ts
import { Platform } from 'react-native';
import { scheduleNotificationAsync } from 'expo-notifications/build/scheduleNotificationAsync';
import { cancelScheduledNotificationAsync } from 'expo-notifications/build/cancelScheduledNotificationAsync';
import { dismissNotificationAsync } from 'expo-notifications/build/dismissNotificationAsync';
import { setNotificationChannelAsync } from 'expo-notifications/build/setNotificationChannelAsync';
import { requestPermissionsAsync } from 'expo-notifications/build/NotificationPermissions';
import { setNotificationHandler } from 'expo-notifications/build/NotificationsHandler';
import { AndroidImportance } from 'expo-notifications/build/NotificationChannelManager.types';

/**
 * Глобальный обработчик: как показывать уведомление на переднем плане.
 * Вызывается на уровне модуля — до первого уведомления.
 */
setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/** Активное уведомление для маркера. */
export interface ActiveNotification {
  markerId: number;
  notificationId: string;
  timestamp: number;
}

/**
 * Запрашивает разрешение на уведомления и создаёт Android-канал.
 * Возвращает true, если разрешение получено. Не бросает.
 */
export async function requestNotificationPermissions(): Promise<boolean> {
  try {
    if (Platform.OS === 'android') {
      try {
        await setNotificationChannelAsync('default', {
          name: 'default',
          importance: AndroidImportance.HIGH,
        });
      } catch (channelError) {
        console.warn(
          '[notifications] setNotificationChannelAsync failed (продолжаем):',
          channelError,
        );
      }
    }

    const { status } = await requestPermissionsAsync();
    return status === 'granted';
  } catch (error) {
    console.error('[notifications] requestPermissions failed:', error);
    return false;
  }
}

/**
 * Управляет активными уведомлениями о приближении к меткам.
 * Singleton: Map живёт всё время работы приложения.
 */
class NotificationManager {
  private activeNotifications = new Map<number, ActiveNotification>();

  async showNotification(marker: {
    id: number;
    title?: string | null;
  }): Promise<void> {
    if (this.activeNotifications.has(marker.id)) {
      if (__DEV__) {
        console.log(
          `[notifications] proximity hit for marker ${marker.id} — dedup skip (already active)`,
        );
      }
      return;
    }

    if (__DEV__) {
      console.log(`[notifications] proximity hit for marker ${marker.id}`);
    }

    try {
      const title = marker.title?.trim() || 'сохранённой точкой';

      const notificationId = await scheduleNotificationAsync({
        content: {
          title: 'Вы рядом с меткой!',
          body: `Вы находитесь рядом с ${title}.`,
          data: { markerId: marker.id },
        },
        trigger: null,
      });

      this.activeNotifications.set(marker.id, {
        markerId: marker.id,
        notificationId,
        timestamp: Date.now(),
      });

      if (__DEV__) {
        console.log(
          `[notifications] shown for marker ${marker.id} (${notificationId})`,
        );
      }
    } catch (error) {
      console.error(
        `[notifications] showNotification failed for marker ${marker.id}:`,
        error,
      );
    }
  }

  async removeNotification(markerId: number): Promise<void> {
    const active = this.activeNotifications.get(markerId);
    if (!active) {
      if (__DEV__) {
        console.log(
          `[notifications] remove called for marker ${markerId} (no active notification)`,
        );
      }
      return;
    }

    try {
      await cancelScheduledNotificationAsync(active.notificationId);
      await dismissNotificationAsync(active.notificationId);
    } catch (error) {
      console.error(
        `[notifications] removeNotification failed for marker ${markerId}:`,
        error,
      );
    } finally {
      this.activeNotifications.delete(markerId);
      if (__DEV__) {
        console.log(`[notifications] removed for marker ${markerId}`);
      }
    }
  }

  async clearAll(): Promise<void> {
    const ids = Array.from(this.activeNotifications.keys());
    for (const id of ids) {
      await this.removeNotification(id);
    }
  }

  hasActive(markerId: number): boolean {
    return this.activeNotifications.has(markerId);
  }
}

export const notificationManager = new NotificationManager();