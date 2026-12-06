/*
 * רשימת האירועים הסגורה של נתוני השימוש. משותפת לכלי ולשרת (usage-server), כדי ששניהם יבדקו אותו דבר.
 * בכל אירוע מותרים רק מספרים (n) או מילה מתוך רשימה קבועה. אין כאן שום שדה טקסט חופשי.
 */
export const n = 'n' as const // מספר
export type Kind = typeof n | readonly string[]
const SCREENS = ['month', 'patients', 'settings'] as const
const GATE = ['welcome', 'folder', 'permission', 'password', 'unlock'] as const

/** כל האירועים שמותר לשלוח, ומה מותר בתוך כל אחד */
export const EVENTS = {
  app_open: { month_patients: n },
  screen: { s: SCREENS },
  first_step: { step: GATE },
  perm_denied: {},
  unlock: {},
  month_switch: {},
  sessions_update: {},
  patient_form_open: {},
  patient_form_filled: {},
  patient_added: {},
  patient_form_cancel: {},
  patient_edit: {},
  import_open: {},
  import_file: { rows: n, good: n, bad: n, dup: n, no_name: n },
  import_saved: { n: n },
  scans_picked: { n: n },
  scans_saved: { auto: n, manual: n, deleted: n },
  scan_attach: {},
  report_start: { month_patients: n },
  report_dept: { depts: n },
  report_patients: { n: n, no_scan: n, no_sessions: n, missing: n, expired: n },
  report_invoice: {},
  report_saved: { patients: n, tables: n, ms: n, ms_dept: n, ms_select: n, ms_invoice: n, ms_save: n, detect_match: n, detect_fixed: n },
  report_abandon: { step: ['dept', 'select', 'invoice', 'save'] },
  paid_marked: {},
  tour_step: { step: n },
  tour_done: {},
  tour_skip: { step: n },
  backup_saved: {},
  restore: {},
  update_shown: {},
  update_applied: {},
  usage_off: {},
  usage_on: {},
} as const satisfies Record<string, Record<string, Kind>>

