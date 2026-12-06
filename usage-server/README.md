# נתוני שימוש: שרת ודשבורד

- `src/ingest.ts` מקבל ספירות מהכלי. פתוח, אבל מקבל רק אירועים מהרשימה הסגורה (`src/usageEvents.ts`) ורק מספרים. כתובת IP לא נשמרת.
- `src/dashboard.ts` + `src/dashboard.html` הדשבורד של גילי, מאחורי Cloudflare Access (קוד חד פעמי למייל שלה). בלי אסימון Access תקף כל בקשה נחסמת (403).
- `schema.sql` שתי טבלאות: אירועים, ושמות שגילי נותנת למחשבים.

בדיקה מקומית: `npm run db:local`, ואז `npm run dev:ingest` ו-`npm run dev:dashboard` (הדשבורד המקומי פתוח בלי כניסה).
בבנייה של הכלי: `VITE_USAGE_URL=http://localhost:8787`.
העלאה: `.github/workflows/usage-server.yml`, אחרי שמוסיפים את הסודות של Cloudflare.
