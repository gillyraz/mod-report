-- נתוני שימוש של ״דיווח חודשי״: ספירות בלבד. אין כאן שום עמודה לשם, מייל, כתובת IP או פרט על מטופל.
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  install TEXT NOT NULL,      -- מזהה אקראי של המחשב, כמו 7F3A-21C9
  env TEXT NOT NULL,          -- prod / staging
  v TEXT NOT NULL,            -- גרסת הבנייה
  e TEXT NOT NULL,            -- שם האירוע, רק מהרשימה הסגורה
  t INTEGER NOT NULL,         -- מתי קרה (במחשב)
  sid TEXT NOT NULL,          -- מזהה פתיחה אקראי, לחיבור שלבים באותה פתיחה
  p TEXT                      -- מספרים בלבד, JSON
);
CREATE INDEX IF NOT EXISTS events_t ON events (env, t);
-- שם שגילי נותנת לכל מחשב, ואם לכלול אותו בנתונים. נשמר רק כאן.
CREATE TABLE IF NOT EXISTS installs (
  install TEXT PRIMARY KEY,
  label TEXT NOT NULL DEFAULT '',
  excluded INTEGER NOT NULL DEFAULT 0
);
