// contexts/LocationContext.tsx
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as Location from 'expo-location';
import {
  calculateDistance,
  PROXIMITY_THRESHOLD,
  requestLocationPermissions,
  startLocationUpdates,
} from '../services/location';
import {
  notificationManager,
  requestNotificationPermissions,
} from '../services/notifications';
import { useDatabase } from './DatabaseContext';

interface LocationContextType {
  location: Location.LocationObject | null;
  errorMsg: string | null;
  isLoading: boolean;
}

const LocationContext = createContext<LocationContextType | undefined>(
  undefined,
);

export function LocationProvider({ children }: { children: React.ReactNode }) {
  const { markers } = useDatabase();

  const [location, setLocation] = useState<Location.LocationObject | null>(
    null,
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Свежие маркеры для долгоживущего колбэка watchPositionAsync.
  const markersRef = useRef(markers);
  useEffect(() => {
    markersRef.current = markers;
  }, [markers]);

  // Подписка на геолокацию — в рефе, чтобы не триггерить ререндеры.
  const subscriptionRef = useRef<Location.LocationSubscription | null>(null);

  useEffect(() => {
    let cancelled = false;

    const setup = async () => {
      try {
        // 1. Разрешение на геолокацию (критично — без него трекинга нет).
        await requestLocationPermissions();

        // 2. Разрешение на уведомления (не критично — трекинг продолжится).
        const notificationsGranted =
          await requestNotificationPermissions();
        if (!notificationsGranted && __DEV__) {
          console.warn(
            '[LocationProvider] уведомления не разрешены — приближение не будет уведомлять',
          );
        }

        if (cancelled) return;

        // 3. Подписка на обновления позиции.
        const subscription = await startLocationUpdates((loc) => {
          setLocation(loc);
          setIsLoading(false);

          // Проверка приближения ко всем маркерам.
          const { latitude, longitude } = loc.coords;
          for (const marker of markersRef.current) {
            const distance = calculateDistance(
              latitude,
              longitude,
              marker.latitude,
              marker.longitude,
            );

            if (distance <= PROXIMITY_THRESHOLD) {
              // Не ждём: NotificationManager сам ловит ошибки.
              notificationManager.showNotification(marker);
            } else {
              notificationManager.removeNotification(marker.id);
            }
          }
        });

        if (cancelled) {
          subscription.remove();
          return;
        }

        subscriptionRef.current = subscription;
      } catch (e) {
        if (cancelled) return;
        const message =
          e instanceof Error ? e.message : 'Не удалось запустить геолокацию';
        console.error('[LocationProvider] setup failed:', e);
        setErrorMsg(message);
        setIsLoading(false);
      }
    };

    setup();

    return () => {
      cancelled = true;
      subscriptionRef.current?.remove();
      subscriptionRef.current = null;
      // При реальном размонтировании снимаем висящие уведомления.
      notificationManager.clearAll().catch((e) =>
        console.warn('[LocationProvider] clearAll failed:', e),
      );
    };
  }, []);

  const value = useMemo<LocationContextType>(
    () => ({ location, errorMsg, isLoading }),
    [location, errorMsg, isLoading],
  );

  return (
    <LocationContext.Provider value={value}>
      {children}
    </LocationContext.Provider>
  );
}

export function useLocation(): LocationContextType {
  const ctx = useContext(LocationContext);
  if (!ctx) {
    throw new Error('useLocation must be used within LocationProvider');
  }
  return ctx;
}