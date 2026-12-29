document.querySelectorAll("[data-center]").forEach((button) => {
  button.addEventListener("click", () => {
    if (!document.body.classList.contains("choosing-center")) return;
    document.body.classList.remove("choosing-center");
    const label = button.querySelector("strong").textContent + ", Lucknow";
    document.querySelectorAll("[data-center-label]").forEach((node) => node.textContent = label);
    document.title = "Competition Club | " + label;
    startCenter(button.dataset.center);
  });
});

document.querySelectorAll("[data-switch-center]").forEach((button) => {
  button.addEventListener("click", () => window.location.reload());
});

const stationParams = new URLSearchParams(location.search);
const stationMode = document.body.hasAttribute("data-registration") ? "register" : stationParams.get("station");
const stationCenter = stationParams.get("center");
if (["kiosk","reception","register"].includes(stationMode) && ["alambagh","kapoorthala"].includes(stationCenter)) {
  startCenter(stationCenter,stationMode);
}

function startCenter(center,station) {
// Preserve all legacy keys and row IDs for Alambagh.
const isKapoorthala = center === "kapoorthala";
const branchPrefix = "kapoorthala:";
const prefix = isKapoorthala ? branchPrefix : "";
const storageKey = prefix + "coachingAdmissionsLeads";
const scheduleStorageKey = prefix + "competitionClubSchedules";
const schedulerMastersStorageKey = prefix + "competitionClubSchedulerMasters";
const studyMaterialStorageKey = prefix + "competitionClubStudyMaterials";
const settingsKey = prefix + "coachingAdmissionsSettings";
const accessUsersStorageKey = prefix + "competitionClubAccessUsers";
const currentUserStorageKey = prefix + "competitionClubCurrentUser";
const supabaseConfig = window.SUPABASE_CONFIG || {};
const supabaseReady = Boolean(
  window.supabase &&
    supabaseConfig.url &&
    supabaseConfig.anonKey &&
    !supabaseConfig.url.includes("PASTE_") &&
    !supabaseConfig.anonKey.includes("PASTE_")
);
const supabaseClient = supabaseReady ? window.supabase.createClient(supabaseConfig.url, supabaseConfig.anonKey) : null;
const supabaseTable = supabaseConfig.table || "competition_club_leads";
const supabaseScheduleTable = supabaseConfig.scheduleTable || "competition_club_schedules";
const supabaseMasterTable = supabaseConfig.masterTable || "competition_club_scheduler_masters";
const materialBucket = supabaseConfig.materialBucket || "competition-club-materials";
const defaultSettings = {
  instituteName: "Competition Club",
  countryCode: "91",
  whatsappChannelLink: "",
  groupInviteLink: "",
  boysGroupInviteLink: "",
  girlsGroupInviteLink: "",
  welcomeTemplate:
    "Hello {student}, welcome to {institute}. Thank you for your enquiry for {course}. Our team will contact you shortly with demo class details.{channelInvite}",
  demoTemplate:
    "Hello {student}, your demo class for {demoSubject} is scheduled at {institute} on {demoDate} at {demoTime}. Please reply on WhatsApp if you need any help.",
  feeReminderTemplate:
    "Hello {student}, this is a reminder from {institute}. Your pending fee for {course} is Rs {pendingFee}. Kindly deposit it by {pendingFeeDate}. Thank you.",
  teacherScheduleTemplate:
    "Hello {teacher}, your classes at {institute} for {scheduleDate} are:\n{classList}",
  studentScheduleTemplate:
    "Please find the daily schedule\n\nDate :- {scheduleDate}\nDay :- {scheduleDay}\n\n{classList}\n\nThank you 🙏\n{institute}"
};

function selectCenterRows(table, columns) {
  return supabaseClient.from(table).select(columns)
    .filter("id", isKapoorthala ? "like" : "not.like", branchPrefix + "*");
}

// Scope only database keys so references inside the saved JSON stay intact.
function upsertCenterRows(table, rows) {
  const scoped = rows.map(row => ({ ...row, id: prefix + row.id }));
  return supabaseClient.from(table).upsert(scoped, { onConflict: "id" });
}

let photoCropResolve = null;
let photoCropReject = null;
let photoCropImage = null;
let photoCropState = { zoom: 1, offsetX: 0, offsetY: 0, dragging: false, lastX: 0, lastY: 0 };
const cards = window.createCardDesk({center,client:supabaseClient,cropImageFile,escapeHtml,formatDate,
  batchName:l=>batchOf(l)?.batchName || l.admissionBatchName,courseExpiry,
  issue:async list=>{
    for (const l of list) {
      l.idCardGenerated = true;
      l.idCardGeneratedAt = new Date().toISOString();
    }
    localStorage.setItem(storageKey,JSON.stringify(leads));
    await saveLeadsToSupabase(list);
    render();
  }});
if (station === "register") {
  bindCropControls();
  setupPhotoCropCanvas();
  cards.register();
  return;
}
if (station) {
  runStation(station);
  return;
}
document.querySelectorAll("[data-station]").forEach(button => {
  button.onclick = () => {
    localStorage.removeItem(currentUserStorageKey);
    location.replace(location.pathname + "?station=" + button.dataset.station + "&center=" + center);
  };
});
let leads = loadLeads();
let schedules = loadSchedules();
let schedulerMasters = loadSchedulerMasters();
let studyMaterials = loadStudyMaterials();
let settings = loadSettings();
let accessUsers = loadAccessUsers();
let currentUser = loadCurrentUser();
let activeFilter = "all";
let activeFeeFilter = "dateWise";
let renewalFilter = "all";
let activeDesk = "admission";
const monitor = document.querySelector("#monitor");
const monDate = document.querySelector("#monDate");
const monBatch = document.querySelector("#monBatch");
const scanner = document.querySelector("#scanner");
let monView = "Students";
const tracking = document.querySelector("#tracking");
const trackDialog = document.querySelector("#trackingDialog");
const trackBody = document.querySelector("#trackingBody");
let trackView = "fees", trackFilter = "All", period = "Day";
let historyRows = [], historyState = "", historyVersion = 0;
trackDialog.querySelector("button").onclick = () => trackDialog.close();
document.querySelector("#monitorViews").onclick = event => {
  if (!event.target.dataset.view) return;
  trackView = event.target.dataset.view;
  if (trackView !== "cards") cards.lock();
  trackFilter = "All";
  if (trackView === "fees") loadRegister();
  else if (["validity","cards"].includes(trackView)) renderMonitor();
  else refreshHistory();
};
let attendance = {};
let attendanceReady = false;
monDate.value = monDate.max = todayPlus(0);
monDate.onchange = () => {
  if (!monDate.value || monDate.value > todayPlus(0)) monDate.value = todayPlus(0);
  if (trackView === "attendance") refreshHistory();
  else loadRegister();
};
monBatch.onchange = renderMonitor;
document.querySelector("#monPdf").onclick = () => weeklyPdf(false);
document.querySelector("#monShare").onclick = () => weeklyPdf(true);
const lookupButton = document.querySelector("#monLookup");
document.querySelector("#monScan").onclick = () => scanCards("attendance");
lookupButton.onclick = () => scanCards("details");
const openMaterialFolders = new Set();

const elements = {
  totalCount: document.querySelector("#totalCount"),
  demoCount: document.querySelector("#demoCount"),
  enrolledCount: document.querySelector("#enrolledCount"),
  pendingFollowups: document.querySelector("#pendingFollowups"),
  syncStatus: document.querySelector("#syncStatus"),
  leadList: document.querySelector("#leadList"),
  feeList: document.querySelector("#feeList"),
  studentList: document.querySelector("#studentList"),
  booksList: document.querySelector("#booksList"),
  materialList: document.querySelector("#materialList"),
  feeSummaryText: document.querySelector("#feeSummaryText"),
  admissionSideSummary: document.querySelector("#admissionSideSummary"),
  admissionDateFilter: document.querySelector("#admissionDateFilter"),
  admissionMonthFilter: document.querySelector("#admissionMonthFilter"),
  studentSummaryText: document.querySelector("#studentSummaryText"),
  booksSummaryText: document.querySelector("#booksSummaryText"),
  materialSummaryText: document.querySelector("#materialSummaryText"),
  resultText: document.querySelector("#resultText"),
  searchInput: document.querySelector("#searchInput"),
  sortSelect: document.querySelector("#sortSelect"),
  reportDate: document.querySelector("#reportDate"),
  reportPreview: document.querySelector("#reportPreview"),
  scheduleDate: document.querySelector("#scheduleDate"),
  copyScheduleDate: document.querySelector("#copyScheduleDate"),
  scheduleWeekStrip: document.querySelector("#scheduleWeekStrip"),
  scheduleBoard: document.querySelector("#scheduleBoard"),
  scheduleList: document.querySelector("#scheduleList"),
  schedulePreview: document.querySelector("#schedulePreview"),
  scheduleSummaryText: document.querySelector("#scheduleSummaryText"),
  uploadStatus: document.querySelector("#uploadStatus"),
  materialUploadStatus: document.querySelector("#materialUploadStatus"),
  batchList: document.querySelector("#batchList"),
  roomList: document.querySelector("#roomList"),
  teacherList: document.querySelector("#teacherList"),
  dialog: document.querySelector("#leadDialog"),
  leadDetailDialog: document.querySelector("#leadDetailDialog"),
  leadDetailForm: document.querySelector("#leadDetailForm"),
  demoScheduleDialog: document.querySelector("#demoScheduleDialog"),
  demoScheduleForm: document.querySelector("#demoScheduleForm"),
  enrollmentDialog: document.querySelector("#enrollmentDialog"),
  enrollmentForm: document.querySelector("#enrollmentForm"),
  feeEditDialog: document.querySelector("#feeEditDialog"),
  feeEditForm: document.querySelector("#feeEditForm"),
  studentFeeScheduleDialog: document.querySelector("#studentFeeScheduleDialog"),
  studentFeeScheduleForm: document.querySelector("#studentFeeScheduleForm"),
  admissionDocsDialog: document.querySelector("#admissionDocsDialog"),
  admissionDocsForm: document.querySelector("#admissionDocsForm"),
  feeReceiptDialog: document.querySelector("#feeReceiptDialog"),
  feeReceiptPreview: document.querySelector("#feeReceiptPreview"),
  feeReceiptTabs: document.querySelector("#feeReceiptTabs"),
  feeReceiptEditDialog: document.querySelector("#feeReceiptEditDialog"),
  feeReceiptEditForm: document.querySelector("#feeReceiptEditForm"),
  studentDialog: document.querySelector("#studentDialog"),
  studentForm: document.querySelector("#studentForm"),
  studentFormTitle: document.querySelector("#studentFormTitle"),
  bookStudentDialog: document.querySelector("#bookStudentDialog"),
  bookStudentDetailBody: document.querySelector("#bookStudentDetailBody"),
  idCardDialog: document.querySelector("#idCardDialog"),
  idCardForm: document.querySelector("#idCardForm"),
  idCardPreview: document.querySelector("#idCardPreview"),
  scheduleDialog: document.querySelector("#scheduleDialog"),
  scheduleForm: document.querySelector("#scheduleForm"),
  scheduleFormTitle: document.querySelector("#scheduleFormTitle"),
  batchPeriodsDialog: document.querySelector("#batchPeriodsDialog"),
  batchPeriodsForm: document.querySelector("#batchPeriodsForm"),
  teacherShareDialog: document.querySelector("#teacherShareDialog"),
  teacherShareForm: document.querySelector("#teacherShareForm"),
  teacherSharePreview: document.querySelector("#teacherSharePreview"),
  batchDialog: document.querySelector("#batchDialog"),
  roomDialog: document.querySelector("#roomDialog"),
  teacherDialog: document.querySelector("#teacherDialog"),
  settingsDialog: document.querySelector("#settingsDialog"),
  settingsForm: document.querySelector("#settingsForm"),
  loginDialog: document.querySelector("#loginDialog"),
  loginForm: document.querySelector("#loginForm"),
  loginManagerDialog: document.querySelector("#loginManagerDialog"),
  loginManagerForm: document.querySelector("#loginManagerForm"),
  form: document.querySelector("#leadForm"),
  formTitle: document.querySelector("#formTitle"),
  deleteBtn: document.querySelector("#deleteBtn")
};

elements.reportDate.value = todayPlus(0);
elements.admissionDateFilter.value = "";
elements.admissionMonthFilter.value = todayPlus(0).slice(0, 7);
elements.scheduleDate.value = todayPlus(1);
elements.copyScheduleDate.value = todayPlus(2);
document.querySelector("#enquiryDeskBtn").addEventListener("click", () => requestDeskAccess("enquiry"));
document.querySelector("#demoDeskBtn").addEventListener("click", () => requestDeskAccess("demo"));
document.querySelector("#admissionDeskBtn").addEventListener("click", () => requestDeskAccess("admission"));
document.querySelector("#studentDeskBtn").addEventListener("click", () => requestDeskAccess("student"));
document.querySelector("#booksDeskBtn").addEventListener("click", () => requestDeskAccess("books"));
document.querySelector("#schedulerDeskBtn").addEventListener("click", () => requestDeskAccess("scheduler"));
document.querySelector("#materialDeskBtn").addEventListener("click", () => requestDeskAccess("material"));
document.querySelectorAll("[data-landing-desk]").forEach((button) => {
  button.addEventListener("click", () => requestDeskAccess(button.dataset.landingDesk));
});
document.querySelector("#homeBtn").addEventListener("click", showLandingScreen);
document.querySelector("#logoutBtn").addEventListener("click", logoutUser);
document.querySelector("#loginManagerBtn").addEventListener("click", openLoginManager);
document.querySelector("#newLeadBtn").addEventListener("click", () => openForm());
document.querySelector("#newStudentBtn").addEventListener("click", () => openStudentForm());
document.querySelector("#newClassBtn").addEventListener("click", () => openScheduleForm());
document.querySelector("#newBatchPeriodsBtn").addEventListener("click", () => openBatchPeriodsDialog());
document.querySelector("#newBatchBtn").addEventListener("click", () => openBatchForm());
document.querySelector("#newRoomBtn").addEventListener("click", () => openRoomForm());
document.querySelector("#newTeacherBtn").addEventListener("click", () => openTeacherForm());
document.querySelector("#closeDialogBtn").addEventListener("click", closeForm);
document.querySelector("#cancelBtn").addEventListener("click", closeForm);
document.querySelector("#closeLeadDetailBtn").addEventListener("click", closeLeadDetail);
document.querySelector("#cancelLeadDetailBtn").addEventListener("click", closeLeadDetail);
document.querySelector("#leadDetailWelcomeBtn").addEventListener("click", sendWelcomeFromLeadDetail);
elements.leadDetailForm.addEventListener("submit", saveCallResponse);
document.querySelector("#closeDemoScheduleBtn").addEventListener("click", closeDemoScheduleForm);
document.querySelector("#cancelDemoScheduleBtn").addEventListener("click", closeDemoScheduleForm);
document.querySelector("#addDemoSlotBtn").addEventListener("click", () => addDemoSlotRow());
document.querySelector("#closeEnrollmentBtn").addEventListener("click", closeEnrollmentForm);
document.querySelector("#cancelEnrollmentBtn").addEventListener("click", closeEnrollmentForm);
document.querySelector("#addPendingInstallmentBtn").addEventListener("click", () => addPendingInstallmentRow());
document.querySelector("#closeFeeReceiptBtn").addEventListener("click", closeFeeReceipt);
document.querySelector("#cancelFeeReceiptBtn").addEventListener("click", closeFeeReceipt);
document.querySelector("#editFeeReceiptBtn").addEventListener("click", openFeeReceiptEdit);
document.querySelector("#admissionBatchWhatsAppBtn").addEventListener("click", () => sendAdmissionBatchWhatsApp(elements.feeReceiptDialog.dataset.leadId));
document.querySelector("#deleteFeeReceiptBtn").addEventListener("click", deleteCurrentFeeReceipt);
document.querySelector("#printFeeReceiptBtn").addEventListener("click", printCurrentFeeReceipt);
document.querySelector("#downloadReceipt").addEventListener("click", () => exportReceipt("download"));
document.querySelector("#shareReceipt").addEventListener("click", () => exportReceipt("share"));
document.querySelector("#feeSlipWhatsAppBtn").addEventListener("click", () => exportReceipt("whatsapp"));
const receiptSetup = document.querySelector("#receiptLinkSetup");
const receiptCode = document.querySelector("#receiptCode");
const retryChat = document.querySelector("#retryReceiptChat");
const rememberReceipt = document.querySelector("#rememberReceiptCode");
const forgetReceiptRow = document.querySelector("#forgetReceiptRow");
let shareCode = "";
let savedReceiptCode = "";
let receiptVersion = 0;
function receiptCodeKey() {
  return currentUser?.loginId ? JSON.stringify([supabaseConfig.url,center,currentUser.loginId]) : "";
}

// Store a non-exportable browser key with the encrypted code, never in synced CRM data.
async function receiptVault(id, action, value) {
  if (!id) return;
  let entry;
  if (action === "save") {
    const key = await crypto.subtle.generateKey({name:"AES-GCM", length:256}, false, ["encrypt","decrypt"]);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt({name:"AES-GCM",iv},key,new TextEncoder().encode(value));
    entry = {key,iv,data};
  }
  const stored = await new Promise((resolve,reject) => {
    const request = indexedDB.open("CompetitionClubReceiptCodes",1);
    request.onupgradeneeded = () => request.result.createObjectStore("codes");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction("codes",action === "read" ? "readonly" : "readwrite");
      const store = tx.objectStore("codes");
      const op = action === "save" ? store.put(entry,id) : action === "remove" ? store.delete(id) : store.get(id);
      tx.oncomplete = () => resolve(op.result);
      tx.onabort = () => reject(tx.error);
      db.close();
    };
  });
  if (action === "read" && stored) {
    const data = await crypto.subtle.decrypt({name:"AES-GCM",iv:stored.iv},stored.key,stored.data);
    return new TextDecoder().decode(data);
  }
}

async function restoreReceiptCode(version) {
  savedReceiptCode = "";
  const key = receiptCodeKey();
  rememberReceipt.disabled = !key;
  forgetReceiptRow.hidden = true;
  if (!key) return;
  const button = document.querySelector("#feeSlipWhatsAppBtn");
  button.disabled = true;
  try {
    const saved = await receiptVault(key,"read");
    if (version !== receiptVersion) return;
    savedReceiptCode = saved || "";
    forgetReceiptRow.hidden = !saved;
  } catch {
    if (version === receiptVersion) rememberReceipt.disabled = true;
  } finally {
    if (version === receiptVersion) button.disabled = false;
  }
}

document.querySelector("#forgetReceiptCode").onclick = async () => {
  if (!confirm("Forget this center's Receipt Share Code for your login on this device?")) return;
  resetReceiptLink();
  shareCode = "";
  savedReceiptCode = "";
  const version = receiptVersion;
  const button = document.querySelector("#feeSlipWhatsAppBtn");
  button.disabled = true;
  try {
    await receiptVault(receiptCodeKey(),"remove");
    if (version !== receiptVersion) return;
    forgetReceiptRow.hidden = true;
    document.querySelector("#receiptStatus").textContent = "Saved receipt code removed.";
  } catch {
    alert("Could not remove the saved code. Check browser storage.");
  } finally {
    if (version === receiptVersion) button.disabled = false;
  }
};
document.querySelector("#prepareReceipt").onclick = () => exportReceipt("whatsapp");
receiptCode.onkeydown = event => {
  if (event.key === "Enter") {
    event.preventDefault();
    exportReceipt("whatsapp");
  }
};
function resetReceiptLink() {
  receiptVersion++;
  receiptSetup.hidden = retryChat.hidden = true;
  retryChat.removeAttribute("href");
  receiptCode.value = "";
  rememberReceipt.checked = false;
}
elements.feeReceiptDialog.addEventListener("close", resetReceiptLink);
const stampKey = prefix + "competitionClubReceiptStamp";
const stampButton = document.querySelector("#stampButton");
const stampFile = document.querySelector("#stampFile");
function receiptStamp() {
  const src = localStorage.getItem(stampKey);
  return src?.startsWith("data:image/png;base64,") ? src : "";
}
function refreshStamp() {
  const lead = leads.find(item => item.id === elements.feeReceiptDialog.dataset.leadId);
  if (lead) selectFeeReceiptRecord(lead, elements.feeReceiptDialog.dataset.receiptKey);
}
stampButton.onclick = () => {
  if (currentUser?.role !== "admin") return;
  if (!receiptStamp()) return stampFile.click();
  if (confirm("Remove the receipt stamp for this center on this browser?")) {
    localStorage.removeItem(stampKey);
    refreshStamp();
  }
};
stampFile.onchange = async () => {
  const file = stampFile.files[0];
  stampFile.value = "";
  if (!file || currentUser?.role !== "admin") return;
  if (file.type !== "image/png") return alert("Select a PNG stamp.");
  const stamp = new Image();
  stamp.src = URL.createObjectURL(file);
  try {
    await stamp.decode();
    if (!confirm("Apply this signature to all receipts for this center on this browser?")) return;
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 480 / Math.max(stamp.width, stamp.height));
    canvas.width = Math.max(1, Math.round(stamp.width * scale));
    canvas.height = Math.max(1, Math.round(stamp.height * scale));
    canvas.getContext("2d").drawImage(stamp, 0, 0, canvas.width, canvas.height);
    localStorage.setItem(stampKey, canvas.toDataURL());
    refreshStamp();
  } catch {
    alert("Could not save the stamp. Check the PNG and browser storage.");
  } finally {
    URL.revokeObjectURL(stamp.src);
  }
};
document.querySelector("#closeFeeReceiptEditBtn").addEventListener("click", closeFeeReceiptEdit);
document.querySelector("#cancelFeeReceiptEditBtn").addEventListener("click", closeFeeReceiptEdit);
["receiptEditTotalFee", "receiptEditDiscount", "receiptEditFeeDeposit"].forEach((id) => {
  document.querySelector(`#${id}`).addEventListener("input", updateReceiptEditPendingFee);
});
document.querySelector("#closeFeeEditBtn").addEventListener("click", closeFeeEditDialog);
document.querySelector("#cancelFeeEditBtn").addEventListener("click", closeFeeEditDialog);
elements.feeEditForm.addEventListener("submit", saveFeeEditPayment);
elements.feeReceiptEditForm.addEventListener("submit", saveFeeReceiptEdit);
document.querySelector("#closeAdmissionDocsBtn").addEventListener("click", closeAdmissionDocs);
document.querySelector("#cancelAdmissionDocsBtn").addEventListener("click", closeAdmissionDocs);
document.querySelector("#admissionPhotoUpload").addEventListener("change", updateAdmissionDocsPhoto);
document.querySelector("#admissionAadhaarUpload").addEventListener("change", updateAdmissionDocsAadhaar);
bindCropControls();
function bindCropControls() {
document.querySelector("#closePhotoCropBtn").addEventListener("click", cancelPhotoCrop);
document.querySelector("#cancelPhotoCropBtn").addEventListener("click", cancelPhotoCrop);
document.querySelector("#savePhotoCropBtn").addEventListener("click", savePhotoCrop);
document.querySelector("#photoCropZoom").addEventListener("input", updatePhotoCropZoom);
document.querySelector("#photoCropDialog").addEventListener("cancel", (event) => {
  event.preventDefault();
  cancelPhotoCrop();
});
}
document.querySelector("#closeStudentFeeScheduleBtn").addEventListener("click", closeStudentFeeScheduleDialog);
document.querySelector("#cancelStudentFeeScheduleBtn").addEventListener("click", closeStudentFeeScheduleDialog);
document.querySelector("#addStudentPendingInstallmentBtn").addEventListener("click", () => addStudentPendingInstallmentRow());
elements.studentFeeScheduleForm.addEventListener("submit", saveStudentPendingFeeSchedule);
["enrollmentTotalFee", "enrollmentDiscount", "enrollmentFeeSubmitted"].forEach((id) => {
  document.querySelector(`#${id}`).addEventListener("input", updateEnrollmentPendingFee);
});
document.querySelector("#enrollmentFeePlan").addEventListener("change", () => {
  const type = document.querySelector("#enrollmentValidityType");
  if (document.querySelector("#enrollmentFeePlan").value === "monthly") type.value = "monthly";
  else if (type.value === "monthly") type.value = "1year";
  updateEnrollmentValidityDate();
});
document.querySelector("#enrollmentValidityType").addEventListener("change", updateEnrollmentValidityDate);
document.querySelector("#enrollmentPaymentMode").addEventListener("change", toggleEnrollmentTransactionField);
document.querySelector("#enrollmentAadhaarNumber").addEventListener("input", formatEnrollmentAadhaarNumber);
document.querySelector("#feeEditPaymentMode").addEventListener("change", toggleFeeEditTransactionField);
const monthlyValidityInput = document.querySelector("#feeEditNewValidity");
monthlyValidityInput.addEventListener("input", () => {
  monthlyValidityInput.dataset.manual = monthlyValidityInput.value ? "yes" : "";
});
for (const id of ["feeEditPaymentAmount", "feeEditPaymentDate"]) {
  document.getElementById(id).addEventListener("input", () => {
    const lead = leads.find(item => item.id === document.querySelector("#feeEditLeadId").value);
    if (lead && isMonthlyFeeStudent(lead)) suggestMonthlyValidity(lead);
  });
}
document.querySelector("#closeStudentBtn").addEventListener("click", closeStudentForm);
document.querySelector("#cancelStudentBtn").addEventListener("click", closeStudentForm);
document.querySelector("#closeBookStudentBtn").addEventListener("click", closeBookStudentDetail);
document.querySelector("#cancelBookStudentBtn").addEventListener("click", closeBookStudentDetail);
document.querySelector("#closeIdCardBtn").addEventListener("click", closeIdCard);
document.querySelector("#cancelIdCardBtn").addEventListener("click", closeIdCard);
document.querySelector("#printIdCardBtn").addEventListener("click", printIdCard);
document.querySelector("#idCardPhotoInput").addEventListener("change", updateIdCardPhoto);
document.querySelector("#enquiryPhotoInput").addEventListener("change", updateEnquiryPhoto);
document.querySelector("#idCardValidityInput").addEventListener("change", updateIdCardPreview);
document.querySelector("#closeScheduleBtn").addEventListener("click", closeScheduleForm);
document.querySelector("#cancelScheduleBtn").addEventListener("click", closeScheduleForm);
document.querySelector("#closeBatchPeriodsBtn").addEventListener("click", closeBatchPeriodsDialog);
document.querySelector("#cancelBatchPeriodsBtn").addEventListener("click", closeBatchPeriodsDialog);
document.querySelector("#addBatchPeriodRowBtn").addEventListener("click", () => addBatchPeriodRow());
elements.batchPeriodsForm.addEventListener("submit", saveBatchPeriods);
document.querySelector("#closeTeacherShareBtn").addEventListener("click", closeTeacherShare);
document.querySelector("#cancelTeacherShareBtn").addEventListener("click", closeTeacherShare);
document.querySelector("#closeBatchBtn").addEventListener("click", () => elements.batchDialog.close());
document.querySelector("#cancelBatchBtn").addEventListener("click", () => elements.batchDialog.close());
document.querySelector("#closeRoomBtn").addEventListener("click", () => elements.roomDialog.close());
document.querySelector("#cancelRoomBtn").addEventListener("click", () => elements.roomDialog.close());
document.querySelector("#closeTeacherBtn").addEventListener("click", () => elements.teacherDialog.close());
document.querySelector("#cancelTeacherBtn").addEventListener("click", () => elements.teacherDialog.close());
document.querySelector("#shareTeacherScheduleBtn").addEventListener("click", shareTeacherSchedules);
document.querySelector("#shareStudentScheduleBtn").addEventListener("click", shareStudentGroupSchedule);
document.querySelector("#exportWeeklyScheduleBtn").addEventListener("click", exportWeeklySchedule);
document.querySelector("#exportTeacherMonthlyBtn").addEventListener("click", exportMonthlyTeacherClasses);
document.querySelector("#exportBatchMonthlyBtn").addEventListener("click", exportMonthlyBatchClasses);
document.querySelector("#downloadScheduleTemplateBtn").addEventListener("click", downloadScheduleTemplate);
document.querySelector("#uploadScheduleBtn").addEventListener("click", () => document.querySelector("#scheduleUploadInput").click());
document.querySelector("#scheduleUploadInput").addEventListener("change", importScheduleTemplate);
document.querySelector("#copyDayScheduleBtn").addEventListener("click", copySelectedDaySchedule);
document.querySelector("#deleteWeekScheduleBtn").addEventListener("click", deleteSelectedWeekSchedules);
document.querySelector("#welcomeSettingsBtn").addEventListener("click", openSettings);
document.querySelector("#closeSettingsBtn").addEventListener("click", closeSettings);
document.querySelector("#cancelSettingsBtn").addEventListener("click", closeSettings);
document.querySelector("#exportBtn").addEventListener("click", exportCsv);
document.querySelector("#closeLoginBtn").addEventListener("click", closeLogin);
document.querySelector("#cancelLoginBtn").addEventListener("click", closeLogin);
document.querySelector("#closeLoginManagerBtn").addEventListener("click", closeLoginManager);
document.querySelector("#cancelLoginManagerBtn").addEventListener("click", closeLoginManager);
elements.searchInput.addEventListener("input", () => {
  render();
  if (activeDesk === "scheduler") {
    renderSchedulerMasters();
    renderSchedules();
  }
});
elements.sortSelect.addEventListener("change", render);
elements.reportDate.addEventListener("change", updateReportPreview);
elements.admissionDateFilter.addEventListener("change", renderFeeFollowup);
elements.admissionMonthFilter.addEventListener("change", renderFeeFollowup);
elements.scheduleDate.addEventListener("change", renderSchedules);
document.querySelector("#materialFolderForm").addEventListener("submit", createMaterialFolder);
document.querySelector("#materialUploadForm").addEventListener("submit", uploadStudyMaterial);
setupMaterialDropZone();
document.querySelector("#phone").addEventListener("input", updateDuplicateStudentWarning);
elements.form.addEventListener("submit", saveLead);
elements.demoScheduleForm.addEventListener("submit", saveDemoSchedule);
elements.enrollmentForm.addEventListener("submit", saveEnrollmentDetails);
elements.studentForm.addEventListener("submit", saveStudentRecord);
elements.idCardForm.addEventListener("submit", saveIdCard);
elements.scheduleForm.addEventListener("submit", saveSchedule);
elements.teacherShareForm.addEventListener("submit", sendSelectedTeacherSchedule);
document.querySelector("#batchForm").addEventListener("submit", saveBatch);
document.querySelector("#roomForm").addEventListener("submit", saveRoom);
document.querySelector("#teacherForm").addEventListener("submit", saveTeacher);
elements.settingsForm.addEventListener("submit", saveSettings);
elements.loginForm.addEventListener("submit", loginUser);
elements.loginManagerForm.addEventListener("submit", saveAccessUser);
elements.deleteBtn.addEventListener("click", deleteLead);
document.querySelector("#deleteStudentBtn").addEventListener("click", deleteStudentRecord);
document.querySelector("#deleteScheduleBtn").addEventListener("click", deleteSchedule);
document.querySelector("#deleteBatchBtn").addEventListener("click", deleteBatch);
document.querySelector("#deleteRoomBtn").addEventListener("click", deleteRoom);
document.querySelector("#deleteTeacherBtn").addEventListener("click", deleteTeacher);
document.querySelector("#teacherName").addEventListener("change", fillTeacherPhoneFromMaster);
document.querySelector("#shareTeacherName").addEventListener("change", updateTeacherSharePreview);
document.querySelector("#shareScheduleType").addEventListener("change", updateTeacherSharePreview);
["fees", "totalFee", "discount", "feeDeposit", "monthlyFee", "monthlyFeeDeposit"].forEach((id) => {
  document.querySelector(`#${id}`).addEventListener("input", updatePendingFeeField);
});
document.querySelector("#feePlan").addEventListener("change", updatePendingFeeField);

document.querySelectorAll(".filter").forEach((button) => {
  if (button.dataset.feeFilter) return;
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-filter]").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    activeFilter = button.dataset.filter;
    render();
  });
});

document.querySelectorAll("[data-fee-filter]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-fee-filter]").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    activeFeeFilter = button.dataset.feeFilter;
    renewalFilter = "all";
    renderFeeFollowup();
  });
});

document.querySelectorAll("[data-renewal]").forEach(button => {
  button.addEventListener("click", () => {
    renewalFilter = button.dataset.renewal;
    renderFeeFollowup();
  });
});

document.querySelectorAll("[data-report]").forEach((button) => {
  button.addEventListener("click", () => shareDailyReport(button.dataset.report));
});

setupPhotoCropCanvas();
render();
renderSchedules();
renderSchedulerMasters();
showLandingScreen();
updateReportPreview();
updateSyncStatus(
  supabaseClient
    ? "Online sync configured. Checking Supabase..."
    : "Online sync not connected. Check supabase-config.js.",
  supabaseClient ? "ok" : "error"
);
syncFromSupabase();
syncSchedulesFromSupabase();
syncMastersFromSupabase();
syncStudyMaterialsFromSupabase();
syncAccessUsersFromSupabase();

function loadLeads() {
  const saved = localStorage.getItem(storageKey);
  if (!saved) return [];

  try {
    const parsed = JSON.parse(saved);
    let changed = false;
    parsed.forEach((lead) => {
      if (!lead.studentId) {
        lead.studentId = generateStudentId(lead.createdAt || new Date().toISOString(), parsed);
        changed = true;
      }
    });
    if (changed) localStorage.setItem(storageKey, JSON.stringify(parsed));
    return parsed;
  } catch {
    return [];
  }
}

function loadSchedules() {
  const saved = localStorage.getItem(scheduleStorageKey);
  if (!saved) return [];

  try {
    return JSON.parse(saved);
  } catch {
    return [];
  }
}

function loadSchedulerMasters() {
  const saved = localStorage.getItem(schedulerMastersStorageKey);
  if (!saved) return { batches: [], rooms: [], teachers: [] };

  try {
    return { batches: [], rooms: [], teachers: [], ...JSON.parse(saved) };
  } catch {
    return { batches: [], rooms: [], teachers: [] };
  }
}

function loadStudyMaterials() {
  const saved = localStorage.getItem(studyMaterialStorageKey);
  if (!saved) return { folders: [], files: [] };

  try {
    const parsed = JSON.parse(saved);
    return {
      folders: Array.isArray(parsed.folders) ? parsed.folders : [],
      files: Array.isArray(parsed.files) ? parsed.files : []
    };
  } catch {
    return { folders: [], files: [] };
  }
}

function loadAccessUsers() {
  const saved = localStorage.getItem(accessUsersStorageKey);
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length) return parsed;
    } catch {
      // Use defaults below.
    }
  }

  const defaults = [
    { id: createId(), name: "Admin", loginId: "admin", password: "admin123", role: "admin", desks: ["enquiry", "demo", "admission", "student", "books", "scheduler", "material"] },
    { id: createId(), name: "Enquiry Staff", loginId: "enquiry", password: "enquiry123", role: "employee", desks: ["enquiry"] },
    { id: createId(), name: "Admission Staff", loginId: "admission", password: "admission123", role: "employee", desks: ["admission"] },
    { id: createId(), name: "Student Staff", loginId: "student", password: "student123", role: "employee", desks: ["student", "books"] },
    { id: createId(), name: "Scheduler Staff", loginId: "scheduler", password: "scheduler123", role: "employee", desks: ["scheduler"] },
    { id: createId(), name: "Material Staff", loginId: "material", password: "material123", role: "employee", desks: ["material"] }
  ];
  if (isKapoorthala) defaults.splice(1);
  localStorage.setItem(accessUsersStorageKey, JSON.stringify(defaults));
  return defaults;
}

function loadCurrentUser() {
  const loginId = localStorage.getItem(currentUserStorageKey);
  if (!loginId) return null;
  return accessUsers.find((user) => user.loginId === loginId) || null;
}

function persist() {
  localStorage.setItem(storageKey, JSON.stringify(leads));
  saveLeadsToSupabase();
}

function persistSchedules() {
  localStorage.setItem(scheduleStorageKey, JSON.stringify(schedules));
  saveSchedulesToSupabase();
}

function persistSchedulerMasters() {
  localStorage.setItem(schedulerMastersStorageKey, JSON.stringify(schedulerMasters));
  saveMastersToSupabase();
}

function persistStudyMaterials() {
  localStorage.setItem(studyMaterialStorageKey, JSON.stringify(studyMaterials));
  saveStudyMaterialsToSupabase();
}

async function syncFromSupabase() {
  if (!supabaseClient) return;

  updateSyncStatus("Connecting to Supabase...", "ok");
  const { data, error } = await selectCenterRows(supabaseTable, "data")
    .order("updated_at", { ascending: false });

  if (error) {
    console.warn("Supabase load failed. Using local browser data.", error);
    updateSyncStatus(`Supabase load failed: ${error.message}`, "error");
    return;
  }

  const remoteLeads = (data || []).map((row) => row.data).filter(Boolean);
  if (!remoteLeads.length) {
    if (leads.length) await saveLeadsToSupabase();
    else updateSyncStatus("Supabase connected. No records yet.", "ok");
    return;
  }

  leads = remoteLeads;
  localStorage.setItem(storageKey, JSON.stringify(leads));
  updateSyncStatus(`Supabase connected. ${leads.length} records loaded.`, "ok");
  render();
}

async function saveLeadsToSupabase(records = leads) {
  if (!supabaseClient) return;

  const rows = records.map((lead) => ({
    id: lead.id,
    student_id: lead.studentId || null,
    data: lead,
    updated_at: new Date().toISOString()
  }));

  const { error } = await upsertCenterRows(supabaseTable, rows);
  if (error) {
    console.warn("Supabase save failed. Data is still saved in this browser.", error);
    updateSyncStatus(`Supabase save failed: ${error.message}`, "error");
  } else {
    updateSyncStatus(`Supabase saved. ${rows.length} records online.`, "ok");
  }
}

async function deleteLeadFromSupabase(id) {
  if (!supabaseClient) return;

  const { error } = await supabaseClient.from(supabaseTable).delete().eq("id", prefix + id);
  if (error) {
    console.warn("Supabase delete failed. Local delete is complete.", error);
    updateSyncStatus(`Supabase delete failed: ${error.message}`, "error");
  } else {
    updateSyncStatus("Supabase record deleted.", "ok");
  }
}

async function syncSchedulesFromSupabase() {
  if (!supabaseClient) return;

  const { data, error } = await selectCenterRows(supabaseScheduleTable, "data")
    .order("class_date", { ascending: true });

  if (error) {
    console.warn("Supabase schedule load failed. Using local schedule data.", error);
    return;
  }

  const remoteSchedules = (data || []).map((row) => row.data).filter(Boolean);
  if (!remoteSchedules.length) {
    await saveSchedulesToSupabase();
    return;
  }

  schedules = remoteSchedules;
  localStorage.setItem(scheduleStorageKey, JSON.stringify(schedules));
  renderSchedules();
  if (activeDesk === "monitor" && trackView === "attendance") renderMonitor();
}

async function saveSchedulesToSupabase() {
  if (!supabaseClient || !schedules.length) return;

  const rows = schedules.map((schedule) => ({
    id: schedule.id,
    class_date: schedule.classDate || null,
    teacher_name: schedule.teacherName || null,
    data: schedule,
    updated_at: new Date().toISOString()
  }));

  const { error } = await upsertCenterRows(supabaseScheduleTable, rows);
  if (error) {
    console.warn("Supabase schedule save failed. Schedule is still saved in this browser.", error);
  }
}

async function deleteScheduleFromSupabase(id) {
  if (!supabaseClient) return;

  const { error } = await supabaseClient.from(supabaseScheduleTable).delete().eq("id", prefix + id);
  if (error) {
    console.warn("Supabase schedule delete failed. Local delete is complete.", error);
  }
}

async function syncMastersFromSupabase() {
  if (!supabaseClient) return;

  const { data, error } = await selectCenterRows(supabaseMasterTable, "master_type,data")
    .in("master_type", ["batch", "room", "teacher"]);

  if (error) {
    console.warn("Supabase master load failed. Using local master data.", error);
    return;
  }

  if (!data?.length) {
    await saveMastersToSupabase();
    return;
  }

  schedulerMasters = {
    batches: data.filter((row) => row.master_type === "batch").map((row) => row.data),
    rooms: data.filter((row) => row.master_type === "room").map((row) => row.data),
    teachers: data.filter((row) => row.master_type === "teacher").map((row) => row.data)
  };
  localStorage.setItem(schedulerMastersStorageKey, JSON.stringify(schedulerMasters));
  renderSchedulerMasters();
  renderSchedules();
  if (activeDesk === "monitor") renderMonitor();
}

async function saveMastersToSupabase() {
  if (!supabaseClient) return;

  const rows = [
    ...schedulerMasters.batches.map((item) => ({ id: item.id, master_type: "batch", data: item, updated_at: new Date().toISOString() })),
    ...schedulerMasters.rooms.map((item) => ({ id: item.id, master_type: "room", data: item, updated_at: new Date().toISOString() })),
    ...schedulerMasters.teachers.map((item) => ({ id: item.id, master_type: "teacher", data: item, updated_at: new Date().toISOString() }))
  ];
  if (!rows.length) return;

  const { error } = await upsertCenterRows(supabaseMasterTable, rows);
  if (error) console.warn("Supabase master save failed. Master data is still saved in this browser.", error);
}

async function deleteMasterFromSupabase(id) {
  if (!supabaseClient) return;
  const { error } = await supabaseClient.from(supabaseMasterTable).delete().eq("id", prefix + id);
  if (error) console.warn("Supabase master delete failed. Local delete is complete.", error);
}

async function syncStudyMaterialsFromSupabase() {
  if (!supabaseClient) return;

  const { data, error } = await selectCenterRows(supabaseMasterTable, "master_type,data")
    .in("master_type", ["material_folder", "material_file"]);

  if (error) {
    console.warn("Supabase material load failed. Using local material data.", error);
    return;
  }

  if (!data?.length) {
    await saveStudyMaterialsToSupabase();
    return;
  }

  studyMaterials = {
    folders: data.filter((row) => row.master_type === "material_folder").map((row) => row.data),
    files: data.filter((row) => row.master_type === "material_file").map((row) => row.data)
  };
  localStorage.setItem(studyMaterialStorageKey, JSON.stringify(studyMaterials));
  renderMaterialDesk();
}

async function saveStudyMaterialsToSupabase() {
  if (!supabaseClient) return;

  const rows = [
    ...studyMaterials.folders.map((item) => ({ id: item.id, master_type: "material_folder", data: item, updated_at: new Date().toISOString() })),
    ...studyMaterials.files.map((item) => ({ id: item.id, master_type: "material_file", data: item, updated_at: new Date().toISOString() }))
  ];
  if (!rows.length) return;

  const { error } = await upsertCenterRows(supabaseMasterTable, rows);
  if (error) {
    console.warn("Supabase material save failed. Material list is still saved in this browser.", error);
    updateMaterialStatus(`Material save failed: ${error.message}`, "error");
  }
}

async function deleteMaterialMetadataFromSupabase(id) {
  if (!supabaseClient) return;
  const { error } = await supabaseClient.from(supabaseMasterTable).delete().eq("id", prefix + id);
  if (error) console.warn("Supabase material delete failed. Local delete is complete.", error);
}

async function syncAccessUsersFromSupabase() {
  if (!supabaseClient) return;

  const { data, error } = await selectCenterRows(supabaseMasterTable, "data")
    .eq("master_type", "access_user");

  if (error) {
    console.warn("Supabase access user load failed. Using local login IDs.", error);
    return;
  }

  if (!data?.length) {
    await saveAccessUsersToSupabase();
    return;
  }

  accessUsers = data.map((row) => row.data).filter(Boolean);
  localStorage.setItem(accessUsersStorageKey, JSON.stringify(accessUsers));
  currentUser = loadCurrentUser();
}

async function saveAccessUsersToSupabase() {
  if (!supabaseClient) return;

  const rows = accessUsers.map((user) => ({
    id: user.id,
    master_type: "access_user",
    data: user,
    updated_at: new Date().toISOString()
  }));

  const { error } = await upsertCenterRows(supabaseMasterTable, rows);
  if (error) console.warn("Supabase login ID save failed. Login IDs are still saved in this browser.", error);
}

async function deleteAccessUserFromSupabase(id) {
  if (!supabaseClient) return;
  const { error } = await supabaseClient.from(supabaseMasterTable).delete().eq("id", prefix + id);
  if (error) console.warn("Supabase login ID delete failed. Local delete is complete.", error);
}

function updateSyncStatus(message, type) {
  if (!elements.syncStatus) return;
  elements.syncStatus.textContent = message;
  elements.syncStatus.classList.toggle("ok", type === "ok");
  elements.syncStatus.classList.toggle("error", type === "error");
}

function loadSettings() {
  const saved = localStorage.getItem(settingsKey);
  if (!saved) return defaultSettings;

  try {
    return { ...defaultSettings, ...JSON.parse(saved) };
  } catch {
    return defaultSettings;
  }
}

function persistSettings() {
  localStorage.setItem(settingsKey, JSON.stringify(settings));
}

function render() {
  if (activeDesk === "monitor") renderMonitor();
  renderMetrics();
  updateReportPreview();
  renderFeeFollowup();
  renderStudentDesk();
  renderBooksDesk();
  renderMaterialDesk();
  const visible = getVisibleLeads();
  elements.resultText.textContent = `${visible.length} record${visible.length === 1 ? "" : "s"} shown`;

  if (!visible.length) {
    elements.leadList.innerHTML = `<div class="empty-state">No matching records</div>`;
    return;
  }

  elements.leadList.innerHTML = visible.map(renderLeadCard).join("");
  document.querySelectorAll("[data-lead-detail]").forEach((row) => {
    row.addEventListener("click", (event) => {
      if (event.target.closest("button")) return;
      openLeadDetail(row.dataset.leadDetail);
    });
  });
  document.querySelectorAll("[data-edit]").forEach((button) => {
    button.addEventListener("click", () => openStudentEditFromAnyDesk(button.dataset.edit));
  });
  document.querySelectorAll("[data-advance]").forEach((button) => {
    button.addEventListener("click", () => advanceLead(button.dataset.advance));
  });
  document.querySelectorAll("[data-next-demo]").forEach((button) => {
    button.addEventListener("click", () => openDemoScheduleForm(button.dataset.nextDemo, "append"));
  });
  document.querySelectorAll("[data-demo-fill]").forEach((button) => {
    button.addEventListener("click", () => openDemoScheduleForm(button.dataset.demoFill));
  });
  document.querySelectorAll("[data-whatsapp]").forEach((button) => {
    button.addEventListener("click", () => sendWelcomeWhatsApp(button.dataset.whatsapp));
  });
  document.querySelectorAll("[data-demo-message]").forEach((button) => {
    button.addEventListener("click", () => sendDemoWhatsApp(button.dataset.demoMessage));
  });
  document.querySelectorAll("[data-fee-receipt]").forEach((button) => {
    button.addEventListener("click", () => openFeeReceipt(button.dataset.feeReceipt));
  });
}

function showLandingScreen() {
  cards.lock();
  tracking.replaceChildren();
  trackView = "fees";
  document.body.classList.add("landing-mode");
  activeDesk = "";
}

function requestDeskAccess(desk) {
  if (currentUser && canAccessDesk(currentUser, desk)) {
    switchDesk(desk);
    return;
  }

  document.querySelector("#loginTargetDesk").value = desk;
  document.querySelector("#loginDeskTitle").textContent = `${getDeskLabel(desk)} Login`;
  elements.loginForm.reset();
  elements.loginDialog.showModal();
  document.querySelector("#loginId").focus();
}

function loginUser(event) {
  event.preventDefault();
  const desk = document.querySelector("#loginTargetDesk").value;
  const loginId = document.querySelector("#loginId").value.trim();
  const password = document.querySelector("#loginPassword").value;
  const user = accessUsers.find((item) => item.loginId.toLowerCase() === loginId.toLowerCase() && item.password === password);

  if (!user) {
    alert("Login ID ya password galat hai.");
    return;
  }

  if (!canAccessDesk(user, desk)) {
    alert("Is employee ko is desk ki permission nahi hai.");
    return;
  }

  currentUser = user;
  shareCode = "";
  localStorage.setItem(currentUserStorageKey, user.loginId);
  closeLogin();
  switchDesk(desk);
}

function closeLogin() {
  elements.loginDialog.close();
}

function logoutUser() {
  shareCode = "";
  savedReceiptCode = "";
  resetReceiptLink();
  currentUser = null;
  localStorage.removeItem(currentUserStorageKey);
  showLandingScreen();
}

function canAccessDesk(user, desk) {
  return user?.role === "admin" ||
    user?.desks?.includes(desk) ||
    ((desk === "enquiry" || desk === "demo") && user?.desks?.includes("admission")) ||
    (desk === "demo" && user?.desks?.includes("enquiry"));
}

function getDeskLabel(desk) {
  const labels = {
    enquiry: "Enquiry Desk",
    demo: "Demo Desk",
    admission: "Admission Desk",
    student: "Student Desk",
    books: "Books Distribution",
    monitor: "Student & Fee Monitoring Desk",
    scheduler: "Scheduler Desk",
    material: "Study Material"
  };
  return labels[desk] || "Desk";
}

function openLoginManager() {
  if (currentUser?.role !== "admin") {
    alert("Only admin can create login IDs.");
    return;
  }
  elements.loginManagerForm.reset();
  renderLoginUserList();
  elements.loginManagerDialog.showModal();
}

function closeLoginManager() {
  elements.loginManagerDialog.close();
}

function saveAccessUser(event) {
  event.preventDefault();
  const loginId = document.querySelector("#employeeLoginId").value.trim();
  const desks = [...document.querySelectorAll("#loginManagerForm .permission-grid input:checked")].map((input) => input.value);
  if (!desks.length) {
    alert("At least one desk permission select karein.");
    return;
  }

  const existing = accessUsers.find((user) => user.loginId.toLowerCase() === loginId.toLowerCase());
  const user = {
    id: existing?.id || createId(),
    name: document.querySelector("#employeeName").value.trim(),
    loginId,
    password: document.querySelector("#employeePassword").value,
    role: existing?.role === "admin" ? "admin" : "employee",
    desks: existing?.role === "admin" ? ["enquiry", "demo", "admission", "student", "books", "scheduler", "material"] : desks
  };

  if (existing) {
    accessUsers = accessUsers.map((item) => item.id === existing.id ? user : item);
  } else {
    accessUsers.push(user);
  }

  persistAccessUsers();
  elements.loginManagerForm.reset();
  renderLoginUserList();
}

function renderLoginUserList() {
  const container = document.querySelector("#loginUserList");
  container.innerHTML = accessUsers.map((user) => `
    <div class="login-user-row">
      <div>
        <strong>${escapeHtml(user.name)}</strong>
        <span>${escapeHtml(user.loginId)} | ${user.role === "admin" ? "All desks" : user.desks.map(getDeskLabel).join(", ")}</span>
      </div>
      ${user.role !== "admin" ? `<button class="small-button danger-lite" data-delete-login="${user.id}" type="button">Delete</button>` : ""}
    </div>
  `).join("");

  container.querySelectorAll("[data-delete-login]").forEach((button) => {
    button.addEventListener("click", () => deleteAccessUser(button.dataset.deleteLogin));
  });
}

function deleteAccessUser(id) {
  const user = accessUsers.find((item) => item.id === id);
  if (!user || user.role === "admin") return;
  if (!confirm(`Delete login ID ${user.loginId}?`)) return;
  accessUsers = accessUsers.filter((item) => item.id !== id);
  persistAccessUsers();
  deleteAccessUserFromSupabase(id);
  renderLoginUserList();
}

function persistAccessUsers() {
  localStorage.setItem(accessUsersStorageKey, JSON.stringify(accessUsers));
  saveAccessUsersToSupabase();
}

function switchDesk(desk) {
  if (!currentUser || !canAccessDesk(currentUser, desk)) {
    requestDeskAccess(desk);
    return;
  }
  document.body.classList.remove("landing-mode");
  activeDesk = desk;
  document.querySelectorAll(".enquiry-desk").forEach((section) => section.classList.toggle("hidden", desk !== "enquiry"));
  document.querySelectorAll(".pipeline-desk").forEach((section) => section.classList.toggle("hidden", desk !== "enquiry" && desk !== "demo"));
  document.querySelectorAll(".admission-desk").forEach((section) => section.classList.toggle("hidden", desk !== "admission"));
  document.querySelectorAll(".student-desk").forEach((section) => section.classList.toggle("hidden", desk !== "student"));
  document.querySelectorAll(".books-desk").forEach((section) => section.classList.toggle("hidden", desk !== "books"));
  document.querySelectorAll(".scheduler-desk").forEach((section) => section.classList.toggle("hidden", desk !== "scheduler"));
  document.querySelectorAll(".material-desk").forEach((section) => section.classList.toggle("hidden", desk !== "material"));
  document.querySelector("#enquiryDeskBtn").classList.toggle("active", desk === "enquiry");
  document.querySelector("#demoDeskBtn").classList.toggle("active", desk === "demo");
  document.querySelector("#admissionDeskBtn").classList.toggle("active", desk === "admission");
  document.querySelector("#studentDeskBtn").classList.toggle("active", desk === "student");
  document.querySelector("#booksDeskBtn").classList.toggle("active", desk === "books");
  document.querySelector("#schedulerDeskBtn").classList.toggle("active", desk === "scheduler");
  document.querySelector("#materialDeskBtn").classList.toggle("active", desk === "material");
  document.querySelector(".topbar h1").textContent = getDeskLabel(desk);
  monitor.classList.toggle("hidden", desk !== "monitor");
  if (desk === "monitor") {
    elements.searchInput.value = "";
    monDate.value = monDate.max = todayPlus(0);
    if (trackView === "attendance" || trackView === "absence") refreshHistory();
    else loadRegister();
  }
  document.querySelector("#newLeadBtn").hidden = desk !== "enquiry";
  document.querySelector("#exportBtn").hidden = desk !== "enquiry" && desk !== "demo";
  document.querySelector("#welcomeSettingsBtn").hidden = ["student","books","material","monitor"].includes(desk);
  document.querySelector("#loginManagerBtn").hidden = currentUser?.role !== "admin";
  if (desk === "enquiry" || desk === "demo" || desk === "admission") {
    render();
  }
  if (desk === "student") {
    renderStudentDesk();
  }
  if (desk === "books") {
    renderBooksDesk();
  }
  if (desk === "material") {
    renderMaterialDesk();
  }
  if (desk === "scheduler") {
    renderSchedulerMasters();
    renderSchedules();
  }
}

function openStudentEditFromAnyDesk(id) {
  const lead = leads.find((item) => item.id === id);
  if (lead?.studentDeskOnly) {
    openStudentForm(id);
    return;
  }
  openForm(id);
}

function renderSchedulerMasters() {
  renderMasterList("batch");
  renderMasterList("room");
  renderMasterList("teacher");
  populateScheduleOptions();
}

function renderMasterList(type) {
  const config = getMasterConfig(type);
  const search = getDeskSearch();
  const items = schedulerMasters[config.collection].filter((item) => {
    if (!search) return true;
    return [item[config.nameField], getMasterSummary(type, item)].join(" ").toLowerCase().includes(search);
  });
  const container = elements[config.listElement];
  if (!items.length) {
    container.innerHTML = `<div class="empty-compact">No ${config.labelPlural} ${search ? "found" : "saved"}</div>`;
    return;
  }

  container.innerHTML = items.map((item) => `
    <button class="master-row" data-master-type="${type}" data-master-id="${item.id}" type="button">
      <strong>${escapeHtml(item[config.nameField])}</strong>
      <span>${escapeHtml(getMasterSummary(type, item))}</span>
    </button>
  `).join("");

  container.querySelectorAll("[data-master-id]").forEach((button) => {
    button.addEventListener("click", () => {
      if (type === "batch") openBatchForm(button.dataset.masterId);
      if (type === "room") openRoomForm(button.dataset.masterId);
      if (type === "teacher") openTeacherForm(button.dataset.masterId);
    });
  });
}

function getMasterConfig(type) {
  const configs = {
    batch: { collection: "batches", listElement: "batchList", nameField: "batchName", labelPlural: "batches" },
    room: { collection: "rooms", listElement: "roomList", nameField: "roomName", labelPlural: "classes" },
    teacher: { collection: "teachers", listElement: "teacherList", nameField: "teacherName", labelPlural: "teachers" }
  };
  return configs[type];
}

function getMasterSummary(type, item) {
  if (type === "batch") return `${item.batchStudentCount || 0} students | ${formatTime(item.batchStartTime)}${item.batchEndTime ? ` - ${formatTime(item.batchEndTime)}` : ""}`;
  if (type === "room") return `${item.roomCapacity || 0} sitting capacity`;
  return `${item.teacherSubject || "Subject not set"} | ${item.teacherPhone || "No mobile"}`;
}

function renderFeeFollowup() {
  const enrolled = getFeeDeskLeads().filter((lead) => leadMatchesSearch(lead));
  const monthly = enrolled.filter((lead) => isMonthlyFeeStudent(lead));
  const dueSoon = enrolled.filter((lead) => isFeeDueSoon(lead));
  const overdue = enrolled.filter((lead) => isFeeOverdue(lead));
  const pending = enrolled.filter((lead) => hasFeePending(lead));
  const pendingTotal = pending.reduce((total, lead) => total + getPendingFee(lead), 0);
  const visible = getVisibleAdmissionLeads(enrolled);

  elements.feeSummaryText.textContent = enrolled.length
    ? `${pending.length} pending | ${overdue.length} overdue | ${dueSoon.length} due in 2 days | ${monthly.length} monthly | Rs ${pendingTotal.toLocaleString("en-IN")} pending`
    : "No pending fee students";
  const filters = document.querySelector("#monthlyFilters");
  filters.classList.toggle("hidden",activeFeeFilter !== "monthly");
  if (activeFeeFilter === "monthly") {
    const counts = {all:monthly.length, expired:0, soon:0};
    for (const lead of monthly) {
      const state = renewalState(lead);
      if (state) counts[state]++;
    }
    filters.querySelectorAll("[data-renewal]").forEach(button => {
      const state = button.dataset.renewal;
      button.classList.toggle("active",renewalFilter === state);
      button.setAttribute("aria-pressed",String(renewalFilter === state));
      button.querySelector("span").textContent = counts[state];
    });
    elements.feeSummaryText.textContent = monthly.length + " monthly students";
  }
  renderAdmissionSideSummary(enrolled, visible);

  if (activeFeeFilter === "monthly" && !visible.length) {
    elements.feeList.innerHTML = '<div class="empty-state">No matching monthly students</div>';
    return;
  }
  if (!enrolled.length) {
    elements.feeList.innerHTML = `<div class="empty-state">No pending fee students. Full paid students are in Student Desk.</div>`;
    return;
  }

  if (!visible.length) {
    elements.feeList.innerHTML = `<div class="empty-state">No students in this fee segment</div>`;
    return;
  }

  elements.feeList.innerHTML = renderAdmissionGroups(visible);
  elements.feeList.querySelectorAll("[data-renewal-reminder]").forEach(button => {
    button.addEventListener("click", () => sendRenewalReminder(button.dataset.renewalReminder));
  });
  document.querySelectorAll("[data-fee-reminder]").forEach((button) => {
    button.addEventListener("click", () => sendFeeReminderWhatsApp(button.dataset.feeReminder));
  });
  document.querySelectorAll("[data-fee-edit]").forEach((button) => {
    button.addEventListener("click", () => openFeeEditDialog(button.dataset.feeEdit));
  });
  document.querySelectorAll("[data-fee-receipt]").forEach((button) => {
    button.addEventListener("click", () => openFeeReceipt(button.dataset.feeReceipt));
  });
  document.querySelectorAll("[data-fee-schedule]").forEach((button) => {
    button.addEventListener("click", () => openPendingFeeScheduleDialog(button.dataset.feeSchedule));
  });
  document.querySelectorAll("[data-admission-docs]").forEach((card) => {
    card.addEventListener("click", (event) => {
      if (event.target.closest("button")) return;
      openAdmissionDocs(card.dataset.admissionDocs);
    });
  });
}

function getVisibleAdmissionLeads(enrolled) {
  if (activeFeeFilter === "monthly") return enrolled.filter(lead => isMonthlyFeeStudent(lead) &&
    (renewalFilter === "all" || renewalState(lead) === renewalFilter));
  if (activeFeeFilter === "overdue") return enrolled.filter((lead) => isFeeOverdue(lead));
  if (activeFeeFilter === "dueSoon") return enrolled.filter((lead) => isFeeDueSoon(lead));
  if (activeFeeFilter === "monthWise") {
    const month = elements.admissionMonthFilter.value || todayPlus(0).slice(0, 7);
    return enrolled.filter((lead) => getAdmissionDate(lead).startsWith(month));
  }
  if (activeFeeFilter === "dateWise" && elements.admissionDateFilter.value) {
    return enrolled.filter((lead) => getAdmissionDate(lead) === elements.admissionDateFilter.value);
  }
  return enrolled;
}

function renderAdmissionGroups(items) {
  const renewalView = activeFeeFilter === "monthly" && renewalFilter !== "all";
  const groups = new Map();
  items.forEach((lead) => {
    const key = renewalView ? courseExpiry(lead) : activeFeeFilter === "monthly" ? "Monthly Fee Students" : activeFeeFilter === "overdue" ? "Pending Fees" : getAdmissionDate(lead);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(lead);
  });
  return [...groups.entries()]
    .sort(([left], [right]) => renewalView && renewalFilter === "soon" ? left.localeCompare(right) : right.localeCompare(left))
    .map(([key, groupItems]) => `
      <section class="admission-date-group">
        <div class="admission-date-head">
          <h3>${renewalView ? monthlyExpiryLabel(groupItems[0]) : activeFeeFilter === "monthly" || activeFeeFilter === "overdue" ? key : formatDate(key)}</h3>
          <span>${groupItems.length} student${groupItems.length === 1 ? "" : "s"}${groupItems.every(isMonthlyFeeStudent) ? "" : " | Rs " + formatMoney(groupItems.reduce((total, lead) => total + getPendingFee(lead), 0)) + " pending"}</span>
        </div>
        ${groupItems.sort((a, b) => (getFeeDueDate(a) || "").localeCompare(getFeeDueDate(b) || "") || a.studentName.localeCompare(b.studentName)).map(renderFeeCard).join("")}
      </section>
    `)
    .join("");
}

function renderAdmissionSideSummary(enrolled, visible) {
  const monthly = enrolled.filter((lead) => isMonthlyFeeStudent(lead));
  const overdue = enrolled.filter((lead) => isFeeOverdue(lead));
  const pendingTotal = visible.reduce((total, lead) => total + getPendingFee(lead), 0);
  const month = elements.admissionMonthFilter.value || todayPlus(0).slice(0, 7);
  const monthCount = enrolled.filter((lead) => getAdmissionDate(lead).startsWith(month)).length;
  if (activeFeeFilter === "monthly") {
    elements.admissionSideSummary.innerHTML = `
      <div><span>Monthly students</span><strong>${monthly.length}</strong></div>
      <div><span>Visible students</span><strong>${visible.length}</strong></div>`;
    return;
  }
  elements.admissionSideSummary.innerHTML = `
    <div><span>Visible</span><strong>${visible.length}</strong></div>
    <div><span>Pending Amount</span><strong>Rs ${pendingTotal.toLocaleString("en-IN")}</strong></div>
    <div><span>This Month</span><strong>${monthCount}</strong></div>
    <div><span>Pending Fees</span><strong>${overdue.length}</strong></div>
    <div><span>Monthly Fee</span><strong>${monthly.length}</strong></div>
  `;
}

function getAdmissionDate(lead) {
  return lead.enrolledDate || getDateOnly(lead.createdAt) || todayPlus(0);
}

function renderStudentDesk() {
  const students = getFullFeeAdmissionStudents().filter((lead) => leadMatchesSearch(lead));
  const totalFee = students.reduce((total, lead) => total + getMoney(lead.totalFee || lead.fees), 0);
  const totalDiscount = students.reduce((total, lead) => total + getMoney(lead.discount), 0);
  const totalDeposit = students.reduce((total, lead) => total + getMoney(lead.feeDeposit || lead.totalFee || lead.fees), 0);

  elements.studentSummaryText.textContent = students.length
    ? `${students.length} full fee student${students.length === 1 ? "" : "s"} | Total fee Rs ${totalFee.toLocaleString("en-IN")} | Discount Rs ${totalDiscount.toLocaleString("en-IN")} | Deposit Rs ${totalDeposit.toLocaleString("en-IN")}`
    : "No full fee admission students yet";

  if (!students.length) {
    elements.studentList.innerHTML = `<div class="empty-state">No full fee admission students yet</div>`;
    return;
  }

  elements.studentList.innerHTML = students.map(renderStudentCard).join("");
  document.querySelectorAll("[data-student-edit]").forEach((button) => {
    button.addEventListener("click", () => {
      const lead = leads.find((item) => item.id === button.dataset.studentEdit);
      if (lead?.studentDeskOnly) {
        openStudentForm(button.dataset.studentEdit);
        return;
      }
      openForm(button.dataset.studentEdit);
    });
  });
  document.querySelectorAll("[data-id-card]").forEach((button) => {
    button.addEventListener("click", () => openIdCard(button.dataset.idCard));
  });
  document.querySelectorAll("[data-student-receipt]").forEach((button) => {
    button.addEventListener("click", () => openFeeReceipt(button.dataset.studentReceipt));
  });
  document.querySelectorAll("[data-move-admission]").forEach((button) => {
    button.addEventListener("click", () => moveStudentBackToAdmissionDesk(button.dataset.moveAdmission));
  });
}

function renderStudentCard(lead) {
  const totalFee = getMoney(lead.totalFee || lead.fees);
  const discount = getMoney(lead.discount);
  const deposit = getMoney(lead.feeDeposit || totalFee - discount);

  return `
    <article class="lead-card student-card">
      <div>
        <div class="lead-title">
          <h3>${escapeHtml(lead.studentName)}</h3>
          <span class="student-id">ID ${escapeHtml(lead.studentId || "")}</span>
          <span class="status-pill status-enrolled">Full Fee</span>
          ${lead.idCardGenerated ? `<span class="status-pill status-demo">ID Card Generated</span>` : ""}
        </div>
        <div class="lead-meta">
          <span>${escapeHtml(lead.course)}</span>
          <span>${escapeHtml(lead.phone)}</span>
          ${lead.enrolledDate ? `<span>Enrolled: ${formatDate(lead.enrolledDate)}</span>` : ""}
          ${lead.idCardValidity ? `<span>Valid till: ${formatDate(lead.idCardValidity)}</span>` : ""}
          <span>Total: Rs ${totalFee.toLocaleString("en-IN")}</span>
          <span>Discount: Rs ${discount.toLocaleString("en-IN")}</span>
          <span>Deposit: Rs ${deposit.toLocaleString("en-IN")}</span>
        </div>
        <p class="lead-notes">${escapeHtml(lead.notes || "No notes added")}</p>
      </div>
      <div class="card-actions">
        <button class="small-button" data-student-receipt="${lead.id}" type="button">Receipt</button>
        <button class="small-button whatsapp-button" data-id-card="${lead.id}" type="button">${lead.idCardGenerated ? "View ID Card" : "ID Card"}</button>
        <button class="small-button" data-move-admission="${lead.id}" type="button">Move to Admission Desk</button>
        <button class="small-button" data-student-edit="${lead.id}" type="button">Edit</button>
      </div>
    </article>
  `;
}

function renderBooksDesk() {
  const students = getBooksDistributionStudents().filter((lead) => leadMatchesSearch(lead));
  const pendingTotal = students.reduce((total, lead) => total + getPendingFee(lead), 0);
  const monthlyCount = students.filter(isMonthlyFeeStudent).length;
  const paidCount = students.filter((lead) => !isMonthlyFeeStudent(lead) && isFeePaid(lead)).length;

  elements.booksSummaryText.textContent = students.length
    ? `${students.length} admitted student${students.length === 1 ? "" : "s"} | ${paidCount} full paid | ${monthlyCount} monthly | Pending Rs ${pendingTotal.toLocaleString("en-IN")}`
    : "No admitted students yet";

  if (!students.length) {
    elements.booksList.innerHTML = `<div class="empty-state">No admitted students found</div>`;
    return;
  }

  elements.booksList.innerHTML = students.map(renderBookStudentCard).join("");
  document.querySelectorAll("[data-book-detail]").forEach((card) => {
    card.addEventListener("click", () => openBookStudentDetail(card.dataset.bookDetail));
  });
}

function renderBookStudentCard(lead) {
  const pendingFee = getPendingFee(lead);
  const totalFee = getMoney(lead.totalFee || lead.fees || lead.monthlyFee);
  const deposit = getMoney(isMonthlyFeeStudent(lead) ? lead.monthlyFeeDeposit || lead.feeDeposit : lead.feeDeposit);
  const feeStatus = isMonthlyFeeStudent(lead) ? "Monthly" : pendingFee > 0 ? "Pending Fee" : "Full Paid";
  const statusClass = pendingFee > 0 || isMonthlyFeeStudent(lead) ? "status-demo" : "status-enrolled";
  const bookCount = getBookDistributionCount(lead);
  const studentPhoto = lead.studentPhoto
    ? `<img src="${lead.studentPhoto}" alt="${escapeHtml(lead.studentName)} photo" />`
    : `<span>${escapeHtml((lead.studentName || "S").slice(0, 1).toUpperCase())}</span>`;

  return `
    <article class="lead-card student-card clickable-card" data-book-detail="${lead.id}">
      <div>
        <div class="lead-title">
          <div class="admission-student-photo">${studentPhoto}</div>
          <h3>${escapeHtml(lead.studentName || "Student")}</h3>
          <span class="student-id">Roll No. ${escapeHtml(lead.studentId || "")}</span>
          <span class="status-pill ${statusClass}">${feeStatus}</span>
        </div>
        <div class="lead-meta">
          <span>${escapeHtml(lead.course || "")}</span>
          <span>${escapeHtml(lead.phone || "")}</span>
          ${lead.enrolledDate ? `<span>Admission: ${formatDate(lead.enrolledDate)}</span>` : ""}
          <span>Total: Rs ${totalFee.toLocaleString("en-IN")}</span>
          <span>Submitted: Rs ${deposit.toLocaleString("en-IN")}</span>
          <span>${isMonthlyFeeStudent(lead) ? monthlyExpiryLabel(lead) : "Pending: Rs " + pendingFee.toLocaleString("en-IN")}</span>
          <span>Books: ${bookCount}/${getBookDistributionSubjects().length}</span>
          ${getFeeDueDate(lead) ? `<span>Due: ${formatDate(getFeeDueDate(lead))}</span>` : ""}
        </div>
      </div>
    </article>
  `;
}

function openBookStudentDetail(id) {
  const lead = leads.find((item) => item.id === id);
  if (!lead) return;
  document.querySelector("#bookStudentTitle").textContent = lead.studentName || "Student Details";
  elements.bookStudentDetailBody.innerHTML = buildBookStudentDetailHtml(lead);
  bindBookDistributionButtons(lead.id);
  elements.bookStudentDialog.showModal();
}

function closeBookStudentDetail() {
  elements.bookStudentDialog.close();
}

function buildBookStudentDetailHtml(lead) {
  const pendingFee = getPendingFee(lead);
  const totalFee = getMoney(lead.totalFee || lead.fees || lead.monthlyFee);
  const discount = getMoney(lead.discount);
  const deposit = getMoney(isMonthlyFeeStudent(lead) ? lead.monthlyFeeDeposit || lead.feeDeposit : lead.feeDeposit);
  const payable = Math.max(totalFee - discount, 0);
  const studentPhoto = lead.studentPhoto
    ? `<img class="book-detail-photo" src="${lead.studentPhoto}" alt="${escapeHtml(lead.studentName)} photo" />`
    : `<div class="book-detail-photo placeholder">${escapeHtml((lead.studentName || "S").slice(0, 1).toUpperCase())}</div>`;

  return `
    <section class="book-detail-hero">
      ${studentPhoto}
      <div>
        <h3>${escapeHtml(lead.studentName || "Student")}</h3>
        <p>${escapeHtml(lead.course || "Course not added")}</p>
        <span class="status-pill ${pendingFee > 0 || isMonthlyFeeStudent(lead) ? "status-demo" : "status-enrolled"}">${escapeHtml(getBooksFeeStatus(lead))}</span>
      </div>
    </section>

    <section class="book-detail-section">
      <h3>Student Information</h3>
      <div class="book-detail-grid">
        ${bookDetailField("Roll No.", lead.studentId)}
        ${bookDetailField("Gender", formatGender(lead.gender))}
        ${bookDetailField("Parent name", lead.parentName)}
        ${bookDetailField("Student phone", lead.phone)}
        ${bookDetailField("Parent phone", lead.parentPhone)}
        ${bookDetailField("Source", lead.source)}
        ${bookDetailField("Counsellor", lead.counsellor)}
        ${bookDetailField("Admission date", lead.enrolledDate ? formatDate(lead.enrolledDate) : "")}
        ${bookDetailField("Validity", getValidityDisplay(lead))}
        ${bookDetailField("Aadhaar", lead.aadhaarNumber)}
        ${bookDetailField("Remark", lead.notes)}
      </div>
    </section>

    <section class="book-detail-section">
      <h3>Books Given</h3>
      <div class="book-check-grid">
        ${buildBookDistributionButtons(lead)}
      </div>
    </section>

    <section class="book-detail-section">
      <h3>Fee Summary</h3>
      <div class="book-detail-grid">
        ${bookDetailField("Fee plan", isMonthlyFeeStudent(lead) ? "Monthly" : "Full fee")}
        ${bookDetailField("Total fee", `Rs ${totalFee.toLocaleString("en-IN")}`)}
        ${bookDetailField("Discount", `Rs ${discount.toLocaleString("en-IN")}`)}
        ${bookDetailField("Payable", `Rs ${payable.toLocaleString("en-IN")}`)}
        ${bookDetailField("Submitted", `Rs ${deposit.toLocaleString("en-IN")}`)}
        ${isMonthlyFeeStudent(lead) ? bookDetailField("Validity", monthlyExpiryLabel(lead)) :
          bookDetailField("Pending", `Rs ${pendingFee.toLocaleString("en-IN")}`) +
          bookDetailField("Due date", getFeeDueDate(lead) ? formatDate(getFeeDueDate(lead)) : "")}
        ${bookDetailField("Payment mode", lead.paymentMode)}
        ${bookDetailField("Transaction ID", lead.transactionId)}
      </div>
    </section>

    <section class="book-detail-section">
      <h3>Fee Submission History</h3>
      <div class="book-payment-list">
        ${buildBookPaymentHistory(lead)}
      </div>
    </section>
  `;
}

function buildBookDistributionButtons(lead) {
  const issuedBooks = lead.bookDistribution || {};
  return getBookDistributionSubjects().map((book) => {
    const checked = Boolean(issuedBooks[book.key]);
    return `
      <button class="book-check ${checked ? "checked" : ""}" data-book-subject="${book.key}" type="button" aria-pressed="${checked}">
        <span class="book-check-box">${checked ? "✓" : ""}</span>
        <strong>${escapeHtml(book.label)}</strong>
      </button>
    `;
  }).join("");
}

function bindBookDistributionButtons(leadId) {
  elements.bookStudentDetailBody.querySelectorAll("[data-book-subject]").forEach((button) => {
    button.addEventListener("click", () => toggleBookDistribution(leadId, button.dataset.bookSubject));
  });
}

function toggleBookDistribution(leadId, subjectKey) {
  const lead = leads.find((item) => item.id === leadId);
  if (!lead) return;
  lead.bookDistribution = lead.bookDistribution && typeof lead.bookDistribution === "object" ? lead.bookDistribution : {};
  lead.bookDistribution[subjectKey] = !lead.bookDistribution[subjectKey];
  persist();
  elements.bookStudentDetailBody.innerHTML = buildBookStudentDetailHtml(lead);
  bindBookDistributionButtons(lead.id);
  renderBooksDesk();
}

function getBookDistributionSubjects() {
  return [
    { key: "math", label: "Math" },
    { key: "reasoning", label: "Reasoning" },
    { key: "gs", label: "G.S." },
    { key: "english", label: "English" }
  ];
}

function getBookDistributionCount(lead) {
  const issuedBooks = lead.bookDistribution || {};
  return getBookDistributionSubjects().filter((book) => issuedBooks[book.key]).length;
}

function bookDetailField(label, value) {
  return `
    <div>
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value || "Not added")}</strong>
    </div>
  `;
}

function buildBookPaymentHistory(lead) {
  const rows = [];
  const initialDeposit = isMonthlyFeeStudent(lead) ? getAdmissionPaymentAmount(lead) : getMoney(lead.feeDeposit);
  if (initialDeposit > 0) {
    rows.push({
      label: "Admission payment",
      amount: initialDeposit,
      date: lead.enrolledDate || getDateOnly(lead.createdAt),
      mode: lead.paymentMode,
      transactionId: lead.transactionId
    });
  }

  if (Array.isArray(lead.feePayments)) {
    lead.feePayments.forEach((payment, index) => {
      rows.push({
        label: `${isMonthlyFeeStudent(lead) ? "Monthly" : "Pending fee"} payment ${index + 1}`,
        amount: getMoney(payment.amount),
        date: payment.paymentDate,
        mode: payment.paymentMode,
        transactionId: payment.transactionId
      });
    });
  }

  if (!isMonthlyFeeStudent(lead) && Array.isArray(lead.pendingInstallments)) {
    lead.pendingInstallments
      .filter((item) => getMoney(item.amount) > 0 || item.date)
      .forEach((item, index) => {
        rows.push({
          label: `Scheduled pending fee ${index + 1}`,
          amount: getMoney(item.amount),
          date: item.date,
          mode: item.paymentMode,
          transactionId: item.transactionId,
          pending: true
        });
      });
  }

  if (!rows.length) return `<div class="empty-compact">No fee submission details added yet</div>`;

  return rows.map((row) => `
    <div class="book-payment-row">
      <div>
        <strong>${escapeHtml(row.label)}</strong>
        <span>${row.date ? formatDate(row.date) : "Date not added"}${row.mode ? ` | ${escapeHtml(row.mode)}` : ""}${row.transactionId ? ` | Txn: ${escapeHtml(row.transactionId)}` : ""}</span>
      </div>
      <b>${row.pending ? "Pending " : ""}Rs ${row.amount.toLocaleString("en-IN")}</b>
    </div>
  `).join("");
}

function getBooksFeeStatus(lead) {
  if (isMonthlyFeeStudent(lead)) return "Monthly Fee";
  return getPendingFee(lead) > 0 ? "Pending Fee" : "Full Paid";
}

function formatGender(value) {
  if (value === "boy") return "Boy";
  if (value === "girl") return "Girl";
  if (value === "other") return "Other / Not specified";
  return value || "";
}

function moveStudentBackToAdmissionDesk(id) {
  const lead = leads.find((item) => item.id === id);
  if (!lead) return;
  const monthlyFee = getMoney(lead.monthlyFee || lead.totalFee || lead.fees || lead.feeDeposit);
  lead.studentDeskOnly = false;
  lead.status = "enrolled";
  lead.feePlan = "monthly";
  lead.monthlyFee = String(monthlyFee);
  lead.monthlyFeeDeposit = "0";
  lead.validityType = "monthly";
  lead.validityDate = addMonths(admissionDay(lead) || todayPlus(0),1);
  lead.idCardValidity = lead.validityDate;
  clearMonthlyDues(lead);
  persist();
  render();
  switchDesk("admission");
}

function renderMaterialDesk() {
  const search = getDeskSearch();
  if (search) {
    renderMaterialSearchResults(search);
    populateMaterialFolderSelect();
    return;
  }
  const rootFolders = getMaterialChildFolders("");
  const folderCount = studyMaterials.folders.length;
  elements.materialSummaryText.textContent = folderCount
    ? `${folderCount} folder${folderCount === 1 ? "" : "s"} | ${studyMaterials.files.length} file${studyMaterials.files.length === 1 ? "" : "s"}`
    : "No folders created yet";

  populateMaterialFolderSelect();

  if (!rootFolders.length) {
    elements.materialList.innerHTML = `<div class="empty-state">Create your first folder for study material or mock tests</div>`;
    return;
  }

  elements.materialList.innerHTML = rootFolders.map((folder) => renderMaterialFolder(folder, 0)).join("");
  document.querySelectorAll("[data-toggle-folder]").forEach((button) => {
    button.addEventListener("click", () => toggleMaterialFolder(button.dataset.toggleFolder));
  });
  document.querySelectorAll("[data-delete-folder]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      deleteMaterialFolder(button.dataset.deleteFolder);
    });
  });
  document.querySelectorAll("[data-delete-material]").forEach((button) => {
    button.addEventListener("click", () => deleteStudyMaterial(button.dataset.deleteMaterial));
  });
}

function renderMaterialSearchResults(search) {
  const folders = studyMaterials.folders.filter((folder) => materialFolderMatchesSearch(folder, search));
  const files = studyMaterials.files.filter((file) => materialFileMatchesSearch(file, search));
  elements.materialSummaryText.textContent = `${folders.length} folder${folders.length === 1 ? "" : "s"} | ${files.length} file${files.length === 1 ? "" : "s"} found`;
  if (!folders.length && !files.length) {
    elements.materialList.innerHTML = `<div class="empty-state">No material found for this search</div>`;
    return;
  }
  elements.materialList.innerHTML = `
    ${folders.map((folder) => `
      <article class="material-folder" style="--folder-level: 0">
        <div class="material-folder-head">
          <button class="material-folder-toggle" data-toggle-folder="${folder.id}" type="button">
            <h3><span>+</span>${escapeHtml(folder.name)}</h3>
            <p>Folder${folder.parentId ? ` inside ${escapeHtml(getMaterialFolderName(folder.parentId))}` : ""}</p>
          </button>
          <button class="small-button danger-lite" data-delete-folder="${folder.id}" type="button">Delete Folder</button>
        </div>
      </article>
    `).join("")}
    ${files.map(renderMaterialFile).join("")}
  `;
  document.querySelectorAll("[data-toggle-folder]").forEach((button) => {
    button.addEventListener("click", () => {
      openMaterialFolders.add(button.dataset.toggleFolder);
      elements.searchInput.value = "";
      renderMaterialDesk();
    });
  });
  document.querySelectorAll("[data-delete-folder]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      deleteMaterialFolder(button.dataset.deleteFolder);
    });
  });
  document.querySelectorAll("[data-delete-material]").forEach((button) => {
    button.addEventListener("click", () => deleteStudyMaterial(button.dataset.deleteMaterial));
  });
}

function materialFolderMatchesSearch(folder, search) {
  return [folder.name, getMaterialFolderName(folder.parentId)].join(" ").toLowerCase().includes(search);
}

function materialFileMatchesSearch(file, search) {
  return [file.name, file.type, getMaterialFolderName(file.folderId)].join(" ").toLowerCase().includes(search);
}

function getMaterialFolderName(id) {
  return studyMaterials.folders.find((folder) => folder.id === id)?.name || "";
}

function renderMaterialFolder(folder, level = 0) {
  const files = studyMaterials.files
    .filter((file) => file.folderId === folder.id)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const childFolders = getMaterialChildFolders(folder.id);
  const isOpen = openMaterialFolders.has(folder.id);

  return `
    <article class="material-folder ${isOpen ? "open" : ""}" style="--folder-level: ${level}">
      <div class="material-folder-head">
        <button class="material-folder-toggle" data-toggle-folder="${folder.id}" type="button">
          <h3><span>${isOpen ? "−" : "+"}</span>${escapeHtml(folder.name)}</h3>
          <p>${childFolders.length} folder${childFolders.length === 1 ? "" : "s"} | ${files.length} file${files.length === 1 ? "" : "s"}</p>
        </button>
        <button class="small-button danger-lite" data-delete-folder="${folder.id}" type="button">Delete Folder</button>
      </div>
      ${isOpen ? `
        <div class="material-files">
          ${childFolders.map((child) => renderMaterialFolder(child, level + 1)).join("")}
          ${files.length ? files.map(renderMaterialFile).join("") : childFolders.length ? "" : `<div class="empty-compact">No files in this folder</div>`}
        </div>
      ` : ""}
    </article>
  `;
}

function renderMaterialFile(file) {
  return `
    <div class="material-file">
      <div>
        <strong>${escapeHtml(file.name)}</strong>
        <span>${escapeHtml(file.type || "File")} | ${formatFileSize(file.size)} | ${formatDate(getDateOnly(file.createdAt))}</span>
      </div>
      <div class="material-file-actions">
        <a class="small-button" href="${escapeHtml(file.url)}" target="_blank" rel="noopener">Open</a>
        <button class="small-button danger-lite" data-delete-material="${file.id}" type="button">Delete</button>
      </div>
    </div>
  `;
}

function populateMaterialFolderSelect() {
  const select = document.querySelector("#materialFolderSelect");
  const parentSelect = document.querySelector("#materialParentFolderSelect");
  const options = getMaterialFolderOptions();
  select.innerHTML = options.length
    ? options.map((folder) => `<option value="${folder.id}">${escapeHtml(folder.label)}</option>`).join("")
    : `<option value="">Create folder first</option>`;
  parentSelect.innerHTML = `<option value="">Main folder</option>${options.map((folder) => `<option value="${folder.id}">${escapeHtml(folder.label)}</option>`).join("")}`;
}

function setupMaterialDropZone() {
  const dropZone = document.querySelector("#materialDropZone");
  const fileInput = document.querySelector("#materialFileInput");
  const dropText = document.querySelector("#materialDropText");
  if (!dropZone || !fileInput || !dropText) return;

  const openPicker = () => fileInput.click();
  dropZone.addEventListener("click", openPicker);
  dropZone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openPicker();
    }
  });

  ["dragenter", "dragover"].forEach((eventName) => {
    dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropZone.classList.add("drag-over");
    });
  });

  ["dragleave", "drop"].forEach((eventName) => {
    dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropZone.classList.remove("drag-over");
    });
  });

  dropZone.addEventListener("drop", (event) => {
    const file = event.dataTransfer?.files?.[0];
    if (!file) return;
    if (!isAllowedMaterialFile(file)) {
      alert("Only PDF, DOC and DOCX files are allowed.");
      return;
    }
    const transfer = new DataTransfer();
    transfer.items.add(file);
    fileInput.files = transfer.files;
    dropText.textContent = file.name;
    updateMaterialStatus(`${file.name} selected. Now click Upload File.`, "ok");
  });

  fileInput.addEventListener("change", () => {
    dropText.textContent = fileInput.files?.[0]?.name || "or click to select file";
  });
}

function createMaterialFolder(event) {
  event.preventDefault();
  const input = document.querySelector("#materialFolderName");
  const parentId = document.querySelector("#materialParentFolderSelect").value;
  const name = input.value.trim();
  if (!name) return;

  const duplicate = studyMaterials.folders.some((folder) => {
    return (folder.parentId || "") === parentId && folder.name.toLowerCase() === name.toLowerCase();
  });
  if (duplicate) {
    alert("This folder already exists in the selected location.");
    return;
  }

  studyMaterials.folders.push({ id: createId(), parentId, name, createdAt: new Date().toISOString() });
  input.value = "";
  persistStudyMaterials();
  renderMaterialDesk();
  updateMaterialStatus("Folder created.", "ok");
}

async function uploadStudyMaterial(event) {
  event.preventDefault();
  const folderId = document.querySelector("#materialFolderSelect").value;
  const file = document.querySelector("#materialFileInput").files?.[0];
  const folder = studyMaterials.folders.find((item) => item.id === folderId);
  if (!folder || !file) return;

  if (!isAllowedMaterialFile(file)) {
    alert("Only PDF, DOC and DOCX files are allowed.");
    return;
  }

  if (!supabaseClient) {
    alert("Supabase is not connected. Online file upload needs Supabase Storage.");
    return;
  }

  updateMaterialStatus(`Uploading ${file.name}...`, "ok");
  const safeName = file.name.replace(/[^a-zA-Z0-9.\-_ ]/g, "").replaceAll(" ", "-");
  const path = `${isKapoorthala ? "kapoorthala/" : ""}${folderId}/${Date.now()}-${safeName}`;
  const { error } = await supabaseClient.storage.from(materialBucket).upload(path, file, {
    cacheControl: "3600",
    upsert: true
  });

  if (error) {
    updateMaterialStatus(`Upload failed: ${error.message}`, "error");
    alert(`Upload failed. Please check Supabase Storage bucket/policy.\n\n${error.message}`);
    return;
  }

  const { data } = supabaseClient.storage.from(materialBucket).getPublicUrl(path);
  studyMaterials.files.unshift({
    id: createId(),
    folderId,
    name: file.name,
    type: getMaterialType(file.name),
    size: file.size,
    path,
    url: data.publicUrl,
    createdAt: new Date().toISOString()
  });

  document.querySelector("#materialFileInput").value = "";
  document.querySelector("#materialDropText").textContent = "or click to select file";
  persistStudyMaterials();
  renderMaterialDesk();
  updateMaterialStatus(`${file.name} uploaded successfully.`, "ok");
}

function deleteMaterialFolder(id) {
  const hasFiles = studyMaterials.files.some((file) => file.folderId === id);
  const hasSubfolders = studyMaterials.folders.some((folder) => (folder.parentId || "") === id);
  if (hasFiles || hasSubfolders) {
    alert("Please delete files and subfolders inside this folder first.");
    return;
  }
  if (!confirm("Delete this folder?")) return;

  studyMaterials.folders = studyMaterials.folders.filter((folder) => folder.id !== id);
  openMaterialFolders.delete(id);
  localStorage.setItem(studyMaterialStorageKey, JSON.stringify(studyMaterials));
  deleteMaterialMetadataFromSupabase(id);
  renderMaterialDesk();
  updateMaterialStatus("Folder deleted.", "ok");
}

function toggleMaterialFolder(id) {
  if (openMaterialFolders.has(id)) {
    openMaterialFolders.delete(id);
  } else {
    openMaterialFolders.add(id);
  }
  renderMaterialDesk();
}

function getMaterialChildFolders(parentId = "") {
  return studyMaterials.folders
    .filter((folder) => (folder.parentId || "") === parentId)
    .sort((a, b) => a.name.localeCompare(b.name));
}

function getMaterialFolderOptions(parentId = "", depth = 0) {
  return getMaterialChildFolders(parentId).flatMap((folder) => {
    const prefix = depth ? `${"— ".repeat(depth)}` : "";
    return [
      { id: folder.id, label: `${prefix}${folder.name}` },
      ...getMaterialFolderOptions(folder.id, depth + 1)
    ];
  });
}

async function deleteStudyMaterial(id) {
  const file = studyMaterials.files.find((item) => item.id === id);
  if (!file) return;
  if (!confirm(`Delete ${file.name}?`)) return;

  studyMaterials.files = studyMaterials.files.filter((item) => item.id !== id);
  localStorage.setItem(studyMaterialStorageKey, JSON.stringify(studyMaterials));
  deleteMaterialMetadataFromSupabase(id);
  if (supabaseClient && file.path) {
    await supabaseClient.storage.from(materialBucket).remove([file.path]);
  }
  renderMaterialDesk();
  updateMaterialStatus("File deleted.", "ok");
}

function isAllowedMaterialFile(file) {
  return /\.(pdf|doc|docx)$/i.test(file.name);
}

function getMaterialType(name) {
  if (/\.pdf$/i.test(name)) return "PDF";
  if (/\.docx?$/i.test(name)) return "Word";
  return "File";
}

function formatFileSize(size) {
  const amount = Number(size) || 0;
  if (amount >= 1024 * 1024) return `${(amount / (1024 * 1024)).toFixed(1)} MB`;
  if (amount >= 1024) return `${Math.round(amount / 1024)} KB`;
  return `${amount} B`;
}

function updateMaterialStatus(message, type = "ok") {
  if (!elements.materialUploadStatus) return;
  elements.materialUploadStatus.textContent = message;
  elements.materialUploadStatus.classList.toggle("ok", type === "ok");
  elements.materialUploadStatus.classList.toggle("error", type === "error");
}

let cardFormData = {};
async function openIdCard(id) {
  const lead = leads.find((item) => item.id === id);
  if (!lead) return;
  cardFormData = supabaseClient ? await cards.verifiedForm(lead) : {};
  if (!cardFormData || activeDesk !== "student") return;

  document.querySelector("#idCardLeadId").value = id;
  document.querySelector("#idCardValidityInput").value = courseExpiry(lead);
  document.querySelector("#idCardPhotoInput").value = "";
  updateIdCardPreview();
  elements.idCardDialog.showModal();
}

function closeIdCard() {
  cardFormData = {};
  elements.idCardPreview.replaceChildren();
  elements.idCardDialog.close();
}

function updateIdCardPhoto(event) {
  const file = event.target.files?.[0];
  const lead = leads.find((item) => item.id === document.querySelector("#idCardLeadId").value);
  if (!file || !lead) return;

  cropImageFile(file)
    .then((photo) => {
      cardFormData.photo = photo;
      cardFormData.replaced = true;
      updateIdCardPreview();
    })
    .catch((error) => {
      if (error?.message === "Photo crop cancelled") return;
      alert("Photo read nahi ho pa rahi hai. Please JPG/PNG photo select karein.");
      event.target.value = "";
    });
}

function cropImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("error", reject);
    reader.addEventListener("load", () => {
      const image = new Image();
      image.addEventListener("error", reject);
      image.addEventListener("load", () => {
        photoCropImage = image;
        photoCropResolve = resolve;
        photoCropReject = reject;
        photoCropState = { zoom: 1, offsetX: 0, offsetY: 0, dragging: false, lastX: 0, lastY: 0 };
        document.querySelector("#photoCropZoom").value = "1";
        document.querySelector("#photoCropTitle").textContent = `Crop Photo${file.name ? ` - ${file.name}` : ""}`;
        drawPhotoCropCanvas();
        document.querySelector("#photoCropDialog").showModal();
      });
      image.src = reader.result;
    });
    reader.readAsDataURL(file);
  });
}

function setupPhotoCropCanvas() {
  const canvas = document.querySelector("#photoCropCanvas");
  canvas.addEventListener("pointerdown", (event) => {
    if (!photoCropImage) return;
    photoCropState.dragging = true;
    photoCropState.lastX = event.clientX;
    photoCropState.lastY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!photoCropState.dragging) return;
    photoCropState.offsetX += event.clientX - photoCropState.lastX;
    photoCropState.offsetY += event.clientY - photoCropState.lastY;
    photoCropState.lastX = event.clientX;
    photoCropState.lastY = event.clientY;
    drawPhotoCropCanvas();
  });
  ["pointerup", "pointercancel", "pointerleave"].forEach((eventName) => {
    canvas.addEventListener(eventName, () => {
      photoCropState.dragging = false;
    });
  });
}

function updatePhotoCropZoom(event) {
  photoCropState.zoom = Number(event.target.value) || 1;
  drawPhotoCropCanvas();
}

function drawPhotoCropCanvas() {
  const canvas = document.querySelector("#photoCropCanvas");
  const context = canvas.getContext("2d");
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#f2f4f7";
  context.fillRect(0, 0, canvas.width, canvas.height);
  if (!photoCropImage) return;

  const baseScale = Math.max(canvas.width / photoCropImage.width, canvas.height / photoCropImage.height);
  const scale = baseScale * photoCropState.zoom;
  const width = photoCropImage.width * scale;
  const height = photoCropImage.height * scale;
  const x = (canvas.width - width) / 2 + photoCropState.offsetX;
  const y = (canvas.height - height) / 2 + photoCropState.offsetY;
  context.drawImage(photoCropImage, x, y, width, height);
  context.strokeStyle = "rgba(255, 255, 255, 0.9)";
  context.lineWidth = 2;
  context.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);
}

function savePhotoCrop() {
  if (!photoCropImage || !photoCropResolve) return;
  const previewCanvas = document.querySelector("#photoCropCanvas");
  const outputCanvas = document.createElement("canvas");
  outputCanvas.width = 520;
  outputCanvas.height = 640;
  const context = outputCanvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, outputCanvas.width, outputCanvas.height);

  const outputScale = outputCanvas.width / previewCanvas.width;
  const baseScale = Math.max(previewCanvas.width / photoCropImage.width, previewCanvas.height / photoCropImage.height);
  const scale = baseScale * photoCropState.zoom * outputScale;
  const width = photoCropImage.width * scale;
  const height = photoCropImage.height * scale;
  const x = ((previewCanvas.width - photoCropImage.width * baseScale * photoCropState.zoom) / 2 + photoCropState.offsetX) * outputScale;
  const y = ((previewCanvas.height - photoCropImage.height * baseScale * photoCropState.zoom) / 2 + photoCropState.offsetY) * outputScale;
  context.drawImage(photoCropImage, x, y, width, height);

  let quality = 0.9;
  let cropped = outputCanvas.toDataURL("image/jpeg", quality);
  while (getDataUrlSize(cropped) > 950000 && quality > 0.35) {
    quality -= 0.08;
    cropped = outputCanvas.toDataURL("image/jpeg", quality);
  }

  const resolve = photoCropResolve;
  closePhotoCropDialog();
  resolve(cropped);
}

function cancelPhotoCrop() {
  const reject = photoCropReject;
  closePhotoCropDialog();
  if (reject) reject(new Error("Photo crop cancelled"));
}

function closePhotoCropDialog() {
  document.querySelector("#photoCropDialog").close();
  photoCropResolve = null;
  photoCropReject = null;
  photoCropImage = null;
  photoCropState = { zoom: 1, offsetX: 0, offsetY: 0, dragging: false, lastX: 0, lastY: 0 };
}

function compressImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("error", reject);
    reader.addEventListener("load", () => {
      const image = new Image();
      image.addEventListener("error", reject);
      image.addEventListener("load", () => {
        let maxSide = 900;
        let quality = 0.86;
        let compressed = "";

        while (maxSide >= 360) {
          const canvas = document.createElement("canvas");
          const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
          canvas.width = Math.max(1, Math.round(image.width * scale));
          canvas.height = Math.max(1, Math.round(image.height * scale));

          const context = canvas.getContext("2d");
          context.drawImage(image, 0, 0, canvas.width, canvas.height);

          quality = 0.86;
          compressed = canvas.toDataURL("image/jpeg", quality);
          while (getDataUrlSize(compressed) > 950000 && quality > 0.35) {
            quality -= 0.08;
            compressed = canvas.toDataURL("image/jpeg", quality);
          }

          if (getDataUrlSize(compressed) <= 950000) break;
          maxSide -= 120;
        }

        resolve(compressed);
      });
      image.src = reader.result;
    });
    reader.readAsDataURL(file);
  });
}

function getDataUrlSize(dataUrl) {
  const base64 = String(dataUrl || "").split(",")[1] || "";
  return Math.ceil((base64.length * 3) / 4);
}

function updateIdCardPreview() {
  const lead = leads.find((item) => item.id === document.querySelector("#idCardLeadId").value);
  if (!lead) return;

  const validity = document.querySelector("#idCardValidityInput").value || lead.idCardValidity || "";
  cards.preview(elements.idCardPreview,lead,cardFormData,validity);
}

function saveIdCard(event) {
  event.preventDefault();
  const lead = leads.find((item) => item.id === document.querySelector("#idCardLeadId").value);
  if (!lead) return;

  if (cardFormData.replaced) lead.studentPhoto=cardFormData.photo;
  lead.idCardValidity = document.querySelector("#idCardValidityInput").value;
  lead.idCardGenerated = true;
  lead.idCardGeneratedAt = new Date().toISOString();
  localStorage.setItem(storageKey,JSON.stringify(leads));
  saveLeadsToSupabase([lead]);
  closeIdCard();
  render();
  switchDesk("student");
}

async function printIdCard() {
  const lead = leads.find(l=>l.id===document.querySelector("#idCardLeadId").value);
  if (!lead) return;
  const validity = document.querySelector("#idCardValidityInput").value;
  if (await cards.download([{l:lead,form:cardFormData,validity}])) {
    if (cardFormData.replaced) lead.studentPhoto=cardFormData.photo;
    lead.idCardValidity = validity;
    closeIdCard();
    await cards.issue([lead]);
  }
}

function renderSchedules() {
  const visible = getSchedulesForDate(elements.scheduleDate.value);
  elements.scheduleSummaryText.textContent = visible.length
    ? `${visible.length} class${visible.length === 1 ? "" : "es"} scheduled`
    : "No classes scheduled";
  elements.schedulePreview.value = buildStudentGroupSchedule(elements.scheduleDate.value);
  renderScheduleWeekStrip();
  renderScheduleBoard(visible);

  if (!visible.length) {
    elements.scheduleList.innerHTML = `<div class="empty-state">No classes for this date</div>`;
    return;
  }

  elements.scheduleList.innerHTML = visible.map(renderScheduleCard).join("");
  document.querySelectorAll("[data-schedule-edit]").forEach((button) => {
    button.addEventListener("click", () => openScheduleForm(button.dataset.scheduleEdit));
  });
  document.querySelectorAll("[data-teacher-message]").forEach((button) => {
    button.addEventListener("click", () => shareSingleTeacherSchedule(button.dataset.teacherMessage));
  });
}

function renderScheduleBoard(daySchedules) {
  const roomNames = getScheduleBoardRooms(daySchedules);
  if (!roomNames.length) {
    elements.scheduleBoard.innerHTML = `<div class="empty-state">Add classrooms in Master Setup to use board view</div>`;
    return;
  }

  elements.scheduleBoard.innerHTML = roomNames
    .map((roomName) => {
      const roomSchedules = daySchedules.filter((schedule) => (schedule.classRoom || "No Room") === roomName);
      return `
        <section class="schedule-room-column">
          <div class="schedule-room-head">
            <h3>${escapeHtml(roomName)}</h3>
            <div>
              <button class="small-button" data-room-periods="${escapeHtml(roomName)}" type="button">Batch Periods</button>
              <button class="small-button" data-room-add="${escapeHtml(roomName)}" type="button">Add Class</button>
            </div>
          </div>
          <div class="schedule-room-body">
            ${roomSchedules.length ? roomSchedules.map(renderScheduleBoardBlock).join("") : `<div class="schedule-room-empty">No class</div>`}
          </div>
        </section>
      `;
    })
    .join("");

  document.querySelectorAll("[data-room-add]").forEach((button) => {
    button.addEventListener("click", () => openScheduleForm("", { classRoom: button.dataset.roomAdd }));
  });
  document.querySelectorAll("[data-room-periods]").forEach((button) => {
    button.addEventListener("click", () => openBatchPeriodsDialog({ classRoom: button.dataset.roomPeriods }));
  });
  document.querySelectorAll("[data-board-edit]").forEach((button) => {
    button.addEventListener("click", () => openScheduleForm(button.dataset.boardEdit));
  });
}

function renderScheduleWeekStrip() {
  const range = getWeekRange(elements.scheduleDate.value);
  const dates = Array.from({ length: 7 }, (_, index) => todayPlusFrom(range.start, index));
  elements.scheduleWeekStrip.innerHTML = dates
    .map((date) => {
      const count = getSchedulesForDate(date).length;
      return `
        <button class="week-date-pill ${date === elements.scheduleDate.value ? "active" : ""}" data-week-date="${date}" type="button">
          <span>${getDayName(date).slice(0, 3)}</span>
          <strong>${formatSlashDate(date)}</strong>
          <small>${count} class${count === 1 ? "" : "es"}</small>
        </button>
      `;
    })
    .join("");
  document.querySelectorAll("[data-week-date]").forEach((button) => {
    button.addEventListener("click", () => {
      elements.scheduleDate.value = button.dataset.weekDate;
      renderSchedules();
    });
  });
}

function getScheduleBoardRooms(daySchedules) {
  const masterRooms = schedulerMasters.rooms.map((room) => room.roomName).filter(Boolean);
  const scheduledRooms = daySchedules.map((schedule) => schedule.classRoom || "No Room").filter(Boolean);
  return [...new Set([...masterRooms, ...scheduledRooms])].sort((a, b) => a.localeCompare(b));
}

function renderScheduleBoardBlock(schedule) {
  const time = `${formatTime(schedule.classStartTime)}${schedule.classEndTime ? ` - ${formatTime(schedule.classEndTime)}` : ""}`;
  return `
    <button class="schedule-board-class" data-board-edit="${schedule.id}" type="button">
      <strong>${escapeHtml(schedule.classBatch || "Batch")}</strong>
      <span>${escapeHtml(time)}</span>
      <span>${escapeHtml(schedule.classSubject || "Subject")}${schedule.teacherName ? ` - ${escapeHtml(schedule.teacherName)}` : ""}</span>
      ${schedule.classTopic ? `<small>${escapeHtml(schedule.classTopic)}</small>` : ""}
    </button>
  `;
}

function renderScheduleCard(schedule) {
  return `
    <article class="lead-card schedule-card">
      <div>
        <div class="lead-title">
          <h3>${escapeHtml(schedule.classSubject)}</h3>
          <span class="student-id">${escapeHtml(schedule.classBatch)}</span>
        </div>
        <div class="lead-meta">
          <span>${formatTime(schedule.classStartTime)}${schedule.classEndTime ? ` - ${formatTime(schedule.classEndTime)}` : ""}</span>
          <span>Teacher: ${escapeHtml(schedule.teacherName)}</span>
          ${schedule.classTopic ? `<span>Topic: ${escapeHtml(schedule.classTopic)}</span>` : ""}
          ${schedule.teacherPhone ? `<span>${escapeHtml(schedule.teacherPhone)}</span>` : ""}
          ${schedule.classRoom ? `<span>Room: ${escapeHtml(schedule.classRoom)}</span>` : ""}
        </div>
        <p class="lead-notes">${escapeHtml(schedule.classNotes || "No notes added")}</p>
      </div>
      <div class="card-actions">
        <button class="small-button whatsapp-button" data-teacher-message="${schedule.id}" type="button">Teacher Msg</button>
        <button class="small-button" data-schedule-edit="${schedule.id}" type="button">Edit</button>
      </div>
    </article>
  `;
}

function renderMetrics() {
  const today = todayPlus(0);
  const enquiryDeskLeads = getEnquiryDeskLeads();
  const admissionLeads = getAdmissionLeads();
  elements.totalCount.textContent = enquiryDeskLeads.length;
  elements.demoCount.textContent = enquiryDeskLeads.filter((lead) => lead.status === "demo").length;
  elements.enrolledCount.textContent = admissionLeads.filter((lead) => lead.status === "enrolled").length;
  elements.pendingFollowups.textContent = enquiryDeskLeads.filter((lead) => {
    return lead.followupDate && lead.followupDate <= today && lead.status !== "enrolled" && lead.status !== "lost";
  }).length;
}

function getAdmissionLeads() {
  return leads.filter((lead) => !lead.studentDeskOnly);
}

function getEnquiryDeskLeads() {
  return getAdmissionLeads().filter((lead) => lead.status === "enquiry" || lead.status === "lost");
}

function getDemoDeskLeads() {
  return getAdmissionLeads().filter((lead) => lead.status === "demo");
}

function getFeeDeskLeads() {
  return getAdmissionLeads()
    .filter((lead) => lead.status === "enrolled")
    .filter((lead) => hasFeePending(lead) || isMonthlyFeeStudent(lead));
}

function getAllStudentStatusLeads() {
  return leads.filter((lead) => !lead.deleted);
}

function getStudentCurrentStatusLabel(lead) {
  if (lead.studentDeskOnly) return "Old Student - Full Fee Paid";
  if (lead.status === "enquiry") return "Enquiry";
  if (lead.status === "demo") return `Demo${getDemoDayCount(lead) ? ` Day ${getDemoDayCount(lead)}` : ""}`;
  if (lead.status === "enrolled") {
    if (isMonthlyFeeStudent(lead)) return "Monthly Fee Student";
    if (hasFeePending(lead)) return isFeeOverdue(lead) ? "Admission - Fee Overdue" : "Admission - Fee Pending";
    return "Full Fee Paid - Student Desk";
  }
  if (lead.status === "lost") return "Lost";
  return lead.status || "Student";
}

function getStudentStatusClass(lead) {
  if (lead.status === "demo") return "status-demo";
  if (lead.status === "enrolled" && !hasFeePending(lead)) return "status-enrolled";
  if (lead.status === "enrolled" && hasFeePending(lead)) return "status-demo";
  if (lead.status === "lost") return "status-lost";
  return "status-enquiry";
}

function getGenderLabel(gender) {
  if (gender === "boy") return "Boy";
  if (gender === "girl") return "Girl";
  if (gender === "other") return "Other / Not specified";
  return "";
}

function leadMatchesSearch(lead, searchValue = elements.searchInput.value.trim().toLowerCase()) {
  const search = String(searchValue || "").trim().toLowerCase();
  if (!search) return true;
  const searchText = [
    lead.studentId,
    lead.studentName,
    getGenderLabel(lead.gender),
    lead.parentName,
    lead.phone,
    lead.parentPhone,
    lead.course,
    lead.source,
    lead.counselor,
    lead.status,
    getWelcomeMessageStatusText(lead),
    getStudentCurrentStatusLabel(lead),
    lead.aadhaarNumber
  ].join(" ").toLowerCase();
  return searchText.includes(search);
}

function getVisibleLeads() {
  const search = elements.searchInput.value.trim().toLowerCase();
  const sourceLeads = activeDesk === "demo"
    ? getDemoDeskLeads()
    : activeFilter === "allStudents"
    ? getAllStudentStatusLeads()
    : getEnquiryDeskLeads();
  const filtered = sourceLeads.filter((lead) => {
    const statusMatch = activeDesk === "demo" || activeFilter === "all" || activeFilter === "allStudents" || lead.status === activeFilter;
    return statusMatch && leadMatchesSearch(lead, search);
  });

  return filtered.sort((a, b) => {
    if (elements.sortSelect.value === "name") {
      return a.studentName.localeCompare(b.studentName);
    }
    if (elements.sortSelect.value === "followup") {
      return (a.followupDate || "9999-12-31").localeCompare(b.followupDate || "9999-12-31");
    }
    return new Date(b.createdAt) - new Date(a.createdAt);
  });
}

function renderLeadCard(lead) {
  if (activeDesk === "enquiry" && activeFilter === "allStudents") return renderAllStudentStatusRow(lead);
  if (activeDesk === "enquiry") return renderEnquiryRow(lead);
  const nextAction = getNextAction(lead.status);
  const demoDayCount = getDemoDayCount(lead);
  const actionButtons = getLeadCardActions(lead, nextAction);
  return `
    <article class="lead-card">
      <div>
        <div class="lead-title">
          <h3>${escapeHtml(lead.studentName)}</h3>
          <span class="student-id">ID ${escapeHtml(lead.studentId || "")}</span>
          <span class="status-pill status-${lead.status}">${lead.status}</span>
        </div>
        <div class="lead-meta">
          <span>${escapeHtml(lead.course)}</span>
          <span>Student: ${escapeHtml(lead.phone)}</span>
          ${lead.parentPhone ? `<span>Parent: ${escapeHtml(lead.parentPhone)}</span>` : ""}
          <span>${escapeHtml(lead.source)}</span>
          ${lead.demoDate ? `<span>Demo: ${formatDate(lead.demoDate)}</span>` : ""}
          ${lead.demoTime ? `<span>Time: ${formatTime(lead.demoTime)}</span>` : ""}
          ${lead.demoSubject ? `<span>Subject: ${escapeHtml(lead.demoSubject)}</span>` : ""}
          ${demoDayCount ? `<span>Demo Day ${demoDayCount}</span>` : ""}
          ${lead.demoSlots?.length ? `<span>${lead.demoSlots.length} class${lead.demoSlots.length === 1 ? "" : "es"}</span>` : ""}
          ${lead.followupDate ? `<span>Follow-up: ${formatDate(lead.followupDate)}</span>` : ""}
          ${lead.fees ? `<span>Fees: Rs ${Number(lead.fees).toLocaleString("en-IN")}</span>` : ""}
        </div>
        <p class="lead-notes">${escapeHtml(lead.notes || "No notes added")}</p>
      </div>
      <div class="card-actions">
        ${actionButtons}
      </div>
    </article>
  `;
}

function renderEnquiryRow(lead) {
  return `
    <article class="lead-card enquiry-row" data-lead-detail="${lead.id}">
      <div class="enquiry-row-main">
        <strong>${escapeHtml(lead.studentName || "Student")}</strong>
        <span>ID ${escapeHtml(lead.studentId || "")}</span>
        <span>Follow-up: ${lead.followupDate ? formatDate(lead.followupDate) : "Not set"}</span>
      </div>
      <div class="card-actions">
        <button class="small-button" data-advance="${lead.id}" type="button">Mark Demo</button>
        <button class="small-button" data-edit="${lead.id}" type="button">Edit</button>
      </div>
    </article>
  `;
}

function renderAllStudentStatusRow(lead) {
  const statusLabel = getStudentCurrentStatusLabel(lead);
  const pendingFee = getPendingFee(lead);
  return `
    <article class="lead-card enquiry-row" data-lead-detail="${lead.id}">
      <div class="enquiry-row-main all-student-row-main">
        <strong>${escapeHtml(lead.studentName || "Student")}</strong>
        <span>ID ${escapeHtml(lead.studentId || "")}</span>
        <span>${escapeHtml(lead.phone || lead.parentPhone || "")}</span>
        <span>${escapeHtml(lead.course || "")}</span>
        <span class="status-pill ${getStudentStatusClass(lead)}">${escapeHtml(statusLabel)}</span>
        <span>${escapeHtml(getWelcomeMessageStatusText(lead))}</span>
        ${pendingFee > 0 ? `<span>Pending: Rs ${pendingFee.toLocaleString("en-IN")}</span>` : ""}
      </div>
      <div class="card-actions">
        ${lead.status === "enquiry" ? `<button class="small-button" data-advance="${lead.id}" type="button">Mark Demo</button>` : ""}
        ${lead.status === "demo" ? `<button class="small-button" data-advance="${lead.id}" type="button">Mark Enrolled</button>` : ""}
        ${lead.status === "enrolled" ? `<button class="small-button" data-fee-receipt="${lead.id}" type="button">Receipt</button>` : ""}
        <button class="small-button" data-edit="${lead.id}" type="button">Edit</button>
      </div>
    </article>
  `;
}

function getLeadCardActions(lead, nextAction) {
  if (activeDesk === "enquiry") {
    return lead.status === "enquiry"
      ? `<button class="small-button" data-advance="${lead.id}" type="button">Mark Demo</button><button class="small-button" data-edit="${lead.id}" type="button">Edit</button>`
      : "";
  }
  if (activeDesk === "demo") {
    return [
      !getLeadDemoSlots(lead).length ? `<button class="small-button" data-demo-fill="${lead.id}" type="button">Fill Demo Info</button>` : "",
      getLeadDemoSlots(lead).length ? `<button class="small-button" data-next-demo="${lead.id}" type="button">Next Demo</button>` : "",
      nextAction ? `<button class="small-button" data-advance="${lead.id}" type="button">${nextAction}</button>` : "",
      `<button class="small-button whatsapp-button" data-demo-message="${lead.id}" type="button">Demo Msg</button>`
    ].filter(Boolean).join("");
  }
  return `<button class="small-button" data-edit="${lead.id}" type="button">Edit</button>`;
}

function renderFeeCard(lead) {
  const pendingFee = getPendingFee(lead);
  const totalFee = getMoney(lead.totalFee || lead.fees);
  const discount = getMoney(lead.discount);
  const deposit = getMoney(lead.feeDeposit);
  const monthlyFee = getMoney(lead.monthlyFee || lead.totalFee || lead.fees);
  const feeStatus = isMonthlyFeeStudent(lead) ? "Monthly" : pendingFee > 0 ? "Pending" : "Paid";
  const statusClass = pendingFee > 0 ? "status-demo" : "status-enrolled";
  const needsFeeSchedule = pendingFee > 0 && !hasPendingFeeSchedule(lead);
  const studentPhoto = lead.studentPhoto
    ? `<img src="${lead.studentPhoto}" alt="${escapeHtml(lead.studentName)} photo" />`
    : `<span>${escapeHtml((lead.studentName || "S").slice(0, 1).toUpperCase())}</span>`;

  return `
    <article class="lead-card fee-card clickable-card" data-admission-docs="${lead.id}">
      <div>
        <div class="lead-title">
          <div class="admission-student-photo">${studentPhoto}</div>
          <h3>${escapeHtml(lead.studentName)}</h3>
          <span class="student-id">ID ${escapeHtml(lead.studentId || "")}</span>
          <span class="status-pill ${statusClass}">${feeStatus}</span>
          ${lead.aadhaarDocument ? `<span class="status-pill status-enrolled">Aadhaar Saved</span>` : ""}
          ${isFeeDueSoon(lead) ? `<span class="status-pill status-lost">Due in 2 days</span>` : ""}
        </div>
        <div class="lead-meta">
          <span>${escapeHtml(lead.course)}</span>
          <span>${escapeHtml(lead.phone)}</span>
          ${isMonthlyFeeStudent(lead) ? `<span>Monthly: Rs ${monthlyFee.toLocaleString("en-IN")}</span>` : `<span>Total: Rs ${totalFee.toLocaleString("en-IN")}</span>`}
          ${isMonthlyFeeStudent(lead) ? `<span>Last payment: Rs ${formatMoney(cycleDeposit(lead))}</span>
            <span>${monthlyExpiryLabel(lead)}</span>` : `
            <span>Discount: Rs ${discount.toLocaleString("en-IN")}</span>
            <span>Deposit: Rs ${deposit.toLocaleString("en-IN")}</span>
            <span>Pending: Rs ${pendingFee.toLocaleString("en-IN")}</span>
            ${getFeeDueDate(lead) && pendingFee > 0 ? `<span>Due: ${formatDate(getFeeDueDate(lead))}</span>` : ""}`}
          ${formatPendingInstallments(lead)}
        </div>
      </div>
      <div class="card-actions">
        ${pendingFee > 0 ? `<button class="small-button whatsapp-button" data-fee-reminder="${lead.id}" type="button">Fee Reminder</button>` : ""}
        ${renewalState(lead) ? `<button class="small-button whatsapp-button" data-renewal-reminder="${escapeHtml(lead.id)}" type="button">WhatsApp Renewal Reminder</button>` : ""}
        ${needsFeeSchedule ? `<button class="small-button" data-fee-schedule="${lead.id}" type="button">Schedule Payment</button>` : ""}
        <button class="small-button" data-fee-receipt="${lead.id}" type="button">Receipt</button>
        <button class="small-button" data-fee-edit="${lead.id}" type="button">${isMonthlyFeeStudent(lead) ? "Renew Monthly Fee" : "Edit Fee"}</button>
      </div>
    </article>
  `;
}

function formatPendingInstallments(lead) {
  if (!Array.isArray(lead.pendingInstallments) || !lead.pendingInstallments.length || getPendingFee(lead) <= 0) return "";
  return lead.pendingInstallments
    .filter((item) => getMoney(item.amount) > 0)
    .map((item, index) => `<span>Installment ${index + 1}: Rs ${getMoney(item.amount).toLocaleString("en-IN")}${item.date ? ` on ${formatDate(item.date)}` : ""}</span>`)
    .join("");
}

function getNextAction(status) {
  if (status === "enquiry") return "Mark Demo";
  if (status === "demo") return "Mark Enrolled";
  return "";
}

function advanceLead(id) {
  const lead = leads.find((item) => item.id === id);
  if (!lead) return;

  if (lead.status === "enquiry") {
    lead.status = "demo";
    lead.followupDate = lead.followupDate || todayPlus(1);
    persist();
    render();
    switchDesk("demo");
    return;
  } else if (lead.status === "demo") {
    openEnrollmentForm(id);
    return;
  }

  persist();
  render();
}

function openEnrollmentForm(id) {
  const lead = leads.find((item) => item.id === id);
  if (!lead) return;

  elements.enrollmentForm.reset();
  document.querySelector("#enrollmentLeadId").value = id;
  const batchSelect = document.querySelector("#enrollmentBatch");
  batchSelect.innerHTML = '<option value="">Select batch</option>' + schedulerMasters.batches.map((batch) =>
    `<option value="${escapeHtml(batch.id)}">${escapeHtml(batch.batchName)}</option>`).join("");
  batchSelect.value = lead.admissionBatchId || "";
  document.querySelector("#enrollmentStudentSummary").innerHTML = `
    <strong>${escapeHtml(lead.studentName)}</strong>
    <span>ID ${escapeHtml(lead.studentId || "")}</span>
    <span>${escapeHtml(lead.phone || "")}</span>
    <span>${escapeHtml(lead.course || "")}</span>
  `;
  document.querySelector("#enrollmentFeePlan").value = lead.feePlan === "monthly" ? "monthly" : "oneTime";
  document.querySelector("#enrollmentValidityType").value = lead.validityType || (lead.feePlan === "monthly" ? "monthly" : "1year");
  document.querySelector("#enrollmentTotalFee").value = isMonthlyFeeStudent(lead) ? lead.monthlyFee || lead.totalFee || lead.fees || "" : lead.totalFee || lead.fees || "";
  document.querySelector("#enrollmentDiscount").value = lead.discount || "";
  document.querySelector("#enrollmentFeeSubmitted").value = isMonthlyFeeStudent(lead) ? lead.monthlyFeeDeposit || lead.feeDeposit || "" : lead.feeDeposit || "";
  document.querySelector("#enrollmentPaymentMode").value = lead.paymentMode || "Cash";
  document.querySelector("#enrollmentTransactionId").value = lead.transactionId || "";
  document.querySelector("#enrollmentValidity").value = lead.validityDate || lead.idCardValidity || getValidityDateFromType(document.querySelector("#enrollmentValidityType").value);
  document.querySelector("#enrollmentAadhaarNumber").value = formatAadhaarNumber(lead.aadhaarNumber || "");
  document.querySelector("#pendingInstallmentList").innerHTML = "";
  const installments = Array.isArray(lead.pendingInstallments) && lead.pendingInstallments.length
    ? lead.pendingInstallments
    : [{ amount: lead.pendingFee || "", date: lead.pendingFeeDate || "" }];
  installments.forEach((installment) => addPendingInstallmentRow(installment));
  updateEnrollmentPendingFee();
  toggleEnrollmentTransactionField();
  elements.enrollmentDialog.showModal();
  document.querySelector("#enrollmentTotalFee").focus();
}

function closeEnrollmentForm() {
  elements.enrollmentDialog.close();
}

function renewalState(lead) {
  if (!isMonthlyFeeStudent(lead) || !activeStudent(lead) || lead.deleted || lead.status !== "enrolled") return "";
  const expiry = courseExpiry(lead);
  if (!expiry) return "";
  if (expiry < todayPlus(0)) return "expired";
  return expiry <= todayPlus(2) ? "soon" : "";
}

function monthlyExpiryLabel(lead) {
  const expiry = courseExpiry(lead);
  if (!expiry) return "Validity not set";
  if (expiry === todayPlus(0)) return "Expires today: " + formatDate(expiry);
  if (expiry === todayPlus(1)) return "Expires tomorrow: " + formatDate(expiry);
  if (expiry === todayPlus(2)) return "Expires in 2 days: " + formatDate(expiry);
  return (expiry < todayPlus(0) ? "Expired: " : "Valid till: ") + formatDate(expiry);
}

function suggestMonthlyValidity(lead) {
  const current = courseExpiry(lead);
  const paymentDate = document.querySelector("#feeEditPaymentDate").value;
  monthlyValidityInput.min = current > paymentDate ? current : paymentDate;
  if (monthlyValidityInput.dataset.manual) return;
  const covered = paymentDate ? addMonths(paymentDate, 1) : "";
  const suggested = covered > current ? covered : "";
  monthlyValidityInput.value = suggested >= monthlyValidityInput.min ? suggested : "";
}

function openFeeEditDialog(id) {
  const lead = leads.find((item) => item.id === id);
  if (!lead) return;

  const pending = getPendingFee(lead);
  const dueDate = getFeeDueDate(lead);
  document.querySelector("#feeEditLeadId").value = id;
  document.querySelector("#feeEditStudentSummary").innerHTML = `
    <span><strong>${escapeHtml(lead.studentName || "Student")}</strong></span>
    <span>Roll No. ${escapeHtml(lead.studentId || "-")}</span>
    <span>${escapeHtml(lead.course || "-")}</span>
    <span>${escapeHtml(lead.phone || "-")}</span>
  `;
  document.querySelector("#feeEditTotalFee").value = formatMoney(isMonthlyFeeStudent(lead) ? lead.monthlyFee || lead.totalFee || lead.fees : lead.totalFee || lead.fees);
  document.querySelector("#feeEditDiscount").value = formatMoney(lead.discount);
  document.querySelector("#feeEditDeposit").value = formatMoney(isMonthlyFeeStudent(lead) ? cycleDeposit(lead) : lead.feeDeposit);
  document.querySelector("#feeEditPending").value = formatMoney(pending);
  document.querySelector("#feeEditAdmissionPaymentMode").value = lead.paymentMode || "-";
  document.querySelector("#feeEditAdmissionTransactionId").value = lead.transactionId || "-";
  const monthly = isMonthlyFeeStudent(lead);
  const expiry = monthly && courseExpiry(lead);
  document.querySelector("#feeEditValidity").value = monthly
    ? "Monthly | " + (expiry ? formatDate(expiry) : "No date") : getValidityDisplay(lead);
  document.querySelector("#feeEditPendingDueDate").value = dueDate ? formatDate(dueDate) : "-";
  document.querySelector("#feeEditInstallmentSummary").innerHTML = buildFeeEditInstallmentSummary(lead);
  document.querySelector("#feeEditPaymentDate").value = todayPlus(0);
  const form = elements.feeEditForm;
  form.querySelector("h2").textContent = monthly ? "Renew Monthly Fee" : "Edit Fee Payment";
  form.querySelector("#feeEditPaymentDate").closest(".fee-installment-panel").querySelector("h3").textContent = monthly ? "Monthly Renewal" : "Receive Pending Fee";
  form.querySelector("#paymentDateLabel").textContent = monthly ? "Payment date" : "Pending fee payment date";
  form.querySelector(".helper-text").classList.toggle("hidden",monthly);
  for (const id of ["feeEditPending","feeEditPendingDueDate"]) {
    document.getElementById(id).closest("label").classList.toggle("hidden",monthly);
  }
  const amountInput = form.querySelector("#feeEditPaymentAmount");
  amountInput.value = monthly ? monthlyRate(lead) || "" : pending || "";
  document.querySelector("#monthlyValidityField").classList.toggle("hidden", !monthly);
  monthlyValidityInput.disabled = !monthly;
  monthlyValidityInput.required = monthly;
  monthlyValidityInput.dataset.manual = "";
  monthlyValidityInput.value = "";
  if (monthly) suggestMonthlyValidity(lead);
  document.querySelector("#feeEditPaymentMode").value = "Cash";
  document.querySelector("#feeEditTransactionId").value = "";
  toggleFeeEditTransactionField();
  elements.feeEditDialog.showModal();
}

function closeFeeEditDialog() {
  elements.feeEditDialog.close();
}

function buildFeeEditInstallmentSummary(lead) {
  const installments = isMonthlyFeeStudent(lead) ? feeRows(lead) : Array.isArray(lead.pendingInstallments)
    ? lead.pendingInstallments.filter((item) => getMoney(item.amount) > 0 || item.date)
    : [];
  const payments = Array.isArray(lead.feePayments) ? lead.feePayments : [];
  const installmentHtml = installments.length
    ? installments
        .map(
          (item, index) => `
            <div class="fee-edit-row">
              <span>Pending ${index + 1}</span>
              <strong>Rs ${getMoney(item.amount).toLocaleString("en-IN")}</strong>
              <span>Due: ${item.date ? formatDate(item.date) : "-"}</span>
            </div>
          `
        )
        .join("")
    : `<div class="fee-edit-row"><span>No pending installment schedule</span></div>`;
  const paymentHtml = payments.length
    ? payments
        .map(
          (item, index) => `
            <div class="fee-edit-row">
              <span>Payment ${index + 1}${item.validUntil ? " | Valid till " + formatDate(item.validUntil) : ""}</span>
              <strong>Rs ${getMoney(item.amount).toLocaleString("en-IN")}</strong>
              <span>${item.paymentDate ? formatDate(item.paymentDate) : "-"} | ${escapeHtml(item.paymentMode || "-")}${item.transactionId ? ` | ${escapeHtml(item.transactionId)}` : ""}</span>
            </div>
          `
        )
        .join("")
    : "";
  return `
    ${isMonthlyFeeStudent(lead) ? "" : `<div class="fee-edit-section-title">Pending schedule</div>${installmentHtml}`}
    ${paymentHtml ? `<div class="fee-edit-section-title">Payment history</div>${paymentHtml}` : ""}
  `;
}

function toggleFeeEditTransactionField() {
  document.querySelector("#feeEditTransactionField").classList.toggle("hidden", document.querySelector("#feeEditPaymentMode").value !== "Online");
}

function saveFeeEditPayment(event) {
  event.preventDefault();
  const lead = leads.find((item) => item.id === document.querySelector("#feeEditLeadId").value);
  if (!lead) return;

  const pendingBefore = getPendingFee(lead);
  const amount = getMoney(document.querySelector("#feeEditPaymentAmount").value);
  const paymentDate = document.querySelector("#feeEditPaymentDate").value;
  const paymentMode = document.querySelector("#feeEditPaymentMode").value;
  const transactionId = document.querySelector("#feeEditTransactionId").value.trim();

  if (amount <= 0) {
    alert("Please enter the amount received.");
    return;
  }
  if (isMonthlyFeeStudent(lead) && monthlyRate(lead) && amount !== monthlyRate(lead)) {
    return alert("Enter the monthly fee after discount: Rs " + formatMoney(monthlyRate(lead)));
  }
  if (!isMonthlyFeeStudent(lead) && amount > pendingBefore) {
    alert("Received amount pending fee se zyada nahi ho sakta.");
    return;
  }
  if (paymentMode === "Online" && !transactionId) {
    alert("Online payment ke liye transaction ID mention karein.");
    return;
  }

  const validUntil = isMonthlyFeeStudent(lead) ? monthlyValidityInput.value : "";
  if (isMonthlyFeeStudent(lead)) {
    if (!validUntil || validUntil < paymentDate || validUntil <= courseExpiry(lead)) {
      return alert("Select a new validity date after the current expiry and on or after the payment date.");
    }
    clearMonthlyDues(lead);
    lead.monthlyFeeDeposit = String(amount);
    lead.validityType = "monthly";
    lead.validityDate = lead.idCardValidity = validUntil;
    lead.monthlyValiditySelected = true;
  } else {
    lead.feeDeposit = String(getMoney(lead.feeDeposit) + amount);
    lead.pendingFee = calculatePendingFee(lead);
  }
  lead.feePayments = Array.isArray(lead.feePayments) ? lead.feePayments : [];
  lead.feePayments.push({
    ...(validUntil ? {validUntil} : {}),
    amount: String(amount),
    paymentDate,
    paymentMode,
    transactionId: paymentMode === "Online" ? transactionId : "",
    recordedAt: new Date().toISOString()
  });
  if (!isMonthlyFeeStudent(lead)) updatePendingInstallmentsAfterPayment(lead, amount);
  if (!isMonthlyFeeStudent(lead)) {
    lead.pendingFeeDate = getNextPendingInstallmentDate(lead);
    lead.followupDate = lead.pendingFeeDate || "";
  }

  persist();
  closeFeeEditDialog();
  render();
  openFeeReceipt(lead.id, `payment-${lead.feePayments.length - 1}`);
}

function updatePendingInstallmentsAfterPayment(lead, paidAmount) {
  if (!Array.isArray(lead.pendingInstallments) || !lead.pendingInstallments.length) return;
  let remainingPayment = paidAmount;
  lead.pendingInstallments = lead.pendingInstallments
    .map((item) => {
      const amount = getMoney(item.amount);
      if (remainingPayment <= 0 || amount <= 0) return item;
      const adjusted = Math.max(amount - remainingPayment, 0);
      remainingPayment = Math.max(remainingPayment - amount, 0);
      return { ...item, amount: String(adjusted) };
    })
    .filter((item) => getMoney(item.amount) > 0 || item.date);
}

function getNextPendingInstallmentDate(lead) {
  const nextInstallment = Array.isArray(lead.pendingInstallments)
    ? lead.pendingInstallments.find((item) => getMoney(item.amount) > 0 && item.date)
    : null;
  if (nextInstallment) return nextInstallment.date;
  return getPendingFee(lead) > 0 ? lead.pendingFeeDate || "" : "";
}

function addPendingInstallmentRow(installment = {}) {
  const row = document.createElement("div");
  row.className = "pending-installment-row";
  row.innerHTML = `
    <div class="pending-fee-date-pair">
      <label>Pending fee<input class="pending-installment-amount" type="number" min="0" step="100" value="${escapeHtml(installment.amount || "")}" /></label>
      <label>Pending date<input class="pending-installment-date" type="date" value="${escapeHtml(installment.date || "")}" /></label>
    </div>
    <label>Payment mode<select class="pending-installment-mode"><option>Cash</option><option>Online</option><option>Cheque</option></select></label>
    <label class="pending-installment-transaction-field">Transaction ID<input class="pending-installment-transaction" value="${escapeHtml(installment.transactionId || "")}" /></label>
    <button class="small-button danger-lite" type="button">Remove</button>
  `;
  row.querySelector(".pending-installment-mode").value = installment.paymentMode || "Cash";
  row.querySelector("button").addEventListener("click", () => {
    row.remove();
    updateEnrollmentPendingFee();
  });
  const toggleInstallmentTransaction = () => {
    row.querySelector(".pending-installment-transaction-field").classList.toggle("hidden", row.querySelector(".pending-installment-mode").value !== "Online");
  };
  row.querySelector(".pending-installment-mode").addEventListener("change", toggleInstallmentTransaction);
  toggleInstallmentTransaction();
  row.querySelector(".pending-installment-amount").addEventListener("input", updateEnrollmentPendingFee);
  document.querySelector("#pendingInstallmentList").appendChild(row);
}

function toggleEnrollmentTransactionField() {
  document.querySelector("#enrollmentTransactionField").classList.toggle("hidden", document.querySelector("#enrollmentPaymentMode").value !== "Online");
}

function formatAadhaarNumber(value) {
  return String(value || "")
    .replace(/\D/g, "")
    .slice(0, 12)
    .replace(/(\d{4})(?=\d)/g, "$1 ")
    .trim();
}

function formatEnrollmentAadhaarNumber(event) {
  event.target.value = formatAadhaarNumber(event.target.value);
}

function updateEnrollmentValidityDate() {
  const plan = document.querySelector("#enrollmentFeePlan");
  if (document.querySelector("#enrollmentValidityType").value === "monthly") plan.value = "monthly";
  else if (plan.value === "monthly") plan.value = "oneTime";
  document.querySelector("#enrollmentValidity").value = getValidityDateFromType(document.querySelector("#enrollmentValidityType").value);
  updateEnrollmentPendingFee();
}

function getValidityDateFromType(type, startDate = todayPlus(0)) {
  if (type === "monthly") return addMonths(startDate, 1);
  if (type === "6months") return addMonths(startDate, 6);
  if (type === "1year") return addMonths(startDate, 12);
  if (type === "3years") return addMonths(startDate, 36);
  if (type === "tillExam") return "";
  return "";
}

function getValidityDisplay(lead) {
  if (lead.validityLabel) return lead.validityLabel;
  if (lead.validityType === "monthly") return "Monthly";
  if (lead.validityType === "6months") return "6 Month";
  if (lead.validityType === "1year") return "1 Year";
  if (lead.validityType === "3years") return "3 Year";
  if (lead.validityType === "tillExam") return "Till Exam";
  if (lead.validityDate || lead.idCardValidity) return formatDate(lead.validityDate || lead.idCardValidity);
  return "One Year";
}

function updateEnrollmentPendingFee() {
  const totalFee = getMoney(document.querySelector("#enrollmentTotalFee").value);
  const discount = getMoney(document.querySelector("#enrollmentDiscount").value);
  const submitted = getMoney(document.querySelector("#enrollmentFeeSubmitted").value);
  const plan = document.querySelector("#enrollmentFeePlan").value;
  const monthly = plan === "monthly";
  const panel = document.querySelector("#pendingInstallmentList").parentElement;
  panel.classList.toggle("hidden",monthly);
  panel.querySelectorAll("input,select").forEach(input => input.disabled = monthly);
  document.querySelector("#enrollmentPendingFee").closest("label").classList.toggle("hidden",monthly);
  document.querySelector("#enrollmentValidity").required = monthly;
  const pending = monthly ? 0 : Math.max(totalFee - discount - submitted, 0);
  document.querySelector("#enrollmentPendingFee").value = pending;
}

function saveEnrollmentDetails(event) {
  event.preventDefault();
  const lead = leads.find((item) => item.id === document.querySelector("#enrollmentLeadId").value);
  if (!lead) return;

  const batch = schedulerMasters.batches.find((item) => item.id === document.querySelector("#enrollmentBatch").value);
  if (!batch) {
    alert("Please select a saved batch. Batches can be added in Scheduler Desk > Master Setup.");
    return;
  }

  updateEnrollmentPendingFee();
  const pendingFee = getMoney(document.querySelector("#enrollmentPendingFee").value);
  const feePlan = document.querySelector("#enrollmentFeePlan").value;
  if (feePlan === "monthly") {
    const net = getMoney(document.querySelector("#enrollmentTotalFee").value) - getMoney(document.querySelector("#enrollmentDiscount").value);
    if (net < 0 || getMoney(document.querySelector("#enrollmentFeeSubmitted").value) !== net)
      return alert("Monthly admission requires the full monthly fee after discount.");
  }
  const enrolledDate = lead.enrolledDate || todayPlus(0);
  const installments = [...document.querySelectorAll(".pending-installment-row")]
    .map((row) => ({
      amount: row.querySelector(".pending-installment-amount").value,
      date: row.querySelector(".pending-installment-date").value,
      paymentMode: row.querySelector(".pending-installment-mode").value,
      transactionId: row.querySelector(".pending-installment-transaction").value.trim()
    }))
    .filter((item) => getMoney(item.amount) > 0 || item.date);

  lead.status = "enrolled";
  lead.enrolledDate = enrolledDate;
  lead.admissionBatchId = batch.id;
  lead.admissionBatchName = batch.batchName;
  lead.feePlan = feePlan;
  lead.studentDeskOnly = false;
  lead.totalFee = document.querySelector("#enrollmentTotalFee").value;
  lead.fees = lead.totalFee;
  lead.discount = document.querySelector("#enrollmentDiscount").value;
  lead.feeDeposit = document.querySelector("#enrollmentFeeSubmitted").value;
  lead.admissionPaymentAmount = lead.feeDeposit;
  lead.monthlyFee = feePlan === "monthly" ? lead.totalFee : "";
  lead.monthlyFeeDeposit = feePlan === "monthly" ? lead.feeDeposit : "";
  lead.paymentMode = document.querySelector("#enrollmentPaymentMode").value;
  lead.transactionId = lead.paymentMode === "Online" ? document.querySelector("#enrollmentTransactionId").value.trim() : "";
  lead.validityType = document.querySelector("#enrollmentValidityType").value;
  lead.validityLabel = lead.validityType === "tillExam" ? "Till Exam" : "";
  lead.validityDate = document.querySelector("#enrollmentValidity").value;
  lead.idCardValidity = lead.validityDate || lead.idCardValidity || "";
  lead.aadhaarNumber = formatAadhaarNumber(document.querySelector("#enrollmentAadhaarNumber").value);
  lead.pendingFee = String(pendingFee);
  lead.pendingInstallments = feePlan === "monthly" ? [] : installments;
  const firstDue = installments.find((item) => getMoney(item.amount) > 0 && item.date);
  if (feePlan === "monthly") {
    clearMonthlyDues(lead);
  } else {
    lead.monthlyDueDate = "";
    lead.pendingFeeDate = pendingFee > 0 ? firstDue?.date || "" : "";
    lead.followupDate = lead.pendingFeeDate || "";
  }
  persist();
  closeEnrollmentForm();
  render();
  switchDesk("admission");
  openFeeReceipt(lead.id);
  sendAdmissionBatchWhatsApp(lead.id);
}

function isValidBatchGroupLink(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "chat.whatsapp.com" && url.pathname.length > 1;
  } catch {
    return false;
  }
}

function buildAdmissionBatchMessage(lead, batch) {
  return `Hello ${lead.studentName},\n\nWelcome to Competition Club! Your admission has been successfully completed.\n\nStudent ID: ${lead.studentId || ""}\nCourse: ${lead.course || ""}\nBatch: ${batch.batchName}\n\nPlease join your batch's WhatsApp group for class schedules, study updates, and important announcements:\n${batch.batchGroupLink}\n\nThank you,\nCompetition Club`;
}

function sendAdmissionBatchWhatsApp(id) {
  const lead = leads.find((item) => item.id === id);
  if (!lead) return;
  const batch = schedulerMasters.batches.find((item) => item.id === lead.admissionBatchId);
  if (!batch || !isValidBatchGroupLink(batch.batchGroupLink)) {
    alert("Admission saved. Selected batch ka WhatsApp group invite link Scheduler Desk > Batch Details me add karein. Phir Batch WhatsApp button se message kholein.");
    return;
  }
  const phone = normalizePhone(lead.phone);
  if (!phone) {
    alert("Please add the student's phone number first.");
    return;
  }
  openWhatsApp(`https://wa.me/${phone}?text=${encodeURIComponent(buildAdmissionBatchMessage(lead, batch))}`);
}

function openFeeReceipt(id, receiptKey = "") {
  const lead = leads.find((item) => item.id === id);
  if (!lead) return;
  elements.feeReceiptDialog.dataset.leadId = id;
  const records = getFeeReceiptRecords(lead);
  const selectedKey = receiptKey || records.at(-1)?.key || "admission";
  selectFeeReceiptRecord(lead, selectedKey);
  elements.feeReceiptDialog.showModal();
}

function selectFeeReceiptRecord(lead, receiptKey) {
  resetReceiptLink();
  const records = getFeeReceiptRecords(lead);
  const selected = records.find((record) => record.key === receiptKey) || records[0];
  document.querySelector("#receiptSharing").hidden = !selected;
  stampButton.hidden = currentUser?.role !== "admin";
  stampButton.textContent = receiptStamp() ? "Remove Admin Stamp" : "Add Admin Stamp";
  document.querySelector("#receiptStatus").textContent = "";
  document.querySelector("#receiptRecipient").textContent = [lead.studentName, lead.phone || "No student phone"].join(" | ");
  ["editFeeReceiptBtn", "deleteFeeReceiptBtn", "printFeeReceiptBtn", "feeSlipWhatsAppBtn"].forEach((id) => {
    document.querySelector(`#${id}`).disabled = !selected;
  });
  if (!selected) {
    elements.feeReceiptDialog.dataset.receiptKey = "";
    elements.feeReceiptTabs.innerHTML = "";
    elements.feeReceiptPreview.innerHTML = '<p class="empty-state">No receipts available.</p>';
    return;
  }
  elements.feeReceiptDialog.dataset.receiptKey = selected.key;
  restoreReceiptCode(receiptVersion);
  elements.feeReceiptTabs.innerHTML = records.map((record) => `
    <button class="fee-receipt-tab ${record.key === selected.key ? "active" : ""}" data-receipt-key="${record.key}" type="button">
      <strong>${escapeHtml(record.title)}</strong>
      <span>${formatDate(record.date)} | Rs ${record.amount.toLocaleString("en-IN")}</span>
    </button>
  `).join("");
  elements.feeReceiptPreview.innerHTML = buildFeeReceiptHtml(lead, selected);
  elements.feeReceiptTabs.querySelectorAll("[data-receipt-key]").forEach((button) => {
    button.addEventListener("click", () => selectFeeReceiptRecord(lead, button.dataset.receiptKey));
  });
}

function getAdmissionPaymentAmount(lead) {
  if (lead.admissionPaymentAmount !== undefined) return getMoney(lead.admissionPaymentAmount);
  if (isMonthlyFeeStudent(lead)) return getMoney(lead.feeDeposit);
  const laterPayments = (lead.feePayments || []).reduce((sum, payment) => sum + getMoney(payment.amount), 0);
  return Math.max(getMoney(lead.feeDeposit) - laterPayments, 0);
}

function deleteCurrentFeeReceipt() {
  const lead = leads.find((item) => item.id === elements.feeReceiptDialog.dataset.leadId);
  if (!lead) return;
  const record = getFeeReceiptRecords(lead).find((item) => item.key === elements.feeReceiptDialog.dataset.receiptKey);
  if (!record || !confirm(`Delete ${record.title}? Only the receipt will be removed. Payment records and fee balance will remain unchanged.`)) return;
  lead.deletedReceiptKeys = [...new Set([...(lead.deletedReceiptKeys || []), record.key])];
  persist();
  selectFeeReceiptRecord(lead, "");
}

function getFeeReceiptRecords(lead) {
  const admissionDate = lead.enrolledDate || getDateOnly(lead.createdAt) || todayPlus(0);
  const admissionAmount = getAdmissionPaymentAmount(lead);
  const records = [{
    key: "admission",
    type: "admission",
    title: "Admission Receipt",
    amount: admissionAmount,
    date: admissionDate,
    paymentMode: lead.paymentMode || "Cash",
    transactionId: lead.transactionId || "",
    receiptNo: `${lead.studentId || lead.id.slice(-6)}-${getDateOnly(admissionDate).replaceAll("-", "")}`
  }];

  if (Array.isArray(lead.feePayments)) {
    lead.feePayments.forEach((payment, index) => {
      const paymentDate = payment.paymentDate || getDateOnly(payment.recordedAt) || todayPlus(0);
      records.push({
        key: `payment-${index}`,
        type: "payment",
        title: `${isMonthlyFeeStudent(lead) ? "Monthly" : "Pending"} Fee Receipt ${index + 1}`,
        validUntil: payment.validUntil,
        amount: getMoney(payment.amount),
        date: paymentDate,
        paymentMode: payment.paymentMode || "Cash",
        transactionId: payment.transactionId || "",
        receiptNo: `${lead.studentId || lead.id.slice(-6)}-P${String(index + 1).padStart(2, "0")}-${getDateOnly(paymentDate).replaceAll("-", "")}`
      });
    });
  }

  return records.filter((record) => !(lead.deletedReceiptKeys || []).includes(record.key));
}

function closeFeeReceipt() {
  elements.feeReceiptDialog.close();
}

function openFeeReceiptEdit() {
  const id = elements.feeReceiptDialog.dataset.leadId;
  const lead = leads.find((item) => item.id === id);
  if (!lead) return;

  document.querySelector("#feeReceiptEditLeadId").value = id;
  document.querySelector("#receiptEditStudentName").value = lead.studentName || "";
  document.querySelector("#receiptEditStudentId").value = lead.studentId || "";
  document.querySelector("#receiptEditPhone").value = lead.phone || "";
  document.querySelector("#receiptEditParentPhone").value = lead.parentPhone || "";
  document.querySelector("#receiptEditAadhaarNumber").value = lead.aadhaarNumber || "";
  document.querySelector("#receiptEditCourse").value = lead.course || "";
  document.querySelector("#receiptEditDate").value = lead.enrolledDate || getDateOnly(lead.createdAt) || todayPlus(0);
  document.querySelector("#receiptEditValidityDate").value = lead.validityDate || lead.idCardValidity || "";
  document.querySelector("#receiptEditTotalFee").value = isMonthlyFeeStudent(lead) ? lead.monthlyFee ?? lead.totalFee ?? "" : lead.totalFee ?? lead.fees ?? "";
  document.querySelector("#receiptEditDiscount").value = lead.discount || "";
  document.querySelector("#receiptEditFeeDeposit").value = isMonthlyFeeStudent(lead) ? cycleDeposit(lead) : lead.feeDeposit ?? "0";
  for (const id of ["receiptEditPendingDate","receiptEditPendingFee"]) {
    document.getElementById(id).closest("label").classList.toggle("hidden",isMonthlyFeeStudent(lead));
  }
  document.querySelector("#receiptEditPendingFee").value = getPendingFee(lead);
  document.querySelector("#receiptEditPendingDate").value = getFeeDueDate(lead) || "";
  document.querySelector("#receiptEditPaymentMode").value = lead.paymentMode || "Cash";
  document.querySelector("#receiptEditTransactionId").value = lead.transactionId || "";
  updateReceiptEditPendingFee();
  elements.feeReceiptEditDialog.showModal();
}

function closeFeeReceiptEdit() {
  elements.feeReceiptEditDialog.close();
}

function updateReceiptEditPendingFee() {
  const lead = leads.find((item) => item.id === document.querySelector("#feeReceiptEditLeadId").value);
  const totalFee = getMoney(document.querySelector("#receiptEditTotalFee").value);
  const discount = getMoney(document.querySelector("#receiptEditDiscount").value);
  const deposit = getMoney(document.querySelector("#receiptEditFeeDeposit").value);
  const pending = isMonthlyFeeStudent(lead)
    ? 0
    : Math.max(totalFee - discount - deposit, 0);
  document.querySelector("#receiptEditPendingFee").value = pending;
}

function saveFeeReceiptEdit(event) {
  event.preventDefault();
  const lead = leads.find((item) => item.id === document.querySelector("#feeReceiptEditLeadId").value);
  if (!lead) return;

  const totalFee = document.querySelector("#receiptEditTotalFee").value;
  const discount = document.querySelector("#receiptEditDiscount").value;
  const deposit = document.querySelector("#receiptEditFeeDeposit").value;
  updateReceiptEditPendingFee();
  const pendingFee = document.querySelector("#receiptEditPendingFee").value;
  const pendingDate = document.querySelector("#receiptEditPendingDate").value;
  const validityDate = document.querySelector("#receiptEditValidityDate").value;
  const paymentMode = document.querySelector("#receiptEditPaymentMode").value;

  const payable = Math.max(getMoney(totalFee) - getMoney(discount), 0);
  if (getMoney(discount) > getMoney(totalFee) || getMoney(deposit) > payable) {
    alert("Discount total fee se zyada, ya total paid payable fee se zyada nahi ho sakta.");
    return;
  }
  const laterPaid = (lead.feePayments || []).reduce((sum, payment) => sum + getMoney(payment.amount), 0);
  if (!isMonthlyFeeStudent(lead) && getMoney(deposit) < laterPaid) {
    alert("Total paid saved pending payments se kam nahi ho sakta.");
    return;
  }

  lead.studentName = document.querySelector("#receiptEditStudentName").value.trim();
  lead.studentId = document.querySelector("#receiptEditStudentId").value.replace(/\D/g, "");
  lead.phone = document.querySelector("#receiptEditPhone").value.trim();
  lead.parentPhone = document.querySelector("#receiptEditParentPhone").value.trim();
  lead.aadhaarNumber = formatAadhaarNumber(document.querySelector("#receiptEditAadhaarNumber").value);
  lead.course = document.querySelector("#receiptEditCourse").value.trim();
  lead.enrolledDate = document.querySelector("#receiptEditDate").value || lead.enrolledDate || todayPlus(0);
  lead.totalFee = totalFee;
  lead.fees = totalFee;
  lead.discount = discount;
  lead.feeDeposit = deposit;
  if (!isMonthlyFeeStudent(lead)) lead.admissionPaymentAmount = String(getMoney(deposit) - laterPaid);
  if (isMonthlyFeeStudent(lead)) {
    lead.monthlyFee = totalFee;
    lead.monthlyFeeDeposit = deposit;
    clearMonthlyDues(lead);
  }
  lead.pendingFee = String(getMoney(pendingFee));
  lead.pendingFeeDate = getMoney(pendingFee) > 0 ? pendingDate : "";
  lead.followupDate = lead.pendingFeeDate || lead.followupDate || "";
  lead.paymentMode = paymentMode;
  lead.transactionId = paymentMode === "Online" ? document.querySelector("#receiptEditTransactionId").value.trim() : document.querySelector("#receiptEditTransactionId").value.trim();
  if (isMonthlyFeeStudent(lead) && validityDate && validityDate !== lead.validityDate) lead.monthlyValiditySelected = true;
  lead.validityDate = validityDate;
  lead.idCardValidity = validityDate || lead.idCardValidity || "";
  if (lead.validityLabel && validityDate) lead.validityLabel = "";

  persist();
  closeFeeReceiptEdit();
  elements.feeReceiptDialog.dataset.leadId = lead.id;
  selectFeeReceiptRecord(lead, elements.feeReceiptDialog.dataset.receiptKey || "admission");
  render();
}

function feeSlipMessage(lead, record, validUntil) {
  const monthly = isMonthlyFeeStudent(lead);
  const total = getMoney(monthly ? lead.monthlyFee : lead.totalFee ?? lead.fees);
  const discount = getMoney(lead.discount);
  const pending = getPendingFee(lead);
  return [
    "*Competition Club | " + (isKapoorthala ? "Kapoorthala" : "Alambagh") + ", Lucknow*",
    "*" + record.title + "*",
    "Receipt No: " + record.receiptNo,
    "Date: " + formatDate(record.date),
    "",
    "Student: " + lead.studentName,
    "Student ID: " + (lead.studentId || "-"),
    "Course: " + (lead.course || "-"),
    "",
    (monthly ? "Monthly fee" : "Total fee") + ": Rs " + formatMoney(total),
    "Discount: Rs " + formatMoney(discount),
    "Net payable: Rs " + formatMoney(Math.max(0, total - discount)),
    "*Paid on this receipt: Rs " + formatMoney(record.amount) + "*",
    "Payment mode: " + record.paymentMode,
    ...(monthly ? ["Valid till: " + formatDate(record.validUntil || validUntil)] : [
      "Total paid to date: Rs " + formatMoney(lead.feeDeposit),
      "Current pending fee: Rs " + formatMoney(pending)
    ]),
    ...(pending > 0 && lead.pendingFeeDate ? ["Due date: " + formatDate(lead.pendingFeeDate)] : []),
    "",
    "Download your fee receipt (PDF, valid through " + formatDate(validUntil) + " IST):"
  ].join("\n");
}

async function shareReceiptLink(pdf, message, phone, status, validUntil) {
  const button = document.querySelector("#feeSlipWhatsAppBtn");
  const usingSaved = Boolean(savedReceiptCode);
  const code = savedReceiptCode || shareCode || receiptCode.value.trim();
  const vaultKey = receiptCodeKey();
  const remember = rememberReceipt.checked && !rememberReceipt.disabled && vaultKey;
  resetReceiptLink();
  const version = receiptVersion;
  button.disabled = true;
  status.textContent = "Creating private PDF link...";
  try {
    if (usingSaved) {
      const latest = await receiptVault(vaultKey,"read");
      if (version !== receiptVersion) return;
      if (latest !== code) {
        shareCode = "";
        savedReceiptCode = "";
        forgetReceiptRow.hidden = true;
        receiptSetup.hidden = false;
        status.textContent = "Saved code changed. Enter the receipt code again.";
        receiptCode.focus();
        return;
      }
    }
    // Only the ciphertext goes to Supabase. The key stays in the URL fragment.
    const key = await crypto.subtle.generateKey({name:"AES-GCM",length:256}, true, ["encrypt"]);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await crypto.subtle.encrypt({name:"AES-GCM",iv},key,pdf.output("arraybuffer"));
    const payload = await new Promise((resolve,reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(",")[1]);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(new Blob([iv,encrypted]));
    });
    const {k} = await crypto.subtle.exportKey("jwk", key);
    if (version !== receiptVersion) return;
    const {data,error} = await supabaseClient.rpc("cc_share_receipt",{
      p_center:center,p_code:code,p_payload:payload,p_valid_until:validUntil
    });
    if (version !== receiptVersion) return;
    if (error) throw error;
    if (!/^[a-f0-9-]{36}$/i.test(data)) throw Error("Invalid receipt link");
    shareCode = usingSaved ? "" : code;
    let saveWarning = "";
    if (remember) {
      try {
        await receiptVault(vaultKey,"save",code);
        if (version !== receiptVersion) return;
        savedReceiptCode = code;
        shareCode = "";
        forgetReceiptRow.hidden = false;
      } catch {
        saveWarning = " Code not saved on this device.";
      }
      if (version !== receiptVersion) return;
    }
    const link = new URL("receipt.html", location.href);
    link.hash = data + "." + k;
    const text = message + "\n" + link.href + "\n\nPlease keep this link private.\nThank you!";
    retryChat.href = toWhatsAppAppUrl("https://wa.me/" + phone + "?text=" + encodeURIComponent(text));
    retryChat.hidden = false;
    status.textContent = "PDF link ready for +" + phone + " through " + formatDate(validUntil) + " IST. Anyone with this link can download the receipt.";
    status.textContent += saveWarning;
    retryChat.click();
  } catch (error) {
    if (version !== receiptVersion) return;
    if (error.code === "22007") {
      status.textContent = "Check the course validity date before sharing.";
    } else if (["42501","22P02"].includes(error.code)) {
      shareCode = "";
      savedReceiptCode = "";
      if (!forgetReceiptRow.hidden) {
        await receiptVault(vaultKey,"remove").catch(() => {});
        if (version !== receiptVersion) return;
        forgetReceiptRow.hidden = true;
      }
      receiptSetup.hidden = false;
      status.textContent = "Check this center's Receipt Share Code.";
      receiptCode.focus();
    } else {
      status.textContent = "Link not created. Check your internet and Supabase receipt-links.sql setup.";
    }
  } finally {
    if (version === receiptVersion) button.disabled = false;
  }
}

async function exportReceipt(mode) {
  const {leadId, receiptKey} = elements.feeReceiptDialog.dataset;
  const lead = leads.find(item => item.id === leadId);
  const record = lead && getFeeReceiptRecords(lead).find(item => item.key === receiptKey);
  const status = document.querySelector("#receiptStatus");
  if (!record) return alert("Receipt unavailable. Reopen the student record.");
  const phone = normalizePhone(lead.phone);
  if (mode !== "download" && !/^\d{10,15}$/.test(phone)) return alert("Check the student's phone number first.");
  if (!window.jspdf) return alert("PDF library missing. Check assets/jspdf.js");
  const filename = "Competition-Club-" + record.receiptNo.replace(/[^a-zA-Z0-9_-]/g, "_") + ".pdf";
  let validUntil = "";
  if (mode === "whatsapp") {
    const tillExam = !isMonthlyFeeStudent(lead) && (lead.validityType === "tillExam" || (!lead.validityType && lead.validityLabel === "Till Exam"));
    if (tillExam && !lead.enrolledDate) return alert("Add the admission date before sharing a Till Exam receipt link.");
    validUntil = tillExam ? addMonths(lead.enrolledDate.slice(0,10), 12) : courseExpiry(lead);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(validUntil))
      return alert("Set the course end date in Edit Receipt > Validity date before sharing a link.");
    if (validUntil < new Intl.DateTimeFormat("sv-SE", {timeZone:"Asia/Kolkata"}).format(new Date()))
      return alert("Receipt link validity has expired. Use Download PDF or WhatsApp PDF to share the file directly.");
    if (!supabaseClient || location.protocol !== "https:" || !window.crypto?.subtle)
      return alert("Open the live HTTPS website with Supabase connected to share a receipt link.");
    if (!savedReceiptCode && !shareCode && !receiptCode.value.trim()) {
      receiptSetup.hidden = false;
      status.textContent = "Enter the " + (isKapoorthala ? "Kapoorthala" : "Alambagh") + " Receipt Share Code for this session.";
      receiptCode.focus();
      return;
    }
  }
  const stamp = elements.feeReceiptPreview.querySelector(".admin-stamp");
  if (stamp && !stamp.naturalWidth) return alert("Stamp still loading. Please retry.");
  const pdf = receiptPdf(lead, record, stamp);
  if (mode === "whatsapp") return shareReceiptLink(pdf, feeSlipMessage(lead,record,validUntil), phone, status, validUntil);
  if (mode === "share") {
    const file = new File([pdf.output("blob")], filename, {type:"application/pdf"});
    try {
      if (navigator.share && navigator.canShare?.({files:[file]})) {
        if (!confirm("Choose WhatsApp, then select " + lead.studentName + " (+" + phone + ").\n" + record.title + " | Rs " + formatMoney(record.amount))) return;
        await navigator.share({files:[file]});
        return;
      }
    } catch (error) {
      if (error.name === "AbortError") return;
    }
  }
  pdf.save(filename);
  status.textContent = "PDF download requested: " + filename;
  if (mode === "download") return;
  status.textContent += ". Attach this file as a Document in WhatsApp.";
  if (!confirm("Open WhatsApp for " + lead.studentName + " (+" + phone + ")?\nAttach " + filename + " as a Document before sending.")) return;
  const message = "Dear " + lead.studentName + ", please find your Competition Club fee receipt " + record.receiptNo + " for Rs " + formatMoney(record.amount) + " dated " + formatDate(record.date) + ". Thank you.";
  openWhatsApp("https://wa.me/" + phone + "?text=" + encodeURIComponent(message));
}

function receiptPdf(lead, record, stamp) {
  // Reuse the print calculations; canvas preserves Hindi names on mobile.
  const doc = new window.jspdf.jsPDF({unit:"pt", format:"a4"});
  const source = document.createElement("template");
  source.innerHTML = buildFeeReceiptHtml(lead, record);
  const canvas = document.createElement("canvas");
  canvas.width = 1860;
  canvas.height = 2631;
  const ctx = canvas.getContext("2d");
  ctx.scale(1.5, 1.5);
  const logo = elements.feeReceiptPreview.querySelector("img");
  const ink = "#172e50";
  function finish() {
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(38, 42, 1164, y - 42);
    ctx.translate(620, (y + 265) / 2);
    ctx.rotate(-Math.PI / 6);
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(30,58,100,0.065)";
    ctx.font = "bold 94px Arial";
    ctx.fillText("COMPETITION CLUB", 0, 0);
    ctx.restore();
    doc.addImage(canvas.toDataURL("image/jpeg", .94), "JPEG", 0, 0, 595, 842);
  }
  let y;
  function header() {
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.fillStyle = ink;
    ctx.fillRect(38,42,1164,9);
    ctx.fillStyle = "#c62538";
    ctx.fillRect(38,42,190,9);
    if (logo?.naturalWidth && location.protocol !== "file:") {
      ctx.drawImage(logo, 65, 70, 150, 150);
    } else {
      ctx.font = "bold 32px Arial";
      ctx.fillText("Competition", 64, 141, 175);
      ctx.fillStyle = ink;
      ctx.fillText("Club", 64, 179);
    }
    ctx.fillStyle = ink;
    ctx.textAlign = "center";
    ctx.font = "bold 42px Arial";
    ctx.fillText("FEE RECEIPT", 540, 120);
    ctx.font = "bold 23px Arial";
    ctx.fillText(record.title, 540, 158, 550);
    ctx.font = "21px Arial";
    ctx.fillText("Receipt No: " + record.receiptNo, 540, 192, 550);
    ctx.textAlign = "left";
    const address = source.content.querySelector("address");
    const lines = Array.from(address.childNodes, node => node.textContent.trim()).filter(Boolean);
    lines.forEach((line, i) => {
      ctx.font = i ? "19px Arial" : "bold 21px Arial";
      ctx.fillText(line, 840, 152 + (i - (lines.length-1)/2)*26, 330);
    });
    ctx.fillRect(60,239,1120,2);
    ctx.restore();
    y = 265;
  }
  function space(height) {
    if (y + height <= 1680) return;
    finish();
    doc.addPage();
    header();
  }
  header();
  for (const table of source.content.querySelectorAll("table")) {
    const widths = table.classList.contains("receipt-course-table") ? [100,300,230,200,290] : [278,282,278,282];
    for (const row of table.rows) {
      if (row.hasAttribute("data-private")) continue;
      let column = 0;
      const cells = Array.from(row.cells, cell => {
        const width = widths.slice(column, column + cell.colSpan).reduce((a,b) => a+b);
        column += cell.colSpan;
        const label = cell.tagName === "TH" || (table.classList.contains("receipt-payment-table") && cell.cellIndex % 2 === 0);
        const font = label ? "bold 19px Arial" : "20px Arial";
        ctx.font = font;
        const lines = [""];
        for (const word of cell.textContent.trim().split(/\s+/)) {
          if (ctx.measureText(lines.at(-1) + word).width > width - 22 && lines.at(-1)) lines.push("");
          lines[lines.length-1] += word + " ";
        }
        return {width, label, font, lines};
      });
      const height = 16 + 27 * Math.max(...cells.map(c => c.lines.length));
      space(height);
      let x = 60;
      for (const cell of cells) {
        const heading = row.parentElement.tagName === "THEAD" || cells.length === 1;
        ctx.fillStyle = heading ? ink : cell.label ? "#f1f5fa" : "white";
        ctx.fillRect(x,y,cell.width,height);
        ctx.strokeStyle = "#53657b";
        ctx.strokeRect(x,y,cell.width,height);
        ctx.fillStyle = heading ? "white" : "#142337";
        ctx.font = cell.font;
        cell.lines.forEach((line,i) => ctx.fillText(line.trim(), x+11, y+height/2+7+(i-(cell.lines.length-1)/2)*27, cell.width-22));
        x += cell.width;
      }
      y += height;
    }
    y += 25;
  }
  const footerHeight = stamp ? 310 : 178;
  space(footerHeight);
  ctx.fillStyle = ink;
  ctx.font = "19px Arial";
  ctx.fillText("Note: Please check the student and payment details. Report any discrepancy to reception.",60,y+22);
  ctx.font = "bold 19px Arial";
  const baseline = y + footerHeight - 34;
  ctx.fillRect(60,baseline-29,210,1.5);
  ctx.fillRect(970,baseline-29,210,1.5);
  ctx.save();
  ctx.textAlign = "center";
  ctx.fillText("Student Signature",165,baseline);
  ctx.fillText("Admin Signature",1075,baseline);
  ctx.restore();
  if (stamp) {
    const scale = 192 / Math.max(stamp.naturalWidth, stamp.naturalHeight);
    const w = stamp.naturalWidth * scale, h = stamp.naturalHeight * scale;
    ctx.drawImage(stamp,1075-w/2,baseline-39-h,w,h);
  }
  y += footerHeight;
  finish();
  return doc;
}

function printCurrentFeeReceipt() {
  const lead = leads.find((item) => item.id === elements.feeReceiptDialog.dataset.leadId);
  if (!lead) return;
  const record = getFeeReceiptRecords(lead).find((item) => item.key === elements.feeReceiptDialog.dataset.receiptKey) || getFeeReceiptRecords(lead)[0];
  if (!record) return;
  const printWindow = window.open("", "_blank");
  if (!printWindow) {
    alert("Popup blocked hai. Browser me popup allow karke phir Print dabayein.");
    return;
  }
  printWindow.document.write(`
    <!doctype html>
    <html>
      <head>
        <title>${escapeHtml(lead.studentName)} Fee Receipt</title>
        <style>
          body { margin: 0; padding: 20px; font-family: Arial, sans-serif; background: #fff; color: #111; }
          ${getFeeReceiptPrintCss()}
        </style>
      </head>
      <body>${buildFeeReceiptHtml(lead, record)}</body>
    </html>
  `);
  printWindow.document.close();
  printWindow.onload = () => printWindow.print();
}

function buildFeeReceiptHtml(lead, receiptRecord = null) {
  const record = receiptRecord || getFeeReceiptRecords(lead)[0];
  if (!record) return "";
  const totalFee = getMoney(isMonthlyFeeStudent(lead) ? lead.monthlyFee : lead.totalFee ?? lead.fees);
  const discount = getMoney(lead.discount);
  const payable = Math.max(totalFee - discount, 0);
  const paid = getMoney(record.amount);
  const totalPaid = isMonthlyFeeStudent(lead) ? cycleDeposit(lead) : getMoney(lead.feeDeposit);
  const pending = getPendingFee(lead);
  const monthly = isMonthlyFeeStudent(lead);
  const receiptExpiry = monthly && (record.validUntil || courseExpiry(lead));
  const validityDisplay = monthly ? "Monthly" : getValidityDisplay(lead);
  const installments = Array.isArray(lead.pendingInstallments) ? lead.pendingInstallments.filter((item) => getMoney(item.amount) > 0 || item.date) : [];
  const installmentRows = record.type === "admission" && installments.length
    ? installments.map((item, index) => `
        <tr>
          <td>Due Amount ${index + 1}</td>
          <td>Rs ${getMoney(item.amount).toLocaleString("en-IN")}/-</td>
          <td>${item.paymentMode || "Payment Mode"}</td>
          <td>${item.date ? formatDate(item.date) : ""}${item.transactionId ? ` | Txn: ${escapeHtml(item.transactionId)}` : ""}</td>
        </tr>
      `).join("")
    : record.type === "admission"
    ? `<tr><td>Due Amount</td><td>Rs ${pending.toLocaleString("en-IN")}/-</td><td>Due Date</td><td>${lead.pendingFeeDate ? formatDate(lead.pendingFeeDate) : ""}</td></tr>`
    : `<tr><td>Receipt Against</td><td>Pending Fee</td><td>Payment Date</td><td>${formatDate(record.date)}</td></tr>`;

  return `
    <article class="fee-receipt">
      <div class="receipt-watermark">COMPETITION CLUB</div>
      <header class="receipt-head">
        <img src="assets/logo.jpeg" alt="Competition Club logo" />
        <div class="receipt-title">
          <h3>FEE RECEIPT</h3>
          <span>${escapeHtml(record.title)} | Receipt No: ${escapeHtml(record.receiptNo)}</span>
        </div>
        <address>
          <strong>COMPETITION CLUB</strong><br />
          ${isKapoorthala ? "Kapoorthala Center, Lucknow" : `Near Tushar Library Sector B,<br />
          Bargawan, LDA Colony, Alambagh<br />
          Lucknow (226012)<br />
          Contact: 8004141087`}
        </address>
      </header>

      <table class="receipt-info-table">
        <tbody>
          <tr><th>Student Name</th><td>${escapeHtml(lead.studentName || "")}</td><th>Date</th><td>${formatDate(record.date)}</td></tr>
          <tr><th>Student ID</th><td>${escapeHtml(lead.studentId || "")}</td><th>Payment Mode</th><td>${escapeHtml(record.paymentMode || "Cash")}</td></tr>
          <tr><th>Contact No.</th><td>${escapeHtml(lead.phone || "")}</td><th>Transaction ID</th><td>${escapeHtml(record.transactionId || "")}</td></tr>
          <tr data-private><th>Aadhaar No.</th><td>${escapeHtml(lead.aadhaarNumber || "")}</td><th>Parent Phone</th><td>${escapeHtml(lead.parentPhone || "")}</td></tr>
          <tr><th>Course</th><td>${escapeHtml(lead.course || "")}</td><th>Validity</th><td>${escapeHtml(validityDisplay)}</td></tr>
        </tbody>
      </table>

      <table class="receipt-course-table">
        <thead>
          <tr><th>S.No.</th><th>Course Name</th><th>Total Fee</th><th>Discount</th><th>Payable Amount</th></tr>
        </thead>
        <tbody>
          <tr><td>1</td><td>${escapeHtml(lead.course || "")}</td><td>Rs ${totalFee.toLocaleString("en-IN")}/-</td><td>Rs ${discount.toLocaleString("en-IN")}/-</td><td>Rs ${payable.toLocaleString("en-IN")}/-</td></tr>
          <tr><th colspan="4">Total (Rs.)</th><th>Rs ${payable.toLocaleString("en-IN")}/-</th></tr>
          <tr><th colspan="2">Total (in Words)</th><td colspan="3">${numberToWords(payable)} Rupees Only/-</td></tr>
        </tbody>
      </table>

      ${record.type === "payment" ? `
      <table class="receipt-info-table">
        <tbody>
          <tr><th colspan="4">Admission Fee Details</th></tr>
          <tr><th>Admission Date</th><td>${lead.enrolledDate ? formatDate(lead.enrolledDate) : "Not recorded"}</td><th>Paid at Admission</th><td>Rs ${formatMoney(getAdmissionPaymentAmount(lead))}/-</td></tr>
          <tr><th>Admission Payment Mode</th><td>${escapeHtml(lead.paymentMode || "Not recorded")}</td><th>Admission Transaction ID</th><td>${escapeHtml(lead.transactionId || "-")}</td></tr>
        </tbody>
      </table>` : ""}
      <table class="receipt-payment-table">
        <tbody>
          <tr><td>Payable Amount</td><td>Rs ${payable.toLocaleString("en-IN")}/-</td><td>Paid Date</td><td>${formatDate(record.date)}</td></tr>
          ${monthly ? `<tr><td>This Receipt Payment</td><td>Rs ${formatMoney(paid)}/-</td><td>Valid Till</td><td>${receiptExpiry ? formatDate(receiptExpiry) : "-"}</td></tr>` : `
          <tr><td>This Receipt Payment</td><td>Rs ${paid.toLocaleString("en-IN")}/-</td><td>Current Pending Amount</td><td>Rs ${pending.toLocaleString("en-IN")}/-</td></tr>
          <tr><td>Total Paid to Date</td><td>Rs ${totalPaid.toLocaleString("en-IN")}/-</td><td>Net Payable After Discount</td><td>Rs ${payable.toLocaleString("en-IN")}/-</td></tr>
          ${installmentRows}`}
        </tbody>
      </table>

      <p class="receipt-note"><strong>Note:</strong> Please check name, contact number, course name, fee amount and due date properly. In case of any issue, get it rectified immediately.</p>
      <div class="receipt-signatures" style="align-items:flex-end;break-inside:avoid;text-align:center;font-weight:bold">
        <span style="width:145px;max-width:48%;border-top:1px solid;padding-top:6px">Student Signature</span>
        <div style="width:145px;max-width:48%">
          ${receiptStamp() ? `<img class="admin-stamp" src="${escapeHtml(receiptStamp())}" alt="Admin stamp" style="display:block;margin:0 auto 6px;width:125px;max-width:100%;height:125px;object-fit:contain">` : ""}
          <span style="display:block;border-top:1px solid;padding-top:6px">Admin Signature</span>
        </div>
      </div>
    </article>
  `;
}

function getFeeReceiptPrintCss() {
  return `
    .fee-receipt { position: relative; width: 760px; margin: 0 auto; padding: 18px; border: 1px solid #111; background: #fff; }
    .receipt-watermark { position: absolute; inset: 40% auto auto 7%; transform: rotate(-32deg); font-size: 58px; font-weight: 800; color: rgba(0,0,0,.08); white-space: nowrap; pointer-events: none; }
    .receipt-head { display: grid; grid-template-columns: 120px 1fr 230px; align-items: center; gap: 12px; border: 1px solid #111; padding: 8px; }
    .receipt-head img { width: 88px; height: 88px; object-fit: contain; }
    .receipt-title { text-align: center; align-self: end; }
    .receipt-title h3 { margin: 0 0 4px; font-size: 16px; }
    .receipt-title span { font-size: 11px; font-weight: 700; }
    .receipt-head address { margin: 0; font-style: normal; font-size: 11px; line-height: 1.35; }
    .receipt-info-table, .receipt-course-table, .receipt-payment-table { width: 100%; border-collapse: collapse; margin-top: 18px; font-size: 12px; }
    .receipt-info-table th, .receipt-info-table td, .receipt-course-table th, .receipt-course-table td, .receipt-payment-table td { border: 1px solid #111; padding: 6px; text-align: left; vertical-align: top; }
    .receipt-course-table thead th { text-align: center; }
    .receipt-course-table td:first-child { text-align: center; width: 48px; }
    .receipt-note { margin: 28px 0 54px; font-size: 12px; line-height: 1.5; }
    .receipt-signatures { display: flex; justify-content: space-between; margin-top: 38px; font-size: 13px; }
  `;
}

function numberToWords(amount) {
  const number = Math.floor(Number(amount) || 0);
  if (number === 0) return "Zero";
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const underHundred = (value) => value < 20 ? ones[value] : `${tens[Math.floor(value / 10)]}${value % 10 ? ` ${ones[value % 10]}` : ""}`;
  const underThousand = (value) => {
    if (value < 100) return underHundred(value);
    return `${ones[Math.floor(value / 100)]} Hundred${value % 100 ? ` ${underHundred(value % 100)}` : ""}`;
  };
  const parts = [];
  let rest = number;
  const crore = Math.floor(rest / 10000000);
  if (crore) { parts.push(`${underThousand(crore)} Crore`); rest %= 10000000; }
  const lakh = Math.floor(rest / 100000);
  if (lakh) { parts.push(`${underThousand(lakh)} Lakh`); rest %= 100000; }
  const thousand = Math.floor(rest / 1000);
  if (thousand) { parts.push(`${underThousand(thousand)} Thousand`); rest %= 1000; }
  if (rest) parts.push(underThousand(rest));
  return parts.join(" ");
}

function openForm(id) {
  const lead = leads.find((item) => item.id === id);
  elements.form.reset();
  elements.form.dataset.studentPhoto = lead?.studentPhoto || "";
  document.querySelector("#leadId").value = lead?.id || "";
  document.querySelector("#studentId").value = lead?.studentId || "Auto generated after save";
  elements.formTitle.textContent = lead ? "Edit Enquiry" : "New Enquiry";
  elements.deleteBtn.hidden = !lead;
  toggleAdvancedLeadFields(false);
  updateEnquiryPhotoText(lead?.studentPhoto ? "Photo saved" : "No photo selected");

  if (lead) {
    Object.entries(lead).forEach(([key, value]) => {
      const input = document.querySelector(`#${key}`);
      if (input) input.value = value || "";
    });
  }
  updateDuplicateStudentWarning();

  elements.dialog.showModal();
  document.querySelector("#studentName").focus();
}

function closeForm() {
  elements.dialog.close();
}

function updateDuplicateStudentWarning(match = null) {
  const warning = document.querySelector("#duplicateStudentWarning");
  if (!warning) return;
  const duplicate = match?.id ? match : findDuplicateStudentByPhone(document.querySelector("#phone").value, document.querySelector("#leadId").value);
  warning.classList.toggle("hidden", !duplicate);
  warning.innerHTML = duplicate ? buildDuplicateStudentMessage(duplicate) : "";
}

function findDuplicateStudentByPhone(phone, currentId = "") {
  const target = getComparablePhone(phone);
  if (!target) return null;
  return leads.find((lead) => {
    if (lead.id === currentId) return false;
    return [lead.phone, lead.parentPhone].some((value) => getComparablePhone(value) === target);
  }) || null;
}

function getComparablePhone(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.length >= 10) return digits.slice(-10);
  return digits;
}

function buildDuplicateStudentMessage(lead) {
  return `
    <strong>Already available:</strong>
    ${escapeHtml(lead.studentName || "Student")} |
    ID ${escapeHtml(lead.studentId || "-")} |
    ${escapeHtml(getStudentDeskLocation(lead))} |
    ${escapeHtml(getStudentCurrentStatusLabel(lead))}
  `;
}

function buildDuplicateStudentText(lead) {
  return `Already available: ${lead.studentName || "Student"} | ID ${lead.studentId || "-"} | ${getStudentDeskLocation(lead)} | ${getStudentCurrentStatusLabel(lead)}`;
}

function getStudentDeskLocation(lead) {
  if (lead.studentDeskOnly) return "Student Desk";
  if (lead.status === "enquiry" || lead.status === "lost") return "Enquiry Desk";
  if (lead.status === "demo") return "Demo Desk";
  if (lead.status === "enrolled") {
    return isMonthlyFeeStudent(lead) || hasFeePending(lead) ? "Admission Desk" : "Student Desk";
  }
  return "Student Record";
}

function openLeadDetail(id,reason = "") {
  const lead = leads.find((item) => item.id === id);
  if (!lead) return;

  document.querySelector("#leadDetailId").value = id;
  elements.leadDetailDialog.dataset.reason = reason;
  document.querySelector("#leadDetailTitle").textContent = lead.studentName || "Student Details";
  document.querySelector("#leadDetailSummary").innerHTML = buildLeadDetailSummary(lead);
  updateLeadDetailWelcomeButton(lead);
  document.querySelector("#callResponseDate").value = todayPlus(0);
  document.querySelector("#callResponseTime").value = getCurrentTimeInput();
  document.querySelector("#callNextFollowupDate").value = (reason === "attendance" ? lead.attendanceFollowup : lead.followupDate) || "";
  document.querySelector("#callResponseText").value = "";
  renderCallHistory(lead);
  elements.leadDetailDialog.showModal();
  document.querySelector("#callResponseText").focus();
}

function closeLeadDetail() {
  elements.leadDetailDialog.close();
}

function updateLeadDetailWelcomeButton(lead) {
  const button = document.querySelector("#leadDetailWelcomeBtn");
  const isPending = lead.status !== "enrolled" && !lead.welcomeMessageOpenedAt;
  button.hidden = !isPending;
  button.textContent = isPending ? "Send Welcome WhatsApp" : "Welcome Message Opened";
}

function sendWelcomeFromLeadDetail() {
  const id = document.querySelector("#leadDetailId").value;
  sendWelcomeWhatsApp(id);
  const lead = leads.find((item) => item.id === id);
  if (!lead) return;
  document.querySelector("#leadDetailSummary").innerHTML = buildLeadDetailSummary(lead);
  updateLeadDetailWelcomeButton(lead);
  renderCallHistory(lead);
}

function buildLeadDetailSummary(lead) {
  const details = [
    ["Student ID", lead.studentId],
    ["Student name", lead.studentName],
    ["Gender", getGenderLabel(lead.gender)],
    ["Parent name", lead.parentName],
    ["Student phone", lead.phone],
    ["Parents phone", lead.parentPhone],
    ["Course", lead.course],
    ["Source", lead.source],
    ["Status", lead.status],
    ["Welcome Message", getWelcomeMessageStatusText(lead)],
    ["Counselor", lead.counselor],
    ["Follow-up", lead.followupDate ? formatDate(lead.followupDate) : ""],
    ["Remark", lead.notes]
  ];
  return details
    .filter(([, value]) => value)
    .map(([label, value]) => `<div><span>${label}</span><strong>${escapeHtml(value)}</strong></div>`)
    .join("");
}

function renderCallHistory(lead) {
  const history = Array.isArray(lead.callResponses) ? lead.callResponses.slice().reverse() : [];
  document.querySelector("#callHistoryList").innerHTML = history.length
    ? history.map((item) => `
        <div class="call-history-item">
          <strong>${item.date ? formatDate(item.date) : ""}${item.time ? `, ${formatTime(item.time)}` : ""}</strong>
          <p>${escapeHtml(item.response || "")}</p>
          ${item.nextFollowupDate ? `<span>Next follow-up: ${formatDate(item.nextFollowupDate)}</span>` : ""}
        </div>
      `).join("")
    : `<div class="empty-state">No call response saved yet</div>`;
}

function saveCallResponse(event) {
  event.preventDefault();
  const lead = leads.find((item) => item.id === document.querySelector("#leadDetailId").value);
  if (!lead) return;

  const response = document.querySelector("#callResponseText").value.trim();
  const callDate = document.querySelector("#callResponseDate").value;
  const callTime = document.querySelector("#callResponseTime").value;
  const nextFollowupDate = document.querySelector("#callNextFollowupDate").value;
  if (!response) return;

  lead.callResponses = Array.isArray(lead.callResponses) ? lead.callResponses : [];
  const attendanceCall = elements.leadDetailDialog.dataset.reason === "attendance";
  lead.callResponses.push({
    date: callDate,
    time: callTime,
    response: attendanceCall ? "Attendance: " + response : response,
    nextFollowupDate,
    savedAt: new Date().toISOString()
  });
  if (attendanceCall) lead.attendanceFollowup = nextFollowupDate;
  else if (nextFollowupDate) lead.followupDate = nextFollowupDate;
  lead.notes = mergeNotes(lead.notes, `Call ${formatDate(callDate)} ${callTime ? formatTime(callTime) : ""}: ${response}`);

  localStorage.setItem(storageKey, JSON.stringify(leads));
  saveLeadsToSupabase([lead]);
  renderCallHistory(lead);
  document.querySelector("#leadDetailSummary").innerHTML = buildLeadDetailSummary(lead);
  updateLeadDetailWelcomeButton(lead);
  document.querySelector("#callResponseDate").value = todayPlus(0);
  document.querySelector("#callResponseTime").value = getCurrentTimeInput();
  document.querySelector("#callNextFollowupDate").value = (attendanceCall ? lead.attendanceFollowup : lead.followupDate) || "";
  document.querySelector("#callResponseText").value = "";
  render();
  if (!elements.leadDetailDialog.open) elements.leadDetailDialog.showModal();
  document.querySelector("#callResponseText").focus();
}

function toggleAdvancedLeadFields(show) {
  document.querySelectorAll(".advanced-lead-field").forEach((field) => {
    field.classList.toggle("hidden", !show);
  });
}

function updateEnquiryPhoto(event) {
  const file = event.target.files?.[0];
  if (!file) {
    updateEnquiryPhotoText(elements.form.dataset.studentPhoto ? "Photo saved" : "No photo selected");
    return;
  }

  cropImageFile(file)
    .then((photo) => {
      elements.form.dataset.studentPhoto = photo;
      updateEnquiryPhotoText(file.name);
    })
    .catch((error) => {
      if (error?.message === "Photo crop cancelled") {
        updateEnquiryPhotoText(elements.form.dataset.studentPhoto ? "Photo saved" : "No photo selected");
        return;
      }
      alert("Photo read nahi ho pa rahi hai. Please JPG/PNG photo select karein.");
      event.target.value = "";
      updateEnquiryPhotoText(elements.form.dataset.studentPhoto ? "Photo saved" : "No photo selected");
    });
}

function openAdmissionDocs(id) {
  const lead = leads.find((item) => item.id === id);
  if (!lead) return;

  document.querySelector("#admissionDocsLeadId").value = id;
  document.querySelector("#admissionDocsTitle").textContent = `${lead.studentName || "Student"} Documents`;
  document.querySelector("#admissionPhotoUpload").value = "";
  document.querySelector("#admissionAadhaarUpload").value = "";
  renderAdmissionDocsPreview(lead);
  elements.admissionDocsDialog.showModal();
}

function closeAdmissionDocs() {
  elements.admissionDocsDialog.close();
}

function renderAdmissionDocsPreview(lead) {
  document.querySelector("#admissionPhotoPreview").innerHTML = lead.studentPhoto
    ? `<img src="${lead.studentPhoto}" alt="${escapeHtml(lead.studentName || "Student")} photo" />`
    : `<span>No photo uploaded</span>`;
  document.querySelector("#admissionAadhaarPreview").innerHTML = lead.aadhaarDocument
    ? lead.aadhaarDocument.type === "application/pdf"
      ? `<span>PDF saved<br />${escapeHtml(lead.aadhaarDocument.name || "Aadhaar PDF")}</span>`
      : `<img src="${lead.aadhaarDocument.data}" alt="Aadhaar card" />`
    : `<span>No Aadhaar uploaded</span>`;
}

function updateAdmissionDocsPhoto(event) {
  const file = event.target.files?.[0];
  const lead = leads.find((item) => item.id === document.querySelector("#admissionDocsLeadId").value);
  if (!file || !lead) return;

  cropImageFile(file)
    .then((photo) => {
      lead.studentPhoto = photo;
      persist();
      renderAdmissionDocsPreview(lead);
      renderFeeFollowup();
    })
    .catch((error) => {
      if (error?.message === "Photo crop cancelled") return;
      alert("Photo read nahi ho pa rahi hai. Please JPG/PNG photo select karein.");
      event.target.value = "";
    });
}

function updateAdmissionDocsAadhaar(event) {
  const file = event.target.files?.[0];
  const lead = leads.find((item) => item.id === document.querySelector("#admissionDocsLeadId").value);
  if (!file || !lead) return;

  const saveAadhaar = (data, type = file.type || "image/jpeg") => {
    lead.aadhaarDocument = { name: file.name, type, data, savedAt: new Date().toISOString() };
    persist();
    renderAdmissionDocsPreview(lead);
    renderFeeFollowup();
  };

  if (file.type === "application/pdf") {
    if (file.size > 900000) {
      alert("PDF file 900 KB se chhoti rakhein. Image upload karenge to software automatically compress kar dega.");
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.addEventListener("load", () => saveAadhaar(reader.result, "application/pdf"));
    reader.addEventListener("error", () => alert("Aadhaar PDF read nahi ho pa rahi hai."));
    reader.readAsDataURL(file);
    return;
  }

  compressImageFile(file)
    .then((photo) => saveAadhaar(photo, file.type || "image/jpeg"))
    .catch(() => {
      alert("Aadhaar file read nahi ho pa rahi hai. Please image/PDF select karein.");
      event.target.value = "";
    });
}

function updateEnquiryPhotoText(text) {
  const label = document.querySelector("#enquiryPhotoText");
  if (label) label.textContent = text;
}

function openStudentForm(id) {
  const lead = leads.find((item) => item.id === id);
  elements.studentForm.reset();
  document.querySelector("#studentRecordId").value = lead?.id || "";
  document.querySelector("#studentDeskId").value = lead?.studentId || "";
  elements.studentFormTitle.textContent = lead ? "Edit Student" : "Add Previous Student";
  document.querySelector("#deleteStudentBtn").hidden = !lead;

  if (lead) {
    document.querySelector("#studentDeskName").value = lead.studentName || "";
    document.querySelector("#studentDeskPhone").value = lead.phone || "";
    document.querySelector("#studentDeskCourse").value = lead.course || "";
    document.querySelector("#studentDeskParent").value = lead.parentName || "";
    document.querySelector("#studentDeskAdmissionDate").value = lead.enrolledDate || "";
    document.querySelector("#studentDeskValidity").value = lead.idCardValidity || "";
    document.querySelector("#studentDeskTotalFee").value = lead.totalFee || lead.fees || "";
    document.querySelector("#studentDeskDiscount").value = lead.discount || "";
    document.querySelector("#studentDeskDeposit").value = lead.feeDeposit || lead.totalFee || lead.fees || "";
    document.querySelector("#studentDeskAddress").value = lead.address || "";
    document.querySelector("#studentDeskEmergencyPhone").value = lead.emergencyPhone || "";
    document.querySelector("#studentDeskNotes").value = lead.notes || "";
  } else {
    document.querySelector("#studentDeskAdmissionDate").value = todayPlus(0);
    document.querySelector("#studentDeskValidity").value = todayPlus(365);
  }

  elements.studentDialog.showModal();
  document.querySelector("#studentDeskName").focus();
}

function closeStudentForm() {
  elements.studentDialog.close();
}

function openPendingFeeScheduleDialog(id) {
  const lead = leads.find((item) => item.id === id);
  if (!lead) return;
  const pending = getPendingFee(lead);

  document.querySelector("#studentFeeScheduleLeadId").value = id;
  document.querySelector("#studentFeeScheduleSummary").innerHTML = `
    <span><strong>${escapeHtml(lead.studentName || "Student")}</strong></span>
    <span>Roll No. ${escapeHtml(lead.studentId || "-")}</span>
    <span>${escapeHtml(lead.course || "-")}</span>
    <span>Total: Rs ${getMoney(lead.totalFee || lead.fees).toLocaleString("en-IN")}</span>
    <span>Pending: Rs ${pending.toLocaleString("en-IN")}</span>
  `;
  document.querySelector("#studentPendingInstallmentList").innerHTML = "";
  addStudentPendingInstallmentRow({ amount: String(pending), date: getFeeDueDate(lead) || todayPlus(7) });
  elements.studentFeeScheduleDialog.showModal();
}

function closeStudentFeeScheduleDialog() {
  elements.studentFeeScheduleDialog.close();
}

function addStudentPendingInstallmentRow(installment = {}) {
  const row = document.createElement("div");
  row.className = "pending-installment-row";
  row.innerHTML = `
    <div class="pending-fee-date-pair">
      <label>Pending fee<input class="student-pending-installment-amount" type="number" min="0" step="100" value="${escapeHtml(installment.amount || "")}" required /></label>
      <label>Pending date<input class="student-pending-installment-date" type="date" value="${escapeHtml(installment.date || "")}" required /></label>
    </div>
    <button class="small-button danger-lite" type="button">Remove</button>
  `;
  row.querySelector("button").addEventListener("click", () => row.remove());
  document.querySelector("#studentPendingInstallmentList").appendChild(row);
}

function saveStudentPendingFeeSchedule(event) {
  event.preventDefault();
  const lead = leads.find((item) => item.id === document.querySelector("#studentFeeScheduleLeadId").value);
  if (!lead) return;

  const installments = [...document.querySelectorAll("#studentPendingInstallmentList .pending-installment-row")]
    .map((row) => ({
      amount: row.querySelector(".student-pending-installment-amount").value,
      date: row.querySelector(".student-pending-installment-date").value,
      paymentMode: "Cash",
      transactionId: ""
    }))
    .filter((item) => getMoney(item.amount) > 0 && item.date);
  const pendingTotal = installments.reduce((total, item) => total + getMoney(item.amount), 0);

  if (!installments.length || pendingTotal <= 0) {
    alert("Please add pending fee amount and date.");
    return;
  }

  const currentPending = getPendingFee(lead);
  if (pendingTotal !== currentPending) {
    alert(`Schedule total current pending fee Rs ${currentPending.toLocaleString("en-IN")} ke equal hona chahiye.`);
    return;
  }

  lead.status = "enrolled";
  lead.feePlan = "oneTime";
  lead.pendingInstallments = installments;
  lead.pendingFee = String(pendingTotal);
  lead.pendingFeeDate = installments[0]?.date || "";
  lead.followupDate = lead.pendingFeeDate;
  lead.fees = lead.totalFee || lead.fees || "";
  lead.notes = mergeNotes(lead.notes, `Pending fee schedule added on ${formatDate(todayPlus(0))}`);

  persist();
  closeStudentFeeScheduleDialog();
  render();
  switchDesk("admission");
}

function saveStudentRecord(event) {
  event.preventDefault();
  const existingId = document.querySelector("#studentRecordId").value;
  const previousLead = leads.find((item) => item.id === existingId);
  const totalFee = document.querySelector("#studentDeskTotalFee").value;
  const discount = document.querySelector("#studentDeskDiscount").value;
  const deposit = document.querySelector("#studentDeskDeposit").value || Math.max(getMoney(totalFee) - getMoney(discount), 0);
  const lead = {
    ...(previousLead || {}),
    id: existingId || createId(),
    studentDeskOnly: true,
    studentId: document.querySelector("#studentDeskId").value.replace(/\D/g, ""),
    studentName: document.querySelector("#studentDeskName").value.trim(),
    parentName: document.querySelector("#studentDeskParent").value.trim(),
    phone: document.querySelector("#studentDeskPhone").value.trim(),
    course: document.querySelector("#studentDeskCourse").value.trim(),
    source: "Previous Student",
    status: "enrolled",
    enrolledDate: document.querySelector("#studentDeskAdmissionDate").value || todayPlus(0),
    feePlan: "oneTime",
    totalFee,
    discount,
    feeDeposit: String(deposit),
    pendingFee: "0",
    pendingFeeDate: "",
    monthlyFee: "",
    monthlyFeeDeposit: "",
    monthlyDueDate: "",
    fees: totalFee,
    address: document.querySelector("#studentDeskAddress").value.trim(),
    emergencyPhone: document.querySelector("#studentDeskEmergencyPhone").value.trim(),
    idCardValidity: document.querySelector("#studentDeskValidity").value,
    notes: document.querySelector("#studentDeskNotes").value.trim(),
    createdAt: previousLead?.createdAt || new Date().toISOString()
  };

  const existingIndex = leads.findIndex((item) => item.id === lead.id);
  if (existingIndex >= 0) {
    leads[existingIndex] = lead;
  } else {
    leads.unshift(lead);
  }

  persist();
  closeStudentForm();
  render();
  switchDesk("student");
}

function deleteStudentRecord() {
  const id = document.querySelector("#studentRecordId").value;
  if (!id) return;
  if (!confirm("Delete this student from Student Desk?")) return;
  leads = leads.filter((lead) => lead.id !== id);
  localStorage.setItem(storageKey, JSON.stringify(leads));
  deleteLeadFromSupabase(id);
  closeStudentForm();
  render();
  switchDesk("student");
}

function getLeadDemoSlots(lead) {
  if (!lead) return [];
  if (Array.isArray(lead.demoSlots) && lead.demoSlots.length) {
    return lead.demoSlots.filter((slot) => slot.subject && slot.date && slot.time);
  }
  if (lead.demoSubject && lead.demoDate && lead.demoTime) {
    return [{ subject: lead.demoSubject, date: lead.demoDate, time: lead.demoTime }];
  }
  return [];
}

function buildDemoDayGroups(lead) {
  const groups = new Map();
  getLeadDemoSlots(lead)
    .slice()
    .sort((left, right) => `${left.date} ${left.time}`.localeCompare(`${right.date} ${right.time}`))
    .forEach((slot) => {
      if (!groups.has(slot.date)) groups.set(slot.date, []);
      groups.get(slot.date).push(slot);
    });

  return [...groups.entries()].map(([date, slots]) => ({ date, slots }));
}

function getDemoDayCount(lead) {
  return buildDemoDayGroups(lead).length;
}

function buildDemoHistoryHtml(lead) {
  const groups = buildDemoDayGroups(lead);
  if (!groups.length) return "";

  return groups.map((group, index) => {
    const classes = group.slots.map((slot) => `${escapeHtml(slot.subject)} at ${formatTime(slot.time)}`).join(", ");
    return `<p><strong>Day ${index + 1}</strong> - ${formatDate(group.date)}: ${classes}</p>`;
  }).join("");
}

function getNextDemoDate(slots) {
  if (!slots.length) return todayPlus(1);
  const latestDate = slots.map((slot) => slot.date).sort().at(-1);
  const nextDate = new Date(`${latestDate}T00:00:00`);
  if (Number.isNaN(nextDate.getTime())) return todayPlus(1);
  nextDate.setDate(nextDate.getDate() + 1);
  return nextDate.toISOString().slice(0, 10);
}

function updateLeadDemoFields(lead, slots) {
  const sortedSlots = slots
    .filter((slot) => slot.subject && slot.date && slot.time)
    .sort((left, right) => `${left.date} ${left.time}`.localeCompare(`${right.date} ${right.time}`));
  lead.demoSlots = sortedSlots;
  lead.demoDate = sortedSlots[0]?.date || "";
  lead.demoTime = sortedSlots[0]?.time || "";
  lead.demoSubject = sortedSlots.map((slot) => slot.subject).join(", ");
}

function openDemoScheduleForm(id, mode = "replace") {
  const lead = leads.find((item) => item.id === id);
  if (!lead) return;

  document.querySelector("#demoLeadId").value = id;
  elements.demoScheduleForm.dataset.mode = mode;
  document.querySelector("#demoScheduleTitle").textContent = mode === "append" ? "Next Demo" : "Schedule Demo Classes";
  document.querySelector("#demoStudentSummary").innerHTML = `
    <strong>${escapeHtml(lead.studentName)}</strong>
    <span>${escapeHtml(lead.phone)}</span>
    <span>${escapeHtml(lead.course)}</span>
  `;
  document.querySelector("#demoHistory").innerHTML = buildDemoHistoryHtml(lead);
  document.querySelector("#demoSlotList").innerHTML = "";
  const existingSlots = getLeadDemoSlots(lead);
  const defaultDate = getNextDemoDate(existingSlots);
  const slotsToShow = mode === "append"
    ? [{ date: defaultDate, time: "", subject: "" }]
    : (existingSlots.length ? existingSlots : [{ date: lead.demoDate || todayPlus(1), time: lead.demoTime || "", subject: lead.demoSubject || "" }]);
  slotsToShow.forEach((slot) => addDemoSlotRow(slot));
  elements.demoScheduleDialog.showModal();
}

function closeDemoScheduleForm() {
  elements.demoScheduleDialog.close();
}

function addDemoSlotRow(slot = {}) {
  const row = document.createElement("div");
  row.className = "demo-slot-row";
  row.innerHTML = `
    <label>Subject<input class="demo-slot-subject" value="${escapeHtml(slot.subject || "")}" placeholder="Math, Reasoning, English" required /></label>
    <label>Date<input class="demo-slot-date" type="date" value="${escapeHtml(slot.date || todayPlus(1))}" required /></label>
    <label>Time<input class="demo-slot-time" type="time" value="${escapeHtml(slot.time || "")}" required /></label>
    <button class="small-button danger-lite" type="button">Remove</button>
  `;
  row.querySelector("button").addEventListener("click", () => row.remove());
  document.querySelector("#demoSlotList").appendChild(row);
}

function saveDemoSchedule(event) {
  event.preventDefault();
  const lead = leads.find((item) => item.id === document.querySelector("#demoLeadId").value);
  if (!lead) return;

  const rows = [...document.querySelectorAll(".demo-slot-row")];
  const newSlots = rows.map((row) => ({
    subject: row.querySelector(".demo-slot-subject").value.trim(),
    date: row.querySelector(".demo-slot-date").value,
    time: row.querySelector(".demo-slot-time").value
  })).filter((slot) => slot.subject && slot.date && slot.time);

  if (!newSlots.length) {
    alert("Please add at least one demo subject with date and time.");
    return;
  }

  const existingSlots = getLeadDemoSlots(lead);
  const slots = elements.demoScheduleForm.dataset.mode === "append" ? [...existingSlots, ...newSlots] : newSlots;
  lead.status = "demo";
  updateLeadDemoFields(lead, slots);
  lead.followupDate = lead.followupDate || todayPlus(2);
  persist();
  closeDemoScheduleForm();
  render();
  switchDesk("demo");
}

function openScheduleForm(id, defaults = {}) {
  const schedule = schedules.find((item) => item.id === id);
  elements.scheduleForm.reset();
  populateScheduleOptions();
  document.querySelector("#scheduleId").value = schedule?.id || "";
  elements.scheduleFormTitle.textContent = schedule ? "Edit Class" : "Add Class";
  document.querySelector("#deleteScheduleBtn").hidden = !schedule;
  document.querySelector("#classDate").value = schedule?.classDate || defaults.classDate || elements.scheduleDate.value || todayPlus(1);
  document.querySelector("#classRoom").value = defaults.classRoom || "";

  if (schedule) {
    Object.entries(schedule).forEach(([key, value]) => {
      const input = document.querySelector(`#${key}`);
      if (input) input.value = value || "";
    });
  }

  elements.scheduleDialog.showModal();
  document.querySelector("#classStartTime").focus();
}

function closeScheduleForm() {
  elements.scheduleDialog.close();
}

function openBatchPeriodsDialog(defaults = {}) {
  elements.batchPeriodsForm.reset();
  populateBatchPeriodsOptions();
  document.querySelector("#batchPeriodsDate").value = defaults.classDate || elements.scheduleDate.value || todayPlus(1);
  document.querySelector("#batchPeriodsRoom").value = defaults.classRoom || "";
  document.querySelector("#batchPeriodRows").innerHTML = "";
  addBatchPeriodRow({ start: "08:00", end: "09:00" });
  addBatchPeriodRow({ start: "09:00", end: "10:00" });
  addBatchPeriodRow({ start: "10:00", end: "11:00" });
  elements.batchPeriodsDialog.showModal();
}

function closeBatchPeriodsDialog() {
  elements.batchPeriodsDialog.close();
}

function populateBatchPeriodsOptions() {
  populateSelect("#batchPeriodsBatch", schedulerMasters.batches.map((batch) => batch.batchName), "Select batch");
  populateSelect("#batchPeriodsRoom", schedulerMasters.rooms.map((room) => room.roomName), "Select class");
}

function addBatchPeriodRow(period = {}) {
  const row = document.createElement("div");
  row.className = "batch-period-row";
  row.innerHTML = `
    <label>Start<input class="batch-period-start" type="time" value="${escapeHtml(period.start || "")}" required /></label>
    <label>End<input class="batch-period-end" type="time" value="${escapeHtml(period.end || "")}" required /></label>
    <label>Subject<input class="batch-period-subject" value="${escapeHtml(period.subject || "")}" required /></label>
    <label>Teacher<select class="batch-period-teacher" required></select></label>
    <label>Topic<input class="batch-period-topic" value="${escapeHtml(period.topic || "")}" /></label>
    <button class="small-button danger-lite" type="button">Remove</button>
  `;
  const teacherSelect = row.querySelector(".batch-period-teacher");
  teacherSelect.innerHTML = `<option value="">Select teacher</option>` + schedulerMasters.teachers
    .map((teacher) => teacher.teacherName)
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b))
    .map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`)
    .join("");
  if (period.teacher && schedulerMasters.teachers.some((teacher) => teacher.teacherName === period.teacher)) {
    teacherSelect.value = period.teacher;
  }
  row.querySelector("button").addEventListener("click", () => row.remove());
  document.querySelector("#batchPeriodRows").appendChild(row);
}

function saveBatchPeriods(event) {
  event.preventDefault();
  const classDate = document.querySelector("#batchPeriodsDate").value;
  const classBatch = document.querySelector("#batchPeriodsBatch").value;
  const classRoom = document.querySelector("#batchPeriodsRoom").value;
  const rows = [...document.querySelectorAll(".batch-period-row")];
  const newSchedules = rows
    .map((row) => {
      const teacherName = row.querySelector(".batch-period-teacher").value;
      const teacher = getTeacherByName(teacherName);
      return {
        id: createId(),
        classDate,
        classStartTime: row.querySelector(".batch-period-start").value,
        classEndTime: row.querySelector(".batch-period-end").value,
        teacherName,
        teacherPhone: teacher?.teacherPhone || "",
        classSubject: row.querySelector(".batch-period-subject").value.trim(),
        classTopic: row.querySelector(".batch-period-topic").value.trim(),
        classBatch,
        classRoom,
        classNotes: "",
        createdAt: new Date().toISOString()
      };
    })
    .filter((schedule) => schedule.classStartTime && schedule.classEndTime && schedule.teacherName && schedule.classSubject);

  if (!newSchedules.length) {
    alert("Please add at least one period.");
    return;
  }

  const workingSchedules = [...schedules];
  for (const schedule of newSchedules) {
    const conflict = findScheduleConflict(schedule, workingSchedules);
    if (conflict) {
      alert(conflict);
      return;
    }
    workingSchedules.push(schedule);
  }

  schedules = workingSchedules;
  elements.scheduleDate.value = classDate;
  persistSchedules();
  closeBatchPeriodsDialog();
  renderSchedules();
}

function saveSchedule(event) {
  event.preventDefault();
  const existingId = document.querySelector("#scheduleId").value;
  const selectedTeacher = getTeacherByName(document.querySelector("#teacherName").value);
  const schedule = {
    id: existingId || createId(),
    classDate: document.querySelector("#classDate").value,
    classStartTime: document.querySelector("#classStartTime").value,
    classEndTime: document.querySelector("#classEndTime").value,
    teacherName: document.querySelector("#teacherName").value.trim(),
    teacherPhone: document.querySelector("#teacherPhone").value.trim() || selectedTeacher?.teacherPhone || "",
    classSubject: document.querySelector("#classSubject").value.trim(),
    classTopic: document.querySelector("#classTopic").value.trim(),
    classBatch: document.querySelector("#classBatch").value.trim(),
    classRoom: document.querySelector("#classRoom").value.trim(),
    classNotes: document.querySelector("#classNotes").value.trim(),
    createdAt: existingId ? schedules.find((item) => item.id === existingId)?.createdAt || new Date().toISOString() : new Date().toISOString()
  };

  const conflict = findScheduleConflict(schedule);
  if (conflict) {
    alert(conflict);
    return;
  }

  const existingIndex = schedules.findIndex((item) => item.id === schedule.id);
  if (existingIndex >= 0) {
    schedules[existingIndex] = schedule;
  } else {
    schedules.push(schedule);
  }

  elements.scheduleDate.value = schedule.classDate;
  persistSchedules();
  closeScheduleForm();
  renderSchedules();
}

function deleteSchedule() {
  const id = document.querySelector("#scheduleId").value;
  schedules = schedules.filter((schedule) => schedule.id !== id);
  persistSchedules();
  deleteScheduleFromSupabase(id);
  closeScheduleForm();
  renderSchedules();
}

function deleteSelectedWeekSchedules() {
  const range = getWeekRange(elements.scheduleDate.value);
  const weekSchedules = schedules.filter((schedule) => isDateInRange(schedule.classDate, range.start, range.end));
  if (!weekSchedules.length) {
    updateUploadStatus(`No classes found from ${formatDate(range.start)} to ${formatDate(range.end)}.`, "error");
    return;
  }

  const confirmed = confirm(`Delete ${weekSchedules.length} classes from ${formatDate(range.start)} to ${formatDate(range.end)}?`);
  if (!confirmed) return;

  const deleteIds = new Set(weekSchedules.map((schedule) => schedule.id));
  schedules = schedules.filter((schedule) => !deleteIds.has(schedule.id));
  localStorage.setItem(scheduleStorageKey, JSON.stringify(schedules));
  weekSchedules.forEach((schedule) => deleteScheduleFromSupabase(schedule.id));
  renderSchedules();
  updateUploadStatus(`${weekSchedules.length} classes deleted for selected week. You can upload the corrected file now.`, "ok");
}

function copySelectedDaySchedule() {
  const sourceDate = elements.scheduleDate.value;
  const targetDate = elements.copyScheduleDate.value;
  if (!sourceDate || !targetDate) {
    updateUploadStatus("Source date aur copy to date dono select karein.", "error");
    return;
  }
  if (sourceDate === targetDate) {
    updateUploadStatus("Same date par schedule copy nahi ho sakta. Please different copy to date select karein.", "error");
    return;
  }

  const sourceSchedules = schedules
    .filter((schedule) => schedule.classDate === sourceDate)
    .sort(sortScheduleRecords);
  if (!sourceSchedules.length) {
    updateUploadStatus(`${formatDate(sourceDate)} par koi class schedule nahi hai.`, "error");
    return;
  }

  const targetSchedules = schedules.filter((schedule) => schedule.classDate === targetDate);
  if (targetSchedules.length) {
    const confirmed = confirm(`${formatDate(targetDate)} par already ${targetSchedules.length} class${targetSchedules.length === 1 ? "" : "es"} hain. OK dabane par target date ka old schedule replace ho jayega.`);
    if (!confirmed) {
      updateUploadStatus("Copy cancelled. Target date schedule unchanged.", "error");
      return;
    }
  }

  const copiedSchedules = sourceSchedules.map((schedule) => ({
    ...schedule,
    id: createId(),
    classDate: targetDate,
    createdAt: new Date().toISOString(),
    copiedFromDate: sourceDate
  }));
  const workingSchedules = schedules.filter((schedule) => schedule.classDate !== targetDate);
  for (const schedule of copiedSchedules) {
    const conflict = findScheduleConflict(schedule, workingSchedules);
    if (conflict) {
      updateUploadStatus(conflict, "error");
      alert(conflict);
      return;
    }
    workingSchedules.push(schedule);
  }

  targetSchedules.forEach((schedule) => deleteScheduleFromSupabase(schedule.id));
  schedules = workingSchedules;
  elements.scheduleDate.value = targetDate;
  elements.copyScheduleDate.value = todayPlusFrom(targetDate, 1);
  persistSchedules();
  renderSchedules();
  updateUploadStatus(`${sourceSchedules.length} class${sourceSchedules.length === 1 ? "" : "es"} copied from ${formatDate(sourceDate)} to ${formatDate(targetDate)}.`, "ok");
}

function openBatchForm(id) {
  const batch = schedulerMasters.batches.find((item) => item.id === id);
  document.querySelector("#batchForm").reset();
  document.querySelector("#batchId").value = batch?.id || "";
  document.querySelector("#deleteBatchBtn").hidden = !batch;
  if (batch) fillFormFields(batch);
  elements.batchDialog.showModal();
  document.querySelector("#batchName").focus();
}

function saveBatch(event) {
  event.preventDefault();
  const batchGroupLink = document.querySelector("#batchGroupLink").value.trim();
  if (batchGroupLink && !isValidBatchGroupLink(batchGroupLink)) {
    alert("Please enter a valid https://chat.whatsapp.com/ group invite link.");
    return;
  }
  const id = document.querySelector("#batchId").value || createId();
  const batch = {
    id,
    batchName: document.querySelector("#batchName").value.trim(),
    batchGroupLink,
    batchStudentCount: document.querySelector("#batchStudentCount").value,
    batchStartTime: document.querySelector("#batchStartTime").value,
    batchEndTime: document.querySelector("#batchEndTime").value
  };
  upsertMaster("batches", batch);
  elements.batchDialog.close();
}

function deleteBatch() {
  deleteMaster("batches", document.querySelector("#batchId").value);
  elements.batchDialog.close();
}

function openRoomForm(id) {
  const room = schedulerMasters.rooms.find((item) => item.id === id);
  document.querySelector("#roomForm").reset();
  document.querySelector("#roomId").value = room?.id || "";
  document.querySelector("#deleteRoomBtn").hidden = !room;
  if (room) fillFormFields(room);
  elements.roomDialog.showModal();
  document.querySelector("#roomName").focus();
}

function saveRoom(event) {
  event.preventDefault();
  const id = document.querySelector("#roomId").value || createId();
  const room = {
    id,
    roomName: document.querySelector("#roomName").value.trim(),
    roomCapacity: document.querySelector("#roomCapacity").value
  };
  upsertMaster("rooms", room);
  elements.roomDialog.close();
}

function deleteRoom() {
  deleteMaster("rooms", document.querySelector("#roomId").value);
  elements.roomDialog.close();
}

function openTeacherForm(id) {
  const teacher = schedulerMasters.teachers.find((item) => item.id === id);
  document.querySelector("#teacherForm").reset();
  document.querySelector("#teacherId").value = teacher?.id || "";
  document.querySelector("#deleteTeacherBtn").hidden = !teacher;
  if (teacher) {
    document.querySelector("#teacherMasterName").value = teacher.teacherName || "";
    document.querySelector("#teacherMasterPhone").value = teacher.teacherPhone || "";
    document.querySelector("#teacherMasterSubject").value = teacher.teacherSubject || "";
  }
  elements.teacherDialog.showModal();
  document.querySelector("#teacherMasterName").focus();
}

function saveTeacher(event) {
  event.preventDefault();
  const id = document.querySelector("#teacherId").value || createId();
  const teacher = {
    id,
    teacherName: document.querySelector("#teacherMasterName").value.trim(),
    teacherPhone: document.querySelector("#teacherMasterPhone").value.trim(),
    teacherSubject: document.querySelector("#teacherMasterSubject").value.trim()
  };
  upsertMaster("teachers", teacher);
  elements.teacherDialog.close();
}

function deleteTeacher() {
  deleteMaster("teachers", document.querySelector("#teacherId").value);
  elements.teacherDialog.close();
}

function upsertMaster(collection, item) {
  const index = schedulerMasters[collection].findIndex((existing) => existing.id === item.id);
  if (index >= 0) schedulerMasters[collection][index] = item;
  else schedulerMasters[collection].push(item);
  persistSchedulerMasters();
  renderSchedulerMasters();
}

function deleteMaster(collection, id) {
  schedulerMasters[collection] = schedulerMasters[collection].filter((item) => item.id !== id);
  persistSchedulerMasters();
  deleteMasterFromSupabase(id);
  renderSchedulerMasters();
}

function fillFormFields(data) {
  Object.entries(data).forEach(([key, value]) => {
    const input = document.querySelector(`#${key}`);
    if (input) input.value = value || "";
  });
}

function populateScheduleOptions() {
  populateSelect("#teacherName", schedulerMasters.teachers.map((teacher) => teacher.teacherName), "Select teacher");
  populateSelect("#classBatch", schedulerMasters.batches.map((batch) => batch.batchName), "Select batch");
  populateSelect("#classRoom", schedulerMasters.rooms.map((room) => room.roomName), "Select class");
}

function populateSelect(selector, values, placeholder) {
  const select = document.querySelector(selector);
  const current = select.value;
  select.innerHTML = `<option value="">${placeholder}</option>` + values
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b))
    .map((value) => `<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`)
    .join("");
  if (values.includes(current)) select.value = current;
}

function fillTeacherPhoneFromMaster() {
  const teacher = getTeacherByName(document.querySelector("#teacherName").value);
  if (teacher) document.querySelector("#teacherPhone").value = teacher.teacherPhone || "";
}

function getTeacherByName(name) {
  return schedulerMasters.teachers.find((teacher) => teacher.teacherName === name);
}

function getBatchByName(name) {
  return schedulerMasters.batches.find((batch) => batch.batchName === name);
}

function getRoomByName(name) {
  return schedulerMasters.rooms.find((room) => room.roomName === name);
}

function findScheduleConflict(schedule, scheduleSet = schedules) {
  if (!schedule.classStartTime || !schedule.classEndTime) return "";

  const batch = getBatchByName(schedule.classBatch);
  const room = getRoomByName(schedule.classRoom);
  if (batch && room && getMoney(batch.batchStudentCount) > getMoney(room.roomCapacity)) {
    return `${schedule.classRoom} capacity is ${room.roomCapacity}, but ${schedule.classBatch} has ${batch.batchStudentCount} students. Please select a bigger class.`;
  }

  const sameDate = scheduleSet.filter((item) => item.id !== schedule.id && item.classDate === schedule.classDate);
  const teacherConflict = sameDate.find((item) => item.teacherName === schedule.teacherName && timesOverlap(schedule, item));
  if (teacherConflict) {
    return `${schedule.teacherName} already has ${teacherConflict.classSubject} for ${teacherConflict.classBatch} at this time.`;
  }

  const roomConflict = sameDate.find((item) => schedule.classRoom && item.classRoom === schedule.classRoom && timesOverlap(schedule, item));
  if (roomConflict) {
    return `${schedule.classRoom} is already booked for ${roomConflict.classSubject} / ${roomConflict.classBatch} at this time.`;
  }

  const batchConflict = sameDate.find((item) => item.classBatch === schedule.classBatch && timesOverlap(schedule, item));
  if (batchConflict) {
    return `${schedule.classBatch} already has ${batchConflict.classSubject} at this time.`;
  }

  return "";
}

function timesOverlap(left, right) {
  if (!left.classStartTime || !left.classEndTime || !right.classStartTime || !right.classEndTime) return false;
  return left.classStartTime < right.classEndTime && left.classEndTime > right.classStartTime;
}

function updatePendingFeeField() {
  const feePlan = document.querySelector("#feePlan").value;
  if (feePlan === "monthly") {
    const monthlyFee = document.querySelector("#monthlyFee").value;
    const monthlyFeeDeposit = document.querySelector("#monthlyFeeDeposit").value;
    const discount = document.querySelector("#discount").value;
    document.querySelector("#pendingFee").value = calculatePendingFee({ feePlan, monthlyFee, monthlyFeeDeposit, discount });
    return;
  }

  const totalFee = document.querySelector("#totalFee").value || document.querySelector("#fees").value;
  const discount = document.querySelector("#discount").value;
  const feeDeposit = document.querySelector("#feeDeposit").value;
  document.querySelector("#pendingFee").value = calculatePendingFee({ feePlan, totalFee, discount, feeDeposit });
}

function saveLead(event) {
  event.preventDefault();
  const existingId = document.querySelector("#leadId").value;
  const wasNewLead = !existingId;
  const previousLead = leads.find((item) => item.id === existingId);
  const enteredDemoSubject = document.querySelector("#demoSubject").value.trim();
  const enteredDemoDate = document.querySelector("#demoDate").value;
  const enteredDemoTime = document.querySelector("#demoTime").value;
  const keepPreviousDemoSlots = Boolean(
    previousLead?.demoSlots?.length &&
      enteredDemoSubject === (previousLead.demoSubject || "") &&
      enteredDemoDate === (previousLead.demoDate || "") &&
      enteredDemoTime === (previousLead.demoTime || "")
  );
  const lead = {
    id: existingId || createId(),
    studentId: document.querySelector("#studentId").value.replace(/\D/g, ""),
    studentName: document.querySelector("#studentName").value.trim(),
    gender: document.querySelector("#gender").value,
    studentPhoto: elements.form.dataset.studentPhoto || previousLead?.studentPhoto || "",
    parentName: document.querySelector("#parentName").value.trim(),
    phone: document.querySelector("#phone").value.trim(),
    parentPhone: document.querySelector("#parentPhone").value.trim(),
    course: document.querySelector("#course").value.trim(),
    source: document.querySelector("#source").value,
    status: document.querySelector("#status").value,
    demoDate: document.querySelector("#demoDate").value,
    demoTime: document.querySelector("#demoTime").value,
    demoSubject: document.querySelector("#demoSubject").value.trim(),
    demoSlots: keepPreviousDemoSlots
      ? getLeadDemoSlots(previousLead)
      : enteredDemoSubject
      ? [{ subject: enteredDemoSubject, date: enteredDemoDate, time: enteredDemoTime }]
      : getLeadDemoSlots(previousLead || {}),
    followupDate: document.querySelector("#followupDate").value,
    enrolledDate: document.querySelector("#enrolledDate").value,
    feePlan: document.querySelector("#feePlan").value,
    totalFee: document.querySelector("#totalFee").value,
    discount: document.querySelector("#discount").value,
    feeDeposit: document.querySelector("#feeDeposit").value,
    pendingFee: document.querySelector("#pendingFee").value,
    pendingFeeDate: document.querySelector("#pendingFeeDate").value,
    monthlyFee: document.querySelector("#monthlyFee").value,
    monthlyFeeDeposit: document.querySelector("#monthlyFeeDeposit").value,
    monthlyDueDate: document.querySelector("#monthlyDueDate").value,
    fees: document.querySelector("#fees").value,
    counselor: document.querySelector("#counselor").value.trim(),
    notes: document.querySelector("#notes").value.trim(),
    createdAt: new Date().toISOString()
  };

  if (wasNewLead || !lead.studentId) {
    lead.studentId = generateStudentId(lead.createdAt);
  }

  if (lead.status === "enrolled" && !lead.enrolledDate) {
    lead.enrolledDate = todayPlus(0);
  }

  if (lead.status === "enrolled") {
    lead.feePlan = lead.feePlan || "oneTime";
    lead.totalFee = lead.totalFee || lead.fees || "";
    lead.pendingFee = lead.pendingFee || calculatePendingFee(lead);
  }

  const duplicate = findDuplicateStudentByPhone(lead.phone, lead.id);
  if (duplicate) {
    const message = buildDuplicateStudentText(duplicate);
    updateDuplicateStudentWarning(duplicate);
    const proceed = confirm(`${message}\n\nPhir bhi naya record save karna hai?`);
    if (!proceed) return;
  }

  const existingIndex = leads.findIndex((item) => item.id === lead.id);
  if (existingIndex >= 0) {
    lead.createdAt = leads[existingIndex].createdAt;
    leads[existingIndex] = { ...leads[existingIndex], ...lead };
  } else {
    leads.unshift(lead);
  }

  persist();
  closeForm();
  render();

  if (wasNewLead) {
    sendWelcomeWhatsApp(lead.id);
  }
}

function deleteLead() {
  const id = document.querySelector("#leadId").value;
  leads = leads.filter((lead) => lead.id !== id);
  persist();
  deleteLeadFromSupabase(id);
  closeForm();
  render();
}

function exportCsv() {
  const headers = [
    "Student ID",
    "Student Name",
    "Gender",
    "Parent Name",
    "Student Phone",
    "Parents Phone",
    "Course",
    "Source",
    "Status",
    "Welcome Message Status",
    "Welcome Message Opened At",
    "Demo Date",
    "Demo Time",
    "Demo Subject",
    "Follow-up Date",
    "Enrollment Date",
    "Fees Quoted",
    "Total Fee",
    "Fee Plan",
    "Discount",
    "Fee Deposit",
    "Pending Fee",
    "Pending Fee Date",
    "Monthly Fee",
    "Monthly Fee Deposit",
    "Next Monthly Due Date",
    "Counselor",
    "Notes"
  ];
  const rows = leads.map((lead) => [
    lead.studentId,
    lead.studentName,
    getGenderLabel(lead.gender),
    lead.parentName,
    lead.phone,
    lead.parentPhone || "",
    lead.course,
    lead.source,
    lead.status,
    lead.welcomeMessageStatus || "pending",
    lead.welcomeMessageOpenedAt || "",
    lead.demoDate,
    lead.demoTime,
    lead.demoSubject,
    lead.followupDate,
    lead.enrolledDate,
    lead.fees,
    lead.totalFee,
    lead.feePlan,
    lead.discount,
    lead.feeDeposit,
    isMonthlyFeeStudent(lead) ? "" : lead.pendingFee,
    isMonthlyFeeStudent(lead) ? "" : lead.pendingFeeDate,
    lead.monthlyFee,
    lead.monthlyFeeDeposit,
    isMonthlyFeeStudent(lead) ? "" : lead.monthlyDueDate,
    lead.counselor,
    lead.notes
  ]);
  const csv = [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `admissions-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function exportScheduleCsv(filename, rows, reportName) {
  const headers = [
    "Report",
    "Date",
    "Day",
    "Start Time",
    "End Time",
    "Teacher",
    "Teacher Mobile",
    "Subject",
    "Topic",
    "Batch",
    "Classroom",
    "Notes"
  ];
  const data = rows.map((schedule) => [
    reportName,
    schedule.classDate,
    getDayName(schedule.classDate),
    schedule.classStartTime,
    schedule.classEndTime,
    schedule.teacherName,
    schedule.teacherPhone,
    schedule.classSubject,
    schedule.classTopic,
    schedule.classBatch,
    schedule.classRoom,
    schedule.classNotes
  ]);
  downloadCsv(filename, [headers, ...data]);
}

function downloadCsv(filename, rows) {
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function openSettings() {
  document.querySelector("#instituteName").value = settings.instituteName;
  document.querySelector("#countryCode").value = settings.countryCode;
  document.querySelector("#whatsappChannelLink").value = settings.whatsappChannelLink || "";
  document.querySelector("#boysGroupInviteLink").value = settings.boysGroupInviteLink || "";
  document.querySelector("#girlsGroupInviteLink").value = settings.girlsGroupInviteLink || "";
  document.querySelector("#groupInviteLink").value = settings.groupInviteLink || "";
  document.querySelector("#welcomeTemplate").value = settings.welcomeTemplate;
  document.querySelector("#demoTemplate").value = settings.demoTemplate;
  document.querySelector("#feeReminderTemplate").value = settings.feeReminderTemplate;
  document.querySelector("#teacherScheduleTemplate").value = settings.teacherScheduleTemplate;
  document.querySelector("#studentScheduleTemplate").value = settings.studentScheduleTemplate;
  elements.settingsDialog.showModal();
}

function closeSettings() {
  elements.settingsDialog.close();
}

function saveSettings(event) {
  event.preventDefault();
  settings = {
    instituteName: document.querySelector("#instituteName").value.trim() || defaultSettings.instituteName,
    countryCode: document.querySelector("#countryCode").value.replace(/\D/g, "") || defaultSettings.countryCode,
    whatsappChannelLink: document.querySelector("#whatsappChannelLink").value.trim(),
    boysGroupInviteLink: document.querySelector("#boysGroupInviteLink").value.trim(),
    girlsGroupInviteLink: document.querySelector("#girlsGroupInviteLink").value.trim(),
    groupInviteLink: document.querySelector("#groupInviteLink").value.trim(),
    welcomeTemplate: document.querySelector("#welcomeTemplate").value.trim() || defaultSettings.welcomeTemplate,
    demoTemplate: document.querySelector("#demoTemplate").value.trim() || defaultSettings.demoTemplate,
    feeReminderTemplate: document.querySelector("#feeReminderTemplate").value.trim() || defaultSettings.feeReminderTemplate,
    teacherScheduleTemplate: document.querySelector("#teacherScheduleTemplate").value.trim() || defaultSettings.teacherScheduleTemplate,
    studentScheduleTemplate: document.querySelector("#studentScheduleTemplate").value.trim() || defaultSettings.studentScheduleTemplate
  };
  persistSettings();
  closeSettings();
  updateReportPreview();
}

function sendWelcomeWhatsApp(id) {
  const lead = leads.find((item) => item.id === id);
  if (!lead) return;

  const phone = normalizePhone(lead.phone);
  const message = buildWelcomeMessage(lead);
  if (!phone) {
    alert("Please add a valid student WhatsApp number before sending the welcome message.");
    return;
  }

  openWhatsApp(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`);
  markWelcomeMessageOpened(lead);
}

function markWelcomeMessageOpened(lead) {
  lead.welcomeMessageOpenedAt = new Date().toISOString();
  lead.welcomeMessageStatus = "opened";
  persist();
  render();
}

function getWelcomeMessageStatusText(lead) {
  if (lead.welcomeMessageOpenedAt) return `Welcome opened: ${formatDate(getDateOnly(lead.welcomeMessageOpenedAt))}`;
  return "Welcome pending";
}

function buildWelcomeMessage(lead) {
  let message = fillTemplate(settings.welcomeTemplate, lead);
  if (settings.whatsappChannelLink && !message.includes(settings.whatsappChannelLink) && !settings.welcomeTemplate.includes("{channelInvite}")) {
    message = `${message}\n\nFollow our WhatsApp Channel for demo schedule and regular updates:\n${settings.whatsappChannelLink}`;
  }
  const groupLink = getStudentGroupInviteLink(lead);
  if (groupLink && !message.includes(groupLink) && !settings.welcomeTemplate.includes("{groupInvite}")) {
    message = `${message}\n\nJoin your student WhatsApp group:\n${groupLink}`;
  }
  return message;
}

function getStudentGroupInviteLink(lead) {
  if (lead.gender === "boy") return settings.boysGroupInviteLink || settings.groupInviteLink || "";
  if (lead.gender === "girl") return settings.girlsGroupInviteLink || settings.groupInviteLink || "";
  return settings.groupInviteLink || "";
}

function sendDemoWhatsApp(id) {
  const lead = leads.find((item) => item.id === id);
  if (!lead) return;

  const phone = normalizePhone(lead.phone);
  const message = getLeadDemoSlots(lead).length ? buildMultiDemoMessage(lead) : fillTemplate(settings.demoTemplate, lead);
  if (!phone) {
    alert("Please add a valid student WhatsApp number before sending the demo message.");
    return;
  }

  openWhatsApp(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`);
}

function buildMultiDemoMessage(lead) {
  const lines = buildDemoDayGroups(lead).map((group, index) => {
    const classes = group.slots.map((slot) => `${slot.subject} at ${formatTime(slot.time)}`).join(", ");
    return `Day ${index + 1} - ${formatDate(group.date)}: ${classes}`;
  }).join("\n");
  return [
    `Hello ${lead.studentName || "Student"}, your demo classes at ${settings.instituteName} are scheduled:`,
    "",
    lines,
    "",
    "Please reply on WhatsApp if you need any help."
  ].join("\n");
}

function sendRenewalReminder(id) {
  const lead = leads.find(item => item.id === id);
  const state = lead && renewalState(lead);
  if (!state) return renderFeeFollowup();
  const phone = normalizePhone(lead.phone);
  if (!/^\d{10,15}$/.test(phone)) return alert("Check the student's WhatsApp number first.");
  const date = courseExpiry(lead);
  const timing = state === "expired" ? "expired on " + formatDate(date)
    : date === todayPlus(0) ? "expires today (" + formatDate(date) + ")" : "expires on " + formatDate(date);
  const message = [
    "*Competition Club | " + (isKapoorthala ? "Kapoorthala" : "Alambagh") + ", Lucknow*",
    "*Monthly Renewal Reminder*", "",
    "Dear " + (lead.studentName || "Student") + ",",
    "Your monthly admission" + (lead.course ? " for " + lead.course : "") + " " + timing + ".",
    ...(monthlyRate(lead) ? ["Monthly renewal fee: Rs " + formatMoney(monthlyRate(lead))] : []),
    "",
    state === "expired" ? "Please contact reception to renew and resume your classes."
      : "Please renew at reception to continue your classes without a break.",
    "If you have already renewed, please ignore this message.",
    "Thank you!"
  ].join("\n");
  openWhatsApp("https://wa.me/" + phone + "?text=" + encodeURIComponent(message));
}

function sendFeeReminderWhatsApp(id) {
  const lead = leads.find((item) => item.id === id);
  if (!lead) return;

  if (getPendingFee(lead) <= 0) {
    alert("Full fee payment is complete, so no reminder is needed.");
    return;
  }

  const phone = normalizePhone(lead.phone);
  const message = fillTemplate(settings.feeReminderTemplate, lead);
  if (!phone) {
    alert("Please add a valid student WhatsApp number before sending the fee reminder.");
    return;
  }

  openWhatsApp(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`);
}

function shareSingleTeacherSchedule(id) {
  const schedule = schedules.find((item) => item.id === id);
  if (!schedule) return;
  openTeacherShareDialog(schedule.teacherName, "daily");
}

function shareTeacherSchedules() {
  openTeacherShareDialog("", "daily");
}

function shareTeacherScheduleByName(teacherName, date = elements.scheduleDate.value) {
  const range = getWeekRange(date);
  const teacherSchedules = schedules
    .filter((schedule) => schedule.teacherName === teacherName && isDateInRange(schedule.classDate, range.start, range.end))
    .sort(sortScheduleRecords);
  if (!teacherSchedules.length) return;

  const phone = normalizePhone(teacherSchedules[0].teacherPhone);
  if (!phone) {
    alert("Please add the teacher WhatsApp number before sending the schedule.");
    return;
  }

  const message = buildTeacherScheduleMessage(teacherName, teacherSchedules);
  openWhatsApp(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`);
}

function openTeacherShareDialog(teacherName = "", type = "daily") {
  populateShareTeacherOptions();
  document.querySelector("#shareTeacherName").value = teacherName || document.querySelector("#shareTeacherName").value;
  document.querySelector("#shareScheduleType").value = type;
  updateTeacherSharePreview();
  elements.teacherShareDialog.showModal();
}

function closeTeacherShare() {
  elements.teacherShareDialog.close();
}

function populateShareTeacherOptions() {
  const week = getWeekRange(elements.scheduleDate.value);
  const names = [...new Set(schedules
    .filter((schedule) => isDateInRange(schedule.classDate, week.start, week.end))
    .map((schedule) => schedule.teacherName)
    .filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const teacherNames = names.length ? names : schedulerMasters.teachers.map((teacher) => teacher.teacherName).filter(Boolean);
  populateSelect("#shareTeacherName", teacherNames, "Select teacher");
}

function getSelectedTeacherSchedules() {
  const teacherName = document.querySelector("#shareTeacherName").value;
  const type = document.querySelector("#shareScheduleType").value;
  if (type === "daily") {
    return getSchedulesForDate(elements.scheduleDate.value, false).filter((schedule) => schedule.teacherName === teacherName);
  }

  const week = getWeekRange(elements.scheduleDate.value);
  return schedules
    .filter((schedule) => schedule.teacherName === teacherName && isDateInRange(schedule.classDate, week.start, week.end))
    .sort(sortScheduleRecords);
}

function updateTeacherSharePreview() {
  const teacherName = document.querySelector("#shareTeacherName").value;
  if (!teacherName) {
    elements.teacherSharePreview.value = "Select a teacher to preview schedule.";
    return;
  }

  const type = document.querySelector("#shareScheduleType").value;
  const selectedSchedules = getSelectedTeacherSchedules();
  elements.teacherSharePreview.value = type === "daily"
    ? buildTeacherDailyScheduleMessage(teacherName, selectedSchedules)
    : buildTeacherScheduleMessage(teacherName, selectedSchedules);
}

function sendSelectedTeacherSchedule(event) {
  event.preventDefault();
  const teacherName = document.querySelector("#shareTeacherName").value;
  const teacher = getTeacherByName(teacherName);
  const phone = normalizePhone(teacher?.teacherPhone || getSelectedTeacherSchedules()[0]?.teacherPhone || "");
  if (!phone) {
    alert("Please add teacher mobile number in Teacher Master.");
    return;
  }

  const message = elements.teacherSharePreview.value;
  if (!message || message.includes("No classes scheduled")) {
    alert("No classes found for this teacher and selected schedule type.");
    return;
  }

  closeTeacherShare();
  openWhatsApp(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`);
}

function shareStudentGroupSchedule() {
  const message = buildStudentGroupSchedule(elements.scheduleDate.value);
  elements.schedulePreview.value = message;
  openWhatsApp(`https://wa.me/?text=${encodeURIComponent(message)}`);
}

function exportWeeklySchedule() {
  const range = getWeekRange(elements.scheduleDate.value);
  const rows = schedules
    .filter((schedule) => isDateInRange(schedule.classDate, range.start, range.end))
    .sort(sortScheduleRecords);
  exportWeeklyScheduleOnePage(range, rows);
}

function exportWeeklyScheduleOnePage(range, rows) {
  if (!rows.length) {
    updateUploadStatus(`No classes found from ${formatDate(range.start)} to ${formatDate(range.end)}.`, "error");
    return;
  }

  const matrix = buildWeeklyScheduleMatrix(range, rows);
  const baseName = `weekly-one-page-schedule-${range.start}-to-${range.end}`;
  if (!window.XLSX) {
    downloadCsv(`${baseName}.csv`, matrix);
    updateUploadStatus("Excel library load nahi hui. One-page CSV download ho gayi.", "error");
    return;
  }

  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet(matrix);
  const lastColumn = matrix[0].length - 1;
  sheet["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: lastColumn } }];
  sheet["!cols"] = matrix[1].map((_, index) => {
    if (index === 0) return { wch: 24 };
    if (index === 1) return { wch: 18 };
    return { wch: 22 };
  });
  sheet["!rows"] = matrix.map((row, index) => {
    if (index === 0) return { hpt: 26 };
    if (index === 1) return { hpt: 32 };
    const maxLines = Math.max(...row.map((cell) => String(cell || "").split("\n").length));
    return { hpt: Math.max(42, maxLines * 18) };
  });
  sheet["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 1, c: 0 }, e: { r: matrix.length - 1, c: lastColumn } }) };
  sheet["!pageSetup"] = { orientation: "landscape", fitToWidth: 1, fitToHeight: 1 };

  XLSX.utils.book_append_sheet(workbook, sheet, "Weekly Schedule");
  XLSX.writeFile(workbook, `${baseName}.xlsx`);
  updateUploadStatus(`One-page weekly schedule downloaded for ${formatDate(range.start)} to ${formatDate(range.end)}.`, "ok");
}

function buildWeeklyScheduleMatrix(range, rows) {
  const weekDates = getWeeklyExportDates(range, rows);
  const batches = [...new Set(rows.map((schedule) => schedule.classBatch || "No Batch").filter(Boolean))]
    .sort((a, b) => getBatchEarliestStart(rows, a).localeCompare(getBatchEarliestStart(rows, b)) || a.localeCompare(b));
  const title = `${settings.instituteName || "Competition Club"} Weekly Schedule (${formatDate(range.start)} to ${formatDate(range.end)})`;
  const header = [
    "Batch",
    "Timing",
    ...weekDates.map((date) => `${getDayName(date)}\n${formatSlashDate(date)}`)
  ];

  return [
    [title, ...Array(header.length - 1).fill("")],
    header,
    ...batches.flatMap((batchName) => buildWeeklyScheduleBatchRows(batchName, weekDates, rows))
  ];
}

function getBatchEarliestStart(rows, batchName) {
  return rows
    .filter((schedule) => (schedule.classBatch || "No Batch") === batchName)
    .map((schedule) => schedule.classStartTime || "99:99")
    .sort()
    .at(0) || "99:99";
}

function getWeeklyExportDates(range, rows) {
  const dates = Array.from({ length: 7 }, (_, index) => todayPlusFrom(range.start, index));
  const sunday = dates[6];
  const hasSundayClass = rows.some((schedule) => schedule.classDate === sunday);
  return hasSundayClass ? dates : dates.slice(0, 6);
}

function buildWeeklyScheduleBatchRows(batchName, weekDates, rows) {
  const batchRows = rows
    .filter((schedule) => (schedule.classBatch || "No Batch") === batchName)
    .sort(sortScheduleRecords);
  const slots = getWeeklyBatchSlots(batchRows);
  return slots.map((slot, index) => [
    index === 0 ? batchName : "",
    formatScheduleSlot(slot),
    ...weekDates.map((date) => buildWeeklyBatchSlotDayCell(batchRows, slot, date))
  ]);
}

function getWeeklyBatchSlots(batchRows) {
  const slotMap = new Map();
  batchRows.forEach((schedule) => {
    const key = `${schedule.classStartTime || ""}|${schedule.classEndTime || ""}`;
    if (!slotMap.has(key)) {
      slotMap.set(key, { start: schedule.classStartTime || "", end: schedule.classEndTime || "" });
    }
  });
  return [...slotMap.values()].sort((left, right) => (left.start || "").localeCompare(right.start || ""));
}

function buildWeeklyBatchSlotDayCell(batchRows, slot, date) {
  const matching = batchRows.filter((schedule) => {
    return schedule.classDate === date &&
      (schedule.classStartTime || "") === slot.start &&
      (schedule.classEndTime || "") === slot.end;
  });
  return matching.map(formatWeeklyScheduleSubject).join(" / ");
}

function formatScheduleSlot(slot) {
  if (!slot.start && !slot.end) return "";
  return `${formatNoticeTime(slot.start)}${slot.end ? ` to ${formatNoticeTime(slot.end)}` : ""}`;
}

function formatWeeklyScheduleSubject(schedule) {
  const parts = [schedule.classSubject, schedule.classTopic ? `(${schedule.classTopic})` : ""].filter(Boolean);
  const teacher = schedule.teacherName ? ` - ${schedule.teacherName}` : "";
  return `${parts.join(" ")}${teacher}`;
}

function exportMonthlyTeacherClasses() {
  const range = getMonthRange(elements.scheduleDate.value);
  const rows = schedules
    .filter((schedule) => isDateInRange(schedule.classDate, range.start, range.end))
    .sort((a, b) => (a.teacherName || "").localeCompare(b.teacherName || "") || sortScheduleRecords(a, b));
  exportScheduleCsv(`monthly-teacher-classes-${range.start}-to-${range.end}.csv`, rows, "Monthly Teacher Classes");
}

function exportMonthlyBatchClasses() {
  const range = getMonthRange(elements.scheduleDate.value);
  const rows = schedules
    .filter((schedule) => isDateInRange(schedule.classDate, range.start, range.end))
    .sort((a, b) => (a.classBatch || "").localeCompare(b.classBatch || "") || sortScheduleRecords(a, b));
  exportScheduleCsv(`monthly-batch-classes-${range.start}-to-${range.end}.csv`, rows, "Monthly Batch Classes");
}

function downloadScheduleTemplate() {
  if (window.JSZip) {
    downloadScheduleTemplateXlsx();
    return;
  }

  const range = getWeekRange(elements.scheduleDate.value);
  downloadCsv(`weekly-schedule-template-${range.start}.csv`, getScheduleTemplateRows(range));
}

function importScheduleTemplate(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  updateUploadStatus(`Reading ${file.name}...`, "ok");
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const rows = file.name.toLowerCase().endsWith(".xlsx")
        ? parseScheduleXlsx(reader.result)
        : parseCsv(String(reader.result || ""));
      updateUploadStatus(`${rows.length} rows read from ${file.name}. Checking schedule...`, "ok");

      const imported = rowsToSchedules(rows);
      if (!imported.length) {
        const message = "No schedule rows found. Keep Date, Start Time, Teacher, Subject, Batch and Classroom headings.";
        updateUploadStatus(message, "error");
        alert(message);
        event.target.value = "";
        return;
      }

      const result = addImportedSchedules(imported);
      persistSchedules();
      renderSchedules();
      event.target.value = "";
      const detail = result.reasons.length ? ` Reasons: ${result.reasons.slice(0, 3).join(" | ")}` : "";
      const message = `${result.added} classes uploaded. ${result.skipped} skipped.${detail}`;
      updateUploadStatus(message, result.added ? "ok" : "error");
      alert(message);
    } catch (error) {
      const message = `Upload failed: ${error.message}`;
      updateUploadStatus(message, "error");
      alert(message);
      event.target.value = "";
    }
  };
  reader.onerror = () => {
    const message = "File could not be read. Please close the Excel file and try upload again.";
    updateUploadStatus(message, "error");
    alert(message);
    event.target.value = "";
  };
  if (file.name.toLowerCase().endsWith(".xlsx")) {
    reader.readAsArrayBuffer(file);
  } else {
    reader.readAsText(file);
  }
}

function updateUploadStatus(message, type) {
  if (!elements.uploadStatus) return;
  elements.uploadStatus.textContent = message;
  elements.uploadStatus.classList.toggle("ok", type === "ok");
  elements.uploadStatus.classList.toggle("error", type === "error");
}

function downloadDailyCallingExcel() {
  const reportDate = elements.reportDate.value || todayPlus(0);
  const workbookRows = getDailyCallingWorkbookRows(reportDate);
  if (!window.XLSX) {
    downloadCsv(`daily-calling-${reportDate}-enquiries.csv`, workbookRows.enquiries);
    alert("Excel library load nahi hui. Enquiries CSV download ho gayi. Page refresh karke phir try karein.");
    return;
  }

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(workbookRows.enquiries), "Enquiries");
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(workbookRows.demos), "Demo Students");
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(workbookRows.fees), "Pending Fees");
  XLSX.writeFile(workbook, `daily-calling-${reportDate}.xlsx`);
}

function shareDailyCallingWhatsApp() {
  const reportDate = elements.reportDate.value || todayPlus(0);
  const rows = getDailyCallingWorkbookRows(reportDate);
  const message = [
    "Please find the daily calling Excel.",
    "",
    `Date: ${formatDate(reportDate)}`,
    `Enquiries: ${Math.max(rows.enquiries.length - 1, 0)}`,
    `Demo Students: ${Math.max(rows.demos.length - 1, 0)}`,
    `Pending Fee Calls: ${Math.max(rows.fees.length - 1, 0)}`,
    "",
    "Download the Daily Calling Excel from software and attach it here.",
    "",
    settings.instituteName
  ].join("\n");
  downloadDailyCallingExcel();
  openWhatsApp(`https://wa.me/?text=${encodeURIComponent(message)}`);
}

function getDailyCallingWorkbookRows(reportDate) {
  return {
    enquiries: getCallingEnquiryRows(reportDate),
    demos: getCallingDemoRows(reportDate),
    fees: getCallingFeeRows(reportDate)
  };
}

function getCallingEnquiryRows(reportDate) {
  const rows = [[
    "Student ID", "Student Name", "Student Mobile", "Parents Mobile", "Course", "Source", "Last Follow-up Date", "Call Result",
    "Next Follow-up Date", "Demo Action", "Demo Subject", "Demo Date", "Demo Time", "Call Notes"
  ]];
  getAdmissionLeads()
    .filter((lead) => lead.status === "enquiry")
    .filter((lead) => !lead.followupDate || lead.followupDate <= reportDate)
    .sort((a, b) => (a.followupDate || "").localeCompare(b.followupDate || ""))
    .forEach((lead) => rows.push([
      lead.studentId || "", lead.studentName || "", lead.phone || "", lead.parentPhone || "", lead.course || "", lead.source || "",
      lead.followupDate || "", "", lead.followupDate || reportDate, "Call Done", "", reportDate, "", lead.notes || ""
    ]));
  return rows;
}

function getCallingDemoRows(reportDate) {
  const rows = [[
    "Student ID", "Student Name", "Student Mobile", "Parents Mobile", "Course", "Demo Day", "Demo History", "Call Result",
    "Today Demo Status", "Today Subject", "Today Demo Date", "Next Demo Subject", "Next Demo Date", "Next Demo Time",
    "Next Follow-up Date", "Enrollment Status", "Call Notes"
  ]];
  getAdmissionLeads()
    .filter((lead) => lead.status === "demo")
    .sort((a, b) => (a.followupDate || "").localeCompare(b.followupDate || ""))
    .forEach((lead) => {
      const groups = buildDemoDayGroups(lead);
      rows.push([
        lead.studentId || "", lead.studentName || "", lead.phone || "", lead.parentPhone || "", lead.course || "",
        groups.length ? `Day ${groups.length}` : "Day 1",
        formatDemoHistoryText(lead), "", "Present", "", reportDate, "", todayPlusFrom(reportDate, 1), "", lead.followupDate || reportDate, "", lead.notes || ""
      ]);
    });
  return rows;
}

function getCallingFeeRows(reportDate) {
  const rows = [[
    "Student ID", "Student Name", "Student Mobile", "Parents Mobile", "Course", "Total Fee", "Discount", "Deposit", "Pending Fee",
    "Pending Date", "Reminder Type", "Call Result", "Fee Deposit Today", "New Pending Date", "Next Follow-up Date", "Call Notes"
  ]];
  getAdmissionLeads()
    .filter((lead) => lead.status === "enrolled" && hasFeePending(lead))
    .sort((a, b) => (getFeeDueDate(a) || "").localeCompare(getFeeDueDate(b) || ""))
    .forEach((lead) => {
      const dueDate = getFeeDueDate(lead);
      rows.push([
        lead.studentId || "", lead.studentName || "", lead.phone || "", lead.parentPhone || "", lead.course || "",
        lead.totalFee || lead.fees || "", lead.discount || "", lead.feeDeposit || lead.monthlyFeeDeposit || "",
        getPendingFee(lead), dueDate || "", dueDate === reportDate ? "Due today" : dueDate === todayPlusFrom(reportDate, 1) ? "Due tomorrow" : "Pending",
        "", "", dueDate || "", dueDate || reportDate, lead.notes || ""
      ]);
    });
  return rows;
}

function formatDemoHistoryText(lead) {
  const groups = buildDemoDayGroups(lead);
  if (!groups.length) return "";
  return groups.map((group, index) => {
    const subjects = group.slots.map((slot) => `${slot.subject} ${formatTime(slot.time)}`).join(", ");
    return `Day ${index + 1} (${formatDate(group.date)}): ${subjects}`;
  }).join(" | ");
}

function importDailyCallingExcel(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  if (!window.XLSX) {
    alert("Excel library load nahi hui. Page refresh karke phir upload karein.");
    event.target.value = "";
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const workbook = XLSX.read(reader.result, { type: "array" });
      const result = {
        enquiries: applyCallingRows(workbook, "Enquiries", applyEnquiryCallingUpdate),
        demos: applyCallingRows(workbook, "Demo Students", applyDemoCallingUpdate),
        fees: applyCallingRows(workbook, "Pending Fees", applyFeeCallingUpdate)
      };
      persist();
      render();
      event.target.value = "";
      alert(`Calling Excel uploaded.\nEnquiries updated: ${result.enquiries}\nDemo updated: ${result.demos}\nFee updated: ${result.fees}`);
    } catch (error) {
      alert(`Calling Excel upload failed: ${error.message}`);
      event.target.value = "";
    }
  };
  reader.readAsArrayBuffer(file);
}

function applyCallingRows(workbook, sheetName, updater) {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) return 0;
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });
  let count = 0;
  rows.forEach((row) => {
    const id = String(row["Student ID"] || "").trim();
    if (!id) return;
    const lead = leads.find((item) => String(item.studentId || "") === id);
    if (!lead) return;
    updater(lead, row);
    count += 1;
  });
  return count;
}

function applyEnquiryCallingUpdate(lead, row) {
  const nextFollowup = normalizeDateInput(row["Next Follow-up Date"]);
  const demoDate = normalizeDateInput(row["Demo Date"]);
  const demoTime = normalizeTimeInput(row["Demo Time"]);
  const demoSubject = String(row["Demo Subject"] || "").trim();
  const action = String(row["Demo Action"] || "").toLowerCase();
  const notes = buildCallingNote(row["Call Result"], row["Call Notes"]);

  if (nextFollowup) lead.followupDate = nextFollowup;
  if (notes) lead.notes = mergeNotes(lead.notes, notes);
  if ((action.includes("demo") || demoSubject) && demoDate && demoTime && demoSubject) {
    lead.status = "demo";
    updateLeadDemoFields(lead, [...getLeadDemoSlots(lead), { subject: demoSubject, date: demoDate, time: demoTime }]);
  }
}

function applyDemoCallingUpdate(lead, row) {
  const todaySubject = String(row["Today Subject"] || "").trim();
  const todayDate = normalizeDateInput(row["Today Demo Date"]);
  const nextSubject = String(row["Next Demo Subject"] || "").trim();
  const nextDate = normalizeDateInput(row["Next Demo Date"]);
  const nextTime = normalizeTimeInput(row["Next Demo Time"]);
  const nextFollowup = normalizeDateInput(row["Next Follow-up Date"]);
  const enrollStatus = String(row["Enrollment Status"] || "").toLowerCase();
  const notes = buildCallingNote(row["Today Demo Status"] || row["Call Result"], row["Call Notes"]);

  if (notes) lead.notes = mergeNotes(lead.notes, notes);
  if (nextFollowup) lead.followupDate = nextFollowup;
  if (todaySubject && todayDate) {
    lead.todayDemoUpdate = `${formatDate(todayDate)} - ${todaySubject} - ${row["Today Demo Status"] || ""}`;
  }
  if (nextSubject && nextDate && nextTime) {
    updateLeadDemoFields(lead, [...getLeadDemoSlots(lead), { subject: nextSubject, date: nextDate, time: nextTime }]);
    lead.followupDate = nextDate;
  }
  if (enrollStatus.includes("enroll")) {
    lead.status = "enrolled";
    lead.enrolledDate = lead.enrolledDate || todayPlus(0);
    lead.feePlan = lead.feePlan || "oneTime";
  }
}

function applyFeeCallingUpdate(lead, row) {
  const paidToday = getMoney(row["Fee Deposit Today"]);
  const newPendingDate = normalizeDateInput(row["New Pending Date"]);
  const nextFollowup = normalizeDateInput(row["Next Follow-up Date"]);
  const notes = buildCallingNote(row["Call Result"], row["Call Notes"]);

  if (paidToday > 0) {
    if (isMonthlyFeeStudent(lead)) {
      lead.monthlyFeeDeposit = String(getMoney(lead.monthlyFeeDeposit) + paidToday);
    } else {
      lead.feeDeposit = String(getMoney(lead.feeDeposit) + paidToday);
    }
    lead.pendingFee = calculatePendingFee(lead);
  }
  if (newPendingDate) {
    if (isMonthlyFeeStudent(lead)) lead.monthlyDueDate = newPendingDate;
    else lead.pendingFeeDate = newPendingDate;
  }
  if (nextFollowup) lead.followupDate = nextFollowup;
  if (notes) lead.notes = mergeNotes(lead.notes, notes);
}

function buildCallingNote(result, note) {
  const parts = [result, note].map((item) => String(item || "").trim()).filter(Boolean);
  return parts.length ? `Calling ${formatDate(todayPlus(0))}: ${parts.join(" - ")}` : "";
}

function mergeNotes(existing, addition) {
  if (!addition) return existing || "";
  return existing ? `${existing}\n${addition}` : addition;
}

function todayPlusFrom(date, days) {
  const next = new Date(`${date}T00:00:00`);
  next.setDate(next.getDate() + days);
  return next.toISOString().slice(0, 10);
}

function normalizeDateInput(value) {
  if (!value) return "";
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  if (typeof value === "number") {
    const date = XLSX?.SSF?.parse_date_code ? XLSX.SSF.parse_date_code(value) : null;
    if (date) return `${date.y}-${String(date.m).padStart(2, "0")}-${String(date.d).padStart(2, "0")}`;
  }
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const slash = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (slash) {
    const year = slash[3].length === 2 ? `20${slash[3]}` : slash[3];
    return `${year}-${slash[2].padStart(2, "0")}-${slash[1].padStart(2, "0")}`;
  }
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString().slice(0, 10);
}

function normalizeTimeInput(value) {
  if (!value) return "";
  if (typeof value === "number") {
    const totalMinutes = Math.round(value * 24 * 60);
    return `${String(Math.floor(totalMinutes / 60) % 24).padStart(2, "0")}:${String(totalMinutes % 60).padStart(2, "0")}`;
  }
  const text = String(value).trim().toLowerCase();
  if (/^\d{1,2}:\d{2}$/.test(text)) return text.length === 4 ? `0${text}` : text;
  const match = text.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/);
  if (!match) return text;
  let hour = Number(match[1]);
  const minute = match[2] || "00";
  if (match[3] === "pm" && hour < 12) hour += 12;
  if (match[3] === "am" && hour === 12) hour = 0;
  return `${String(hour).padStart(2, "0")}:${minute}`;
}

function getScheduleTemplateRows(range) {
  return [
    ["Date", "Start Time", "End Time", "Teacher", "Subject", "Topic", "Batch", "Classroom", "Notes"],
    [range.start, "09:00", "10:00", schedulerMasters.teachers[0]?.teacherName || "", schedulerMasters.teachers[0]?.teacherSubject || "", "Chapter / Topic", schedulerMasters.batches[0]?.batchName || "", schedulerMasters.rooms[0]?.roomName || "", ""]
  ];
}

async function downloadScheduleTemplateXlsx() {
  const range = getWeekRange(elements.scheduleDate.value);
  const rows = getScheduleTemplateRows(range);
  const zip = new JSZip();
  const teacherNames = schedulerMasters.teachers.map((teacher) => teacher.teacherName).filter(Boolean);
  const batchNames = schedulerMasters.batches.map((batch) => batch.batchName).filter(Boolean);
  const roomNames = schedulerMasters.rooms.map((room) => room.roomName).filter(Boolean);

  zip.file("[Content_Types].xml", xlsxContentTypesXml());
  zip.folder("_rels").file(".rels", xlsxRootRelsXml());
  zip.folder("xl").file("workbook.xml", xlsxWorkbookXml());
  zip.folder("xl").folder("_rels").file("workbook.xml.rels", xlsxWorkbookRelsXml());
  zip.folder("xl").folder("worksheets").file("sheet1.xml", scheduleSheetXml(rows));
  zip.folder("xl").folder("worksheets").file("sheet2.xml", listsSheetXml(teacherNames, batchNames, roomNames));

  const blob = await zip.generateAsync({
    type: "blob",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `weekly-schedule-template-${range.start}.xlsx`;
  link.click();
  URL.revokeObjectURL(url);
}

function xlsxContentTypesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`;
}

function xlsxRootRelsXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;
}

function xlsxWorkbookRelsXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
</Relationships>`;
}

function xlsxWorkbookXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Schedule" sheetId="1" r:id="rId1"/>
    <sheet name="Lists" sheetId="2" state="hidden" r:id="rId2"/>
  </sheets>
</workbook>`;
}

function scheduleSheetXml(rows) {
  const blankRows = Array.from({ length: 198 }, () => ["", "", "", "", "", "", "", "", ""]);
  const allRows = [...rows, ...blankRows];
  const dataRows = allRows.map((row, rowIndex) => xmlRow(row, rowIndex + 1)).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="A1:I200"/>
  <sheetViews><sheetView workbookViewId="0"/></sheetViews>
  <sheetData>${dataRows}</sheetData>
  <dataValidations count="3">
    <dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="D2:D200"><formula1>Lists!$A$1:$A$200</formula1></dataValidation>
    <dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="G2:G200"><formula1>Lists!$B$1:$B$200</formula1></dataValidation>
    <dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="H2:H200"><formula1>Lists!$C$1:$C$200</formula1></dataValidation>
  </dataValidations>
</worksheet>`;
}

function listsSheetXml(teachers, batches, rooms) {
  const rowCount = Math.max(teachers.length, batches.length, rooms.length, 1);
  const rows = Array.from({ length: rowCount }, (_, index) => [
    teachers[index] || "",
    batches[index] || "",
    rooms[index] || ""
  ]);
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${rows.map((row, index) => xmlRow(row, index + 1)).join("")}</sheetData>
</worksheet>`;
}

function xmlRow(values, rowNumber) {
  return `<row r="${rowNumber}">${values.map((value, index) => {
    const ref = `${columnName(index + 1)}${rowNumber}`;
    return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(value)}</t></is></c>`;
  }).join("")}</row>`;
}

function columnName(number) {
  let name = "";
  while (number > 0) {
    const remainder = (number - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    number = Math.floor((number - 1) / 26);
  }
  return name;
}

function escapeXml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function shareDailyReport(type) {
  const message = buildDailyReport(type, elements.reportDate.value);
  elements.reportPreview.value = message;
  openWhatsApp(`https://wa.me/?text=${encodeURIComponent(message)}`);
}

function updateReportPreview() {
  if (!elements.reportPreview) return;
  elements.reportPreview.value = buildDailyReport("full", elements.reportDate.value || todayPlus(0));
}

function buildDailyReport(type, date) {
  const reportDate = date || todayPlus(0);
  const admissionLeads = getAdmissionLeads();
  const enquiries = admissionLeads.filter((lead) => getDateOnly(lead.createdAt) === reportDate);
  const demos = admissionLeads.filter((lead) => lead.demoDate === reportDate);
  const enrollments = admissionLeads.filter((lead) => lead.enrolledDate === reportDate || (lead.status === "enrolled" && getDateOnly(lead.createdAt) === reportDate));
  const titleDate = formatDate(reportDate);

  if (type === "monthlyCourse") {
    return buildMonthlyCourseReport(reportDate);
  }

  if (type === "enquiry") {
    return formatReport(`${settings.instituteName} - Daily Enquiries Report`, titleDate, enquiries);
  }
  if (type === "demo") {
    return formatReport(`${settings.instituteName} - Daily Demo Report`, titleDate, demos);
  }
  if (type === "enrolled") {
    return formatReport(`${settings.instituteName} - Daily Enrollment Report`, titleDate, enrollments);
  }

  return [
    `${settings.instituteName} - Full Daily Admissions Report`,
    `Date: ${titleDate}`,
    "",
    `Enquiries: ${enquiries.length}`,
    `Demos: ${demos.length}`,
    `Enrollments: ${enrollments.length}`,
    "",
    "Enquiries",
    formatReportLines(enquiries),
    "",
    "Demos",
    formatReportLines(demos),
    "",
    "Enrollments",
    formatReportLines(enrollments)
  ].join("\n");
}

function getSchedulesForDate(date, applySearch = true) {
  return schedules
    .filter((schedule) => schedule.classDate === date)
    .filter((schedule) => !applySearch || scheduleMatchesSearch(schedule))
    .sort((a, b) => (a.classStartTime || "").localeCompare(b.classStartTime || ""));
}

function getDeskSearch() {
  return elements.searchInput?.value.trim().toLowerCase() || "";
}

function scheduleMatchesSearch(schedule, searchValue = getDeskSearch()) {
  const search = String(searchValue || "").trim().toLowerCase();
  if (!search) return true;
  return [
    schedule.classSubject,
    schedule.classBatch,
    schedule.teacherName,
    schedule.classRoom,
    schedule.classTopic,
    schedule.classDate,
    formatTime(schedule.classStartTime),
    formatTime(schedule.classEndTime)
  ].join(" ").toLowerCase().includes(search);
}

function buildTeacherScheduleMessage(teacherName, teacherSchedules) {
  const range = getWeekRange(teacherSchedules[0]?.classDate || elements.scheduleDate.value);
  return [
    `Date :- ${formatSlashDate(range.start)} to ${formatSlashDate(range.end)}`,
    teacherName,
    "",
    formatTeacherWeeklyScheduleLines(teacherSchedules),
    "",
    "Thank you 🙏",
    settings.instituteName
  ].join("\n");
}

function buildTeacherDailyScheduleMessage(teacherName, teacherSchedules) {
  const date = elements.scheduleDate.value;
  return [
    `Date :- ${formatSlashDate(date)}`,
    teacherName,
    "",
    `${getDayName(date)} - ${formatSlashDate(date)}`,
    formatTeacherDailyScheduleLines(teacherSchedules),
    "",
    "Thank you 🙏",
    settings.instituteName
  ].join("\n");
}

function buildStudentGroupSchedule(date) {
  const daySchedules = getSchedulesForDate(date, false);
  const classList = formatStudentGroupScheduleLines(daySchedules);
  return [
    "Please find the daily schedule",
    "",
    `Date :- ${formatSlashDate(date)}`,
    `Day :- ${getDayName(date)}`,
    "",
    classList || "No classes scheduled",
    "",
    "Thank you 🙏",
    settings.instituteName
  ].join("\n");
}

function formatScheduleLines(items) {
  if (!items.length) return "";

  return items.map((schedule, index) => {
    const time = `${formatTime(schedule.classStartTime)}${schedule.classEndTime ? ` - ${formatTime(schedule.classEndTime)}` : ""}`;
    const details = [
      `${index + 1}. ${formatDate(schedule.classDate)} ${time}`,
      schedule.classSubject,
      schedule.classTopic ? `Topic: ${schedule.classTopic}` : "",
      schedule.classBatch,
      schedule.teacherName ? `Teacher: ${schedule.teacherName}` : "",
      schedule.classRoom ? `Room: ${schedule.classRoom}` : "",
      schedule.classNotes ? `Note: ${schedule.classNotes}` : ""
    ].filter(Boolean);
    return details.join(" | ");
  }).join("\n");
}

function fillScheduleTemplate(template, values) {
  return template
    .replaceAll("{institute}", settings.instituteName)
    .replaceAll("{teacher}", values.teacher || "")
    .replaceAll("{scheduleDate}", values.scheduleDate || "")
    .replaceAll("{scheduleDay}", values.scheduleDay || "")
    .replaceAll("{classList}", values.classList || "");
}

function formatStudentGroupScheduleLines(items) {
  if (!items.length) return "";

  const batches = [...new Set(items.map((schedule) => schedule.classBatch).filter(Boolean))];
  return batches.map((batch) => {
    const batchClasses = items
      .filter((schedule) => schedule.classBatch === batch)
      .sort((a, b) => (a.classStartTime || "").localeCompare(b.classStartTime || ""));
    const offClass = batchClasses.find((schedule) => isOffSchedule(schedule));
    if (offClass) return `${batch}-off`;

    if (batchClasses.length === 1 && isCompactBatchLine(batchClasses[0])) {
      const schedule = batchClasses[0];
      return `${batch} - ${formatNoticeTime(schedule.classStartTime)} - ${formatNoticeSubject(schedule)}`;
    }

    const lines = batchClasses.map((schedule) => {
      const time = `${formatNoticeTime(schedule.classStartTime)} to ${formatNoticeTime(schedule.classEndTime)}`;
      const teacher = schedule.teacherName ? ` (${schedule.teacherName})` : "";
      return `${time} - ${formatNoticeSubject(schedule)}${teacher}`;
    });

    return `${batch}\n${lines.join("\n")}`;
  }).join("\n\n");
}

function formatTeacherWeeklyScheduleLines(items) {
  if (!items.length) return "No classes scheduled";

  const dates = [...new Set(items.map((schedule) => schedule.classDate).filter(Boolean))].sort();
  return dates.map((date) => {
    const dayItems = items
      .filter((schedule) => schedule.classDate === date)
      .sort((a, b) => (a.classStartTime || "").localeCompare(b.classStartTime || ""));
    const lines = dayItems.map((schedule) => {
      const time = `${formatNoticeTime(schedule.classStartTime)} to ${formatNoticeTime(schedule.classEndTime)}`;
      const batch = schedule.classBatch ? ` - ${schedule.classBatch}` : "";
      const room = schedule.classRoom ? ` (${schedule.classRoom})` : "";
      return `${time} - ${formatNoticeSubject(schedule)}${batch}${room}`;
    });

    return `${getDayName(date)} - ${formatSlashDate(date)}\n${lines.join("\n")}`;
  }).join("\n\n");
}

function formatTeacherDailyScheduleLines(items) {
  if (!items.length) return "No classes scheduled";

  return items
    .sort((a, b) => (a.classStartTime || "").localeCompare(b.classStartTime || ""))
    .map((schedule) => {
      const time = `${formatNoticeTime(schedule.classStartTime)} to ${formatNoticeTime(schedule.classEndTime)}`;
      const batch = schedule.classBatch ? ` - ${schedule.classBatch}` : "";
      const room = schedule.classRoom ? ` (${schedule.classRoom})` : "";
      return `${time} - ${formatNoticeSubject(schedule)}${batch}${room}`;
    })
    .join("\n");
}

function isOffSchedule(schedule) {
  const subject = String(schedule.classSubject || "").trim().toLowerCase();
  const topic = String(schedule.classTopic || "").trim().toLowerCase();
  return subject === "off" || topic === "off";
}

function isCompactBatchLine(schedule) {
  const subject = String(schedule.classSubject || "").toLowerCase();
  const topic = String(schedule.classTopic || "").toLowerCase();
  return subject.includes("test") || topic.includes("test");
}

function formatNoticeSubject(schedule) {
  if (schedule.classTopic && !String(schedule.classSubject || "").toLowerCase().includes("test")) {
    return `${schedule.classSubject} - ${schedule.classTopic}`;
  }
  return schedule.classTopic || schedule.classSubject || "";
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];
    if (char === '"' && quoted && next === '"') {
      cell += '"';
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && next === "\n") index += 1;
      row.push(cell);
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }

  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows;
}

function rowsToSchedules(rows) {
  if (rows.length < 2) return [];
  const headerIndex = rows.findIndex((row) => row.some((cell) => normalizeHeader(cell) === "date"));
  if (headerIndex < 0) return [];

  const headers = rows[headerIndex].map((header) => normalizeHeader(header));
  return rows.slice(headerIndex + 1).map((row, index) => {
    const value = (...names) => {
      const foundIndex = names.map((name) => headers.indexOf(name)).find((position) => position >= 0);
      return foundIndex >= 0 ? String(row[foundIndex] || "").trim() : "";
    };
    const teacher = getTeacherByName(value("teacher"));
    return {
      id: createId(),
      importRow: headerIndex + index + 2,
      classDate: normalizeImportDate(value("date", "classdate", "scheduledate")),
      classStartTime: normalizeImportTime(value("starttime", "time", "fromtime", "classtime")),
      classEndTime: normalizeImportTime(value("endtime", "totime")),
      teacherName: value("teacher"),
      teacherPhone: teacher?.teacherPhone || value("teachermobile") || "",
      classSubject: value("subject", "subjrc", "subjec", "classsubject"),
      classTopic: value("topic", "topicname", "chapter"),
      classBatch: value("batch", "batchname", "group"),
      classRoom: value("classroom", "class", "classname", "room"),
      classNotes: value("notes"),
      createdAt: new Date().toISOString()
    };
  }).filter((schedule) => schedule.classDate || schedule.classStartTime || schedule.teacherName || schedule.classSubject || schedule.classBatch || schedule.classRoom);
}

function parseScheduleXlsx(buffer) {
  if (!window.XLSX) {
    alert("Excel upload library is not loaded. Please save the template as CSV and upload again.");
    return [];
  }

  const workbook = XLSX.read(buffer, { type: "array" });
  const sheet = workbook.Sheets.Schedule || workbook.Sheets[workbook.SheetNames[0]];
  return XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });
}

function addImportedSchedules(imported) {
  let added = 0;
  let skipped = 0;
  const reasons = [];
  imported.forEach((schedule) => {
    const missing = getMissingScheduleFields(schedule);
    if (missing) {
      skipped += 1;
      reasons.push(`Row ${schedule.importRow}: ${missing}`);
      return;
    }

    const conflict = findScheduleConflict(schedule);
    if (conflict) {
      skipped += 1;
      reasons.push(`Row ${schedule.importRow}: ${conflict}`);
      return;
    }
    schedules.push(schedule);
    added += 1;
  });
  return { added, skipped, reasons };
}

function getMissingScheduleFields(schedule) {
  const missing = [];
  if (!schedule.classDate) missing.push("Date");
  if (!schedule.classStartTime) missing.push("Start Time");
  if (!schedule.teacherName) missing.push("Teacher");
  if (!schedule.classSubject) missing.push("Subject");
  if (!schedule.classBatch) missing.push("Batch");
  if (!schedule.classRoom) missing.push("Classroom");
  return missing.length ? `Missing ${missing.join(", ")}` : "";
}

function normalizeHeader(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function normalizeImportDate(value) {
  if (!value) return "";
  if (typeof value === "number" || /^\d+(\.\d+)?$/.test(String(value))) {
    const serial = Number(value);
    if (serial > 20000) {
      const date = new Date(Math.round((serial - 25569) * 86400 * 1000));
      return toDateInputValue(date);
    }
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const parts = String(value).split(/[/-]/).map((part) => part.trim());
  if (parts.length === 3) {
    const [first, second, third] = parts;
    if (first.length === 4) return `${first}-${second.padStart(2, "0")}-${third.padStart(2, "0")}`;
    return `${third}-${second.padStart(2, "0")}-${first.padStart(2, "0")}`;
  }
  return "";
}

function normalizeImportTime(value) {
  if (!value) return "";
  if (typeof value === "number" || /^0?\.\d+$/.test(String(value))) {
    const totalMinutes = Math.round(Number(value) * 24 * 60);
    const hours = Math.floor(totalMinutes / 60) % 24;
    const minutes = totalMinutes % 60;
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
  }
  const trimmed = String(value).trim();
  if (/^\d{2}:\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{1}:\d{2}$/.test(trimmed)) return `0${trimmed}`;
  return trimmed;
}

function buildMonthlyCourseReport(reportDate) {
  const selected = new Date(`${reportDate}T00:00:00`);
  const monthStart = `${selected.getFullYear()}-${String(selected.getMonth() + 1).padStart(2, "0")}-01`;
  const monthName = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(selected);
  const admissionLeads = getAdmissionLeads();
  const rows = getCourseNames(admissionLeads).map((course) => {
    const enquiries = admissionLeads.filter((lead) => {
      return sameCourse(lead.course, course) && isDateInRange(getDateOnly(lead.createdAt), monthStart, reportDate);
    }).length;
    const demos = admissionLeads.filter((lead) => {
      return sameCourse(lead.course, course) && isDateInRange(lead.demoDate, monthStart, reportDate);
    }).length;
    const enrollments = admissionLeads.filter((lead) => {
      const enrolledDate = lead.enrolledDate || (lead.status === "enrolled" ? getDateOnly(lead.createdAt) : "");
      return sameCourse(lead.course, course) && isDateInRange(enrolledDate, monthStart, reportDate);
    }).length;
    return { course, enquiries, demos, enrollments };
  }).filter((row) => row.enquiries || row.demos || row.enrollments);

  const totals = rows.reduce((sum, row) => {
    sum.enquiries += row.enquiries;
    sum.demos += row.demos;
    sum.enrollments += row.enrollments;
    return sum;
  }, { enquiries: 0, demos: 0, enrollments: 0 });

  return [
    `${settings.instituteName} - Monthly Course Wise Report`,
    `Month: ${monthName}`,
    `Till Date: ${formatDate(reportDate)}`,
    "",
    `Total Enquiries: ${totals.enquiries}`,
    formatCourseTotals(rows, "enquiries"),
    "",
    `Total Demos: ${totals.demos}`,
    formatCourseTotals(rows, "demos"),
    "",
    `Total Enrollments: ${totals.enrollments}`,
    formatCourseTotals(rows, "enrollments")
  ].join("\n");
}

function formatCourseTotals(rows, key) {
  const filtered = rows.filter((row) => row[key] > 0);
  if (!filtered.length) return "No records";

  return filtered.map((row, index) => `${index + 1}. ${row.course}: ${row[key]}`).join("\n");
}

function getCourseNames(items = leads) {
  return [...new Set(items.map((lead) => normalizeCourseName(lead.course)).filter(Boolean))].sort((a, b) => {
    return a.localeCompare(b);
  });
}

function normalizeCourseName(course) {
  return String(course || "").trim();
}

function sameCourse(left, right) {
  return normalizeCourseName(left).toLowerCase() === normalizeCourseName(right).toLowerCase();
}

function isDateInRange(value, start, end) {
  return Boolean(value) && value >= start && value <= end;
}

function formatReport(title, titleDate, records) {
  return [title, `Date: ${titleDate}`, `Total: ${records.length}`, "", formatReportLines(records)].join("\n");
}

function formatReportLines(records) {
  if (!records.length) return "No records";

  return records.map((lead, index) => {
    const details = [
      `${index + 1}. ${lead.studentName}`,
      lead.studentId ? `ID: ${lead.studentId}` : "",
      lead.course,
      lead.phone,
      lead.status,
      lead.demoDate ? `Demo: ${formatDate(lead.demoDate)}` : "",
      lead.demoTime ? `Time: ${formatTime(lead.demoTime)}` : "",
      lead.demoSubject ? `Subject: ${lead.demoSubject}` : "",
      lead.enrolledDate ? `Enrolled: ${formatDate(lead.enrolledDate)}` : ""
    ].filter(Boolean);
    return details.join(" | ");
  }).join("\n");
}

function fillTemplate(template, lead) {
  const groupLink = getStudentGroupInviteLink(lead);
  const groupInvite = groupLink ? `\n\nJoin your student WhatsApp group:\n${groupLink}` : "";
  const channelInvite = settings.whatsappChannelLink
    ? `\n\nFollow our WhatsApp Channel for demo schedule and regular updates:\n${settings.whatsappChannelLink}`
    : "";
  return template
    .replaceAll("{student}", lead.studentName || "Student")
    .replaceAll("{studentId}", lead.studentId || "")
    .replaceAll("{course}", lead.course || "your selected course")
    .replaceAll("{institute}", settings.instituteName)
    .replaceAll("{demoDate}", lead.demoDate ? formatDate(lead.demoDate) : "soon")
    .replaceAll("{demoTime}", lead.demoTime ? formatTime(lead.demoTime) : "a time confirmed by our team")
    .replaceAll("{demoSubject}", lead.demoSubject || lead.course || "your selected subject")
    .replaceAll("{totalFee}", formatMoney(lead.totalFee || lead.fees))
    .replaceAll("{discount}", formatMoney(lead.discount))
    .replaceAll("{feeDeposit}", formatMoney(lead.feeDeposit))
    .replaceAll("{pendingFee}", formatMoney(getPendingFee(lead)))
    .replaceAll("{pendingFeeDate}", getFeeDueDate(lead) ? formatDate(getFeeDueDate(lead)) : "the due date")
    .replaceAll("{monthlyFee}", formatMoney(lead.monthlyFee))
    .replaceAll("{monthlyDueDate}", getFeeDueDate(lead) ? formatDate(getFeeDueDate(lead)) : "the monthly due date")
    .replaceAll("{phone}", lead.phone || "")
    .replaceAll("{channelInvite}", channelInvite)
    .replaceAll("{channelLink}", settings.whatsappChannelLink || "")
    .replaceAll("{groupInvite}", groupInvite)
    .replaceAll("{groupLink}", groupLink);
}

function calculatePendingFee(lead) {
  if (isMonthlyFeeStudent(lead)) {
    return 0;
  }

  const total = getMoney(lead.totalFee || lead.fees);
  const discount = getMoney(lead.discount);
  const deposit = getMoney(lead.feeDeposit);
  return Math.max(total - discount - deposit, 0);
}

async function weeklyPdf(share) {
  if (!window.jspdf) return alert("PDF library missing. Check assets/jspdf.js");
  const today = todayPlus(0);
  const next = getWeekRange(todayPlus(7));
  const rows = roster().filter(selectedBatch).flatMap(l => feeRows(l).map(r => ({...r,l})))
    .sort((a,b) => a.date.localeCompare(b.date));
  const fileName = center + "-fees-" + today + ".pdf";
  const pdf = new window.jspdf.jsPDF({orientation:"landscape",unit:"mm",format:"a4"});
  let y;
  const text = (s,x,w) => {
    const lines = pdf.splitTextToSize(String(s || "-"),w);
    pdf.text(lines.length > 1 ? lines[0] + "..." : lines[0],x,y);
  };
  const header = () => {
    pdf.setFontSize(16);
    pdf.setTextColor(33,52,85);
    pdf.text("Competition Club | Weekly fee report",12,15);
    pdf.setFontSize(10);
    y = 23;
    text(document.querySelector("[data-center-label]").textContent + " | " + monBatch.selectedOptions[0].text + " | " + formatDate(today),12,255);
    pdf.text(String(pdf.getNumberOfPages()),278,15);
    y = 34;
  };
  header();
  const groups = [
    ["Overdue",r => r.date && r.date < today],
    ["Due today",r => r.date === today],
    ["Rest of this week",r => r.date > today && r.date < next.start],
    ["Next week: " + formatDate(next.start) + " to " + formatDate(next.end),r => r.date >= next.start && r.date <= next.end],
    ["Missing date",r => !r.date]
  ];
  for (const [label,match] of groups) {
    const list = rows.filter(match);
    if (!list.length && ["Missing date","Rest of this week"].includes(label)) continue;
    const columns = [13,43,70,129,164,223,251,289];
    const line = values => {
      values.forEach((v,i) => text(v,columns[i],columns[i+1]-columns[i]-4));
      y += 7;
    };
    const section = () => {
      if (y > 167) { pdf.addPage(); header(); }
      pdf.setFillColor(230,240,244);
      pdf.rect(11,y-5,275,8,"F");
      pdf.setFont("helvetica","bold");
      pdf.text(label + " | " + list.length + " dues | Rs " + formatMoney(list.reduce((n,r)=>n+r.amount,0)),13,y);
      y += 9;
      line(["Due date","Roll no.","Student","Phone","Batch","Plan","Amount (Rs)"]);
      pdf.setFont("helvetica","normal");
    };
    section();
    for (const {l,date,amount} of list) {
      if (y > 191) section();
      line([date,l.studentId,l.studentName,l.phone,batchOf(l)?.batchName || "Unassigned",isMonthlyFeeStudent(l)?"Monthly":"Course",formatMoney(amount)]);
    }
    y += 6;
  }
  if (y > 187) { pdf.addPage(); header(); }
  pdf.setFont("helvetica","bold");
  const target = rows.filter(r => r.date && r.date <= next.end).reduce((n,r) => n + r.amount,0);
  pdf.text("Total dated dues through " + formatDate(next.end) + " (including overdue): Rs " + formatMoney(target),13,y);
  if (share) {
    const file = new File([pdf.output("blob")],fileName,{type:"application/pdf"});
    if (navigator.canShare?.({files:[file]})) {
      try { await navigator.share({files:[file]}); return; }
      catch (e) { if (e.name === "AbortError") return; }
    }
    alert("Attach the downloaded PDF in WhatsApp.");
  }
  pdf.save(fileName);
}


function studentDetailsPdf(students) {
  if (!students.length) return alert("No students in this list.");
  if (!window.jspdf) return alert("PDF library missing. Check assets/jspdf.js");
  const pdf = new window.jspdf.jsPDF({unit:"mm",format:"a4",compress:true});
  const money = amount => "Rs " + formatMoney(amount);
  const date = value => value ? formatSlashDate(value) : "Not recorded";
  const branch = document.querySelector("[data-center-label]").textContent;
  const top = 23, bottom = 282, lineHeight = 3.8;
  let y = 0;
  function page() {
    if (y) pdf.addPage();
    pdf.setTextColor(26,61,79);
    pdf.setFont("helvetica","bold");
    pdf.setFontSize(13);
    pdf.text("Competition Club",14,12);
    pdf.setFontSize(10);
    pdf.text("Student details & payment history",196,12,{align:"right"});
    pdf.setFont("helvetica","normal");
    pdf.setFontSize(9);
    pdf.text(branch,14,18);
    pdf.text(date(todayPlus(0)),196,18,{align:"right"});
    pdf.text("Confidential   |   Office copy",14,289);
    pdf.text("Page " + pdf.getNumberOfPages(),196,289,{align:"right"});
    y = top;
  }
  // Measure the exact wrapped text once, then reuse those lines when printing.
  function row(values, widths, style = "plain") {
    const font = style === "plain" ? "normal" : "bold";
    const size = style === "student" ? 10 : style === "heading" ? 8 : 9;
    pdf.setFont("helvetica",font);
    pdf.setFontSize(size);
    const cells = values.map((v,i) => pdf.splitTextToSize(String(v || "-"),widths[i]-4));
    const count = Math.max(1,...cells.map(cell => cell.length));
    return {cells,widths,font,size,style,count,height:count*lineHeight+1.8};
  }
  function draw(r, start = 0, count = r.count) {
    const h = count*lineHeight+1.8;
    pdf.setFont("helvetica",r.font);
    pdf.setFontSize(r.size);
    if (r.style !== "plain") {
      pdf.setFillColor(...(r.style === "student" ? [209,231,230] : [239,243,246]));
      pdf.rect(14,y,182,h,"F");
    }
    pdf.setDrawColor(205,215,220);
    pdf.line(14,y+h,196,y+h);
    let x = 14;
    r.cells.forEach((cell,i) => {
      cell.slice(start,start+count).forEach((line,j) => pdf.text(line,x+2,y+4+j*lineHeight));
      x += r.widths[i];
    });
    y += h;
  }
  for (const l of students) {
    const monthly = isMonthlyFeeStudent(l);
    const term = l.validityType || l.validityLabel ? getValidityDisplay(l) : monthly ? "Monthly" : "Not recorded";
    const total = getMoney(monthly ? l.monthlyFee || l.totalFee || l.fees : l.totalFee || l.fees);
    const payments = studentPayments(l);
    const paid = payments.reduce((sum,p) => sum + p.amount,0);
    const identity = row([l.studentName,"Roll no. " + (l.studentId || "-"),l.studentStatus || "Active"],[98,50,34],"student");
    const thirds = [61,61,60];
    const rows = [
      identity,
      row(["Admission: "+date(l.enrolledDate),"Validity: "+term,"Valid until: "+date(l.validityDate || l.idCardValidity)],thirds),
      row(["Course: "+(l.course || "-"),"Batch: "+(batchOf(l)?.batchName || l.admissionBatchName || "Unassigned"),"Fee plan: "+(monthly ? "Monthly" : "Course fee")],thirds),
      row(["Student phone: "+(l.phone || "-"),"Parent phone: "+(l.parentPhone || "-"),"Emergency: "+(l.emergencyPhone || "-")],thirds),
      row(["Parent: "+(l.parentName || "-"),"Counsellor: "+(l.counsellor || l.counselor || "-"),"Source: "+(l.source || "-")],thirds)
    ];
    if (l.address) rows.push(row(["Address",l.address],[22,160]));
    const fees = [30,26,28,30,29,39];
    const due = getFeeDueDate(l);
    if (monthly) {
      const columns = [46,45,45,46];
      rows.push(row(["Monthly fee","Discount","Net fee","Paid to date"],columns,"heading"),
        row([money(total),money(l.discount),money(monthlyRate(l)),money(paid)],columns));
    } else rows.push(row(["Course fee","Discount","Net fee","Paid to date","Pending","Next / oldest due"],fees,"heading"),
      row([money(total),money(l.discount),money(Math.max(0,total-getMoney(l.discount))),money(paid),money(getPendingFee(l)),due ? date(due) : "-"],fees));
    const widths = [30,29,25,66,32];
    const heading = row(["Paid on","Type","Mode","Transaction ID","Amount"],widths,"heading");
    const historyStart = rows.length;
    rows.push(heading);
    if (!payments.length) rows.push(row(["No payments recorded"],[182]));
    for (const p of payments) rows.push(row([date(p.date),p.type,p.mode,p.txn,money(p.amount)],widths));
    rows.push(row(["Total recorded payments",money(paid)],[150,32],"heading"));

    const height = rows.reduce((sum,r) => sum+r.height,0);
    if (!y || y+4+height > bottom) page();
    else y += 4;
    rows.forEach((r,i) => {
      function continuePage() {
        page();
        if (identity.height < 60) draw(identity);
        if (i > historyStart) draw(heading);
      }
      const keepNext = i === historyStart || i === rows.length-2;
      if (y+r.height+(keepNext ? rows[i+1].height : 0) > bottom && y > top) continuePage();
      // An unusually long address or transaction reference can span pages.
      for (let start = 0; start < r.count;) {
        const count = Math.min(r.count-start,Math.floor((bottom-y-1.8)/lineHeight));
        if (count < 1) { continuePage(); continue; }
        draw(r,start,count);
        start += count;
      }
    });
  }
  pdf.save(center + "-student-details-" + todayPlus(0) + ".pdf");
}

function roster() {
  return getBooksDistributionStudents().filter(l => !l.deleted);
}

function batchOf(l) {
  return schedulerMasters.batches.find(b => b.id === l.admissionBatchId ||
    (!l.admissionBatchId && b.batchName === l.admissionBatchName));
}

function selectedBatch(l) {
  return !monBatch.value || (batchOf(l)?.id || "none") === monBatch.value;
}

function activeStudent(l) {
  return !l.studentStatus || l.studentStatus === "Active";
}

function courseExpiry(l) {
  if (isMonthlyFeeStudent(l)) {
    const start = admissionDay(l);
    return l.validityDate || l.idCardValidity || (start ? addMonths(start,1) : "");
  }
  if (l.validityType === "tillExam" && !l.validityDate) return "";
  let expiry = l.validityDate || l.idCardValidity || (l.enrolledDate && getValidityDateFromType(l.validityType,l.enrolledDate)) || "";
  return expiry;
}

async function refreshHistory() {
  const version = ++historyVersion;
  historyState = "Loading attendance...";
  renderMonitor();
  const rows = [];
  try {
    if (supabaseClient) {
      for (let offset = 0; ; offset += 500) {
        const {data,error} = await selectCenterRows(supabaseMasterTable,"data")
          .like("master_type","attendance_%").order("id").range(offset,offset+499);
        if (version !== historyVersion) return;
        if (error) throw error;
        for (const row of data) rows.push(row.data);
        if (data.length < 500) break;
      }
    } else {
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith(prefix+"attendance_")) rows.push(...Object.values(JSON.parse(localStorage.getItem(key))));
      }
    }
    historyRows = rows.filter(r=>r?.student && r.date && ["Present","Absent"].includes(r.mark))
      .sort((a,b)=>b.date.localeCompare(a.date));
    historyState = "";
  } catch {
    if (version !== historyVersion) return;
    historyState = "Attendance unavailable. Check connection.";
  }
  if (activeDesk === "monitor") renderMonitor();
}

function trackTable(headers,rows) {
  return '<div class="mon-scroll"><table><thead><tr>' +
    headers.map(h=>"<th>"+escapeHtml(h)+"</th>").join("") + "</tr></thead><tbody>" +
    (rows.map(cells=>"<tr>"+cells.map(cell=>"<td>"+cell+"</td>").join("")+"</tr>").join("") ||
      '<tr><td colspan="'+headers.length+'">No matching records</td></tr>') + "</tbody></table></div>";
}

function attendanceRate(p,a) {
  return p+a ? Math.round(1000*p/(p+a))/10 + "%" : "-";
}

function renderTracking(items) {
  const isDay = period === "Day";
  const day = monDate.value || todayPlus(0);
  const today = todayPlus(0);
  const range = isDay ? {start:day,end:day} : period === "Week" ? getWeekRange(day) : getMonthRange(day);
  const valid = trackView === "validity", absent = trackView === "absence";
  const refresh = '<button class="ghost-button" data-action="refresh">Refresh</button>';
  if (!valid && historyState) {
    tracking.innerHTML = historyState + " " + refresh;
    tracking.onclick = e=>{ if (e.target.dataset.action === "refresh") refreshHistory(); };
    return;
  }
  const histories = new Map();
  if (!valid) for (const r of historyRows) {
    if (r.date > today) continue;
    if (!histories.has(r.student)) histories.set(r.student,[]);
    histories.get(r.student).push(r);
  }
  const batchName = l=>batchOf(l)?.batchName || l.admissionBatchName || "Unassigned";
  const profile = items.map(l=>{
    const history = histories.get(l.id) || [];
    const records = history.filter(r=>r.date >= range.start && r.date <= range.end);
    const p = records.filter(r=>r.mark==="Present").length, a = records.length-p;
    const firstPresent = history.findIndex(r=>r.mark==="Present");
    const streak = firstPresent === -1 ? history.length : firstPresent;
    const expiry = courseExpiry(l);
    const state = !expiry ? (l.validityType === "tillExam" ? "Till exam" : "Missing date") :
      expiry < today ? "Expired" : expiry <= todayPlus(15) ? "Within 15 days" : "Valid";
    return {l,history,p,a,streak,expiry,state,records,batch:batchName(l)};
  }).filter(x=>valid || (absent ? activeStudent(x.l) && x.streak >= 3 :
    x.records.length || (activeStudent(x.l) && admissionDay(x.l) <= range.end)));
  const tally = list => {
    const p = list.reduce((n,x)=>n+x.p,0), a = list.reduce((n,x)=>n+x.a,0);
    return [p,a,list.filter(x=>!x.records.length).length,attendanceRate(p,a)];
  };
  const filters = valid ? ["All","Expired","Within 15 days","Valid","Till exam","Missing date"] :
    absent ? ["All","3-4 days","5-6 days","7+ days"] : ["All","Present","Absent",isDay ? "Unmarked" : "No entries"];
  if (!filters.includes(trackFilter)) trackFilter = "All";
  function group(x,key) {
    if (key === "All") return true;
    if (valid) return x.state === key;
    if (absent) return key === (x.streak>=7 ? "7+ days" : x.streak>=5 ? "5-6 days" : "3-4 days");
    return key==="Present" ? x.p>0 : key==="Absent" ? x.a>0 : !x.records.length;
  }
  const visible = profile.filter(x=>group(x,trackFilter));
  if (valid) visible.sort((x,y)=>(x.expiry || "9999").localeCompare(y.expiry || "9999"));
  if (absent) visible.sort((x,y)=>y.streak-x.streak);
  const action = (key,label,id) => '<button class="small-button" data-action="'+key+'" data-id="'+escapeHtml(id)+'">'+label+'</button>';
  const counts = filters.map((key,i)=>'<button class="'+(absent && i ? "level"+[0,3,5,7][i] : "")+'" data-filter="'+key+'" aria-pressed="'+(trackFilter===key)+'">'+key+
    '<strong>'+profile.filter(x=>group(x,key)).length+'</strong></button>').join("");
  const overview = !valid && !absent;
  const summary = new Map();
  for (const x of profile) {
    if (!summary.has(x.batch)) summary.set(x.batch,[]);
    summary.get(x.batch).push(x);
  }
  const summaryRows = [...summary].map(([name,list])=>[escapeHtml(name),list.length,...tally(list)]);
  const headers = ["Student","Batch",...(valid ? ["Admission","Valid until","Status","Action"] :
    absent ? ["Absent streak","Last absent","Last present","Next follow-up","Contact"] :
    ["Present","Absent","Attendance","History"])];
  const rows = visible.map(x=>{
    const {l,streak,history,expiry,state} = x;
    const base = ["<b>"+escapeHtml(l.studentName)+"</b><br>"+escapeHtml(l.studentId || "-"),escapeHtml(x.batch)];
    if (valid) return [...base,l.enrolledDate ? formatDate(l.enrolledDate) : "-",expiry ? formatDate(expiry) : "-",
      '<span class="track-level '+(state==="Expired"?"level7":state==="Within 15 days"?"level3":"")+'">'+state+'</span>',
      action("renew","Renew",l.id)];
    if (absent) {
      const phone = normalizePhone(l.phone || l.parentPhone);
      const follow = l.attendanceFollowup;
      return [...base,'<span class="track-level level'+(streak>=7?7:streak>=5?5:3)+'">'+streak+" days</span>",
        formatDate(history[0].date),history[streak] ? formatDate(history[streak].date) : "-",
        follow ? formatDate(follow) : "-",(phone ? '<a href="tel:+'+escapeHtml(phone)+'">Call '+escapeHtml(l.phone || l.parentPhone)+'</a> ' : "")+
        action("call","Call response",l.id)+" "+action("history","History",l.id)];
    }
    return [...base,x.p,x.a,attendanceRate(x.p,x.a),action("history","History",l.id)];
  });
  const scheduled = l=>schedules.some(s=>s.classDate===day && s.classBatch===batchOf(l)?.batchName && s.classBatch);
  const unmarked = profile.filter(x=>!x.records.length && scheduled(x.l));
  const tools = overview ? '<select id="trackPeriod" aria-label="Report period">'+["Day","Week","Month"].map(v=>"<option"+(v===period?" selected":"")+">"+v+"</option>").join("")+
    '</select><button class="ghost-button" data-action="pdf">Attendance PDF</button><button class="ghost-button" data-action="excel">Excel</button>'+
    (isDay && unmarked.length && monBatch.value && !getDeskSearch() ? '<button class="ghost-button" data-action="finish">Mark '+unmarked.length+' unmarked absent</button>' : "") : "";
  tracking.innerHTML = '<div class="track-tools">'+tools+(valid?"":refresh)+'</div><div class="track-counts">'+counts+'</div>'+
    (overview ? "<h3>"+formatDate(range.start)+(isDay?"":" to "+formatDate(range.end))+" | "+tally(profile)[3]+" attendance</h3>"+
    trackTable(["Batch","Students","Present marks","Absent marks",isDay?"Unmarked":"No entries","Attendance"],summaryRows)+
    "<p>Attendance % = Present / (Present + Absent)</p>" : "<h3>"+(valid ? "Course validity" : "Consecutive recorded absences")+"</h3>")+
    trackTable(headers,rows);
  tracking.onchange = e=>{
    if (e.target.id==="trackPeriod") { period=e.target.value; trackFilter="All"; renderMonitor(); }
  };
  tracking.onclick = e=>{
    const {filter,action,id} = e.target.dataset;
    if (filter) { trackFilter=filter; return renderMonitor(); }
    if (action==="refresh") return refreshHistory();
    if (action==="finish") return closeBatchAttendance(unmarked,day);
    if (action==="pdf" || action==="excel") return attendanceExport(visible,range,action);
    const x = visible.find(item=>item.l.id===id);
    if (!x) return;
    if (action==="call") return openLeadDetail(id,"attendance");
    if (action==="renew") return renewCourse(x.l,x.expiry);
    if (action==="history") {
      trackDialog.querySelector("h2").textContent = x.l.studentName+" | Attendance history";
      trackBody.innerHTML = trackTable(["Date","Mark","Time","Batch"],x.history.map(r=>[formatDate(r.date),
        escapeHtml(r.mark),escapeHtml(r.time || "-"),escapeHtml(schedulerMasters.batches.find(b=>b.id===r.batch)?.batchName || "-")]));
      trackDialog.showModal();
    }
  };
}

async function closeBatchAttendance(list,day) {
  if (day > todayPlus(0) || !confirm("Classes finished on "+formatDate(day)+"? Mark "+list.length+" unmarked students absent?")) return;
  const key = "attendance_"+day;
  const rows = list.map(({l})=>({
    id:prefix+key+":"+l.id,master_type:key,updated_at:new Date().toISOString(),
    data:{student:l.id,batch:batchOf(l)?.id,date:day,mark:"Absent",time:getCurrentTimeInput(),by:currentUser.loginId}
  }));
  if (supabaseClient) {
    // Never overwrite a late QR scan or another employee's mark.
    const {error} = await supabaseClient.from(supabaseMasterTable).upsert(rows,{onConflict:"id",ignoreDuplicates:true});
    if (error) return alert("Attendance save failed. Refresh and retry.");
    const {data:blanks,error:blankError} = await selectCenterRows(supabaseMasterTable,"id")
      .eq("master_type",key).eq("data->>mark","Unmarked");
    if (blankError) alert("Check unmarked records after refresh.");
    const ids = new Set((blanks || []).map(r=>r.id));
    for (const row of rows.filter(r=>ids.has(r.id))) {
      const {error} = await supabaseClient.from(supabaseMasterTable)
        .update({data:row.data,updated_at:row.updated_at}).eq("id",row.id).eq("data->>mark","Unmarked");
      if (error) { alert("Some marks could not be saved. Refresh and check."); break; }
    }
  } else {
    const records = JSON.parse(localStorage.getItem(prefix+key) || "{}");
    for (const {data} of rows) if (!records[data.student] || records[data.student].mark==="Unmarked") records[data.student]=data;
    localStorage.setItem(prefix+key,JSON.stringify(records));
  }
  await refreshHistory();
}

function renewCourse(l,expiry) {
  const start = expiry && expiry > todayPlus(0) ? expiry : todayPlus(0);
  trackDialog.querySelector("h2").textContent = l.studentName+" | Renew validity";
  trackBody.innerHTML = '<form><strong>Current expiry: '+(expiry?formatDate(expiry):"Not recorded")+'</strong>'+
    '<label>Extension<select name="term"><option value="1">1 month</option><option value="6">6 months</option><option value="12">1 year</option><option value="36">3 years</option></select></label>'+
    '<label>New valid until<input type="date" name="expiry" required min="'+addDaysLocal(start,1)+'" value="'+addMonths(start,1)+'"></label>'+
    '<p>Validity only. No fee or payment changes.</p><button type="submit" class="primary-button">Save renewal</button></form>'+
    trackTable(["Renewed","Previous expiry","New expiry"],(l.renewals || []).map(r=>[formatDate(r.date),r.previous ? formatDate(r.previous) : "-",formatDate(r.until)]));
  const form = trackBody.querySelector("form");
  form.elements.term.onchange = ()=>form.elements.expiry.value = addMonths(start,Number(form.elements.term.value));
  form.onsubmit = async e=>{
    e.preventDefault();
    const until = form.elements.expiry.value;
    if (until <= start || !canAccessDesk(currentUser,"monitor")) return;
    const updated = {...l,validityDate:until,idCardValidity:until,renewals:[...(l.renewals || []),
      {date:todayPlus(0),previous:expiry,until,by:currentUser.loginId}]};
    form.querySelector("button").disabled = true;
    if (supabaseClient) {
      const {data:latest} = await supabaseClient.from(supabaseTable).select("data,updated_at").eq("id",prefix+l.id).maybeSingle();
      if (!latest || (latest.data.validityDate || "") !== (l.validityDate || "")) {
        form.querySelector("button").disabled = false;
        return alert("Refresh student data before renewing.");
      }
      Object.assign(updated,latest.data,{validityDate:until,idCardValidity:until,renewals:updated.renewals});
      const {data,error} = await supabaseClient.from(supabaseTable).update({data:updated,updated_at:new Date().toISOString()})
        .eq("id",prefix+l.id).eq("updated_at",latest.updated_at).select("id");
      if (error || !data?.length) {
        form.querySelector("button").disabled = false;
        return alert("Not saved. Reload the latest student record and retry.");
      }
    }
    Object.assign(l,updated);
    localStorage.setItem(storageKey,JSON.stringify(leads));
    trackDialog.close();
    render();
  };
  trackDialog.showModal();
}

function addDaysLocal(day,n) {
  const d = new Date(day+"T12:00:00");
  d.setDate(d.getDate()+n);
  return toDateInputValue(d);
}

function attendanceExport(list,range,kind) {
  if (!list.length) return alert("No matching students.");
  const filename = center+"-attendance-"+range.start+"-"+range.end;
  const headers = ["Roll no.","Student","Batch","Present","Absent","Attendance"];
  const rows = list.map(({l,batch,p,a})=>[l.studentId || "-",l.studentName || "-",batch,p,a,attendanceRate(p,a)]);
  if (kind==="excel") {
    if (!window.XLSX) return alert("Excel library unavailable. Check internet and reload.");
    const wb = XLSX.utils.book_new();
    const sheet = (name,table,widths)=>{
      const ws = XLSX.utils.aoa_to_sheet(table);
      ws["!cols"] = widths.map(wch=>({wch}));
      XLSX.utils.book_append_sheet(wb,ws,name);
    };
    sheet("Attendance",[[center,range.start,range.end],headers,...rows],[16,30,30,12,12,16]);
    sheet("Daily marks",[["Date","Roll no.","Name","Batch","Attendance","Time"],...list.flatMap(({l,batch,records})=>
      records.map(r=>[r.date,l.studentId,l.studentName,batch,r.mark,r.time || ""]))],[15,16,30,30,14,14]);
    return XLSX.writeFile(wb,filename+".xlsx");
  }
  if (!window.jspdf) return alert("PDF library unavailable.");
  const pdf = new window.jspdf.jsPDF();
  const widths = [27,45,48,19,19,28];
  let y = 0;
  function line(cells,heading=false) {
    pdf.setFont("helvetica",heading?"bold":"normal");
    pdf.setFontSize(9);
    const lines = cells.map((c,i)=>pdf.splitTextToSize(String(c),widths[i]-3));
    const h = 4+4*Math.max(...lines.map(a=>a.length));
    if (y+h>282 && !heading) page();
    pdf.setFont("helvetica",heading?"bold":"normal");
    if (heading) { pdf.setFillColor(220,238,236); pdf.rect(12,y,186,h,"F"); }
    let x = 13;
    lines.forEach((part,i)=>{pdf.text(part,x,y+5); x+=widths[i];});
    y+=h;
  }
  function page() {
    if (y) pdf.addPage();
    pdf.setFontSize(13);
    pdf.text("Competition Club | Attendance | "+document.querySelector("[data-center-label]").textContent,12,14);
    pdf.setFontSize(10);
    pdf.text(range.start+" to "+range.end+" | "+trackFilter+" | Page "+pdf.getNumberOfPages(),12,21);
    y=26;
    line(headers,true);
  }
  page();
  rows.forEach(r=>line(r));
  pdf.save(filename+".pdf");
}

function renderMonitor() {
  const fees = trackView === "fees";
  monitor.classList.toggle("tracking-mode",!fees);
  monitor.classList.toggle("today-only",["validity","absence","cards"].includes(trackView));
  tracking.hidden = fees;
  document.querySelectorAll("#monitorViews button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.view===trackView));
  document.querySelector("#monScan").hidden = !fees;
  lookupButton.hidden = currentUser?.role !== "admin";
  const people = roster();
  const batches = schedulerMasters.batches;
  const previous = monBatch.value;
  const options = '<option value="none">Unassigned</option>' + batches.map(b =>
    `<option value="${escapeHtml(b.id)}">${escapeHtml(b.batchName)}</option>`).join("");
  monBatch.innerHTML = '<option value="">All batches</option>' + options;
  monBatch.value = previous;
  const today = todayPlus(0);
  const until = todayPlus(7);
  const items = people.filter(selectedBatch).filter(l =>
    [l.studentName,l.phone,l.course,l.studentId,l.studentStatus,batchOf(l)?.batchName].join(" ").toLowerCase().includes(getDeskSearch()));
  if (trackView === "cards") {
    tracking.onclick = tracking.onchange = null;
    return cards.render(tracking,items,people);
  }
  if (!fees) return renderTracking(items);
  const present = l => attendance[l.id]?.mark === "Present";
  const pending = l => getPendingFee(l);
  const totals = list => formatMoney(list.reduce((n,l) => n + pending(l), 0));
  const dues = items.flatMap(l => feeRows(l).map(r => ({ ...r, lead:l })))
    .sort((a,b) => a.date.localeCompare(b.date));
  const tabs = {
    Students: items,
    Active: items.filter(activeStudent),
    Present: items.filter(present),
    Monthly: items.filter(isMonthlyFeeStudent),
    Pending: items.filter(hasFeePending),
    Overdue: dues.filter(r => r.date && r.date < today),
    Today: dues.filter(r => r.date === today),
    "Next 7 days": dues.filter(r => r.date > today && r.date <= until)
  };
  const statistics = document.querySelector("#monStats");
  document.querySelector("#monDetails").onclick = () => {
    const ids = new Set(tabs[monView].map(entry => (entry.lead || entry).id));
    studentDetailsPdf(people.filter(l => ids.has(l.id)));
  };
  statistics.innerHTML = Object.entries(tabs).map(([key,list]) => {
    const sum = list.reduce((n,r) => n + (r.lead ? r.amount : 0), 0);
    return `<button data-view="${key}" aria-pressed="${key === monView}">${key}
      <strong>${new Set(list.map(x => (x.lead || x).id)).size}</strong>
      ${key === "Pending" ? "Rs " + totals(list) : sum ? "Rs " + formatMoney(sum) : ""}</button>`;
  }).join("");
  statistics.onclick = e => {
    const btn = e.target.closest("[data-view]");
    if (btn) { monView = btn.dataset.view; renderMonitor(); }
  };
  const panel = document.querySelector("#monContent");
  const table = (headers, rows) => `<div class="mon-scroll"><table><thead><tr>${headers.map(h => "<th>"+h+"</th>").join("")}</tr></thead>
    <tbody>${rows.join("") || '<tr><td colspan="9">No matching records</td></tr>'}</tbody></table></div>`;
  const summary = [...batches, {id:"none",batchName:"Unassigned"}].map(b => {
    const group = items.filter(l => (batchOf(l)?.id || "none") === b.id);
    if (monBatch.value && monBatch.value !== b.id) return "";
    return `<tr><td><button class="small-button" data-group="${escapeHtml(b.id)}">${escapeHtml(b.batchName)}</button></td>
      <td>${group.length}</td><td>${group.filter(activeStudent).length}</td><td>${attendanceReady ? group.filter(present).length : "-"}</td>
      <td>${group.filter(isMonthlyFeeStudent).length}</td><td>${group.filter(hasFeePending).length}</td><td>Rs ${totals(group)}</td></tr>`;
  });
  const rows = tabs[monView].map(entry => {
    const l = entry.lead || entry;
    const mark = attendance[l.id];
    const date = entry.lead ? entry.date : getFeeDueDate(l);
    const code = escapeHtml(l.id);
    return `<tr data-person="${code}">
      <td><b>${escapeHtml(l.studentName)}</b><br>${escapeHtml(l.studentId)} | ${escapeHtml(l.phone || "")}<br>${escapeHtml(l.course || "")}
        <br><button class="small-button" type="button" data-statement>Details PDF</button></td>
      <td><select aria-label="Assign batch" data-field="batch">${options}</select></td>
      <td><select aria-label="Student status" data-field="status"><option>Active</option><option>Inactive</option><option>Completed</option><option>Left</option></select></td>
      <td>${isMonthlyFeeStudent(l) ? "Monthly" : `Course<br><b>Rs ${formatMoney(entry.lead ? entry.amount : pending(l))}</b>`}</td>
      <td>${date ? formatDate(date) : "-"}</td>
      <td><select aria-label="Attendance" data-field="attendance" ${!attendanceReady || admissionDay(l) > monDate.value ? "disabled" : ""}>
        <option>Unmarked</option><option>Present</option><option>Absent</option></select>
        ${escapeHtml(mark?.time || "")}</td>
      <td><button class="small-button" data-card>Print QR</button></td></tr>`;
  });
  panel.innerHTML = "<h3>Batch strength</h3>" + table(["Batch","Enrolled","Active","Present","Monthly","Pending","Balance"],summary) +
    `<h3>${monView} | ${formatDate(monDate.value)} attendance</h3>` +
    table(["Student","Assign batch","Status","Fee","Due date","Attendance","ID"],rows);
  panel.querySelectorAll("[data-person]").forEach(row => {
    const l = people.find(p => p.id === row.dataset.person);
    row.querySelector('[data-field="batch"]').value = batchOf(l)?.id || "none";
    row.querySelector('[data-field="status"]').value = l.studentStatus || "Active";
    row.querySelector('[data-field="attendance"]').value = attendance[l.id]?.mark || "Unmarked";
  });
  panel.onclick = e => {
    if (e.target.hasAttribute("data-statement")) {
      return studentDetailsPdf(people.filter(l => l.id === e.target.closest("tr").dataset.person));
    }
    if (e.target.dataset.group) {
      monBatch.value = e.target.dataset.group;
      monView = "Students";
      renderMonitor();
    }
    if (e.target.hasAttribute("data-card")) {
      const l = people.find(p => p.id === e.target.closest("tr").dataset.person);
      const win = window.open("", "_blank");
      if (win) {
        win.document.write(`<title>Attendance QR</title><div style="text-align:center;font:16px Arial">Competition Club | ${center}<br>${cardCode(l)}<br>${escapeHtml(l.studentName)} | ${escapeHtml(l.studentId)}</div>`);
        win.document.close();
        win.print();
      }
    }
  };
  panel.onchange = async e => {
    const l = people.find(p => p.id === e.target.closest("tr").dataset.person);
    const { value, dataset } = e.target;
    if (dataset.field === "attendance") return markStudent(l,value);
    if (dataset.field === "batch") {
      const batch = batches.find(b => b.id === value);
      l.admissionBatchId = batch?.id || "";
      l.admissionBatchName = batch?.batchName || "";
    } else {
      l.studentStatus = value;
      l.billingStopped = value === "Active" ? "" : l.billingStopped || today;
    }
    localStorage.setItem(storageKey, JSON.stringify(leads));
    renderMonitor();
    await saveLeadsToSupabase([l]);
  };
}

let registerRequest = 0;
async function loadRegister() {
  const request = ++registerRequest;
  if (!monDate.value || monDate.value > todayPlus(0)) monDate.value = todayPlus(0);
  const key = "attendance_" + monDate.value;
  attendanceReady = false;
  attendance = JSON.parse(localStorage.getItem(prefix + key) || "{}");
  renderMonitor();
  if (supabaseClient) {
    const { data,error } = await selectCenterRows(supabaseMasterTable,"data").eq("master_type",key);
    if (request !== registerRequest) return;
    if (error) return alert("Attendance sync failed. Check connection and reopen the desk.");
    attendance = Object.fromEntries(data.map(row => [row.data.student,row.data]));
    localStorage.setItem(prefix + key,JSON.stringify(attendance));
  }
  attendanceReady = true;
  renderMonitor();
}

async function markStudent(l,mark,scan=false) {
  const date = monDate.value;
  if (!attendanceReady || date > todayPlus(0) || admissionDay(l) > date) return "Check date or connection";
  const key = "attendance_" + date;
  const record = { student:l.id, batch:batchOf(l)?.id, mark, date, time:mark === "Unmarked" ? "" : getCurrentTimeInput(), by:currentUser.loginId };
  if (supabaseClient) {
    const {error} = await upsertCenterRows(supabaseMasterTable,[{
      id:key + ":" + l.id,master_type:key,data:record,updated_at:new Date().toISOString()
    }]);
    if (error) {
      renderMonitor();
      if (!scan) alert("Attendance not saved. Try again.");
      return "Not saved. Try again.";
    }
  }
  if (date === monDate.value) {
    historyRows = historyRows.filter(r=>r.date !== date || r.student !== l.id);
    historyRows.push(record);
    attendance[l.id] = record;
    localStorage.setItem(prefix + key,JSON.stringify(attendance));
    renderMonitor();
  }
  return l.studentName + " | " + mark;
}

function cardCode(l) {
  if (!window.qrcode) return "QR library missing";
  const qr = window.qrcode(0,"M");
  qr.addData("CC:" + center + ":" + l.id);
  qr.make();
  return qr.createSvgTag(3,12);
}

function studentPayments(l) {
  const payments = (l.feePayments || []).map(p => ({
    type:"Payment",date:p.paymentDate,amount:getMoney(p.amount),mode:p.paymentMode,txn:p.transactionId
  })).filter(p => p.amount > 0);
  // Course deposits already include later instalments.
  const first = getAdmissionPaymentAmount(l);
  if (first) payments.unshift({type:"Admission",date:l.enrolledDate,amount:first,mode:l.paymentMode,txn:l.transactionId});
  return payments.sort((a,b) => (a.date || "9999").localeCompare(b.date || "9999"));
}

function scanDetails(l) {
  const payments = studentPayments(l);
  const paid = payments.reduce((sum,p) => sum + p.amount,0);
  const monthly = isMonthlyFeeStudent(l);
  const fee = getMoney(monthly ? l.monthlyFee || l.totalFee || l.fees : l.totalFee || l.fees);
  const amount = n => "Rs " + formatMoney(n);
  const date = v => v ? escapeHtml(formatDate(v)) : "Date not recorded";
  const term = l.validityType || l.validityLabel ? getValidityDisplay(l) : monthly ? "Monthly" : "Not recorded";
  const due = getFeeDueDate(l);
  const dues = feeRows(l);
  const info = [
    ["Roll no.",l.studentId],["Status",l.studentStatus || "Active"],
    ["Course",l.course],["Batch",batchOf(l)?.batchName || l.admissionBatchName || "Unassigned"],
    ["Student phone",l.phone],["Parent",l.parentName],["Parent phone",l.parentPhone],
    ["Admission",date(l.enrolledDate)],["Validity",term],["Valid until",l.validityDate || l.idCardValidity ? date(l.validityDate || l.idCardValidity) : "-"],
    [monthly ? "Monthly fee" : "Course fee",amount(fee)],["Discount",amount(l.discount)],
    ["Net fee",amount(Math.max(0,fee-getMoney(l.discount)))],["Paid to date",amount(paid)],
    ...(monthly ? [] : [["Pending",amount(getPendingFee(l))],["Next / oldest due",due ? date(due) : dues.length ? "Not recorded" : "-"]])
  ];
  const row = (label,detail,value) => `<div class="book-payment-row"><div><strong>${label}</strong>
    <span>${detail}</span></div><b>${amount(value)}</b></div>`;
  return `<section class="book-detail-hero">
    ${/^data:image\/(jpeg|png|webp);base64,/.test(l.studentPhoto) ? '<img class="book-detail-photo" alt="Student" src="'+escapeHtml(l.studentPhoto)+'">' : ""}
    <h3>${escapeHtml(l.studentName)}</h3></section>
    <div class="book-detail-grid">${info.map(([k,v])=>bookDetailField(k,v)).join("")}</div>
    ${dues.length ? "<h3>Pending fees</h3>" + dues.map(d=>row(date(d.date),d.date && d.date < todayPlus(0) ? "Overdue" : "Pending",d.amount)).join("") : ""}
    <h3>Payment history</h3>${payments.map(p=>row(date(p.date),escapeHtml([p.type,p.mode,p.txn].filter(Boolean).join(" | ")),p.amount)).join("") || "No payments recorded"}`;
}

// Station links skip CRM initialization, cached logins, and full roster downloads.
function runStation(mode) {
  document.body.replaceChildren(document.querySelector("#stationTemplate").content.cloneNode(true));
  document.body.className = "station-mode";
  const el = id => document.getElementById(id);
  const reception = mode === "reception";
  const title = reception ? "Reception Alerts" : "Attendance Kiosk";
  const branch = isKapoorthala ? "Kapoorthala" : "Alambagh";
  document.title = title + " | " + branch;
  el("site").textContent = branch + " Center, Lucknow";
  el("stationLogin").querySelector("h1").textContent = title;
  const status = el("stationStatus");
  const video = el("checkin").querySelector("video");
  const result = el("confirmation");
  const photo = result.querySelector("img");
  let code = "", audio, device, stream, polling, wakeLock;
  let connected = false, session = 0, probe = 0, restart, awakePending = false;
  const network = el("stationNetwork");
  const fullscreen = el("stationFull");
  const timeFormat = new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:true});
  const dateFormat = new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",weekday:"short",day:"numeric",month:"short",year:"numeric"});
  function clock() {
    const now = new Date();
    el("stationClock").querySelector("strong").textContent = timeFormat.format(now);
    el("stationClock").querySelector("div").textContent = dateFormat.format(now);
  }
  clock();
  setInterval(clock,1000);
  fullscreen.hidden = !document.fullscreenEnabled;
  fullscreen.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.body.requestFullscreen();
    } catch { status.textContent = "Full screen unavailable on this device."; }
  };
  document.addEventListener("fullscreenchange",()=>{
    fullscreen.textContent = document.fullscreenElement ? "Exit full screen" : "Full screen";
  });
  let known = new Set();
  let queue = Promise.resolve();
  let generation = 0;

  async function request(student = null) {
    const {data,error} = await supabaseClient.rpc("cc_station",{
      p_center:center,p_station:mode,p_code:code,p_student:student
    }).abortSignal(AbortSignal.timeout(12000));
    if (error) throw error;
    return data;
  }
  function tone(high) {
    if (!audio || audio.state !== "running") return;
    const oscillator = audio.createOscillator(), gain = audio.createGain();
    oscillator.frequency.value = high ? 880 : 550;
    const now = audio.currentTime;
    const duration = high ? 0.55 : 0.28;
    gain.gain.setValueAtTime(high ? 0.24 : 0.12, now);
    if (high) gain.gain.setValueAtTime(0.24, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start();
    oscillator.stop(now + duration + 0.02);
  }
  function showAlerts(entries) {
    const list = el("arrivals");
    list.replaceChildren();
    const pending = new Set();
    for (const {lead,time} of entries) {
      const balance = getPendingFee(lead);
      const expiry = courseExpiry(lead);
      const expired = expiry && expiry < todayPlus(0);
      if (!balance && !expired) continue;
      pending.add(lead.id);
      const due = getFeeDueDate(lead);
      const article = document.createElement("article");
      const name = document.createElement("strong");
      name.textContent = [time,lead.studentName,lead.studentId,lead.admissionBatchName].filter(Boolean).join(" | ");
      article.append(name);
      if (expired) article.append("Course expired: " + formatDate(expiry),document.createElement("br"));
      if (balance) article.append("Pending: Rs " + formatMoney(balance) + " | " +
        (due ? (due < todayPlus(0) ? "Overdue: " : "Due: ") + formatDate(due) : "Date not recorded"));
      list.append(article);
    }
    if (!pending.size) list.textContent = "No fee or expiry alerts for today's check-ins.";
    if ([...pending].some(id=>!known.has(id))) tone(false);
    known = pending;
    status.textContent = "Updated " + new Date().toLocaleTimeString("en-IN");
  }
  function schedulePoll(ms) {
    clearTimeout(polling);
    if (code && el("stationLogin").hidden) polling = setTimeout(poll,ms);
  }
  function disconnected() {
    if (!code || !el("stationLogin").hidden) return;
    probe++;
    connected = false;
    buffer = "";
    network.hidden = false;
    network.textContent = reception ? "Offline. Alerts may be outdated. Reconnecting..." :
      "Connection lost. Scanning paused. Please scan again when online.";
    status.textContent = "";
    el("waiting").hidden = true;
    schedulePoll(3000);
  }
  async function poll() {
    if (!code || !el("stationLogin").hidden) return;
    if (!navigator.onLine) return disconnected();
    const token = ++probe;
    try {
      const entries = await request();
      if (token !== probe || !code) return;
      const recovering = !connected;
      connected = true;
      network.hidden = true;
      if (reception) showAlerts(entries);
      else if (recovering) {
        el("waiting").hidden = !result.hidden;
        status.textContent = device ? "Back online. Ready to scan" : "Back online";
        if (device && device !== "reader" && !stream?.active) choose(device);
      }
    } catch (error) {
      if (token !== probe) return;
      if (error.code === "42501") return lock();
      return disconnected();
    }
    schedulePoll(reception ? 5000 : 15000);
  }
  window.addEventListener("offline",disconnected);
  window.addEventListener("online",poll);
  function clearResult() {
    result.hidden = true;
    photo.hidden = true;
    photo.removeAttribute("src");
    result.querySelectorAll("h1,strong,p").forEach(node => node.textContent = "");
    el("waiting").hidden = !connected;
  }
  const delay = ms => new Promise(resolve => setTimeout(resolve,ms));
  async function checkIn(raw,token) {
    if (token !== generation || !connected) return;
    const tag = "CC:" + center + ":";
    const id = raw.slice(tag.length);
    status.textContent = "Checking...";
    let data;
    try {
      data = raw.startsWith(tag) && /^[\w-]{1,100}$/.test(id) ? await request(id) : {invalid:true};
    } catch (error) {
      if (token !== generation) return;
      if (error.code === "42501") return lock();
      disconnected();
      data = {failed:true};
    }
    if (token !== generation) return;
    status.textContent = "";
    el("waiting").hidden = true;
    result.hidden = false;
    const success = Boolean(data?.time);
    result.querySelector("h1").textContent = success ? "Attendance successful" :
      data?.duplicate ? "Already marked" : data?.invalid ? "Check ID card or center" : "Not confirmed. Scan again.";
    if (success) {
      result.querySelector("strong").textContent = data.name;
      result.querySelector("p").textContent = [data.batch,data.time].filter(Boolean).join(" | ");
      if (/^data:image\/(jpeg|png|webp);base64,/.test(data.photo)) {
        photo.src = data.photo;
        photo.hidden = false;
      }
      tone(true);
    }
    await delay(success ? 3000 : 1000);
    if (token !== generation) return;
    clearResult();
    if (connected) status.textContent = "Ready to scan";
  }
  // HID scanners send the QR value followed by Enter. Keep rapid scans in order.
  let buffer = "", lastKey = 0;
  document.addEventListener("keydown", event => {
    if (device !== "reader" || event.ctrlKey || event.metaKey || event.altKey) return;
    if (!connected) {
      if (event.key === "Enter" || event.key.length === 1) event.preventDefault();
      return;
    }
    const now = performance.now();
    if (now-lastKey > 500) buffer = "";
    lastKey = now;
    if (event.key.length === 1) {
      event.preventDefault();
      buffer = (buffer + event.key).slice(-160);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const raw = buffer.trim(), token = generation;
      buffer = "";
      if (raw) queue = queue.then(()=>checkIn(raw,token)).catch(()=>clearResult());
    }
  });
  function stopCamera() {
    clearTimeout(restart);
    stream?.getTracks().forEach(t=>t.stop());
    stream = null;
    video.srcObject = null;
    video.hidden = true;
  }
  async function choose(kind) {
    const token = ++generation;
    stopCamera();
    clearResult();
    device = kind;
    buffer = "";
    el("devices").hidden = true;
    status.textContent = connected ? "Ready to scan" : "";
    if (device === "reader") return;
    if (!connected || document.hidden) return;
    function retry() {
      if (token !== generation) return;
      generation++;
      stopCamera();
      clearResult();
      status.textContent = "Restarting camera...";
      restart = setTimeout(()=>choose(kind),2500);
    }
    try {
      const camera = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:kind}}});
      if (token !== generation) return camera.getTracks().forEach(t=>t.stop());
      stream = camera;
      const track = camera.getVideoTracks()[0];
      track.addEventListener("ended",retry,{once:true});
      video.classList.toggle("front",(track.getSettings().facingMode || kind) === "user");
      video.hidden = false;
      video.srcObject = camera;
      await video.play();
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d",{willReadFrequently:true});
      let previous = "", lastFrame = video.currentTime, lastProgress = performance.now();
      while (token === generation) {
        if (!connected || document.hidden) {
          previous = "";
          lastProgress = performance.now();
          await delay(300);
          continue;
        }
        if (video.currentTime !== lastFrame) {
          lastFrame = video.currentTime;
          lastProgress = performance.now();
        }
        if (!camera.active || performance.now()-lastProgress > 7000) return retry();
        if (video.readyState < 2 || !video.videoWidth) { await delay(250); continue; }
        const height = Math.round(560*video.videoHeight/video.videoWidth);
        if (canvas.width !== 560 || canvas.height !== height) {
          canvas.width = 560;
          canvas.height = height;
        }
        ctx.drawImage(video,0,0,canvas.width,canvas.height);
        const qr = window.jsQR(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height);
        const raw = qr?.data || "";
        if (raw && raw !== previous) await checkIn(raw,token);
        previous = connected ? raw : "";
        await delay(140);
      }
    } catch (error) {
      if (token !== generation) return;
      if (["NotReadableError","AbortError"].includes(error.name)) return retry();
      stopCamera();
      device = "";
      el("devices").hidden = false;
      status.textContent = "Camera unavailable. Check permissions or use USB / Bluetooth.";
    }
  }
  async function stayAwake() {
    if (!code || document.hidden || !navigator.wakeLock || awakePending || (wakeLock && !wakeLock.released)) return;
    awakePending = true;
    try {
      wakeLock = await navigator.wakeLock.request("screen");
      if (!code) await wakeLock.release();
    } catch { /* Not available in battery saver on some tablets. */ }
    finally { awakePending = false; }
  }
  document.addEventListener("visibilitychange",()=>{
    if (document.hidden || !code || !el("stationLogin").hidden) return;
    stayAwake();
    poll();
    if (connected && device && device !== "reader" && (!stream?.active || video.paused)) choose(device);
  });
  setInterval(stayAwake,30000);
  el("useCamera").onclick = () => choose("user");
  el("useRear").onclick = () => choose("environment");
  el("useReader").onclick = () => choose("reader");
  function lock() {
    generation++;
    session++;
    probe++;
    connected = false;
    network.hidden = true;
    code = "";
    device = "";
    clearTimeout(polling);
    stopCamera();
    wakeLock?.release();
    el("arrivals").replaceChildren();
    clearResult();
    el("alerts").hidden = el("checkin").hidden = true;
    el("stationLogin").hidden = false;
    status.textContent = "";
  }
  el("lockStation").onclick = lock;
  window.addEventListener("pagehide",lock);
  el("stationLogin").onsubmit = async event => {
    event.preventDefault();
    const button = event.target.querySelector("button");
    const attempt = ++session;
    button.disabled = true;
    code = el("stationCode").value.trim();
    el("stationCode").value = "";
    status.textContent = "Connecting...";
    try {
      if (window.AudioContext) {
        audio ||= new AudioContext();
        audio.resume().catch(()=>{});
      }
      const data = await request();
      if (!code || attempt !== session) return;
      connected = true;
      el("waiting").hidden = false;
      status.textContent = "";
      el("stationLogin").hidden = true;
      stayAwake();
      if (reception) {
        el("alerts").hidden = false;
        showAlerts(data);
        schedulePoll(5000);
      } else {
        el("checkin").hidden = false;
        el("devices").hidden = false;
        schedulePoll(15000);
      }
    } catch (error) {
      lock();
      status.textContent = ["42501","22P02"].includes(error.code) ? "Check center and access code." :
        "Connection failed. Check Supabase and attendance-kiosk.sql.";
    } finally {
      button.disabled = false;
    }
  };
}

function scanCards(mode) {
  const details = mode === "details";
  if (activeDesk !== "monitor" || !canAccessDesk(currentUser,"monitor")) return;
  if (details && currentUser?.role !== "admin") return;
  if (!details && (!attendanceReady || monDate.value !== todayPlus(0))) return alert("Select today's attendance date and wait for sync.");
  const video = scanner.querySelector("video");
  const status = scanner.querySelector("[role=status]");
  const output = scanner.querySelector("#scanResult");
  const reader = scanner.querySelector("#readerForm");
  const input = scanner.querySelector("#readerCode");
  const next = scanner.querySelector("#scanNext");
  const cameraBtn = scanner.querySelector("#scanCamera");
  const readerBtn = scanner.querySelector("#scanReader");
  const inputs = scanner.querySelector("#scanInputs");
  scanner.querySelector("#scanTitle").textContent = details ? "Student details" : "Attendance | " + monBatch.selectedOptions[0].text;
  let generation = 0;
  let hardware = false;
  function stop() {
    generation++;
    video.srcObject?.getTracks().forEach(t => t.stop());
    video.srcObject = null;
    video.hidden = reader.hidden = true;
    input.value = "";
  }
  scanner.onclose = () => {
    stop();
    output.replaceChildren();
    status.textContent = "";
  };
  const live = token => token === generation && scanner.open && activeDesk === "monitor";
  async function handle(code,token) {
    if (!live(token)) return;
    const tag = "CC:" + center + ":";
    if (!code.startsWith(tag) || !/^[\w-]{1,100}$/.test(code.slice(tag.length))) {
      status.textContent = "Invalid QR or different center";
      return;
    }
    const id = code.slice(tag.length);
    let l = leads.find(person => person.id === id);
    if (details) {
      if (currentUser?.role !== "admin") return;
      if (supabaseClient) {
        status.textContent = "Checking latest payments...";
        const {data,error} = await selectCenterRows(supabaseTable,"data").eq("id",prefix+id).maybeSingle();
        if (!live(token) || currentUser?.role !== "admin") return;
        if (error) { status.textContent = "Could not refresh fees. Scan again."; return; }
        l = data?.data;
      }
      if (!l || l.id !== id || l.deleted || l.status !== "enrolled") {
        status.textContent = "Student not found at this center";
        return;
      }
      stop();
      inputs.hidden = true;
      next.hidden = false;
      status.textContent = supabaseClient ? "Student record" : "Local copy only";
      output.innerHTML = scanDetails(l);
      scanner.scrollTop = 0;
      return;
    }
    if (monDate.value !== todayPlus(0)) return scanner.close();
    const message = !l || l.deleted || l.status !== "enrolled" || !selectedBatch(l) || !activeStudent(l)
      ? "Not active in this batch" : attendance[id]?.mark === "Present"
      ? l.studentName + " | Already marked" : await markStudent(l,"Present",true);
    if (live(token)) status.textContent = message;
  }
  let queue = Promise.resolve();
  reader.onsubmit = e => {
    e.preventDefault();
    const code = input.value.trim();
    input.value = "";
    input.focus();
    const token = generation;
    if (code) queue = queue.then(()=>handle(code,token)).catch(()=>{
      if (live(token)) status.textContent = "Scan failed. Try again.";
    });
  };
  async function start(useReader) {
    stop();
    const token = generation;
    hardware = useReader;
    output.replaceChildren();
    next.hidden = true;
    inputs.hidden = false;
    cameraBtn.setAttribute("aria-pressed",String(!hardware));
    readerBtn.setAttribute("aria-pressed",String(hardware));
    scanner.scrollTop = 0;
    if (hardware) {
      reader.hidden = false;
      status.textContent = "Ready for scanner";
      input.focus();
      return;
    }
    video.hidden = false;
    status.textContent = "Starting camera...";
    try {
      if (!window.jsQR) throw Error("QR library missing");
      const stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}}});
      if (!live(token)) return stream.getTracks().forEach(t => t.stop());
      video.srcObject = stream;
      await video.play();
      if (!live(token)) return;
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d",{willReadFrequently:true});
      status.textContent = "Ready to scan";
      while (live(token)) {
        canvas.width = 560;
        canvas.height = Math.round(560 * video.videoHeight / video.videoWidth);
        ctx.drawImage(video,0,0,canvas.width,canvas.height);
        const qr = window.jsQR(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height);
        if (qr) await handle(qr.data,token);
        await new Promise(resolve => setTimeout(resolve,qr ? 1100 : 220));
      }
    } catch {
      if (!live(token)) return;
      stop();
      status.textContent = "Check camera permission or select USB / Bluetooth.";
    }
  }
  cameraBtn.onclick = () => start(false);
  readerBtn.onclick = () => start(true);
  next.onclick = () => start(hardware);
  scanner.showModal();
  if (details) return start(false);
  stop();
  next.hidden = true;
  inputs.hidden = false;
  cameraBtn.setAttribute("aria-pressed","false");
  readerBtn.setAttribute("aria-pressed","false");
  status.textContent = "Select attendance scanner";
}


function admissionDay(lead) {
  return lead.enrolledDate || getDateOnly(lead.createdAt) || "";
}

function monthlyRate(lead) {
  return Math.max(0, getMoney(lead.monthlyFee || lead.totalFee || lead.fees) - getMoney(lead.discount));
}

function cycleDeposit(lead) {
  return getMoney(lead.monthlyFeeDeposit || lead.feeDeposit);
}

function clearMonthlyDues(lead) {
  lead.pendingFee = "0";
  lead.monthlyDueDate = lead.pendingFeeDate = lead.followupDate = "";
  lead.pendingInstallments = [];
}

function feeRows(lead) {
  const rows = [];
  if (isMonthlyFeeStudent(lead)) return rows;
  let balance = getPendingFee(lead);
  const fallback = admissionDay(lead) ? addMonths(admissionDay(lead), 1) : "";
  for (const item of lead.pendingInstallments || []) {
    const amount = Math.min(balance, getMoney(item.amount));
    if (amount) rows.push({ date: item.date || lead.pendingFeeDate || fallback, amount });
    balance -= amount;
  }
  if (balance > 0) rows.push({ date: lead.pendingFeeDate || fallback, amount: balance });
  return rows.sort((a,b) => a.date.localeCompare(b.date));
}

function getPendingFee(lead) {
  if (isMonthlyFeeStudent(lead)) return 0;
  const hasFeeFormulaInputs = getMoney(lead.totalFee || lead.fees) > 0 || getMoney(lead.feeDeposit) > 0 || getMoney(lead.discount) > 0;
  if (hasFeeFormulaInputs) return calculatePendingFee(lead);
  if (lead.pendingFee !== "" && lead.pendingFee !== undefined && lead.pendingFee !== null) return getMoney(lead.pendingFee);
  return calculatePendingFee(lead);
}

function hasFeePending(lead) {
  return getPendingFee(lead) > 0;
}

function hasPendingFeeSchedule(lead) {
  if (Array.isArray(lead.pendingInstallments) && lead.pendingInstallments.some((item) => getMoney(item.amount) > 0 && item.date)) {
    return true;
  }
  return Boolean(lead.pendingFeeDate);
}

function isFeePaid(lead) {
  return getPendingFee(lead) <= 0;
}

function isMonthlyFeeStudent(lead) {
  return lead.feePlan === "monthly";
}

function getFullFeeAdmissionStudents() {
  return leads
    .filter((lead) => lead.status === "enrolled")
    .filter((lead) => lead.studentDeskOnly || (!isMonthlyFeeStudent(lead) && isFeePaid(lead)))
    .sort((left, right) => {
      const rightDate = right.enrolledDate || getDateOnly(right.createdAt);
      const leftDate = left.enrolledDate || getDateOnly(left.createdAt);
      return rightDate.localeCompare(leftDate) || left.studentName.localeCompare(right.studentName);
    });
}

function getBooksDistributionStudents() {
  return leads
    .filter((lead) => lead.status === "enrolled")
    .sort((left, right) => {
      const rightDate = right.enrolledDate || getDateOnly(right.createdAt);
      const leftDate = left.enrolledDate || getDateOnly(left.createdAt);
      return rightDate.localeCompare(leftDate) || (left.studentName || "").localeCompare(right.studentName || "");
    });
}

function getFeeDueDate(lead) {
  return feeRows(lead)[0]?.date || "";
}

function isFeeDueSoon(lead) {
  if (!hasFeePending(lead)) return false;
  const dueDate = getFeeDueDate(lead);
  if (!dueDate) return false;

  const today = todayPlus(0);
  const twoDaysLater = todayPlus(2);
  return dueDate >= today && dueDate <= twoDaysLater;
}

function isFeeOverdue(lead) {
  if (!hasFeePending(lead)) return false;
  const dueDate = getFeeDueDate(lead);
  return Boolean(dueDate && dueDate < todayPlus(0));
}

function matchesFeeFilter(lead) {
  if (activeFeeFilter === "paid") return isFeePaid(lead);
  if (activeFeeFilter === "pending") return hasFeePending(lead);
  if (activeFeeFilter === "overdue") return isFeeOverdue(lead);
  if (activeFeeFilter === "dueSoon") return isFeeDueSoon(lead);
  if (activeFeeFilter === "monthly") return isMonthlyFeeStudent(lead);
  return true;
}

function getMoney(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.max(amount, 0) : 0;
}

function formatMoney(value) {
  return getMoney(value).toLocaleString("en-IN");
}

function generateStudentId(createdAt, existingLeads = leads) {
  const datePart = getDateOnly(createdAt || new Date().toISOString()).replaceAll("-", "").slice(2);
  const dayCount = existingLeads.filter((lead) => {
    return getDateOnly(lead.createdAt) === getDateOnly(createdAt) && String(lead.studentId || "").startsWith(datePart);
  }).length + 1;
  return `${datePart}${String(dayCount).padStart(2, "0").slice(-2)}`;
}

function normalizePhone(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 10) return `${settings.countryCode}${digits}`;
  return digits;
}

function openWhatsApp(url) {
  const appUrl = toWhatsAppAppUrl(url);
  window.open(appUrl, "_blank", "noopener");
}

function toWhatsAppAppUrl(url) {
  try {
    const parsed = new URL(url);
    if (!parsed.hostname.includes("wa.me")) return url;
    const phone = parsed.pathname.replace(/\D/g, "");
    const text = parsed.searchParams.get("text") || "";
    const params = new URLSearchParams();
    if (phone) params.set("phone", phone);
    if (text) params.set("text", text);
    return `whatsapp://send?${params.toString()}`;
  } catch {
    return url;
  }
}

function getDateOnly(value) {
  if (!value) return "";
  return toDateInputValue(new Date(value));
}

function addMonths(value, months) {
  const date = new Date(`${value || todayPlus(0)}T00:00:00`);
  const day = date.getDate();
  date.setMonth(date.getMonth() + months);
  if (date.getDate() < day) date.setDate(0);
  return toDateInputValue(date);
}

function getWeekRange(value) {
  const date = new Date(`${value || todayPlus(0)}T00:00:00`);
  const day = date.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const start = new Date(date);
  start.setDate(date.getDate() + mondayOffset);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return { start: toDateInputValue(start), end: toDateInputValue(end) };
}

function getMonthRange(value) {
  const date = new Date(`${value || todayPlus(0)}T00:00:00`);
  const start = new Date(date.getFullYear(), date.getMonth(), 1);
  const end = new Date(date.getFullYear(), date.getMonth() + 1, 0);
  return { start: toDateInputValue(start), end: toDateInputValue(end) };
}

function getDayName(value) {
  return new Intl.DateTimeFormat("en-IN", { weekday: "long" }).format(new Date(`${value}T00:00:00`));
}

function formatSlashDate(value) {
  const [year, month, day] = String(value || "").split("-");
  if (!year || !month || !day) return value || "";
  return `${day}/${month}/${year}`;
}

function formatNoticeTime(value) {
  if (!value) return "";
  const [hoursValue, minutesValue] = value.split(":").map(Number);
  const suffix = hoursValue >= 12 ? "pm" : "am";
  const hours = hoursValue % 12 || 12;
  return `${String(hours).padStart(2, "0")}:${String(minutesValue || 0).padStart(2, "0")}${suffix}`;
}

function sortScheduleRecords(a, b) {
  return (a.classDate || "").localeCompare(b.classDate || "") || (a.classStartTime || "").localeCompare(b.classStartTime || "");
}

function csvCell(value) {
  return `"${String(value || "").replaceAll('"', '""')}"`;
}

function formatDate(value) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(new Date(`${value}T00:00:00`));
}

function formatTime(value) {
  if (!value) return "";
  const [hours, minutes] = value.split(":").map(Number);
  const date = new Date();
  date.setHours(hours, minutes || 0, 0, 0);
  return new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true
  }).format(date);
}

function todayPlus(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return toDateInputValue(date);
}

function getCurrentTimeInput() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

function toDateInputValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function createId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `lead-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
}
