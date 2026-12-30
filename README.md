# My Map App

Мобильное приложение на React Native + Expo: маркеры на карте, привязка изображений из галереи, локальная база данных SQLite, **отслеживание текущего местоположения** и **локальные уведомления при приближении к сохранённым меткам**.

## Стек

- **Expo SDK 58** + **React Native 0.88**
- **TypeScript** (strict)
- **expo-router** — файловая маршрутизация
- **react-native-maps** — карта и маркеры
- **expo-image-picker** — выбор изображений из галереи
- **expo-sqlite** — локальная база данных (async API)
- **expo-location** — геолокация, отслеживание позиции
- **expo-notifications** — локальные уведомления
- **React Context** — доступ к БД, кеш маркеров, состояние геолокации

## Установка и запуск

### Требования

- Node.js LTS (проверено на v24)
- npm
- Приложение **Expo Go** на телефоне (iOS/Android)

### Шаги

```bash
# 1. Клонировать репозиторий
git clone <URL_РЕПОЗИТОРИЯ>
cd my-map-app

# 2. Установить зависимости
npm install

# 3. Запустить dev-сервер
npx expo start
```

Далее — отсканировать QR-код в Expo Go (Android) или камерой (iOS).

> **Важно:** `react-native-maps` не работает в вебе. Тестировать нужно на реальном устройстве или эмуляторе iOS/Android.

## Функциональность

- 🗺️ Карта на весь экран (Google Maps на Android, Apple Maps на iOS)
- 📍 Долгое нажатие на карте → диалог ввода названия → создание маркера
- ✏️ Переименование маркера на экране деталей
- 🖼️ Добавление изображений из галереи к маркеру
- 🗑️ Удаление отдельных изображений и маркера целиком (с подтверждением и каскадным удалением изображений)
- 💾 Все данные сохраняются в SQLite и переживают перезапуск приложения
- 🔵 **Текущее местоположение пользователя** (синяя точка на карте, обновление в реальном времени)
- 🔔 **Локальные уведомления при приближении к метке** (порог 100 м, без дублей)
- ⚠️ Обработка ошибок: отказ в разрешении на геолокацию/уведомления, отмена выбора, «маркер не найден», ошибки БД

## Структура проекта

```
my-map-app/
├── app/                        # Маршруты expo-router
│   ├── _layout.tsx             # Провайдеры + Stack + развилка isLoading/error
│   ├── index.tsx               # Экран карты
│   └── marker/
│       └── [id].tsx            # Экран деталей маркера
├── components/
│   ├── Map.tsx                 # Карта + маркеры + синяя точка + баннер геолокации
│   ├── ImageList.tsx           # Ячейка изображения и пустое состояние
│   └── NamePromptModal.tsx     # Модалка ввода названия (создание/переименование)
├── contexts/
│   ├── DatabaseContext.tsx     # Провайдер БД + кеш маркеров + CRUD
│   └── LocationContext.tsx     # Геолокация + проверка приближения к меткам
├── database/
│   ├── schema.ts               # Инициализация, PRAGMA, миграции (user_version)
│   └── operations.ts           # Чистые CRUD-функции (без React)
├── services/
│   ├── location.ts             # Хаверсин, разрешения, watchPositionAsync
│   └── notifications.ts        # NotificationManager (singleton), показ/снятие уведомлений
├── utils/
│   └── showError.ts            # Единый показ ошибок через Alert
├── types.ts                    # Общие TypeScript-интерфейсы
├── app.json
├── package.json
└── tsconfig.json
```

## Схема базы данных

### Таблицы

**`markers`** — маркеры на карте:

| Колонка | Тип | Ограничения | Описание |
|---|---|---|---|
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT | Идентификатор |
| `latitude` | REAL | NOT NULL | Широта |
| `longitude` | REAL | NOT NULL | Долгота |
| `title` | TEXT | NULL | Название (расширение сверх задания) |
| `created_at` | DATETIME | DEFAULT CURRENT_TIMESTAMP | Время создания |

**`marker_images`** — изображения, привязанные к маркерам:

| Колонка | Тип | Ограничения | Описание |
|---|---|---|---|
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT | Идентификатор |
| `marker_id` | INTEGER | NOT NULL, FK → `markers.id` ON DELETE CASCADE | Владелец изображения |
| `uri` | TEXT | NOT NULL | URI изображения из галереи |
| `created_at` | DATETIME | DEFAULT CURRENT_TIMESTAMP | Время добавления |

### Связи

- `marker_images.marker_id` → `markers.id` (многие-к-одному)
- `ON DELETE CASCADE`: удаление маркера автоматически удаляет все его изображения
- Индекс `idx_marker_images_marker_id` на `marker_images(marker_id)` — для быстрой выборки изображений маркера и каскадного удаления

### Инициализация и версионирование

- База открывается при старте приложения через `SQLite.openDatabaseAsync('markers.db')`.
- `PRAGMA foreign_keys = ON` включается сразу после открытия соединения — в SQLite внешние ключи выключены по умолчанию, без этого `ON DELETE CASCADE` не работает.
- Версия схемы хранится в `PRAGMA user_version`. При запуске сравнивается с `SCHEMA_VERSION` в `database/schema.ts`; при необходимости применяются миграции в транзакции.
- Миграции идемпотентны (`CREATE TABLE IF NOT EXISTS`) — повторный запуск безопасен.

### Почему не ORM

Задание допускает Prisma/Drizzle, но в учебном проекте ORM добавляет зависимости и шаг кодогенерации, сложность для 2 таблиц и 6 операций, меньшую прозрачность — SQL виден сразу. Выбран **чистый `expo-sqlite` с async API**. Слой `database/operations.ts` — тонкая типизированная обёртка, которая при желании легко заменяется на ORM-репозиторий без изменения UI.

## Геолокация и уведомления

### Геолокация

- **`services/location.ts`** — чистый модуль без React:
  - `calculateDistance(lat1, lon1, lat2, lon2)` — формула Хаверсина, возвращает метры. Своя реализация (без библиотеки), радиус Земли 6 371 000 м. `atan2` устойчивее `asin` на больших расстояниях.
  - `requestLocationPermissions()` — запрос foreground-разрешения; бросает `Error` при отказе.
  - `startLocationUpdates(onLocation)` — запуск `Location.watchPositionAsync` с конфигом `accuracy: Balanced`, `timeInterval: 5000`, `distanceInterval: 5`; возвращает `LocationSubscription`.
  - `PROXIMITY_THRESHOLD = 100` — порог «рядом с меткой», метры.
- **`contexts/LocationContext.tsx`** — провайдер:
  - при монтировании запрашивает разрешения (геолокация + уведомления) и запускает `watchPositionAsync`;
  - держит `location`, `errorMsg`, `isLoading`;
  - на каждом обновлении позиции проверяет расстояние до **всех маркеров** и вызывает `notificationManager.showNotification` / `removeNotification`;
  - `markers` хранятся в `useRef`, чтобы подписка `watchPositionAsync` не пересоздавалась при изменении списка маркеров (свежие данные в долгоживущем колбэке);
  - в cleanup снимает подписку и вызывает `notificationManager.clearAll()`.
- **`components/Map.tsx`** — `showsUserLocation` (нативная синяя точка) + `showsMyLocationButton`; при `errorMsg` показывает баннер с кнопкой «Настройки» (`Linking.openSettings()`), не блокируя карту.

### Стратегия управления уведомлениями

**`services/notifications.ts`** — singleton `NotificationManager` с `Map<number, ActiveNotification>`:

```typescript
interface ActiveNotification {
  markerId: number;
  notificationId: string;
  timestamp: number;
}
```

- **Дедупликация.** `showNotification(marker)` проверяет `activeNotifications.has(marker.id)`. Если уведомление для маркера уже активно — выход (no-op). Это предотвращает повторные срабатывания при каждом обновлении позиции (каждые 5 сек).
- **Снятие при выходе из зоны.** `removeNotification(markerId)` вызывает `cancelScheduledNotificationAsync` + `dismissNotificationAsync`, удаляет запись из `Map`. Вызывается для маркеров дальше 100 м на каждом обновлении позиции (no-op, если уведомления нет).
- **Повторный вход.** После `removeNotification` запись удалена из `Map`, поэтому при возвращении в зону `showNotification` снова показывает уведомление.
- **Удаление маркера.** В `DatabaseContext.deleteMarker` после удаления из БД вызывается `notificationManager.removeNotification(id)` — уведомление удалённого маркера не висит в шторке.
- **Размонтирование.** `LocationProvider` в cleanup вызывает `notificationManager.clearAll()` — при реальном unmount (hot reload, закрытие) висящие уведомления снимаются.
- **Singleton.** `export const notificationManager = new NotificationManager()` — `Map` живёт всё время работы приложения и переживает ререндеры. Если создавать `new NotificationManager()` в контексте, `Map` обнулялся бы и дубли возвращались.
- **Обработчик foreground.** `setNotificationHandler` вызывается на уровне модуля — уведомление показывается, даже когда приложение открыто (`shouldShowBanner`, `shouldShowList`, `shouldPlaySound`).
- **Android-канал.** `setNotificationChannelAsync('default', { name: 'default', importance: HIGH })` — без канала на Android 8+ уведомления не показываются. В Expo Go вызов обёрнут в `try/catch` (см. «Известные ограничения»).

### Обход `ExpoTopicSubscriptionModule` в Expo Go

В Expo Go на Android (SDK 58) `expo-notifications` падает при импорте `index.js`:

```
Cannot find native module 'ExpoTopicSubscriptionModule'
```

Причина: `index.js` реэкспортирует `topicSubscription.js`, который на уровне модуля вызывает `requireNativeModule('ExpoTopicSubscriptionModule')`. Этого нативного модуля (подписка на push-топики) в клиенте Expo Go нет — он доступен только в development build. Падает **весь** пакет, хотя нам нужна только локальная часть.

**Решение:** импортируем локальные подмодули напрямую, минуя `index.js`:

```typescript
import { scheduleNotificationAsync } from 'expo-notifications/build/scheduleNotificationAsync';
import { cancelScheduledNotificationAsync } from 'expo-notifications/build/cancelScheduledNotificationAsync';
import { dismissNotificationAsync } from 'expo-notifications/build/dismissNotificationAsync';
import { setNotificationChannelAsync } from 'expo-notifications/build/setNotificationChannelAsync';
import { requestPermissionsAsync } from 'expo-notifications/build/NotificationPermissions';
import { setNotificationHandler } from 'expo-notifications/build/NotificationsHandler';
import { AndroidImportance } from 'expo-notifications/build/NotificationChannelManager.types';
```

`topicSubscription` не загружается → `ExpoTopicSubscriptionModule` не падает → локальные уведомления работают в Expo Go. Это осознанный обход: push-уведомления нам не нужны (задание требует локальные), а падение пакета — особенность Expo Go, а не нашего кода. В development build (EAS Build) можно вернуться к обычному `import * as Notifications from 'expo-notifications'`.

## Обработка ошибок

### Уровни

1. **Инициализация БД** (`database/schema.ts`) — `try/catch` вокруг открытия и миграций, ошибка логируется и пробрасывается наверх.
2. **Операции с БД** (`database/operations.ts`) — каждая функция в `try/catch`, логирует контекст и пробрасывает ошибку.
3. **Контекст БД** (`contexts/DatabaseContext.tsx`) — хранит `error: Error | null` и `isLoading`; ошибка инициализации → экран с кнопкой «Повторить» (`refreshMarkers`).
4. **Геолокация** (`contexts/LocationContext.tsx`) — `errorMsg: string | null`; отказ в разрешении → баннер в `Map.tsx` с кнопкой «Настройки» (`Linking.openSettings()`), карта и маркеры продолжают работать.
5. **Уведомления** (`services/notifications.ts`) — `requestNotificationPermissions` возвращает `boolean`, не бросает; отказ в уведомлениях не ломает геолокацию (трекинг продолжается, приближение детектится, но не уведомляет). Ошибки `showNotification` / `removeNotification` ловятся внутри менеджера и логируются.
6. **UI** — все обработчики мутаций в `try/catch` с `showError(...)` (единый `Alert`).

### Что именно обрабатывается

- **Отказ в доступе к галерее** — `permission.granted === false` → сообщение, галерея не открывается.
- **Отмена выбора изображения** — `result.canceled` — не ошибка, выходим молча.
- **Отказ в геолокации** — `requestLocationPermissions` бросает → `errorMsg` → баннер с кнопкой «Настройки».
- **Отказ в уведомлениях** — `requestNotificationPermissions` возвращает `false` → warning в `__DEV__`, трекинг продолжается.
- **Сервисы геолокации выключены** — `watchPositionAsync` может бросить → `errorMsg`, `isLoading: false`.
- **«Маркер не найден»** — невалидный `id` (`NaN`) или маркера нет в кеше → заглушка с кнопкой «Назад к карте».
- **Ошибки БД** — `showError` с сообщением из исключения; кнопки разблокируются в `finally`.
- **Ошибки навигации** — `router.back()`, `router.push()` в `try/catch`.

### Восстановление

- Ошибка инициализации БД → экран с кнопкой «Повторить».
- Ошибка отдельной операции → приложение продолжает работать, пользователь может повторить действие.
- `closeDatabase()` в cleanup `DatabaseContext` и `subscription.remove()` + `clearAll()` в cleanup `LocationContext` — освобождение ресурсов при размонтировании.

### Логирование

В `__DEV__`:
- операции БД логируют имя, `lastInsertRowId`/`changes`, количество строк, ошибки;
- `LocationProvider` — ошибки setup, warning при отказе в уведомлениях;
- `NotificationManager` — `proximity hit`, `dedup skip`, `shown`, `removed`, `remove called (no active)`.

В production-сборке логи отключены.

## Принятые решения

### Контекст + кеш маркеров

БД — источник правды, но UI нужен синхронный доступ к списку маркеров для рендера карты. `DatabaseContext` держит `markers: MarkerData[]` — кеш, обновляемый (`refreshMarkers`) после каждой мутации. Экраны читают кеш синхронно. Изображения не кешируются глобально — экран деталей загружает их через `getMarkerImages(markerId)` в локальный `useState`.

### Слой БД отделён от UI

`database/operations.ts` не импортирует React и не знает про контекст. Функции принимают `db` параметром — тестируемы и явны. `DatabaseContext` — единственное место, где React-состояние встречается с SQLite.

### `LocationContext` и `markersRef`

`watchPositionAsync` создаётся один раз при монтировании (`useEffect` с `[]`). Чтобы колбэк видел свежие маркеры без пересоздания подписки, `markers` хранятся в `useRef` и обновляются отдельным `useEffect`. Если положить `markers` в зависимости `useEffect` подписки — она пересоздавалась бы на каждом добавлении/удалении маркера (нативная подписка перезапускается, батарея, пропуски).

### Транзакции

- Создание таблиц и миграции — в `withTransactionAsync`.
- Удаление маркера — в `withTransactionAsync` с явным `DELETE FROM marker_images` перед `DELETE FROM markers` (страховка на случай, если `PRAGMA foreign_keys` не применился к соединению).

### Типы: snake_case в БД, camelCase в UI

Строки БД (`MarkerRow`, `MarkerImageRow`) используют `created_at`, `marker_id`. Модели UI (`MarkerData`, `MarkerImage`) — `createdAt`, `markerId`. Маппинг — в `DatabaseContext`. Смена БД не затронет компоненты.

### Идентификаторы

`id` — INTEGER (`AUTOINCREMENT`). В URL (`/marker/[id]`) id передаётся строкой (требование expo-router), на экране конвертируется через `Number(id)` с проверкой `Number.isFinite`.

### `title` — расширение сверх задания

В схеме задания у маркера нет названия, но в задании 1 была функция переименования. В таблицу `markers` добавлена колонка `title TEXT NULL`. Пустое название хранится как `NULL`, в UI — «Маркер без названия».

## Дополнительные реализованные возможности (сверх задания)

- **Переименование маркера** — колонка `title` + `updateMarkerTitle` + UI (кнопка ✏️).
- **Версионирование схемы** через `PRAGMA user_version` с точкой расширения для будущих миграций.
- **Индекс** `idx_marker_images_marker_id` для выборок и каскадного удаления.
- **Логирование операций БД** в `__DEV__`.
- **Блокировка UI на время async-операций**: `isPicking`, `isRenaming`, `isDeleting`, `isSubmitting` + спиннеры — защита от двойных нажатий.
- **Экран ошибки инициализации БД** с кнопкой «Повторить».
- **Пустые состояния** для списка изображений и «маркер не найден».
- **Accessibility-метки** (`accessibilityLabel`) на кнопках-иконках.
- **Своя формула Хаверсина** (без библиотеки) — понимание, как считается расстояние.
- **`LocationContext` с `markersRef`** — подписка `watchPositionAsync` не пересоздаётся при изменении маркеров.
- **Баннер ошибки геолокации** с кнопкой «Настройки» (`Linking.openSettings()`), не блокирующий карту.
- **`showsMyLocationButton`** — кнопка возврата к своей позиции.
- **Обход `ExpoTopicSubscriptionModule`** — прямые импорты подмодулей `expo-notifications` для работы в Expo Go.
- **`try/catch` вокруг `setNotificationChannelAsync`** — обход NPE в Expo Go.

## Инструкция по тестированию

### Геолокация

1. **Первый запуск** — приложение запрашивает разрешение на местоположение. После «Разрешить» на карте появляется синяя точка.
2. **Отказ в разрешении** — баннер «Доступ к местоположению не разрешён…» + кнопка «Настройки». Карта, маркеры, создание маркеров работают. Кнопка открывает настройки приложения, где можно включить доступ.
3. **Кнопка «моё местоположение»** (круглая, правый нижний угол) — центрирует карту на синей точке.
4. **Обновление в реальном времени** — при перемещении (пешком или через mock-location) синяя точка двигается. Конфиг: `accuracy: Balanced`, `timeInterval: 5000`, `distanceInterval: 5`.
5. **Симуляция GPS на реальном Android** (без эмулятора):
   - Включить «Для разработчиков» → «Разрешить имитацию местоположения».
   - Установить приложение вроде «Fake GPS Location» / «Mock Locations» из Play Store.
   - Выбрать точку на карте → «Set location» / «Start».
   - Переключиться в Expo Go — синяя точка переместится (подождать 5–10 сек).
   - Менять координаты, чтобы «ходить» между точками.
6. **Пешком** — порог 100 м позволяет создать маркер в 50–80 м от себя и дойти до него.

### Уведомления

1. **Разрешение** — при первом запуске (Android 13+) запрашивается разрешение на уведомления. При отказе — warning в `__DEV__`, трекинг продолжается без уведомлений.
2. **Приближение к метке** — создай маркер в пределах 100 м от себя (долгое нажатие на карте → название). При входе в зону приходит уведомление «Вы рядом с меткой!» с названием маркера.
3. **Дедупликация** — пока ты в зоне, уведомление приходит **один раз** (не каждые 5 сек). В логе Metro: `proximity hit` → `shown` → далее `proximity hit — dedup skip (already active)`.
4. **Выход из зоны** — отойди дальше 100 м (или сымитируй GPS) → в логе `remove called` → `removed`, уведомление исчезает из шторки.
5. **Повторный вход** — вернись в зону → снова `proximity hit` → `shown`, уведомление приходит заново.
6. **Несколько меток рядом** — создай два маркера в пределах 100 м → приходят два уведомления (для каждого свой `markerId`).
7. **Удаление маркера** — удали маркер, к которому было уведомление → `removeNotification` снимает уведомление (в логе `remove called` / `removed`).
8. **Перезапуск приложения** — маркеры и изображения сохраняются (SQLite). Уведомления от прошлой сессии не висят (`clearAll` в cleanup).

### Чек-лист для сдачи

- [ ] Синяя точка на карте после разрешения.
- [ ] Баннер при отказе в геолокации + кнопка «Настройки».
- [ ] Уведомление при приближении к метке (порог 100 м).
- [ ] Дедупликация: одно уведомление на маркер, пока в зоне.
- [ ] Снятие уведомления при выходе из зоны.
- [ ] Повторное уведомление при возвращении в зону.
- [ ] Два маркера рядом — два уведомления.
- [ ] Удаление маркера снимает его уведомление.
- [ ] Маркеры и изображения переживают перезапуск (регрессия задания 2).

## Известные ограничения

- **Expo Go на Android, SDK 58: `expo-notifications` падает при импорте `index.js`** из-за отсутствующего нативного модуля `ExpoTopicSubscriptionModule` (push-топики). Обойдено прямыми импортами локальных подмодулей (см. «Обход `ExpoTopicSubscriptionModule`»). Push-уведомления в Expo Go на Android недоступны (предупреждение пакета), но задание требует только локальные.
- **Expo Go на Android: `setNotificationChannelAsync` падает с NPE** (`ExpoNotificationChannelManager`). Обойдено `try/catch` вокруг вызова; канал создаётся автоматически при `scheduleNotificationAsync` (или уведомление показывается без явного канала). В development build канал создаётся корректно.
- **Development build на Windows не собирается локально** — CMake/Ninja падает с `mkdir ... C_/app/node_modules/...: No such file or directory` при сборке codegen-целей `react-native-gesture-handler` / `react-native-screens` / `safe-area-context` (вложенные пути + ограничения ninja). Проблема специфична для Windows; на macOS/Linux сборка проходит. Для полноценного dev build рекомендуется EAS Build (`eas build --profile development --platform android`) или сборка на macOS/Linux. В `app.json` оставлен `newArchEnabled: false` — на Expo Go не влияет, для будущего prebuild.
- **Нет выбора изображений с камеры** — только галерея.
- **URI изображений из галереи** могут стать недоступны, если пользователь удалит фото из галереи или очистит кеш. Для надёжного хранения нужно копировать файл в `FileSystem.documentDirectory` — сверх задания.
- **`onMapError` не поддерживается типами `react-native-maps`** — ошибки загрузки карты не перехватываются на уровне JS.
- **Веб-версия не работает** из-за `react-native-maps`.
- **Нет удаления изображения свайпом** — только по кнопке ×.
- **`npm audit`** может показывать предупреждения о vulnerabilities в транзитивных зависимостях Expo — типично для свежих SDK, `npm audit fix --force` запускать не нужно.

## Проверка персистентности

1. Создайте маркер, добавьте к нему изображение.
2. Полностью закройте приложение (свайп из списка задач).
3. Откройте снова — маркер и изображение на месте.
4. Удалите маркер — после перезапуска его нет, а изображения удалены каскадно.