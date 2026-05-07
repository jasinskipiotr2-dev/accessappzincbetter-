// miniprogram/i18n/eng.js
module.exports = {
  common: {
    settingsLanguage: "Language",
    settingsAbout: "About",
    settingsSwitchUser: "User Home",
    settingsSwitchAdmin: "Admin Home",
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

  privacyConsent: {
    topBarTitle: "Agreement & Privacy",
    loading: "Loading...",
    loadFail: "Failed to load documents",
    noDocs: "No published documents yet",
    noAttachment: "No PDF available",
    openPdf: "Open PDF",
    openFail: "Failed to open PDF",
    readDone: "All documents read",
    readTodo: "Please read all documents",
    readDoneShort: "Read",
    readTodoShort: "Unread",
    mustReadBoth: "Please read all PDFs first",
    mustAgree: "Please check the agreement box",
    submit: "Agree and Continue",
    submitting: "Submitting...",
    submitted: "Agreed",
    submitFail: "Failed to submit",
    termsLabel: "Terms of Service",
    privacyLabel: "Privacy Policy",
    versionLabel: "Version",
    cardHint: "Tap to open PDF",
    currentStatus: "Status",
    rulesTitle: "Documents",
    agreeText: "I have read and agree to the Terms of Service and Privacy Policy",
    agreeDisabled: "Read all documents to enable agreement"
  },

  userHome: {
    topBarTitle: "Select Role",
  
    logistics: "Logistics",
    supplier: "Supplier",
    visitor: "Visitor",
  
    emergencyTitle: "Emergency Contact",
    emergencyDesc: "Tap to call",
    emergencyPhone: "18695630504",
  
    consentTitle: "Agreement & Privacy",
    consentVersionLabel: "Version",
    consentNotAgreed: "Not agreed yet",
    consentUnavailable: "Unavailable",
  
    aboutTitle: "About",
    aboutVersionLabel: "Version",
    aboutDesc: "Factory access and approval management system",
  
    inviteAcceptTitle: "Admin Invitation",
    inviteCodeLabel: "Invite Code",
    inviteCodePlaceholder: "Enter admin invite code",
  
    modalClose: "Close",
    modalCancel: "Cancel",
    btnVerifyInvite: "Verify Code",
  
    toastMissingInviteCode: "Please enter invite code",
    toastInviteInvalid: "Invalid or expired invite code",
    toastInviteVerifyFailed: "Failed to verify invite"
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
    phone: "Phone number",
    plateNumberFull: "Plate number",
    phoneInvalid: "Phone number must be 11 digits",
    plateSuffixPh: "Plate number (exclude prefix), e.g. 12345",
    plateHint: "Selected: {{prefix}}",
  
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
    errPlateNumber: "Plate number is required",
    errLoadType: "Load type is required",
    errCompanyName: "Company name is required",
    errVisitPurpose: "Purpose is required",
    errInvitee: "Host / Contact person is required",
  
    readonlyHint: "Editing is locked during review. You can edit again only after rejection."
  },
  
  basicFormPH: {
    logisticsCompany: "e.g., ABC Logistics",
    cargoInfo: "Describe cargo details...",
    phone: "e.g., 138xxxxxxxx",
    plateNumberFull: "Full plate number",
    vehicleWeight: "Number only, e.g., 12000 (kg)",
    cargoWeight: "Number only, e.g., 8000 (kg)",
    name: "Full name",
    company: "Company name",
    purpose: "Describe purpose...",
    host: "Who are you visiting?"
  },

  safetyAgreement: {
    topBarTitle: "Safety Agreement",
  
    rulesTitle: "Safety Rules",
  
    openPdf: "Open PDF",
    readTodo: "Scroll to the bottom to continue",
    readDone: "You have read all rules",
    readTodoShort: "Unread",
    readDoneShort: "Read",
  
    agreeText: "I agree to the safety rules above",
    agreeDisabled: "Please scroll to the bottom to enable agreement",
    noDocsTip: "No safety documents have been published yet. Please proceed with signature.",
  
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
  
    submitted: "Submitted",

    readonlyHint: "Submitted for review. Editing is locked until rejected.",
    signatureLoading: "Loading signature..."
  },

  events: {
    topBarTitle: "Events",
  
    loading: "Loading...",
    noMore: "No more records",
    emptyTitle: "No events yet",
    emptyDesc: "Tap + to start a new event",
  
    itemSummaryFallback: "Tap to view details",
    todoOpenDetail: "This status is not available yet",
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
    todoOpenDetail: "Detail page (todo)",
  
    searchPlaceholder: "Search: name / phone / plate / event id",
    startDate: "Start date",
    endDate: "End date",
    dateTo: "to",
    apply: "Apply",
    clear: "Clear",
    invalidDate: "Invalid date range",
    filterOn: "Filter enabled",

    badgeBlack: "Blacklisted",
    badgeWhite: "Whitelisted"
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

    // ✅ Exit review (only in exit flow)
    exitReviewTitle: "Exit Review",
    exitNoForm: "No exit form data",
    exitAttachments: "Attachments",
    exitFormId: "Exit form ID",
    exitAdminFillHint: "For Supplier/Visitor, admin should record today’s purpose / activities.",

    // ✅ Exit note editor
    exitNoteTitle: "Admin record",
    exitNoteHint: "Supplier/Visitor: required. Logistics: optional.",
    exitNotePlaceholder: "E.g., maintenance items, meeting topics, visit summary…",
    exitNoteRequired: "Please fill the note",
    exitNoteSave: "Save",
    exitNoteSaving: "Saving...",

    // ✅ Waybill (admin)
    waybillTitle: "Waybill",
    openWaybill: "Open waybill",
    openFile: "Open",
    opening: "Opening...",
    waybillHint: "Open the generated waybill PDF.",
    waybillCloudPath: "Cloud path",
    waybillNotReady: "PDF is not ready yet.",
    generating: "Generating...",
    retrying: "Retrying...",
    openFail: "Open failed",
    waybillUnavailable: "Waybill is only available for logistics.",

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

    badgeBlack: "Blacklisted",
    badgeWhite: "Whitelisted"
  },

  entryInfo: {
    topBarTitle: "Entry information",
    loading: "Loading...",
    loadFail: "Load failed",
    notFoundTitle: "Not found",
    notFoundDesc: "This event does not exist or you have no access.",
  
    gateTitle: "Assigned gate",
    gateFallback: "To be announced by admin.",
    mapTitle: "Map",
    noteTitle: "Notes",
    noteFallback: "No additional notes.",
  
    applyExit: "Request exit",
    exitPendingHint: "Exit request submitted. Waiting for review.",
  
    approvedHeroText: "APPROVED",
    approvedTitle: "Entry Approved",
    approvedDesc: "Please show this page at the gate. The live time below updates every second.",
    approvedPendingDesc: "Please follow the latest status shown on this page.",
  
    statusLabel: "Status",
    approvalTimeLabel: "Submitted",
    scrollForEntryInfo: "Scroll down for entry instructions",
    entryGuideTitle: "Entry Guide",
  
    liveClockHint: "Live time refreshes every second",
    openFail: "Open failed",
    emailCopied: "Email copied",
    fileLinkCopied: "Link copied"
  },
  
  offboarding: {
    topBarTitle: "Exit request",
    loading: "Loading...",
    notFoundTitle: "Not found",
    notFoundDesc: "This event does not exist or you have no access.",
    todo: "To do",
    done: "Done",
    stepExitFormTitle: "Waybill / Exit form",
    stepExitFormDesc: "Fill out shipping / waybill information for exit.",
    stepNoNeedTitle: "No additional form",
    stepNoNeedDesc: "No exit form is required for your role.",
    noNeedToast: "No form required",
    submit: "Submit for review",
    resubmit: "Modify and resubmit",
    submitted: "Submitted",
    pendingHint: "Submitted. Waiting for admin review.",
    pendingNoEditToast: "Pending review. Editing is disabled.",
    submitHintNeedExitForm: "Please complete the waybill form first.",
    submitHintGeneric: "Incomplete.",
    cancelExit: "Cancel exit request",
    cancelConfirmTitle: "Confirm",
    cancelConfirmBody: "Cancel exit request and go back to entry approved?",
    cancelledToast: "Cancelled"
  },

  exitForm: {
    topBarTitle: "Waybill form",
    notAllowedTitle: "Not available",
    notAllowedDesc: "Your role does not require this form.",
  
    // fields
    trackingNumber: "Tracking number",
    trackingNumberPh: "Enter tracking number",
    errTrackingNumber: "Tracking number is required",
  
    senderName: "Sender name",
    senderNamePh: "Enter sender name",
    errSenderName: "Sender name is required",
  
    senderPhone: "Sender phone",
    senderPhonePh: "Enter sender phone",
    errSenderPhone: "Sender phone is required",
  
    senderAddress: "Sender address",
    senderAddressPh: "Enter sender address",
    errSenderAddress: "Sender address is required",
  
    receiverName: "Receiver name",
    receiverNamePh: "Enter receiver name",
    errReceiverName: "Receiver name is required",
  
    receiverPhone: "Receiver phone",
    receiverPhonePh: "Enter receiver phone",
    errReceiverPhone: "Receiver phone is required",
  
    receiverAddress: "Receiver address",
    receiverAddressPh: "Enter receiver address",
    errReceiverAddress: "Receiver address is required",
  
    cargoDesc: "Cargo description",
    cargoDescPh: "Describe items, quantity, weight, value, etc.",
    errCargoDesc: "Cargo description is required",
  
    cargoQty: "Quantity",
    cargoQtyPh: "Enter quantity (optional)",
  
    cargoWeight: "Weight",
    cargoWeightPh: "Enter weight (optional)",
  
    cargoValue: "Declared value",
    cargoValuePh: "Enter value (optional)",
  
    shippingMethod: "Shipping method",
    shippingMethodPh: "Ground / Air",
    errShippingMethod: "Shipping method is required",
  
    eta: "Estimated delivery time",
    etaPh: "Enter ETA (optional)",
  
    shippingFee: "Shipping fee",
    shippingFeePh: "Enter fee (optional)",
  
    hsCode: "HS Code",
    hsCodePh: "Enter HS Code (optional)",
  
    specialMarks: "Special marks",
    specialMarksPh: "Fragile / Temperature controlled, etc. (optional)",
  
    // attachments
    attachments: "Attachments",
    uploadPhoto: "Upload photo",
    uploadFile: "Upload file",
    errAttachments: "Please upload at least one attachment",
    phoneInvalid: "Phone number must be 11 digits",
    errAttachmentsMax: "You can upload up to 5 attachments",
    attachHint: "Upload 1–5 files. Tap a file to preview.",
    previewNotSupported: "Preview not supported",
  
    // buttons
    submit: "Save",
    reset: "Reset",
    savedOk: "Saved",
  
    // reset modal
    resetTitle: "Reset",
    resetConfirm: "Reset all fields on this page?",
    resetOk: "Reset",
    resetCancel: "Cancel",
    resetDone: "Reset",

    readonlyHint: "Submitted for review. Editing is temporarily locked."
  },  

  exitInfo: {
    topBarTitle: "Exit information",
    loading: "Loading...",
    loadFail: "Load failed.",

    summaryTitle: "Summary",
    eventId: "Event ID",
    entryApprovedAt: "Entry approved at",
    exitApprovedAt: "Exit approved at",
    visitReasonLabel: "Visit details",
    adminRecord: "Admin record",

    exitFormTitle: "Exit form",
    exitFormLoading: "Loading exit form...",
    waybillNo: "Waybill No",
    cargoOutInfo: "Cargo out info",

    waybillTitle: "Waybill",
    downloadPdf: "Download PDF",

    exportTitle: "Export",
    exportPdf: "Download PDF",
    pdfNotReadyHint: "PDF is not ready yet.",

    openFail: "Open failed",
    demoPdfTodo: "PDF download (todo)",
    generating: "Generating...",
    retrying: "Retrying...",
    callFail: "Call failed",

    exitPermitBadge: "EXIT PERMIT",
    exitPendingBadge: "EXIT STATUS",
    exitPermitTitle: "Exit Approved",
    exitPendingTitle: "Exit Under Review",
    exitPermitDesc: "You may leave the site according to on-site instructions.",
    exitPendingDesc: "Please wait for approval before leaving the site.",

    trackingNumber: "Tracking No.",
    receiverName: "Receiver Name",
    receiverPhone: "Receiver Phone",
    receiverAddress: "Receiver Address",

    cargoDesc: "Cargo Info",
    cargoQty: "Cargo Quantity",
    cargoWeight: "Cargo Weight",
    specialMarks: "Special Marks"
  },

  adminInviteAccept: {
    topBarTitle: "Admin Invitation",

    invalidText: "This invitation is invalid, expired, or unavailable.",
    btnGoHome: "Go Home",

    loadingText: "Loading invitation...",

    fromLabel: "From",
    roleLabel: "Role",
    managedLabel: "Managed Roles",

    btnAccept: "Accept",
    btnReject: "Reject",

    roleLogistics: "Logistics",
    roleSupplier: "Supplier",
    roleVisitor: "Visitor",

    adminNameLabel: "Admin Name",
    adminNamePlaceholder: "Enter admin display name",
    adminNameHint: "This name will be shown in admin management and audit records.",

    toastAccepted: "Accepted",
    toastRejected: "Rejected",
    toastLoadFailed: "Load failed",
    toastFailed: "Action failed"
  },

  adminManage: {
    topBarTitle: "Permission Management",
  
    invitePanelTitle: "Invite Admin",
    invitePanelSubtitle: "Create a new admin invitation and view active or accepted invitation records.",
    inviteHistoryTitle: "Invitation History",
    inviteEmptyText: "No invitation records to show",
  
    inviteModalTitle: "Invite Admin",
    inviteRole: "Invite Role",
    inviteManaged: "Managed Roles",
    invitePickerPlaceholder: "Select",
    inviteExpireDaysLabel: "Valid Days",
    inviteExpireDaysPlaceholder: "Enter days",
    inviteExpireDaysHint: "1 to 30 days. Default is 1 day.",
    inviteGenerate: "Generate Invite",
    inviteGeneratedHint: "Use Share to send the invitation. You can also copy the invite code.",
  
    inviteTargetRoleLabel: "Invite Role",
    inviteManagedLabel: "Managed Roles",
    inviteStatusLabel: "Status",
    inviteCreatedLabel: "Created At",
    inviteExpiresLabel: "Expires At",
    inviteCodeLabel: "Invite Code",
    inviteLinkLabel: "Invite Link",
    inviteLinkUnavailable: "No external link is available. Please use Share.",
    inviteAcceptedByLabel: "Accepted By",
    inviteAcceptedAtLabel: "Accepted At",
  
    permissionSectionTitle: "Permission Management",
    myAdminProfileTitle: "My Admin Profile",
    hintEditable: "Admins you can manage are shown first. Other admins are view-only.",
    emptyText: "No admins",
  
    labelAdminName: "Admin Name",
    labelAdminNameSelf: "Admin Name (You)",
    adminNamePlaceholder: "Enter admin display name",
    labelRole: "Role",
    labelManaged: "Managed Roles",
    labelCreatedBy: "Created By",
  
    modalTitle: "Edit Admin",
    modalRole: "Role",
    modalManaged: "Managed Roles",
    modalCancel: "Cancel",
    modalSave: "Save",
  
    btnInvite: "Invite Admin",
    btnEdit: "Edit",
    btnEditSelfName: "Edit Name",
    btnDelete: "Delete",
    btnRemovePermission: "Remove Permission",
    btnCopyCode: "Copy Code",
    btnCopyLink: "Copy Link",
    btnShare: "Share",
    btnRevokeInvite: "Revoke Invitation",
  
    roleSuperAdmin: "Super Admin",
    roleSeniorAdmin: "Senior Admin",
    roleAdmin: "Admin",
    roleLogistics: "Logistics",
    roleSupplier: "Supplier",
    roleVisitor: "Visitor",
  
    confirmTitle: "Confirm",
    confirmDeleteBodyPrefix: "Delete admin: ",
    confirmRemoveSelfPermission: "Remove your own admin permission? You will return to the user side after removal.",
    confirmRemovePermissionBodyPrefix: "Remove admin permission: ",
    confirmRevokeInvite: "Are you sure you want to revoke this invitation?",
  
    toastLoadFailed: "Load failed",
    toastSaved: "Saved",
    toastSaveFailed: "Save failed",
    toastDeleted: "Deleted",
    toastDeleteFailed: "Delete failed",
    toastPermissionRemoved: "Permission removed",
    toastRemovePermissionFailed: "Failed to remove permission",
    toastMissingOpenid: "Missing openid",
    toastSelectAtLeastOne: "Select at least one managed role",
    toastPermissionDenied: "Permission denied",
  
    toastSelectAtLeastOneRole: "Select at least one role",
    toastInviteGenerated: "Invitation generated",
    toastGenerateFailed: "Generate failed",
    toastCopied: "Copied",
    toastLoadInviteFailed: "Failed to load invitation history",
    toastNoInviteCode: "No invite code",
    toastNoExternalLink: "No external link is available",
    toastInviteRevoked: "Invitation revoked",
    toastInviteActionFailed: "Invitation action failed",
    toastInvalidExpireDays: "Valid days must be 1-30",
  
    shareInviteTitle: "Admin Invitation",
  
    loading: "Loading...",
    statusPending: "Pending",
    statusActivated: "Awaiting Response",
    statusAccepted: "Accepted",
    statusExpired: "Expired"
  },

  adminDocs: {
    topBarTitle: "Documents",
    safetyRulesTitle: "Safety Rules",
    safetyRulesDesc: "Manage published safety rule documents",
    entryGuideTitle: "Entry Guide",
    entryGuideDesc: "Manage entry guide by role and language",
    privacyDocsTitle: "Agreement & Privacy",
    privacyDocsDesc: "Manage Terms of Service and Privacy Policy"
  },

  adminEntryGuide: {
    topBarTitle: "Entry Guide",
    loading: "Loading...",
    loadFail: "Load failed.",

    roleLabel: "Role",
    roleLogistics: "Logistics",
    roleSupplier: "Supplier",
    roleVisitor: "Visitor",

    langChecklistTitle: "Language checklist",
    defaultShort: "Default",
    statusEdited: "Modified",
    statusNotEdited: "Not modified",
    langMoreTitle: "Language settings",
    setAsDefault: "Set as default",

    blockLabel: "Block",
    blockTitleOptional: "Block title (optional)",
    blockTitleOptionalPh: "Optional internal title for this block",

    markdownHint: "Markdown supported. Example: # Title, **bold**, - list, [link](https://...). Alignment: :::center / :::right / :::justify / :::left",
    previewLabel: "Preview",

    itemText: "Text",
    itemImage: "Image",
    itemFile: "File",

    moveUp: "Up",
    moveDown: "Down",
    remove: "Remove",

    addItem: "Add item",
    uploadImage: "Upload image",
    uploadFile: "Upload file",
    reuploadImage: "Re-upload image",
    reuploadFile: "Re-upload file",
    fileName: "File name",
    fileNamePh: "Enter file name",
    textItemPh: "Enter text content",

    addBlock: "Add block",
    cancel: "Cancel",
    save: "Save",
    reset: "Reset",
    publish: "Publish",
    published: "Published",
    saved: "Saved",

    pickImageFail: "Image upload failed",
    pickFileFail: "File upload failed",
    openImageFail: "Open image failed",
    openFileFail: "Open file failed",
    emailCopied: "Email copied",
    linkCopied: "Link copied"
  },

  adminSafetyRules: {
    topBarTitle: "Safety Rules",

    roleLabel: "Role",
    roleLogistics: "Logistics",
    roleSupplier: "Supplier",
    roleVisitor: "Visitor",

    publishLabel: "Published documents",
    docsLabel: "Documents library",
    versionsLabel: "Versions",

    loading: "Loading...",
    empty: "Empty",
    emptyPublish: "Empty",
    emptyDocs: "No documents",

    showArchived: "Show archived",
    archived: "Archived",

    preview: "Preview",
    reset: "Reset",
    publish: "Publish",
    dirtyHint: "You have unpublished changes.",

    apply: "Apply",
    applied: "Applied",

    addDoc: "Add document",

    title: "Title",
    titlePh: "Title",
    createBtn: "New Library",
    save: "Save",
    cancel: "Cancel",
    done: "Done",
    close: "Close",

    adjustOrder: "Adjust order",

    manage: "Manage",
    withdraw: "Withdraw",
    versions: "Versions",

    addVersion: "Add version",
    newVersion: "Create new version (PDF)",
    versionNamePh: "Version name (optional)",
    versionNamePh2: "Version name",

    uploadByLang: "Upload PDFs by language",
    pickPdf: "Choose PDF",
    pickedFiles: "Selected files",
    defaultLang: "Default language",
    firstAsDefaultHint: "The first uploaded file becomes default language.",
    addVerHint: "Choose at least one PDF and fill the title for uploaded languages.",

    editVersionFiles: "Edit version files",
    docTitle: "Doc title",
    filesByLang: "Files by language",
    default: "Default",
    onlyOneFileHint: "Only one language file left. Delete is disabled. You can archive the version instead.",

    renameVersion: "Rename version",
    chooseVersion: "Choose version",
    selected: "Selected",
    useThis: "Use",

    chooseLang: "Choose language",
    choose: "Choose",

    editTitle: "Edit title",
    archive: "Archive",
    unarchive: "Unarchive",
    delete: "Delete",
    replace: "Replace",
    upload: "Upload",
    setDefault: "Set default",

    cantArchiveAppliedDoc: "Cannot archive while applied in Published documents.",
    cantArchiveSelectedVersion: "Cannot archive the selected published version.",

    confirmTitle: "Confirm",
    confirmDeletePdfPrefix: "Delete",

    toastLoadFail: "Load failed",
    toastPublished: "Published",
    toastPublishFail: "Publish failed",
    toastNoPdf: "No available PDF",
    toastOpenFail: "Open failed",
    toastNoVersion: "No available version",
    toastMissingTitle: "Missing title",
    toastMissingPdfOrTitle: "Missing PDF or title",
    toastFileTooLarge: "File too large (>10MB)",
    toastChooseFail: "Choose failed",
    toastCreated: "Created",
    toastCreateFail: "Create failed",
    toastSaved: "Saved",
    toastSaveFail: "Save failed",
    toastUpdated: "Updated",
    toastDeleted: "Deleted",
    toastArchived: "Archived",
    toastUnarchived: "Unarchived",
    toastOpFail: "Operation failed"
  },

  adminVisitorAnalytics: {
    topBarTitle: "Visitor analytics",
    filtersTitle: "Filters",
    filtersHint: "Search by name / plate / person key.",
    reset: "Reset",

    range: "Range",
    rangeToday: "Today",
    range7d: "Last 7 days",
    range30d: "Last 30 days",
    rangeAll: "All",

    role: "Role",
    roleVisitor: "Visitor",
    roleSupplier: "Supplier",
    roleLogistics: "Logistics",
    roleAll: "All",

    status: "Status",
    statusAll: "All",
    statusApproved: "Approved",
    statusRejected: "Rejected",
    statusPending: "Pending",

    keywordPh: "Name / plate / key",
    search: "Search",

    kpiTotal: "Events",
    kpiApproved: "Approved",
    kpiRejected: "Rejected",
    kpiAlerts: "Alerts",

    listTitle: "People",
    listSub: "Count",
    loading: "Loading...",
    empty: "No data",

    personKey: "Person key",
    phone: "Phone",
    plate: "Plate",
    count: "Total",
    approvedCount: "Approved",
    rejectedCount: "Rejected",

    listStatus: "List",
    badgeBlack: "BLACK",
    badgeWhite: "WHITE",

    unknownName: "Unknown",
    unknownPhone: "-",
    unknownPlate: "No plate",
    never: "-",
    loadFail: "Load failed",
    loadMore: "Load more",
    loadingMore: "Loading...",
    noMore: "No more"
  },

  adminVisitorAnalyticsDetail: {
    topBarTitle: "Visitor detail",
    loading: "Loading...",
    notFound: "Not found",

    personKey: "Person key",
    phone: "Phone",
    eventName: "Registered name",
    plate: "Plate",
    lastSeen: "Last seen",
    listStatus: "List",

    setWhite: "Whitelist",
    setBlack: "Blacklist",
    clearList: "Clear",
    reasonTitle: "Reason",
    reasonPh: "Optional",
    processing: "Processing...",
    toastSuccess: "Done",
    toastFail: "Failed",

    badgeBlack: "BLACK",
    badgeWhite: "WHITE",
    alreadyBlack: "Already in blacklist",
    alreadyWhite: "Already in whitelist",
    alreadyClear: "Already cleared",

    role: "Role",

    actionCount: "Actions",
    lastAction: "Latest action",
    showMore: "Show more",
    showLess: "Show less",
  
    loadingMore: "Loading...",
    loadMore: "Load more",
    noMore: "No more",

    historyTitle: "History",
    totalByUser: "Total by person",
    totalByPlate: "Total by plate",
    rejectedCount: "Rejected count",
    noAuditTrail: "No audit trail",

    eventsTitle: "Recent events",
    noEvents: "No events",
    eventId: "Event ID",

    unknownName: "Unknown",
    unknownPhone: "-",
    unknownPlate: "No plate",
    never: "-"
  },

  adminAuditAnalytics: {
    topBarTitle: "Review audit",
    filtersTitle: "Filters",
    reset: "Reset",
    range: "Time range",
    rangeAll: "All",
    rangeToday: "Today",
    range7d: "Last 7 days",
    range30d: "Last 30 days",
    adminRole: "Admin role",
    scene: "Scene",
    sceneEntry: "Entry",
    sceneExit: "Exit",
    decision: "Decision",
    decisionApprove: "Approve",
    decisionReject: "Reject",
    filterAll: "All",
    search: "Search",
    keywordPh: "Search admin name / wechatId / openid",
    loading: "Loading...",
    loadFailed: "Load failed",
    loadingMore: "Loading more...",
    loadMoreHint: "Scroll down to load more",
    noMore: "No more",
    noData: "No data",
    listTitle: "Admin audit summary",
    kpiTotalReviews: "Total reviews",
    kpiActiveAdmins: "Active reviewers",
    kpiEntryApproved: "Entry approved",
    kpiEntryRejected: "Entry rejected",
    kpiExitApproved: "Exit approved",
    kpiExitRejected: "Exit rejected",
    roleSuper: "Super Admin",
    roleSenior: "Senior Admin",
    roleAdmin: "Admin",
    roleLogistics: "Logistics",
    roleSupplier: "Supplier",
    roleVisitor: "Visitor",
    wechatId: "Wechat ID",
    openid: "OpenID",
    managedRoles: "Managed roles",
    allManagedRoles: "All",
    totalReviews: "Total",
    approvedCount: "Approved",
    rejectedCount: "Rejected",
    entryApprovedShort: "Entry OK",
    entryRejectedShort: "Entry NG",
    exitApprovedShort: "Exit OK",
    exitRejectedShort: "Exit NG",
    rejectRate: "Reject rate",
    detail: "Detail"
  },

  adminAuditAnalyticsDetail: {
    topBarTitle: "Audit detail",
    loading: "Loading...",
    loadFailed: "Load failed",
    notFound: "Admin not found",
    filtersTitle: "Filters",
    reset: "Reset",
    range: "Time range",
    rangeAll: "All",
    rangeToday: "Today",
    range7d: "Last 7 days",
    range30d: "Last 30 days",
    scene: "Scene",
    sceneEntry: "Entry",
    sceneExit: "Exit",
    decision: "Decision",
    decisionApprove: "Approve",
    decisionReject: "Reject",
    filterAll: "All",
    search: "Search",
    keywordPh: "Search event ID / person / plate",
    noData: "No data",
    noMore: "No more",
    loadingMore: "Loading more...",
    loadMoreHint: "Scroll down to load more",
    recordsTitle: "Audit records",
    kpiTotalReviews: "Total reviews",
    kpiApproved: "Approved",
    kpiRejected: "Rejected",
    kpiEntryApproved: "Entry approved",
    kpiEntryRejected: "Entry rejected",
    kpiExitApproved: "Exit approved",
    kpiExitRejected: "Exit rejected",
    roleSuper: "Super Admin",
    roleSenior: "Senior Admin",
    roleAdmin: "Admin",
    roleLogistics: "Logistics",
    roleSupplier: "Supplier",
    roleVisitor: "Visitor",
    allManagedRoles: "All",
    wechatId: "Wechat ID",
    openid: "OpenID",
    managedRoles: "Managed roles",
    lastAction: "Last action",
    targetRole: "Target role",
    personName: "Person",
    plate: "Plate",
    eventId: "Event ID",
    unknown: "Unknown"
  },

  adminPrivacyDocs: {
    topBarTitle: "Agreement & Privacy Docs",
    termsDoc: "Terms",
    privacyDoc: "Privacy",
    createVersion: "New Version",
    versionLabel: "Version",
    editItemLabel: "Edit item",
    publishedBadge: "Published",
    archivedBadge: "Archived",
    publish: "Publish",
    published: "Published",
    publishFail: "Publish failed",
    defaultLang: "Default language",
    defaultShort: "Default",
    setDefault: "Set as default",
    uploadPdf: "Upload PDF",
    previewPdf: "Preview",
    noAttachment: "No attachment",
    openFail: "Failed to open file",
    pickFail: "Failed to pick file",
    pickSuccess: "Added to draft",
    save: "Save",
    saved: "Saved",
    saveFail: "Save failed",
    created: "Version created",
    createFail: "Create failed",
    loadFail: "Load failed",
    noVersion: "No version selected",
    more: "More",
    showArchived: "Show archived",
    showMore: "Show more",
    showLess: "Show less",
    archive: "Archive",
    archived: "Archived",
    archiveFail: "Archive failed",
    unarchive: "Unarchive",
    unarchived: "Unarchived",
    delete: "Delete",
    deleted: "Deleted",
    deleteFail: "Delete failed",
    deleteFile: "Delete file",
    empty: "Empty",
    deleteConfirmTitle: "Confirm delete",
    deleteVersionConfirm: "Delete this version?",
    cancel: "Cancel",
    currentPublishedBadge: "Current",
    historyPublishedBadge: "Published",
    reorder: "Reorder",
    done: "Done"
  }
};
