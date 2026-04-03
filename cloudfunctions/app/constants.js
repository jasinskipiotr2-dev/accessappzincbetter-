// cloudfunctions/app/constants.js
export const ROLE = {
  SUPER: "SUPER_ADMIN",
  SENIOR: "SENIOR_ADMIN",
  ADMIN: "ADMIN",
  USER: "USER"
};

export const ALLOWED_ROLES = ["logistics", "supplier", "visitor"];

// caps / limits
// REAL side may not actively slice arrays like FAKE does,
// but keep the same interface so upper-level logic can share the same constants.
export const DB_CAP = {
  basic_forms: 500,
  safety_agreements: 500,
  exit_forms: 800,
  events: 500,
  event_records: 2000,
  dev_user_openids: 30,
  safety_rules_versions: 200
};

// Admin tabs mapping
export const TAB_STATUS = {
  pending: ["entry_pending", "exit_pending", "submitted"],
  approved: ["entry_approved", "exit_approved"],
  rejected: ["entry_rejected", "exit_rejected"],
  cancelled: ["cancelled"]
};