// miniprogram/i18n/eng.js
module.exports = {
  common: {
    settingsLanguage: "Language",
    settingsLogout: "Log out",
    logoutTitle: "Logout",
    logoutConfirm: "Are you sure you want to log out?",
    logoutOk: "Logout",
    logoutCancel: "Cancel"
  },

  login: {
    button: "Log In",
    loggingIn: "Logging in..."
  },

  role: {
    topBarTitle: "Select Role",
    logistics: "Logistics",
    supplier: "Supplier",
    visitor: "Visitor"
  },

  onboarding: {
    topBarTitle: "Onboarding",

    stepBasicTitle: "Fill Basic Information",
    stepBasicDesc: "Complete the required fields and submit.",
    stepSafetyTitle: "Safety Agreement",
    stepSafetyDesc: "Read, agree, and upload signature.",

    todo: "Not done",
    done: "Done",

    submit: "Submit for Review",
    resubmit: "Resubmit",
    submitHint: "Complete both steps to enable submission.",
    submitted: "Submitted",
    resubmitted: "Submitted",

    errSubmitFail: "Submit failed",

    cancelEntry: "Cancel entry",
    cancelConfirmTitle: "Cancel entry",
    cancelConfirmBody: "After cancellation it cannot be restored. Do you want to cancel this entry request?",
    confirm: "Confirm",
    cancel: "Back",
    cancelledToast: "Cancelled",

    safetyNotReady: "Safety page is not ready yet"
  },

  basicForm: {
    topBarTitle: "Basic Information",

    saved: "Saved",
    submit: "Submit",

    logisticsCompany: "Logistics company name",
    cargoInfo: "Cargo information",
    driverName: "Driver name",
    phone: "Phone number",
    plateProvince: "Plate province code",
    plateNumber: "Plate number",
    plateNumberFull: "Plate number",
    loadType: "Load type",
    load: "Load",
    unload: "Unload",
    vehicleWeight: "Total vehicle weight",
    cargoWeight: "Cargo weight",
    waybill: "Waybill",
    uploadImage: "Add image",
    uploadFile: "Add file",
    waybillRequired: "Waybill is required",

    name: "Name",
    company: "Company name",
    purpose: "Purpose / Description",
    host: "Host / Contact person",

    // reset
    reset: "Reset this page",
    resetTitle: "Reset",
    resetConfirm: "Reset all fields on this page?",
    resetOk: "Reset",
    resetCancel: "Cancel",
    resetDone: "Reset",

    // Errors
    errGeneric: "Missing required fields",
    errName: "Name is required",
    errPhone: "Phone number is required",
    errLogCompany: "Logistics company is required",
    errCargoInfo: "Cargo information is required",
    errDriverName: "Driver name is required",
    errPlateProvince: "Plate province is required",
    errPlateNumber: "Plate number is required",
    errLoadType: "Load type is required",
    errCompanyName: "Company name is required",
    errVisitPurpose: "Purpose is required",
    errInvitee: "Host / Contact person is required"
  },

  basicFormPH: {
    logisticsCompany: "e.g., ABC Logistics",
    cargoInfo: "Describe cargo details...",
    driverName: "Driver full name",
    phone: "e.g., +86 138xxxx",
    plateProvince: "e.g., 粤 / 沪 / 京",
    plateNumber: "e.g., B12345",
    vehicleWeight: "Number only, e.g., 12000 (kg)",
    cargoWeight: "Number only, e.g., 8000 (kg)",
    name: "Full name",
    company: "Company name",
    purpose: "Describe purpose...",
    host: "Who are you visiting?",
    plateNumberFull: "Full plate number"
  },

  safetyAgreement: {
    topBarTitle: "Safety Agreement",
  
    rulesTitle: "Safety Rules",
    rulesFallback:
  `1. Follow all site instructions and staff guidance.
  2. Wear required PPE when entering restricted areas.
  3. Do not operate machinery without authorization.
  4. Report hazards immediately.
  5. Keep pathways clear and stay within designated zones.`,
  
    readTodo: "Scroll to the bottom to continue",
    readDone: "You have read all rules",
  
    agreeText: "I agree to the safety rules above",
    agreeDisabled: "Please scroll to the bottom to enable agreement",
  
    signatureTitle: "Signature",
    signaturePlaceholder: "Tap to sign",
    signBtn: "Sign",
    clearSignBtn: "Clear",
  
    submit: "Submit",
  
    signPadTitle: "Write your signature",
    padClear: "Clear",
    padCancel: "Cancel",
    padSave: "Save",
  
    signSaved: "Saved",
    signSaveFail: "Save failed",
  
    errNeedRead: "Please scroll to the bottom first",
    errNeedAgree: "Please check agreement",
    errNeedSign: "Please sign before submitting",
    errSubmitFail: "Submit failed",
    errUploadFail: "Upload failed",
  
    submitted: "Submitted"
  },

  // ✅ NEW: events
  events: {
    topBarTitle: "Events",
    emptyTitle: "No events yet",
    emptyDesc: "Tap + to start a new event",
    addNew: "New",
  
    entryTime: "Entry time",
    reason: "Reason",
    status: "Status",
    statusSubmitted: "Submitted",
    viewDocs: "Documents",
  
    createdJustNow: "Created",
    loadFail: "Failed to load events",
  
    statusEntryPending: "Entry pending review",
    statusEntryApproved: "Entry approved",
    statusExitPending: "Exit pending review",
    statusExitApproved: "Exit approved",
    statusEntryRejected: "Entry rejected",
    statusExitRejected: "Exit rejected",
    statusCancelled: "Cancelled",
    statusUnknown: "Unknown status"
  },

  // ✅ NEW: adminHome
  adminHome: {
    topBarTitle: "Admin",

    levelLabel: "Permission level",
    roleSuper: "Super Admin",
    roleSenior: "Senior Admin",
    roleAdmin: "Admin",

    reviewTitle: "Entry/Exit Review",
    reviewDesc: "Review and approve entry/exit requests.",

    visitorTitle: "Visitor Insights",
    visitorDesc: "View visitor status, history, and blocklist.",

    docsTitle: "Document Management",
    docsDesc: "Update safety rules and internal forms.",

    auditTitle: "Audit",
    auditDesc: "Review audit logs and approval history.",

    manageTitle: "Access Management",
    manageDesc: "Manage admin accounts and permissions.",

    toastNoPermission: "No permission",
    toastComingSoon: "Coming soon"
  },

  adminEventCenter: {
    topBarTitle: "Event Review",
    tabPending: "Pending",
    tabApproved: "Approved",
    tabRejected: "Rejected",
    tabCancelled: "Cancelled",
  
    roleLogistics: "Logistics",
    roleSupplier: "Supplier",
    roleVisitor: "Visitor",
    roleUnknown: "Unknown",
  
    unknownName: "Unknown",
    unknownPlate: "No plate",
  
    loading: "Loading...",
    emptyTitle: "No records",
    emptyDesc: "No events in this tab.",
    noMore: "No more",
    loadFail: "Failed to load",
  
    top: "Top",
    todoOpenDetail: "Detail page (todo)"
  },

  adminEventDetail: {
    topBarTitle: "Event Detail",
    loading: "Loading...",
    loadFail: "Failed to load",

    notFoundTitle: "Not found",
    notFoundDesc: "This event does not exist or you have no access.",

    // Summary card
    summaryTitle: "Summary",
    role: "Identity",
    name: "Name",
    plate: "Plate number",
    submittedAt: "Submitted at",
    updatedAt: "Updated at",
    eventId: "Event ID",

    // Sections
    basicTitle: "Basic Form",
    safetyTitle: "Safety Agreement",
    adminTitle: "Admin Info",
    historyTitle: "History",

    // Basic form
    noBasic: "No basic form data",
    attachments: "Attachments",
    attachmentHint: "Attachments are shown as file names in this demo.",
    basicFormId: "Basic form ID",

    // Safety
    noSafety: "No safety agreement data",
    agreed: "Agreed",
    yes: "Yes",
    no: "No",
    safetyId: "Safety agreement ID",
    rulesText: "Rules text",
    signature: "Signature",
    signatureHint: "Signature is stored as a local temp path in demo mode.",

    // Admin meta
    openid: "OpenID",
    status: "Status",
    reviewedBy: "Reviewed by",
    reviewNote: "Review note",
    violationCount: "Violation count",
    hasRecord: "Has record",

    // History
    totalByUser: "Total by user",
    totalByPlate: "Total by plate",
    rejectedCount: "Rejected count",
    noAuditTrail: "No audit records",

    // Fallbacks
    auditItemFallback: "Status updated",
    unknownName: "Unknown",
    unknownPlate: "No plate",

    approveEntry: "Approve entry",
    rejectEntry: "Reject entry",
    approveExit: "Approve exit",
    rejectExit: "Reject exit",
  
    confirmApproveEntryTitle: "Approve entry",
    confirmApproveEntryBody: "Confirm approval for entry?",
    confirmRejectEntryTitle: "Reject entry",
    confirmRejectEntryBody: "Confirm rejection for entry?",
    confirmApproveExitTitle: "Approve exit",
    confirmApproveExitBody: "Confirm approval for exit?",
    confirmRejectExitTitle: "Reject exit",
    confirmRejectExitBody: "Confirm rejection for exit?",
  
    processing: "Processing...",
    noReviewAction: "This event is not in a reviewable status.",

    toastSuccess: "Done",
    toastFail: "Operation failed",

    confirm: "Confirm",
    back: "Back",
  }
};
