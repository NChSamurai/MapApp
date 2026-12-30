// database/schema.ts
import * as SQLite from 'expo-sqlite';

const SCHEMA_VERSION = 1;

export const DATABASE_NAME = 'markers.db';

let dbInstance: SQLite.SQLiteDatabase | null = null;

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (dbInstance) {
    return dbInstance;
  }

  try {
    const db = await SQLite.openDatabaseAsync(DATABASE_NAME);

    await db.execAsync('PRAGMA foreign_keys = ON;');

    await runMigrations(db);

    dbInstance = db;
    return db;
  } catch (error) {
    console.error('[db] Ошибка инициализации базы данных:', error);
    throw error;
  }
}

async function runMigrations(db: SQLite.SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>(
    'PRAGMA user_version;',
  );
  const currentVersion = row?.user_version ?? 0;

  if (currentVersion >= SCHEMA_VERSION) {
    if (__DEV__) {
      console.log(`[db] Схема актуальна (v${currentVersion})`);
    }
    return;
  }

  if (__DEV__) {
    console.log(`[db] Миграция схемы: v${currentVersion} → v${SCHEMA_VERSION}`);
  }

  await db.withTransactionAsync(async () => {
    if (currentVersion < 1) {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS markers (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          latitude REAL NOT NULL,
          longitude REAL NOT NULL,
          title TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
      `);

      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS marker_images (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          marker_id INTEGER NOT NULL,
          uri TEXT NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (marker_id) REFERENCES markers (id) ON DELETE CASCADE
        );
      `);

      await db.execAsync(`
        CREATE INDEX IF NOT EXISTS idx_marker_images_marker_id
        ON marker_images (marker_id);
      `);

      await db.execAsync(`PRAGMA user_version = 1;`);
    }

  });
}

export async function closeDatabase(): Promise<void> {
  if (dbInstance) {
    await dbInstance.closeAsync();
    dbInstance = null;
  }
}