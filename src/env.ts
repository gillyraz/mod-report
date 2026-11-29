import { createStore } from 'idb-keyval'

/*
 * סביבת בדיקה (staging): אותו כלי, בכתובת נפרדת (‎/staging/‎).
 * כל האחסון בדפדפן מופרד מהסביבה האמיתית: מסד נתונים אחר, מפתחות אחרים, ותיקייה אחרת במחשב.
 * בגרסה האמיתית STAGING הוא false ושום דבר כאן לא משנה את ההתנהגות.
 */
export const STAGING = import.meta.env.VITE_APP_ENV === 'staging'

/*
 * גרסת הדגמה (‎/demo/‎): לקישור מתיק העבודות. נבנית יחד עם VITE_PROTO=1, כך שהמידע נשמר רק בזיכרון.
 * נפתחת ישר לתוך הכלי עם מטופלים בדויים, בלי בחירת תיקייה ובלי סיסמה. רענון הדף מתחיל מחדש.
 */
export const DEMO = import.meta.env.VITE_APP_ENV === 'demo'

/** מסד הנתונים בדפדפן. בגרסה האמיתית undefined = מסד ברירת המחדל, כמו קודם */
export const idbStore = STAGING ? createStore('mod-report-staging', 'keyval') : undefined

/** מפתח ב-localStorage */
export const lsKey = (k: string) => (STAGING ? `staging:${k}` : k)

/** מזהה לחלון בחירת התיקייה, כדי שכרום לא יציע בסביבת הבדיקה את התיקייה האמיתית */
export const pickerId = STAGING ? 'mod-report-staging' : 'mod-report'

/** קובץ סימון שנכתב לתיקייה של סביבת הבדיקה */
export const STAGING_MARK = 'סביבת-בדיקה.txt'
