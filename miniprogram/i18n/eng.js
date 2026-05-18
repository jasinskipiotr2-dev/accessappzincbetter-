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

    termsLabel: "Terms of Service",
    privacyLabel: "Privacy Policy",
    versionLabel: "Version",
    cardHint: "Tap to open PDF",
    currentStatus: "Status",
    rulesTitle: "Documents",

    openPdf: "Open PDF",
    openFail: "Failed to open PDF",
    readDone: "All documents read",
    readTodo: "Please read all documents",
    readDoneShort: "Read",
    readTodoShort: "Unread",

    agreeText: "I have read and agree to the Terms of Service and Privacy Policy",
    agreeDisabled: "Read all documents to enable agreement",
    mustReadBoth: "Please read all PDFs first",
    mustAgree: "Please check the agreement box",

    submit: "Agree and Continue",
    submitting: "Submitting...",
    submitted: "Agreed",
    submitFail: "Failed to submit"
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
    safetyNotReady: "Safety page is not ready yet",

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
    cancelledToast: "Cancelled"
  },

  basicForm: {
    topBarTitle: "Basic Information",
    readonlyHint: "Editing is locked during review. You can edit again only after rejection.",

    name: "Name",
    phone: "Phone number",
    phoneInvalid: "Phone number must be 11 digits",

    plateNumberFull: "Plate number",
    plateSuffixPh: "Plate number (exclude prefix), e.g. 12345",
    plateHint: "Selected: {{prefix}}",

    logisticsCompany: "Logistics company name",
    cargoInfo: "Cargo information",
    loadType: "Load type",
    load: "Load",
    unload: "Unload",
    vehicleWeight: "Total vehicle weight",
    cargoWeight: "Cargo weight",
    waybill: "Waybill",

    company: "Company name",
    purpose: "Purpose / Description",
    host: "Host / Contact person",

    uploadImage: "Add image",
    uploadFile: "Add file",

    submit: "Submit",
    saved: "Saved",

    reset: "Reset this page",
    resetTitle: "Reset",
    resetConfirm: "Reset all fields on this page?",
    resetOk: "Reset",
    resetCancel: "Cancel",
    resetDone: "Reset",

    errGeneric: "Missing required fields",
    errName: "Name is required",
    errPhone: "Phone number is required",
    errPlateNumber: "Plate number is required",
    errLogCompany: "Logistics company is required",
    errCargoInfo: "Cargo information is required",
    errLoadType: "Load type is required",
    waybillRequired: "Waybill is required",
    errCompanyName: "Company name is required",
    errVisitPurpose: "Purpose is required",
    errInvitee: "Host / Contact person is required"
  },

  basicFormPH: {
    name: "Full name",
    phone: "e.g., 138xxxxxxxx",
    plateNumberFull: "Full plate number",

    logisticsCompany: "e.g., ABC Logistics",
    cargoInfo: "Describe cargo details...",
    vehicleWeight: "Number only, e.g., 12000 (kg)",
    cargoWeight: "Number only, e.g., 8000 (kg)",

    company: "Company name",
    purpose: "Describe purpose...",
    host: "Who are you visiting?"
  },

  safetyAgreement: {
    topBarTitle: "Safety Agreement",
    readonlyHint: "Submitted for review. Editing is locked until rejected.",

    rulesTitle: "Safety Rules",
    noDocsTip: "No safety documents have been published yet. Please proceed with signature.",

    openPdf: "Open PDF",
    readTodo: "Scroll to the bottom to continue",
    readDone: "You have read all rules",
    readTodoShort: "Unread",
    readDoneShort: "Read",

    agreeText: "I agree to the safety rules above",
    agreeDisabled: "Please scroll to the bottom to enable agreement",

    signatureTitle: "Signature",
    signaturePlaceholder: "Tap to sign",
    signatureLoading: "Loading signature...",
    signBtn: "Sign",
    clearSignBtn: "Clear",

    signPadTitle: "Write your signature",
    padClear: "Clear",
    padCancel: "Cancel",
    padSave: "Save",
    signSaved: "Saved",
    signSaveFail: "Save failed",

    submit: "Submit",
    submitted: "Submitted",

    errNeedRead: "Please scroll to the bottom first",
    errNeedAgree: "Please check agreement",
    errNeedSign: "Please sign before submitting",
    errSubmitFail: "Submit failed",
    errUploadFail: "Upload failed"
  },

  events: {
    topBarTitle: "Events",

    loading: "Loading...",
    loadFail: "Failed to load events",
    emptyTitle: "No events yet",
    emptyDesc: "Tap + to start a new event",
    noMore: "No more records",

    itemSummaryFallback: "Tap to view details",
    todoOpenDetail: "This status is not available yet",

    statusEntryPending: "Entry pending review",
    statusEntryApproved: "Entry approved",
    statusExitPending: "Exit pending review",
    statusExitApproved: "Exit approved",
    statusEntryRejected: "Entry rejected",
    statusExitRejected: "Exit rejected",
    statusCancelled: "Cancelled",
    statusUnknown: "Unknown status"
  },

  entryInfo: {
    topBarTitle: "Entry information",

    loading: "Loading...",
    loadFail: "Load failed",
    notFoundTitle: "Not found",
    notFoundDesc: "This event does not exist or you have no access.",

    approvedHeroText: "APPROVED",
    approvedTitle: "Entry Approved",
    approvedDesc: "Please show this page at the gate. The live time below updates every second.",
    approvedPendingDesc: "Please follow the latest status shown on this page.",

    statusLabel: "Status",
    approvalTimeLabel: "Submitted",
    liveClockHint: "Live time refreshes every second",
    scrollForEntryInfo: "Scroll down for entry instructions",

    entryGuideTitle: "Entry Guide",
    gateTitle: "Assigned gate",
    gateFallback: "To be announced by admin.",
    mapTitle: "Map",
    noteTitle: "Notes",
    noteFallback: "No additional notes.",

    applyExit: "Request exit",
    exitPendingHint: "Exit request submitted. Waiting for review.",

    openFail: "Open failed",
    emailCopied: "Email copied",
    fileLinkCopied: "Link copied"
  },

  offboarding: {
    topBarTitle: "Exit request",

    loading: "Loading...",
    notFoundTitle: "Not found",
    notFoundDesc: "This event does not exist or you have no access.",

    stepExitFormTitle: "Waybill / Exit form",
    stepExitFormDesc: "Fill out shipping / waybill information for exit.",
    stepNoNeedTitle: "No additional form",
    stepNoNeedDesc: "No exit form is required for your role.",
    noNeedToast: "No form required",

    todo: "To do",
    done: "Done",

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
    readonlyHint: "Submitted for review. Editing is temporarily locked.",

    notAllowedTitle: "Not available",
    notAllowedDesc: "Your role does not require this form.",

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
    specialMarks: "Special marks",
    specialMarksPh: "Fragile / Temperature controlled, etc. (optional)",

    shippingMethod: "Shipping method",
    shippingMethodPh: "Ground / Air",
    errShippingMethod: "Shipping method is required",
    eta: "Estimated delivery time",
    etaPh: "Enter ETA (optional)",
    shippingFee: "Shipping fee",
    shippingFeePh: "Enter fee (optional)",
    hsCode: "HS Code",
    hsCodePh: "Enter HS Code (optional)",

    attachments: "Attachments",
    attachHint: "Upload 1–5 files. Tap a file to preview.",
    errAttachments: "Please upload at least one attachment",
    errAttachmentsMax: "You can upload up to 5 attachments",
    previewNotSupported: "Preview not supported",

    uploadPhoto: "Upload photo",
    uploadFile: "Upload file",
    submit: "Save",
    savedOk: "Saved",

    reset: "Reset",
    resetTitle: "Reset",
    resetConfirm: "Reset all fields on this page?",
    resetOk: "Reset",
    resetCancel: "Cancel",
    resetDone: "Reset",

    phoneInvalid: "Phone number must be 11 digits"
  },

  exitInfo: {
    topBarTitle: "Exit information",

    loading: "Loading...",
    loadFail: "Load failed.",

    exitPermitBadge: "EXIT PERMIT",
    exitPendingBadge: "EXIT STATUS",
    exitPermitTitle: "Exit Approved",
    exitPendingTitle: "Exit Under Review",
    exitPermitDesc: "You may leave the site according to on-site instructions.",
    exitPendingDesc: "Please wait for approval before leaving the site.",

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

    trackingNumber: "Tracking No.",
    receiverName: "Receiver Name",
    receiverPhone: "Receiver Phone",
    receiverAddress: "Receiver Address",
    cargoDesc: "Cargo Info",
    cargoQty: "Cargo Quantity",
    cargoWeight: "Cargo Weight",
    specialMarks: "Special Marks",

    waybillTitle: "Waybill",
    downloadPdf: "Download PDF",

    exportTitle: "Export",
    exportPdf: "Download PDF",
    pdfNotReadyHint: "PDF is not ready yet.",

    generating: "Generating...",
    retrying: "Retrying...",
    openFail: "Open failed",
    callFail: "Call failed",
    demoPdfTodo: "PDF download (todo)"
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

    loading: "Loading...",
    loadFail: "Failed to load",
    emptyTitle: "No records",
    emptyDesc: "No events in this tab.",
    noMore: "No more",

    tabPending: "Pending",
    tabApproved: "Approved",
    tabRejected: "Rejected",
    tabCancelled: "Cancelled",

    roleLogistics: "Logistics",
    roleSupplier: "Supplier",
    roleVisitor: "Visitor",
    roleUnknown: "Unknown",

    searchPlaceholder: "Search: name / phone / plate / event id",
    startDate: "Start date",
    endDate: "End date",
    dateTo: "to",
    apply: "Apply",
    clear: "Clear",
    invalidDate: "Invalid date range",
    filterOn: "Filter enabled",

    unknownName: "Unknown",
    unknownPlate: "No plate",
    top: "Top",
    todoOpenDetail: "Detail page (todo)",
    badgeBlack: "Blacklisted",
    badgeWhite: "Whitelisted"
  },

  adminEventDetail: {
    topBarTitle: "Event Detail",

    loading: "Loading...",
    loadFail: "Failed to load",
    notFoundTitle: "Not found",
    notFoundDesc: "This event does not exist or you have no access.",

    summaryTitle: "Summary",
    role: "Identity",
    name: "Name",
    plate: "Plate number",
    submittedAt: "Submitted at",
    updatedAt: "Updated at",
    eventId: "Event ID",

    basicTitle: "Basic Form",
    noBasic: "No basic form data",
    basicFormId: "Basic form ID",
    attachments: "Attachments",
    attachmentHint: "Attachments are shown as file names in this demo.",

    safetyTitle: "Safety Agreement",
    noSafety: "No safety agreement data",
    safetyId: "Safety agreement ID",
    agreed: "Agreed",
    yes: "Yes",
    no: "No",
    rulesText: "Rules text",
    signature: "Signature",
    signatureHint: "Signature is stored as a local temp path in demo mode.",

    exitReviewTitle: "Exit Review",
    exitNoForm: "No exit form data",
    exitFormId: "Exit form ID",
    exitAttachments: "Attachments",
    exitAdminFillHint: "For Supplier/Visitor, admin should record today’s purpose / activities.",

    exitNoteTitle: "Admin record",
    exitNoteHint: "Supplier/Visitor: required. Logistics: optional.",
    exitNotePlaceholder: "E.g., maintenance items, meeting topics, visit summary…",
    exitNoteRequired: "Please fill the note",
    exitNoteSave: "Save",
    exitNoteSaving: "Saving...",

    waybillTitle: "Waybill",
    waybillHint: "Open the generated waybill PDF.",
    waybillCloudPath: "Cloud path",
    waybillNotReady: "PDF is not ready yet.",
    waybillUnavailable: "Waybill is only available for logistics.",
    openWaybill: "Open waybill",
    openFile: "Open",
    opening: "Opening...",
    generating: "Generating...",
    retrying: "Retrying...",
    openFail: "Open failed",

    adminTitle: "Admin Info",
    openid: "OpenID",
    status: "Status",
    reviewedBy: "Reviewed by",
    reviewNote: "Review note",
    violationCount: "Violation count",
    hasRecord: "Has record",

    historyTitle: "History",
    totalByUser: "Total by user",
    totalByPlate: "Total by plate",
    rejectedCount: "Rejected count",
    noAuditTrail: "No audit records",
    auditItemFallback: "Status updated",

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
    confirm: "Confirm",
    back: "Back",

    processing: "Processing...",
    noReviewAction: "This event is not in a reviewable status.",
    toastSuccess: "Done",
    toastFail: "Operation failed",

    unknownName: "Unknown",
    unknownPlate: "No plate",
    badgeBlack: "Blacklisted",
    badgeWhite: "Whitelisted"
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
    textItemPh: "Enter text content",
    fileName: "File name",
    fileNamePh: "Enter file name",

    addBlock: "Add block",
    addItem: "Add item",
    uploadImage: "Upload image",
    uploadFile: "Upload file",
    reuploadImage: "Re-upload image",
    reuploadFile: "Re-upload file",
    moveUp: "Up",
    moveDown: "Down",
    remove: "Remove",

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

    loading: "Loading...",
    empty: "Empty",
    emptyPublish: "Empty",
    emptyDocs: "No documents",

    roleLabel: "Role",
    roleLogistics: "Logistics",
    roleSupplier: "Supplier",
    roleVisitor: "Visitor",

    publishLabel: "Published documents",
    docsLabel: "Documents library",
    versionsLabel: "Versions",
    showArchived: "Show archived",
    archived: "Archived",

    addDoc: "Add document",
    title: "Title",
    titlePh: "Title",
    createBtn: "New Library",
    adjustOrder: "Adjust order",
    manage: "Manage",
    withdraw: "Withdraw",
    versions: "Versions",

    addVersion: "Add version",
    newVersion: "Create new version (PDF)",
    versionNamePh: "Version name (optional)",
    versionNamePh2: "Version name",
    renameVersion: "Rename version",
    chooseVersion: "Choose version",
    selected: "Selected",
    useThis: "Use",

    uploadByLang: "Upload PDFs by language",
    pickPdf: "Choose PDF",
    pickedFiles: "Selected files",
    editVersionFiles: "Edit version files",
    filesByLang: "Files by language",
    docTitle: "Doc title",
    defaultLang: "Default language",
    default: "Default",
    firstAsDefaultHint: "The first uploaded file becomes default language.",
    addVerHint: "Choose at least one PDF and fill the title for uploaded languages.",
    onlyOneFileHint: "Only one language file left. Delete is disabled. You can archive the version instead.",

    chooseLang: "Choose language",
    choose: "Choose",

    preview: "Preview",
    replace: "Replace",
    upload: "Upload",
    setDefault: "Set default",
    editTitle: "Edit title",
    archive: "Archive",
    unarchive: "Unarchive",
    delete: "Delete",

    reset: "Reset",
    publish: "Publish",
    apply: "Apply",
    applied: "Applied",
    dirtyHint: "You have unpublished changes.",
    save: "Save",
    cancel: "Cancel",
    done: "Done",
    close: "Close",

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

  adminPrivacyDocs: {
    topBarTitle: "Agreement & Privacy Docs",

    loadFail: "Load failed",
    empty: "Empty",
    noVersion: "No version selected",
    noAttachment: "No attachment",

    termsDoc: "Terms",
    privacyDoc: "Privacy",
    versionLabel: "Version",
    editItemLabel: "Edit item",

    publishedBadge: "Published",
    currentPublishedBadge: "Current",
    historyPublishedBadge: "Published",
    archivedBadge: "Archived",

    defaultLang: "Default language",
    defaultShort: "Default",
    setDefault: "Set as default",

    createVersion: "New Version",
    uploadPdf: "Upload PDF",
    previewPdf: "Preview",
    deleteFile: "Delete file",

    publish: "Publish",
    published: "Published",
    save: "Save",
    saved: "Saved",
    created: "Version created",

    more: "More",
    showArchived: "Show archived",
    showMore: "Show more",
    showLess: "Show less",
    archive: "Archive",
    archived: "Archived",
    unarchive: "Unarchive",
    unarchived: "Unarchived",
    delete: "Delete",
    deleted: "Deleted",
    reorder: "Reorder",
    done: "Done",
    cancel: "Cancel",

    deleteConfirmTitle: "Confirm delete",
    deleteVersionConfirm: "Delete this version?",

    publishFail: "Publish failed",
    openFail: "Failed to open file",
    pickFail: "Failed to pick file",
    pickSuccess: "Added to draft",
    saveFail: "Save failed",
    createFail: "Create failed",
    archiveFail: "Archive failed",
    deleteFail: "Delete failed"
  },

  adminManage: {
    topBarTitle: "Permission Management",

    loading: "Loading...",
    emptyText: "No admins",

    permissionSectionTitle: "Permission Management",
    myAdminProfileTitle: "My Admin Profile",
    hintEditable: "Admins you can manage are shown first. Other admins are view-only.",

    labelAdminName: "Admin Name",
    labelAdminNameSelf: "Admin Name (You)",
    adminNamePlaceholder: "Enter admin display name",
    labelRole: "Role",
    labelManaged: "Managed Roles",
    labelCreatedBy: "Created By",

    roleSuperAdmin: "Super Admin",
    roleSeniorAdmin: "Senior Admin",
    roleAdmin: "Admin",
    roleLogistics: "Logistics",
    roleSupplier: "Supplier",
    roleVisitor: "Visitor",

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

    confirmTitle: "Confirm",
    confirmDeleteBodyPrefix: "Delete admin: ",
    confirmRemoveSelfPermission: "Remove your own admin permission? You will return to the user side after removal.",
    confirmRemovePermissionBodyPrefix: "Remove admin permission: ",
    confirmRevokeInvite: "Are you sure you want to revoke this invitation?",

    statusPending: "Pending",
    statusActivated: "Awaiting Response",
    statusAccepted: "Accepted",
    statusExpired: "Expired",

    shareInviteTitle: "Admin Invitation",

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
    toastInvalidExpireDays: "Valid days must be 1-30"
  },

  adminInviteAccept: {
    topBarTitle: "Admin Invitation",

    invalidText: "This invitation is invalid, expired, or unavailable.",
    loadingText: "Loading invitation...",

    fromLabel: "From",
    roleLabel: "Role",
    managedLabel: "Managed Roles",
    roleLogistics: "Logistics",
    roleSupplier: "Supplier",
    roleVisitor: "Visitor",

    adminNameLabel: "Admin Name",
    adminNamePlaceholder: "Enter admin display name",
    adminNameHint: "This name will be shown in admin management and audit records.",

    btnAccept: "Accept",
    btnReject: "Reject",
    btnGoHome: "Go Home",

    toastAccepted: "Accepted",
    toastRejected: "Rejected",
    toastLoadFailed: "Load failed",
    toastFailed: "Action failed"
  },

  adminVisitorAnalytics: {
    topBarTitle: "Visitor analytics",

    loading: "Loading...",
    loadFail: "Load failed",
    empty: "No data",
    loadingMore: "Loading...",
    loadMore: "Load more",
    noMore: "No more",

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
    never: "-"
  },

  adminVisitorAnalyticsDetail: {
    topBarTitle: "Visitor detail",

    loading: "Loading...",
    notFound: "Not found",
    loadingMore: "Loading...",
    loadMore: "Load more",
    noMore: "No more",

    personKey: "Person key",
    phone: "Phone",
    eventName: "Registered name",
    plate: "Plate",
    lastSeen: "Last seen",
    listStatus: "List",
    role: "Role",
    actionCount: "Actions",
    lastAction: "Latest action",

    setWhite: "Whitelist",
    setBlack: "Blacklist",
    clearList: "Clear",
    reasonTitle: "Reason",
    reasonPh: "Optional",
    processing: "Processing...",
    toastSuccess: "Done",
    toastFail: "Failed",

    alreadyBlack: "Already in blacklist",
    alreadyWhite: "Already in whitelist",
    alreadyClear: "Already cleared",

    historyTitle: "History",
    totalByUser: "Total by person",
    totalByPlate: "Total by plate",
    rejectedCount: "Rejected count",
    noAuditTrail: "No audit trail",

    eventsTitle: "Recent events",
    noEvents: "No events",
    eventId: "Event ID",

    showMore: "Show more",
    showLess: "Show less",

    badgeBlack: "BLACK",
    badgeWhite: "WHITE",
    unknownName: "Unknown",
    unknownPhone: "-",
    unknownPlate: "No plate",
    never: "-"
  },

  adminAuditAnalytics: {
    topBarTitle: "Review audit",

    loading: "Loading...",
    loadFailed: "Load failed",
    loadingMore: "Loading more...",
    loadMoreHint: "Scroll down to load more",
    noMore: "No more",
    noData: "No data",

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

    kpiTotalReviews: "Total reviews",
    kpiActiveAdmins: "Active reviewers",
    kpiEntryApproved: "Entry approved",
    kpiEntryRejected: "Entry rejected",
    kpiExitApproved: "Exit approved",
    kpiExitRejected: "Exit rejected",

    listTitle: "Admin audit summary",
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
    loadingMore: "Loading more...",
    loadMoreHint: "Scroll down to load more",
    noMore: "No more",
    noData: "No data",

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

    kpiTotalReviews: "Total reviews",
    kpiApproved: "Approved",
    kpiRejected: "Rejected",
    kpiEntryApproved: "Entry approved",
    kpiEntryRejected: "Entry rejected",
    kpiExitApproved: "Exit approved",
    kpiExitRejected: "Exit rejected",

    recordsTitle: "Audit records",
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
  }
};