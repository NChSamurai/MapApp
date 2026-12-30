// contexts/DatabaseContext.tsx
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type * as SQLite from 'expo-sqlite';
import { getDatabase, closeDatabase } from '../database/schema';
import {
  deleteImageById,
  deleteMarkerById,
  insertImage,
  insertMarker,
  selectImagesByMarkerId,
  selectMarkers,
  updateMarkerTitle,
} from '../database/operations';
import type { MarkerData, MarkerImage } from '../types';
import { notificationManager } from '../services/notifications';

interface DatabaseContextType {
  markers: MarkerData[];

  // CRUD
  addMarker: (latitude: number, longitude: number, title?: string | null) => Promise<number>;
  deleteMarker: (id: number) => Promise<void>;
  renameMarker: (id: number, title: string | null) => Promise<void>;

  addImage: (markerId: number, uri: string) => Promise<void>;
  deleteImage: (id: number) => Promise<void>;
  getMarkerImages: (markerId: number) => Promise<MarkerImage[]>;
  getMarkerById: (id: number) => MarkerData | undefined;

  isLoading: boolean;
  error: Error | null;

  refreshMarkers: () => Promise<void>;
}

const DatabaseContext = createContext<DatabaseContextType | undefined>(undefined);

export function DatabaseProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<SQLite.SQLiteDatabase | null>(null);
  const [markers, setMarkers] = useState<MarkerData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const database = await getDatabase();
        if (cancelled) return;
        setDb(database);

        const rows = await selectMarkers(database);
        if (cancelled) return;
        setMarkers(
          rows.map((r) => ({
            id: r.id,
            latitude: r.latitude,
            longitude: r.longitude,
            title: r.title,
            createdAt: r.created_at,
          })),
        );
      } catch (e) {
        if (!cancelled) {
          const err = e instanceof Error ? e : new Error(String(e));
          console.error('[DatabaseProvider] init failed:', err);
          setError(err);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      // Освобождаем соединение. Безопасно: singleton закроется только
      // если провайдер действительно размонтируется (например, hot reload).
      closeDatabase().catch((e) =>
        console.warn('[DatabaseProvider] closeDatabase failed:', e),
      );
    };
  }, []);

  const refreshMarkers = useCallback(async () => {
    if (!db) return;
    try {
      const rows = await selectMarkers(db);
      setMarkers(
        rows.map((r) => ({
          id: r.id,
          latitude: r.latitude,
          longitude: r.longitude,
          title: r.title,
          createdAt: r.created_at,
        })),
      );
    } catch (e) {
      const err = e instanceof Error ? e : new Error(String(e));
      console.error('[DatabaseProvider] refreshMarkers failed:', err);
      setError(err);
    }
  }, [db]);

  const addMarker = useCallback(
    async (latitude: number, longitude: number, title?: string | null) => {
      if (!db) throw new Error('База данных не инициализирована');
      const id = await insertMarker(db, latitude, longitude, title);
      await refreshMarkers();
      return id;
    },
    [db, refreshMarkers],
  );

  const deleteMarker = useCallback(
    async (id: number) => {
      if (!db) throw new Error('База данных не инициализирована');
      await deleteMarkerById(db, id);
      await notificationManager.removeNotification(id);
      await refreshMarkers();
    },
    [db, refreshMarkers],
  );

  const renameMarker = useCallback(
    async (id: number, title: string | null) => {
      if (!db) throw new Error('База данных не инициализирована');
      await updateMarkerTitle(db, id, title);
      await refreshMarkers();
    },
    [db, refreshMarkers],
  );

  const addImage = useCallback(
    async (markerId: number, uri: string) => {
      if (!db) throw new Error('База данных не инициализирована');
      await insertImage(db, markerId, uri);
    },
    [db],
  );

  const deleteImage = useCallback(
    async (id: number) => {
      if (!db) throw new Error('База данных не инициализирована');
      await deleteImageById(db, id);
    },
    [db],
  );

  const getMarkerImages = useCallback(
    async (markerId: number): Promise<MarkerImage[]> => {
      if (!db) throw new Error('База данных не инициализирована');
      const rows = await selectImagesByMarkerId(db, markerId);
      return rows.map((r) => ({
        id: r.id,
        markerId: r.marker_id,
        uri: r.uri,
        createdAt: r.created_at,
      }));
    },
    [db],
  );

  const getMarkerById = useCallback(
    (id: number) => markers.find((m) => m.id === id),
    [markers],
  );

  const value = useMemo<DatabaseContextType>(
    () => ({
      markers,
      addMarker,
      deleteMarker,
      renameMarker,
      addImage,
      deleteImage,
      getMarkerImages,
      getMarkerById,
      isLoading,
      error,
      refreshMarkers,
    }),
    [
      markers,
      addMarker,
      deleteMarker,
      renameMarker,
      addImage,
      deleteImage,
      getMarkerImages,
      getMarkerById,
      isLoading,
      error,
      refreshMarkers,
    ],
  );

  return (
    <DatabaseContext.Provider value={value}>{children}</DatabaseContext.Provider>
  );
}

export function useDatabase(): DatabaseContextType {
  const ctx = useContext(DatabaseContext);
  if (!ctx) {
    throw new Error('useDatabase must be used within DatabaseProvider');
  }
  return ctx;
}