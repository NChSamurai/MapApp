// database/operations.ts
import * as SQLite from 'expo-sqlite';

export interface MarkerRow {
  id: number;
  latitude: number;
  longitude: number;
  title: string | null;
  created_at: string;
}

export interface MarkerImageRow {
  id: number;
  marker_id: number;
  uri: string;
  created_at: string;
}

export async function insertMarker(
  db: SQLite.SQLiteDatabase,
  latitude: number,
  longitude: number,
  title?: string | null,
): Promise<number> {
  try {
    const result = await db.runAsync(
      'INSERT INTO markers (latitude, longitude, title) VALUES (?, ?, ?);',
      latitude,
      longitude,
      title ?? null,
    );
    if (__DEV__) {
      console.log(`[db] insertMarker id=${result.lastInsertRowId}`);
    }
    return result.lastInsertRowId;
  } catch (error) {
    console.error('[db] insertMarker failed:', error);
    throw error;
  }
}

export async function selectMarkers(
  db: SQLite.SQLiteDatabase,
): Promise<MarkerRow[]> {
  try {
    const rows = await db.getAllAsync<MarkerRow>(
      'SELECT id, latitude, longitude, title, created_at FROM markers ORDER BY created_at DESC;',
    );
    if (__DEV__) {
      console.log(`[db] selectMarkers → ${rows.length} rows`);
    }
    return rows;
  } catch (error) {
    console.error('[db] selectMarkers failed:', error);
    throw error;
  }
}

export async function selectMarkerById(
  db: SQLite.SQLiteDatabase,
  id: number,
): Promise<MarkerRow | null> {
  try {
    const row = await db.getFirstAsync<MarkerRow>(
      'SELECT id, latitude, longitude, title, created_at FROM markers WHERE id = ?;',
      id,
    );
    return row ?? null;
  } catch (error) {
    console.error('[db] selectMarkerById failed:', error);
    throw error;
  }
}

export async function updateMarkerTitle(
  db: SQLite.SQLiteDatabase,
  id: number,
  title: string | null,
): Promise<void> {
  try {
    const result = await db.runAsync(
      'UPDATE markers SET title = ? WHERE id = ?;',
      title,
      id,
    );
    if (__DEV__) {
      console.log(`[db] updateMarkerTitle id=${id} changes=${result.changes}`);
    }
  } catch (error) {
    console.error('[db] updateMarkerTitle failed:', error);
    throw error;
  }
}

export async function deleteMarkerById(
  db: SQLite.SQLiteDatabase,
  id: number,
): Promise<void> {
  try {
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM marker_images WHERE marker_id = ?;', id);
      const result = await db.runAsync('DELETE FROM markers WHERE id = ?;', id);
      if (__DEV__) {
        console.log(`[db] deleteMarker id=${id} changes=${result.changes}`);
      }
    });
  } catch (error) {
    console.error('[db] deleteMarker failed:', error);
    throw error;
  }
}

export async function insertImage(
  db: SQLite.SQLiteDatabase,
  markerId: number,
  uri: string,
): Promise<number> {
  try {
    const result = await db.runAsync(
      'INSERT INTO marker_images (marker_id, uri) VALUES (?, ?);',
      markerId,
      uri,
    );
    if (__DEV__) {
      console.log(
        `[db] insertImage id=${result.lastInsertRowId} markerId=${markerId}`,
      );
    }
    return result.lastInsertRowId;
  } catch (error) {
    console.error('[db] insertImage failed:', error);
    throw error;
  }
}

export async function selectImagesByMarkerId(
  db: SQLite.SQLiteDatabase,
  markerId: number,
): Promise<MarkerImageRow[]> {
  try {
    const rows = await db.getAllAsync<MarkerImageRow>(
      'SELECT id, marker_id, uri, created_at FROM marker_images WHERE marker_id = ? ORDER BY created_at DESC;',
      markerId,
    );
    if (__DEV__) {
      console.log(`[db] selectImagesByMarkerId(${markerId}) → ${rows.length}`);
    }
    return rows;
  } catch (error) {
    console.error('[db] selectImagesByMarkerId failed:', error);
    throw error;
  }
}


export async function deleteImageById(
  db: SQLite.SQLiteDatabase,
  id: number,
): Promise<void> {
  try {
    const result = await db.runAsync('DELETE FROM marker_images WHERE id = ?;', id);
    if (__DEV__) {
      console.log(`[db] deleteImage id=${id} changes=${result.changes}`);
    }
  } catch (error) {
    console.error('[db] deleteImage failed:', error);
    throw error;
  }
}