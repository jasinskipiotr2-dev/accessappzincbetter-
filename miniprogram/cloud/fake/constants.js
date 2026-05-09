// miniprogram/cloud/fake/constants.js

const DEV_OPENID_KEY = "DEV_CURRENT_OPENID";

const ROLE = {
  SUPER: "SUPER_ADMIN",
  SENIOR: "SENIOR_ADMIN",
  ADMIN: "ADMIN",
  USER: "USER"
};

const DEMO_USERS = {
  logistics: "fake-user-demo-logistics",
  supplier: "fake-user-demo-supplier",
  visitor: "fake-user-demo-visitor"
};

const ALLOWED_ROLES = [
  "logistics",
  "supplier",
  "visitor"
];

// Shared caps / limits used by both REAL and FAKE handlers.
const DB_CAP = {
  basic_forms: 500,
  safety_agreements: 500,
  exit_forms: 800,
  events: 500,
  event_records: 2000,
  dev_user_openids: 30,
  safety_rules_versions: 200
};

// Admin tab -> event status mapping.
const TAB_STATUS = {
  pending: [
    "entry_pending",
    "exit_pending",
    "submitted"
  ],
  approved: [
    "entry_approved",
    "exit_approved"
  ],
  rejected: [
    "entry_rejected",
    "exit_rejected"
  ],
  cancelled: [
    "cancelled"
  ]
};

module.exports = {
  DEV_OPENID_KEY,
  ROLE,
  DEMO_USERS,
  ALLOWED_ROLES,
  DB_CAP,
  TAB_STATUS
};