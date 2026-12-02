var MAIN_HEADERS = [
  "Timestamp","Acad Year","Reg No","Student ID","Book No","Aadhar",
  "Class","Division","PEN","Roll No","Full Name",
  "Mother Name","Gender","Religion","Caste","Sub-caste","DOB","DOB Words",
  "Nationality","Mother Tongue","Birth Place",
  "Previous School","Admission Date","Admission Class",
  "Contact","Address","Photo URL","WhatsApp Mobile No","Alternate Mobile No",
  "Category","Minority"
];
var LC_HEADERS = [
  "Timestamp","Serial No","Student ID","Full Name","Gender",
  "DOB","DOB Words","Class","Religion","Caste","Nationality","Mother Tongue",
  "Admission Date","Admission Class","Leave Date","Leave Class","Class Start Date",
  "LC No","LC Date","Conduct","Progress","Stxt75","Stxt76","Remarks",
  "Medium","Next School","LC Count","Fee Status","Stxt60","Stxt61",
  "Stxt62","Stxt63","Stxt67","Stxt68","Stxt69","Stxt70","Nationality Type",
  "Approved By","Approved Role","Approved At","Issued By"
];
var LC_REQUEST_HEADERS = [
  "RequestId","Timestamp","CreatedBy","CreatedRole","RegNo","StudentId",
  "FullName","Iyatta","Tukdi","Status","ApprovedBy","ApprovedRole","ApprovedAt",
  "ApprovalRemark","IssuedSerial","IssuedAt","IssuedBy","PayloadJson"
];
function isMasterOrClerk_(r) {
  var k = normRole_(r);
  return k === "super" || k === "master" || k === "cert";
}
function canApproveLcRole_(r) {
  var k = normRole_(r);
  return k === "super" || k === "master" || k === "teacher";
}
var BF_HEADERS = [
  "Timestamp","Serial No","Student ID","Full Name",
  "DOB","DOB Words","Class","Tukdi","Religion","Caste","Nationality",
  "Acad Year","BF Date","Purpose","Admission Date","Admission Class",
  "Remarks","Address","Contact"
];
var AT_HEADERS = [
  "Timestamp","Serial No","Student ID","Full Name","Gender",
  "DOB","Class","Tukdi","Acad Year","AT Date","Purpose",
  "Total Days","Present Days","Percentage","From Date","To Date","Remarks"
];
// Bound Student_Data Spreadsheet ID (sgs.app.pachora@gmail.com): 1pHvpFt8A0CaxzHsTOM5o_0s-jlUPW-_g98GrmFeQTas
var PHOTO_FOLDER_ID = "1giJ2RmavWLVJsLHMi2Wugt5WUS2RYHNT";
var PHOTO_COL = 27;   // V19.45: Students मधील "Photo URL" स्तंभ (MAIN_HEADERS नुसार 27/AA) — लिहिणे व वाचणे दोन्ही येथेच

// ===== CLASS TEACHER MODULE (V19.32) — sheet headers =====
var DAILY_ATT_HEADERS = ["Timestamp","Date","Class","Division","RegNo","StudentId","FullName","Reason","MarkedBy"];
var NOTICE_HEADERS   = ["Timestamp","Date","Title","Message","PostedBy","TargetClass"];
var DIARY_HEADERS    = ["Timestamp","Date","RegNo","StudentId","FullName","Class","Division","Type","Remark","EnteredBy"];
var TRANSPORT_HEADERS= ["Timestamp","RegNo","StudentId","FullName","Class","Division","NativeVillage","TravelMode","TransportContact","UpdatedBy"];
// ===== FEES (V19.33) — प्रत्येक जमा installment ची स्वतंत्र row, पण त्या क्षणापर्यंतची cumulative FeePaid/PendingFee सोबत =====
var FEES_HEADERS     = ["Timestamp","RegNo","StudentId","FullName","Class","Division","AcYear","TotalFee","FeePaid","PendingFee","UpdatedBy"];
var TOTAL_FEE_PER_STUDENT_DEFAULT = 1000; // सुरुवातीचे Default — Super/Master ने Maintenance मधून बदल न केल्यास हेच वापरले जाईल
// चालू शाळेची एकूण फी — Super Master/Master ने "मेंटेनन्स → शाळेची एकूण फी ठरवा" मधून ठरवलेली, PropertiesService मध्ये जतन
function getTotalFeePerStudent() {
  try {
    var v = PropertiesService.getScriptProperties().getProperty('TOTAL_FEE_PER_STUDENT');
    var n = parseFloat(v);
    return (v !== null && !isNaN(n) && n > 0) ? n : TOTAL_FEE_PER_STUDENT_DEFAULT;
  } catch (e) {
    return TOTAL_FEE_PER_STUDENT_DEFAULT;
  }
}
var CONTACTS_HEADERS = ["Timestamp","RegNo","StudentId","FullName","Class","Division","WhatsAppMobile","OtherMobile","UpdatedBy"];
var CATEGORY_LIST_SRV = ["SC","ST","VJA","NT B","NT C","NT D","SEBC","SBC","OBC","Gen"];

function getOrCreateSheet(name, headers) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    trimNewSheet_(sh, headers.length);
    sh.appendRow(headers);
  } else if (sh.getLastRow() === 0) {
    sh.appendRow(headers);
  } else {
    var existing = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), headers.length)).getValues()[0];
    for (var i = 0; i < headers.length; i++) {
      if (!existing[i]) sh.getRange(1, i + 1).setValue(headers[i]);
    }
  }
  return sh;
}

function findRowByKey(sh, col, key) {
  key = (key || "").toString().trim().toLowerCase();
  if (!key || !sh || sh.getLastRow() < 2) return 0;
  var vals = sh.getRange(2, col, sh.getLastRow()-1, 1).getValues();
  for (var i=0; i<vals.length; i++) {
    if ((vals[i][0] || "").toString().trim().toLowerCase() === key) return i + 2;
  }
  return 0;
}

function writeRow(sh, rowNum, row) {
  if (rowNum) {
    sh.getRange(rowNum, 1, 1, row.length).setValues([row]);
    return {rowIndex: rowNum, mode: "updated"};
  }
  sh.appendRow(row);
  return {rowIndex: sh.getLastRow(), mode: "created"};
}

function doPostCore_(e) {
  var p = e.parameter || {};
  var authErrP = applyAuth_(p);
  if (authErrP) {
    return ContentService.createTextOutput(JSON.stringify(authErrP)).setMimeType(ContentService.MimeType.JSON);
  }
  if (p.action === "uploadPhoto") {
    var photoResult = handlePhotoUpload(p);
    return ContentService.createTextOutput(JSON.stringify(photoResult))
      .setMimeType(ContentService.MimeType.JSON);
  }
  return handleAction(p, ""); // "" = JSON response — serial परत frontend ला येतो
}

var SERVER_VERSION = "V19.65";   // V19.58: ॲप (script.js APP_VERSION) शी जुळते का हे क्लायंट ping वरून तपासतो
function doGetCore_(e) {
  var p = e.parameter || {};
  var cb = p.callback || "";
  if (!p.action && (p.regNo || p.studentId || p.firstName)) p.action = "upsert";
  var authErr = applyAuth_(p);
  if (authErr) return wrap(cb, authErr);
  if (p.action === "login") {
    return doLogin(p, cb);
  }
  if (p.action === "verify") {
    return doVerifyPage(p, cb);
  }
  if (p.action === "ping") {
    try {
      var ssName = SpreadsheetApp.getActiveSpreadsheet().getName();
      return wrap(cb, {status:"ok", message:"Connected! Sheet: " + ssName, version: SERVER_VERSION, acYear: currentAcYear_()});   // V19.65: डॅशबोर्ड बॅजसाठी (संवेदनशील नाही)
    } catch(ex) {
      return wrap(cb, {status:"error", message:"Script is deployed but NOT BOUND to a Sheet! Re-deploy from inside the Sheet."});
    }
  }
  if (p.action === "getAll") {
    return doGetAllAction(p, cb);
  }
  if (p.action === "getStudentsDelta") {
    return doGetStudentsDelta(p, cb);
  }
  if (p.action === "checkDuplicate") {
    return doCheckDuplicate(p, cb);
  }
  if (p.action === "testPhotoFolder") {
    return wrap(cb, testPhotoFolderAccess());
  }
  if (p.action === "photoChunkStart") {
    return wrap(cb, startPhotoChunkUpload(p));
  }
  if (p.action === "photoChunk") {
    return wrap(cb, savePhotoChunk(p));
  }
  if (p.action === "photoChunkFinish") {
    return wrap(cb, finishPhotoChunkUpload(p));
  }
  if (p.action === "getClassTeachers") {
    return doGetClassTeachers(p, cb);
  }
  if (p.action === "getPhotoData") {
    return doGetPhotoData(p, cb);
  }
  if (p.action === "getPhotoUrl" && p.regNo) {
    return wrap(cb, getPhotoUrlByRegNo(p.regNo));
  }
  if (p.action === "search" && p.q) {
    return doSearchAction(p, cb);
  }
  if (p.action === "getDashboardStats") {
    return doGetDashboardStats(p, cb);
  }
  if (p.action === "getStudentHistory") {
    return doGetStudentHistory(p, cb);
  }
  if (p.action === "getAllCertificates") {
    return doGetAllCertificates(p, cb);
  }
  if (p.action === "getUsers") {
    return doGetUsers(p, cb);
  }
  if (p.action === "saveUser") {
    return doSaveUser(p, cb);
  }
  if (p.action === "deleteUser") {
    return doDeleteUser(p, cb);
  }
  if (p.action === "changePassword") {
    return doChangePassword(p, cb);
  }
  if (p.action === "getAnalyticsData") {
    return doGetAnalyticsData(p, cb);
  }
  if (p.action === "verify") {
    return doVerifyPage(p, cb);
  }
  // ===== CLASS TEACHER MODULE (V19.32) =====
  if (p.action === "getClassStudents") {
    return doGetClassStudents(p, cb);
  }
  if (p.action === "getClassList") {
    return doGetClassList(p, cb);
  }
  if (p.action === "getTodayBirthdays") {
    return doGetTodayBirthdays(p, cb);
  }
  if (p.action === "getAttendance") {
    return doGetAttendance(p, cb);
  }
  if (p.action === "getNotices") {
    return doGetNotices(p, cb);
  }
  if (p.action === "getDiary") {
    return doGetDiary(p, cb);
  }
  if (p.action === "getDataQuality") { return doGetDataQuality(p, cb); }          // V19.60 (super)
  if (p.action === "getYearEndCheck") { return doGetYearEndCheck(p, cb); }        // V19.60 (super)
  if (p.action === "getStudentAudit") { return doGetStudentAudit(p, cb); }        // V19.60 (super/master)
  if (p.action === "getSheetCapacity") { return doGetSheetCapacity(p, cb); }      // V19.60 (super/master)
  if (p.action === "logClientErrors") { return doLogClientErrors(p, cb); }        // V19.61 (Token आवश्यक; सर्व भूमिका)
  if (p.action === "getClientErrors") { return doGetClientErrors(p, cb); }        // V19.61 (फक्त super)
  if (p.action === "getUserAudit") { return doGetUserAudit(p, cb); }              // V19.61 (फक्त super)
  if (p.action === "getUsageStats") { return doGetUsageStats(p, cb); }            // V19.62 (फक्त super)
  if (p.action === "getRestoreDrill") { return doGetRestoreDrill(p, cb); }        // V19.62 (फक्त super)
  if (p.action === "getYearEndWizard") { return doGetYearEndWizard(p, cb); }      // V19.63 (फक्त super)
  if (p.action === "setYearEndStep") { return doSetYearEndStep(p, cb); }          // V19.63 (फक्त super; फक्त स्थिती-नोंद — विध्वंसक तर्क नाही)
  if (p.action === "getDailySummary") { return doGetDailySummary(p, cb); }        // V19.63 (super / master)
  if (p.action === "getAcYearInfo") { return doGetAcYearInfo(p, cb); }            // V19.65 (super / master)
  if (p.action === "syncStudentsAcYear") { return doSyncStudentsAcYear(p, cb); }  // V19.65 (फक्त super; Backup सह)
  if (p.action === "runRestoreDrill") { return doRunRestoreDrill(p, cb); }        // V19.62 (फक्त super; फक्त वाचन)
  if (p.action === "getLCByReg") {            // V19.59 — LC Sheet मधून त्या Reg No ची शेवटची LC नोंद (फक्त वाचन)
    return doGetLCByReg(p, cb);
  }
  if (p.action === "getLcRequests") {
    return doGetLcRequests(p, cb);
  }
  if (p.action === "getArchiveHealth") {      // V19.57 — Archive आरोग्य तपासणी (super/master, फक्त वाचन)
    return doGetArchiveHealth(p, cb);
  }
  if (p.action === "getStudentYearHistory") {   // V19.56 — एका विद्यार्थ्याचा वर्षागणिक इतिहास (फक्त वाचन)
    return doGetStudentYearHistory(p, cb);
  }
  if (p.action === "getArchiveYears") {     // V19.55 — Archive स्क्रीन (फक्त super/master, Token सह)
    return doGetArchiveYears(p, cb);
  }
  if (p.action === "getArchiveReport") {    // V19.55
    return doGetArchiveReport(p, cb);
  }
  if (p.action === "getScholarship") {      // V19.47
    return doGetScholarship(p, cb);
  }
  if (p.action === "deleteScholarship") {   // V19.47 — फक्त super/master; आधी Deleted_Scholarship मध्ये Backup
    return doDeleteScholarship(p, cb);
  }
  if (p.action === "getTransport") {
    return doGetTransport(p, cb);
  }
  if (p.action === "getFees") {
    return doGetFees(p, cb);
  }
  if (p.action === "getTeacherDashboard") {
    return doGetTeacherDashboard(p, cb);
  }
  if (p.action === "getMyLog") {
    return doGetMyLog(p, cb);
  }
  if (p.action === "getStudentContacts") {
    return doGetStudentContacts(p, cb);
  }
  if (p.action === "getStatsReport") {
    return doGetStatsReport(p, cb);
  }
  if (p.action === "deleteStudent") {
    return doDeleteStudent(p, cb);
  }
  // ===== V19.35 — नवीन Admin सुविधा =====
  if (p.action === "getPendingFeesAll") {
    return doGetPendingFeesAll(p, cb);
  }
  if (p.action === "previewPromotion") {
    return doPreviewPromotion(p, cb);
  }
  if (p.action === "getAttendancePending") {
    return doGetAttendancePending(p, cb);
  }
  if (p.action === "getBackupStatus") {
    return doGetBackupStatus(p, cb);
  }
  if (p.action === "getAttendanceAnalytics") {
    return doGetAttendanceAnalytics(p, cb);
  }
  if (p.action === "getYearStatus") {
    return doGetYearStatus(p, cb);
  }
  if (p.action === "getAttendanceOverview") {
    return doGetAttendanceOverview(p, cb);
  }
  if (p.action === "getSheetSizes") {
    return doGetSheetSizes(p, cb);
  }
  if (p.action === "getEarlyLeave") {
    return doGetEarlyLeave(p, cb);
  }
  if (p.action === "getEarlyLeavePeon") {
    return doGetEarlyLeavePeon(p, cb);
  }
  if (p.action === "getSecurityStatus") {
    return doGetSecurityStatus(p, cb);
  }
  if (p.action === "auditStaffUsers") {
    return doAuditStaffUsers(p, cb);
  }
  if (p.action === "getStaffLeaves") {
    return doGetStaffLeaves(p, cb);
  }
  if (p.action === "getSalaryMeta") {
    return doGetSalaryMeta(p, cb);
  }
  if (p.action === "getSalaryRecord") {
    return doGetSalaryRecord(p, cb);
  }
  if (p.action === "getAnnualSalary") {
    return doGetAnnualSalary(p, cb);
  }
  if (p.action === "getForm16ArchiveList") {
    return doGetForm16ArchiveList(p, cb);
  }
  if (p.action === "getForm16ArchivePdf") {
    return doGetForm16ArchivePdf(p, cb);
  }
  if (p.action === "migrateLogs") {   // V19.48 — जुनी Log/Log_Archive → Log_YYYY_MM (फक्त Super, एकदाच)
    return doMigrateLogs(p, cb);
  }
  if (p.action === "photoRecall") {   // V19.46 — Photo link recall (फक्त Super)
    return doPhotoRecall(p, cb);
  }
  if (p.action === "promoteStudents" || p.action === "undoPromotion" ||
      p.action === "runBackup" || p.action === "setBackupSchedule" ||
      p.action === "archivePassedOut" || p.action === "restorePassedOut" ||
      p.action === "renumberRolls" || p.action === "archiveLogNow" ||
      p.action === "saveEarlyLeave" || p.action === "markEarlyLeaveOut" || p.action === "shrinkSheets" || p.action === "rebuildFeesSummary" ||
      p.action === "startNewYear" || p.action === "archiveYear" || p.action === "backupArchiveFile" ||
      p.action === "applyStaffLeave" || p.action === "reviewStaffLeave" || p.action === "deleteStaffLeave" ||
      p.action === "saveLcRequest" || p.action === "reviewLcRequest" || p.action === "issueLcFromRequest" ||
      p.action === "provisionStaffUsers" || p.action === "enableAuthEnforcement" || p.action === "disableAuthEnforcement" ||
      p.action === "hashAllPasswords" || p.action === "revokeAllSessions") {
    return handleAction(p, cb);
  }
  var a = p.action || "";
  if (a.indexOf("save") === 0 || a.indexOf("upsert") === 0 ||
      a.indexOf("update") === 0) {
    return handleAction(p, cb);
  }
  return wrap(cb, {status:"ok", message:"Running!"});
}

function getNextSerial(sh) {
  var lastRow = sh.getLastRow();
  if (lastRow < 2) return 1;
  var vals = sh.getRange(2, 2, lastRow - 1, 1).getValues();
  var max = 0;
  for (var i = 0; i < vals.length; i++) {
    var n = parseInt(vals[i][0], 10);
    if (!isNaN(n) && n > max) max = n;
  }
  return max + 1;
}

function handleAction(d, cb) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) return wrap(cb, {status:"error", message:"Script NOT bound to a Sheet. Open Sheet → Extensions → Apps Script."});
    var action = d.action || "upsert";
    var result = {rowIndex:0, mode:"created"};

    // ===== Offline "Pending Saves" queue साठी — तोच reqId पुन्हा आल्यास (retry) दुबार नोंद होऊ नये (V19.35) =====
    var reqKey = d.reqId ? ("req_" + d.reqId) : "";
    if (reqKey) {
      try {
        var prevResp = CacheService.getScriptCache().get(reqKey);
        if (prevResp) { var pr = JSON.parse(prevResp); pr.duplicate = true; return wrap(cb, pr); }
      } catch (eReq) {}
    }

    if (action === "save" || action === "update" || action === "upsert") {
      d.acYear = currentAcYear_();   // V19.65: Students चा column B (शैक्षणिक वर्ष) नेहमी चालू शैक्षणिक वर्ष — बदल असल्यास बदलांच्या इतिहासात (AcYear) नोंदतो
      var sh = getOrCreateSheet("Students", MAIN_HEADERS);
      var rowToWrite = 0;
      if (action === "update" && d.rowIndex) rowToWrite = parseInt(d.rowIndex,10);
      if (action === "upsert") rowToWrite = findRowByKey(sh, 3, d.regNo) || findRowByKey(sh, 4, d.studentId);
      var dupErr = findDuplicateStudent_(sh, d.aadhar, d.studentId, d.regNo, rowToWrite, action === "save");
      if (dupErr) return wrap(cb, {status:"error", code:"duplicate", message: dupErr.message, duplicate: dupErr});
      // "संपर्क / Mobile" फील्ड फॉर्म मधून काढले आहे — जुनी नोंद असल्यास ती जागच्या जागी सुरक्षित ठेवा
      var contactVal = d.contact;
      if (!contactVal && rowToWrite) {
        contactVal = sh.getRange(rowToWrite, 25).getValue() || "";
      }
      // Category/Minority फॉर्म मधून रिकामे आल्यास (जुनी नोंद edit करताना चुकून रिकामे राहिल्यास) आधीचीच माहिती सुरक्षित ठेवा
      var categoryVal = d.category;
      var minorityVal = d.minority;
      if (!categoryVal && rowToWrite) categoryVal = sh.getRange(rowToWrite, 30).getValue() || "";
      if (!minorityVal && rowToWrite) minorityVal = sh.getRange(rowToWrite, 31).getValue() || "";
      var row = [istTimestamp_(),
        d.acYear,d.regNo,d.studentId,d.bookNo,d.aadhar,d.iyatta,d.tukdi,
        d.pen,d.rollNo,d.firstName,d.motherName,d.gender,
        d.religion,d.caste,d.subcaste,d.dob,d.dobWords,d.nationality,d.motherTongue,
        d.birthVillage,d.prevSchool,
        d.admissionDate,d.admissionClass,contactVal,d.address,d.photoUrl,
        d.whatsappMobile||"", d.alternateMobile||"",
        categoryVal||"", minorityVal||""];
      var auditOld = null;                                                          // V19.60: बदलापूर्वीची ओळ (Audit साठी)
      if (rowToWrite) { try { auditOld = sh.getRange(rowToWrite, 1, 1, MAIN_HEADERS.length).getValues()[0]; } catch (eAo) {} }
      result = writeRow(sh, rowToWrite, row);
      var deltaRegs = [d.regNo];
      if (auditOld && auditOld[2]) deltaRegs.push(auditOld[2]);
      recordStudentDelta_(deltaRegs);
      try { auditStudentChange_(auditOld, row, d, action); } catch (eAu) {}         // Audit अपयशाने मूळ Save कधीही अडत नाही
    } else if (action === "save_lc" || action === "update_lc" || action === "upsert_lc") {
      var lcRole = normRole_(d.requesterRole);
      if (lcRole === "cert") {
        return wrap(cb, {
          status: "error",
          code: "approval_required",
          message: "लिपिक (Certificate User) यांना थेट LC क्रमांक काढता येत नाही. कृपया प्रथम माहिती Save करून Super Master / Master / वर्गशिक्षकांची परवानगी घ्या आणि त्यानंतर 'Issue LC' दाबा."
        });
      }
      if (d._authed && lcRole !== "super" && lcRole !== "master") {
        return wrap(cb, {status:"error", code:"forbidden", message:"थेट LC काढण्याचा अधिकार फक्त Super / Master ला आहे."});
      }
      var sh = getOrCreateSheet("LC", LC_HEADERS);
      // ✅ सदैव नवीन row — प्रत्येक LC ला स्वतंत्र serial नंबर
      var rowToWrite = 0;
      var lcSerial = getNextSerial(sh);
      var appBy = d.approvedBy || d.requesterUser || lcRole || "";
      var appRole = d.approvedRole || lcRole || "";
      var appAt = d.approvedAt || istTimestamp_();
      var issBy = d.requesterUser || lcRole || "";
      var row = [istTimestamp_(),
        lcSerial,d.stxt1,d.firstName,d.gender,d.dob,d.dobWords,
        d.iyatta,d.religion,d.caste,d.nationality,d.motherTongue,
        d.admissionDate,d.admissionClass,d.lcLeaveDate,d.lcLeaveClass,d.classStartDate,
        d.lcNo,d.lcDate,d.conduct,d.progress,d.stxt75,d.stxt76,d.remarks,
        d.medium,d.nextSchool,d.lcCount,d.feeStatus,
        d.stxt60,d.stxt61,d.stxt62,d.stxt63,d.stxt67,d.stxt68,d.stxt69,d.stxt70,d.nationalityType,
        appBy,appRole,appAt,issBy];
      result = writeRow(sh, rowToWrite, row);
      result.serial = lcSerial;
    } else if (action === "saveLcRequest") {
      result = doSaveLcRequest(d);
    } else if (action === "reviewLcRequest") {
      result = doReviewLcRequest(d);
    } else if (action === "issueLcFromRequest") {
      result = doIssueLcFromRequest(d);
    } else if (action === "save_bf" || action === "upsert_bf") {
      var sh = getOrCreateSheet("Bonafide", BF_HEADERS);
      // ✅ सदैव नवीन row — प्रत्येक Bonafide ला स्वतंत्र serial नंबर
      var rowToWrite = 0;
      var bfSerial = getNextSerial(sh);
      var row = [istTimestamp_(),
        bfSerial,d.stxt1,d.firstName,d.dob,d.dobWords,
        d.iyatta,d.tukdi,d.religion,d.caste,d.nationality,
        d.acYear,d.bfDate,d.purpose,d.admissionDate,d.admissionClass,
        d.remarks,d.address,d.contact];
      result = writeRow(sh, rowToWrite, row);
      result.serial = bfSerial;
    } else if (action === "save_at" || action === "upsert_at") {
      var sh = getOrCreateSheet("Attendance", AT_HEADERS);
      // ✅ सदैव नवीन row — प्रत्येक Attendance certificate ला स्वतंत्र serial नंबर
      var rowToWrite = 0;
      var atSerial = getNextSerial(sh);
      var row = [istTimestamp_(),
        atSerial,d.stxt1,d.firstName,d.gender,d.dob,
        d.iyatta,d.tukdi,d.acYear,d.atDate,d.purpose,
        d.totalDays,d.presentDays,d.pct,d.fromDate,d.toDate,d.remarks];
      result = writeRow(sh, rowToWrite, row);
      result.serial = atSerial;
    } else if (action === "saveAttendance") {
      result = doSaveAttendance(d);
    } else if (action === "saveNotice") {
      result = doSaveNotice(d);
    } else if (action === "saveDiary") {
      result = doSaveDiary(d);
    } else if (action === "saveScholarship") {
      result = doSaveScholarship(d);
    } else if (action === "saveTransport") {
      result = doSaveTransport(d);
    } else if (action === "saveFees") {
      result = doSaveFees(d);
    } else if (action === "saveStudentContact") {
      result = doSaveStudentContact(d);
    } else if (action === "updateClassDivision") {
      result = doUpdateClassDivision(d);
    } else if (action === "saveTotalFee") {
      result = doSaveTotalFee(d);
    } else if (action === "startNewYear") {
      result = doStartNewYear(d);
    } else if (action === "archiveYear") {
      result = doArchiveYear(d);
    } else if (action === "backupArchiveFile") {
      result = doBackupArchiveFile(d);
    } else if (action === "rebuildFeesSummary") {
      result = doRebuildFeesSummary(d);
    } else if (action === "shrinkSheets") {
      result = doShrinkSheets(d);
    } else if (action === "saveEarlyLeave") {
      result = doSaveEarlyLeave(d);
    } else if (action === "markEarlyLeaveOut") {
      result = doMarkEarlyLeaveOut(d);
    } else if (action === "archivePassedOut") {
      result = doArchivePassedOut(d);
    } else if (action === "restorePassedOut") {
      result = doRestorePassedOut(d);
    } else if (action === "renumberRolls") {
      result = doRenumberRolls(d);
    } else if (action === "archiveLogNow") {
      result = doArchiveLogNow(d);
    } else if (action === "promoteStudents") {
      result = doPromoteStudents(d);
    } else if (action === "undoPromotion") {
      result = doUndoPromotion(d);
    } else if (action === "runBackup") {
      result = doRunBackup(d);
    } else if (action === "setBackupSchedule") {
      result = doSetBackupSchedule(d);
    } else if (action === "applyStaffLeave") {
      result = doApplyStaffLeave(d);
    } else if (action === "reviewStaffLeave") {
      result = doReviewStaffLeave(d);
    } else if (action === "deleteStaffLeave") {
      result = doDeleteStaffLeave(d);
    } else if (action === "provisionStaffUsers") {
      result = doProvisionStaffUsersApi(d);
    } else if (action === "enableAuthEnforcement") {
      result = doEnableAuthEnforcementApi(d);
    } else if (action === "disableAuthEnforcement") {
      result = doDisableAuthEnforcementApi(d);
    } else if (action === "hashAllPasswords") {
      result = doHashAllPasswordsApi(d);
    } else if (action === "revokeAllSessions") {
      result = doRevokeAllSessionsApi(d);
    } else {
      return wrap(cb, {status:"error", message:"Unknown action: "+action});
    }
    if (result && result.status === "error") return wrap(cb, result);
    if (result && result.auditChanges) { auditApply_(d, action, result.auditChanges); }   // V19.61: Audit अपयशाने Save अडत नाही (auditApply_ अपवाद फेकत नाही)
    // Students sheet बदलणाऱ्या कृतींनंतर Roster Cache रद्द करा
    if (action === "save" || action === "update" || action === "upsert" || action === "updateClassDivision" ||
        action === "saveStudentContact" || action === "promoteStudents" || action === "undoPromotion" ||
        action === "archivePassedOut" || action === "restorePassedOut" || action === "renumberRolls") {
      invalidateRosterCache_();
    }
    if (action === "save_lc" || action === "update_lc" || action === "upsert_lc" ||
        action === "saveLcRequest" || action === "reviewLcRequest" || action === "issueLcFromRequest" ||
        action === "save_bf" || action === "upsert_bf" ||
        action === "save_at" || action === "upsert_at") {
      invalidateDashCache_();
    }
    logAudit(d.auditUser || d.requesterUser, d.auditRole || d.requesterRole, action, result.serial || d.regNo || d.stxt1 || result.ref || "");
    var okResp = {status:"ok", rowIndex:result.rowIndex||0, action:action, mode:result.mode||"ok", serial:result.serial||"", count:result.count||0,
      message: (result && result.message) ? result.message : "",
      oldIyatta:result.oldIyatta||"", oldTukdi:result.oldTukdi||"",
      oldTotalFee:result.oldTotalFee||0, newTotalFee:result.newTotalFee||0,
      request: (result && result.extra && result.extra.request) ? result.extra.request : (result && result.request ? result.request : null),
      extra: result.extra || null};
    if (reqKey) { try { CacheService.getScriptCache().put(reqKey, JSON.stringify(okResp), 21600); } catch (eRq2) {} }
    return wrap(cb, okResp);
  } catch(err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

// ===== AUDIT LOG (V19.8) — कोणत्या User ने कधी काय Save केले =====
// =====================================================================
// ===== V19.48 (टप्पा 6) — मासिक Log: Log_YYYY_MM (भारतीय वेळेनुसार महिना; लहान Sheet) =====
// जुनी एकच "Log" व "Log_Archive" एकदाच Log_YYYY_MM मध्ये स्थलांतरित (doMigrateLogs, फक्त Super). स्थलांतरापूर्वी वाचणारे भाग जुनी "Log" सुद्धा पाहतात.
// =====================================================================
var LOG_HEADERS = ["Timestamp","User","Role","Action","Reference"];
function logMonthKey_(d) { return Utilities.formatDate(d || new Date(), "Asia/Kolkata", "yyyy_MM"); }
function logPrevKey_(key) {
  var m = /^(\d{4})_(\d{2})$/.exec(key), y = parseInt(m[1], 10), mo = parseInt(m[2], 10) - 1;
  if (mo < 1) { y--; mo = 12; }
  return y + "_" + ("0" + mo).slice(-2);
}
function logMigrated_() { return PropertiesService.getScriptProperties().getProperty("LOG_MIGRATED") === "1"; }
function logSheet_(key, create) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), name = "Log_" + key, sh = ss.getSheetByName(name);
  if (sh || !create) return sh;
  try {
    sh = ss.insertSheet(name);
    trimNewSheet_(sh, LOG_HEADERS.length);
    sh.appendRow(LOG_HEADERS);
    try { sh.setFrozenRows(1); } catch (eF) {}
  } catch (eIns) {
    sh = ss.getSheetByName(name);   // एकाच वेळी दुसऱ्या विनंतीने बनवली असू शकते
    if (!sh) throw eIns;
  }
  return sh;
}
function logAudit(user, role, action, refInfo) {
  try {
    var sh = logSheet_(logMonthKey_(new Date()), true);
    sh.appendRow([new Date().toLocaleString("en-IN"), user || "unknown", role || "", action || "", refInfo || ""]);
  } catch(e) {
    // Logging failure should never block the main save operation
  }
}
// त्या महिन्याच्या Sheet ची शेवटची maxRows ओळी (५ स्तंभ)
function logTailRows_(key, maxRows) {
  var sh = logSheet_(key, false);
  if (!sh || sh.getLastRow() < 2) return [];
  var last = sh.getLastRow(), n = Math.min(last - 1, maxRows || 50000);
  return sh.getRange(last - n + 1, 1, n, 5).getValues();
}
// स्थलांतरापूर्वी जुनी एकच "Log" (फक्त शेवटच्या maxRows ओळी); स्थलांतरानंतर रिकामी
function logLegacyTail_(maxRows) {
  if (logMigrated_()) return [];
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Log");
  if (!sh || sh.getLastRow() < 2) return [];
  var last = sh.getLastRow(), n = Math.min(last - 1, maxRows || 5000);
  return sh.getRange(last - n + 1, 1, n, 5).getValues();
}
// एका महिन्यासाठी: (स्थलांतरापूर्वी जुनी Log) + त्या महिन्याची Sheet — जुने आधी, नवे मागून
function logRowsForMonth_(key, maxRows) { return logLegacyTail_(maxRows).concat(logTailRows_(key, maxRows)); }

// ===== DASHBOARD LIVE STATS (V19.8 + CacheService) =====
var _sheetTzCache = null;
function sheetTz_() {
  if (_sheetTzCache) return _sheetTzCache;
  try { _sheetTzCache = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone() || "Asia/Kolkata"; }
  catch (e) { _sheetTzCache = "Asia/Kolkata"; }
  return _sheetTzCache;
}
function istTodayIso_() { return Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyy-MM-dd"); }
function istTimestamp_() { return Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyy-MM-dd HH:mm:ss"); }

function parseSheetIso_(v) {
  if (!v) return "";
  if (v instanceof Date) {
    return isNaN(v.getTime()) ? "" : Utilities.formatDate(v, sheetTz_(), "yyyy-MM-dd");
  }
  var s = v.toString().trim();
  if (!s) return "";
  var isoM = /^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/.exec(s);
  if (isoM) {
    var iy = parseInt(isoM[1], 10), im = parseInt(isoM[2], 10), id = parseInt(isoM[3], 10);
    if (im >= 1 && im <= 12 && id >= 1 && id <= 31) {
      return iy + "-" + ("0" + im).slice(-2) + "-" + ("0" + id).slice(-2);
    }
  }
  var dmyM = /^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/.exec(s);
  if (dmyM) {
    var p1 = parseInt(dmyM[1], 10), p2 = parseInt(dmyM[2], 10), yr = parseInt(dmyM[3], 10);
    var day = p1, mon = p2;
    if (p2 > 12 && p1 <= 12) { day = p2; mon = p1; }
    if (mon >= 1 && mon <= 12 && day >= 1 && day <= 31) {
      return yr + "-" + ("0" + mon).slice(-2) + "-" + ("0" + day).slice(-2);
    }
  }
  var fallback = new Date(s);
  return isNaN(fallback.getTime()) ? "" : Utilities.formatDate(fallback, sheetTz_(), "yyyy-MM-dd");
}

function resolveCertDateIso_(tsVal, issueVal) {
  return parseSheetIso_(issueVal) || parseSheetIso_(tsVal);
}

function parseSheetDate_(v) {
  var iso = parseSheetIso_(v);
  if (!iso) return null;
  var p = iso.split("-");
  return new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
}

function classifyGender_(g) {
  var s = (g || "").toString().trim().toLowerCase();
  if (!s) return "";
  if (s === "female" || s === "f" || s === "girl" || s === "girls" ||
      s.indexOf("मुलगी") !== -1 || s.indexOf("मुली") !== -1 ||
      s.indexOf("स्त्री") !== -1 || s.indexOf("कुमारी") !== -1 || s.indexOf("महिला") !== -1) {
    return "Female";
  }
  if (s === "male" || s === "m" || s === "boy" || s === "boys" ||
      s.indexOf("मुलगा") !== -1 || s.indexOf("मुले") !== -1 ||
      s.indexOf("पुरुष") !== -1 || s.indexOf("कुमार") !== -1) {
    return "Male";
  }
  return "";
}

function doGetDashboardStats(p, cb) {
  try {
    var todayStr = istTodayIso_();
    var monthKey = todayStr.slice(0, 7);
    var statsKey = "dashstats_v4_" + rosterVer_() + "_" + dashVer_() + "_" + todayStr;
    if (p.nocache !== "1") {
      var hit = cacheGetBig_(statsKey);
      if (hit) return wrap(cb, hit);
    }
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    var stSh = ss.getSheetByName("Students");
    var totalStudents = 0;
    var totalBoys = 0;
    var totalGirls = 0;
    var classCounts = {};
    if (stSh && stSh.getLastRow() > 1) {
      var stRows = stSh.getRange(2, 1, stSh.getLastRow()-1, 13).getValues();
      for (var i=0;i<stRows.length;i++) {
        if (!stRows[i][2] && !stRows[i][10]) continue;
        totalStudents++;
        var gKind = classifyGender_(stRows[i][12]);
        if (gKind === "Male") totalBoys++;
        else if (gKind === "Female") totalGirls++;
        var cls = (stRows[i][6]||"").toString().trim();
        if (cls) classCounts[cls] = (classCounts[cls]||0) + 1;
      }
    }

    function countTodayAndMonth(sheetName, issueDateCol1Based) {
      var sh = ss.getSheetByName(sheetName);
      var today = 0, month = 0;
      if (sh && sh.getLastRow() > 1) {
        var colsToRead = Math.min(sh.getLastColumn() || 1, issueDateCol1Based || 1);
        var rows = sh.getRange(2, 1, sh.getLastRow()-1, colsToRead).getValues();
        for (var i=0;i<rows.length;i++) {
          var r = rows[i];
          if (!r[0] && !r[1] && !r[2]) continue;
          var issueVal = (issueDateCol1Based && colsToRead >= issueDateCol1Based) ? r[issueDateCol1Based - 1] : null;
          var dKey = resolveCertDateIso_(r[0], issueVal);
          if (!dKey) continue;
          if (dKey === todayStr) today++;
          if (dKey.slice(0, 7) === monthKey) month++;
        }
      }
      return {today:today, month:month};
    }

    var lcCounts = countTodayAndMonth("LC", 19);
    var bfCounts = countTodayAndMonth("Bonafide", 13);
    var atCounts = countTodayAndMonth("Attendance", 10);
    var monthCerts = lcCounts.month + bfCounts.month + atCounts.month;
    var lcReqSummary = countLcRequestStats_("", "");

    var out = {
      status:"ok",
      totalStudents: totalStudents,
      totalBoys: totalBoys,
      totalGirls: totalGirls,
      todayLC: lcCounts.today,
      todayBF: bfCounts.today,
      monthLC: lcCounts.month,
      monthBF: bfCounts.month,
      monthAT: atCounts.month,
      monthCerts: monthCerts,
      pendingLcRequestsCount: lcReqSummary.pending,
      approvedLcRequestsCount: lcReqSummary.approved,
      classCounts: classCounts
    };
    cachePutBig_(statsKey, out, 300);
    return wrap(cb, out);
  } catch(err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

// ===== LC/BF/AT HISTORY FOR ONE STUDENT (V19.8) =====
function doGetStudentHistory(p, cb) {
  try {
    var regNo = (p.regNo || "").toString().trim().toLowerCase();
    if (!regNo) return wrap(cb, {status:"error", message:"regNo required"});
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var out = [];

    function scan(sheetName, type, issueDateIdx, detailFn) {
      var sh = ss.getSheetByName(sheetName);
      if (!sh || sh.getLastRow() < 2) return;
      var rows = sh.getRange(2, 1, sh.getLastRow()-1, sh.getLastColumn()).getValues();
      for (var i=0;i<rows.length;i++) {
        var r = rows[i];
        if ((r[2]||"").toString().trim().toLowerCase() !== regNo) continue;
        var issueVal = (issueDateIdx >= 0 && r.length > issueDateIdx) ? r[issueDateIdx] : null;
        out.push({
          type: type,
          serial: r[1],
          date: resolveCertDateIso_(r[0], issueVal) || fmt(r[0]),
          detail: detailFn(r)
        });
      }
    }
    scan("LC", "LC", 18, function(r){ return "LC No: " + (r[17]||"—") + (r[37] ? " • मंजुरी: " + r[37] : ""); });
    scan("Bonafide", "BF", 12, function(r){ return "Purpose: " + (r[13]||"—"); });
    scan("Attendance", "AT", 9, function(r){ return "Purpose: " + (r[10]||"—"); });

    out.sort(function(a,b){ return (a.date < b.date) ? 1 : -1; });
    return wrap(cb, {status:"ok", data: out});
  } catch(err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

// ===== BULK EXPORT — ALL LC/BF/AT (V19.8) =====
function doGetAllCertificates(p, cb) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var out = [];

    function scan(sheetName, type, issueDateIdx, iyattaIdx, tukdiIdx, detailFn) {
      var sh = ss.getSheetByName(sheetName);
      if (!sh || sh.getLastRow() < 2) return;
      var rows = sh.getRange(2, 1, sh.getLastRow()-1, sh.getLastColumn()).getValues();
      for (var i=0;i<rows.length;i++) {
        var r = rows[i];
        if (!r[2] && !r[3]) continue;
        var issueVal = (issueDateIdx >= 0 && r.length > issueDateIdx) ? r[issueDateIdx] : null;
        out.push({
          type: type,
          serial: r[1],
          date: resolveCertDateIso_(r[0], issueVal) || fmt(r[0]),
          regNo: r[2],
          firstName: r[3],
          iyatta: (iyattaIdx >= 0 && r[iyattaIdx]) ? r[iyattaIdx].toString().trim() : "",
          tukdi: (tukdiIdx >= 0 && r[tukdiIdx]) ? r[tukdiIdx].toString().trim() : "",
          detail: detailFn(r)
        });
      }
    }
    scan("LC", "LC", 18, 7, -1, function(r){ return "LC No: " + (r[17]||"—") + (r[37] ? " • मंजुरी: " + r[37] : ""); });
    scan("Bonafide", "BF", 12, 6, 7, function(r){ return "Purpose: " + (r[13]||"—"); });
    scan("Attendance", "AT", 9, 6, 7, function(r){ return "Purpose: " + (r[10]||"—"); });

    return wrap(cb, {status:"ok", data: out});
  } catch(err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

// =====================================================
// 👥 USER MANAGEMENT PRO (V19.9)
// =====================================================
var USER_HEADERS = ["Username","Password","Role","Label","AssignedClass","Mobile No."];
var DEFAULT_USERS_SEED = [
  ["user_1","Pass@1234","master","Master User",""],
  ["user_2","Pass@1234","deo","DEO User",""],
  ["user_3","Pass@1234","cert","Certificate User",""]
];

function getUsersSheet() {
  var sh = getOrCreateSheet("Users", USER_HEADERS);
  if (sh.getLastRow() < 2) {
    for (var i=0;i<DEFAULT_USERS_SEED.length;i++) sh.appendRow(DEFAULT_USERS_SEED[i]);
  }
  return sh;
}

// =====================================================================
// ===== V19.52 — Password सुरक्षा: hash (HMAC-SHA256 + salt + गुप्त की), Users मधून Password बाहेर न पडणे =====
// डीफॉल्ट (PW_HASHED ≠ 1 व Token सक्ती बंद) असताना वर्तन पूर्वीसारखेच. hashAllPasswords() (Editor मधून) नंतर फक्त hash साठवला जातो;
// जुने साधे Password hash होईपर्यंत चालतात (passwordMatches_ दोन्ही ओळखतो).
// =====================================================================
function pwHashed_() { return PropertiesService.getScriptProperties().getProperty("PW_HASHED") === "1"; }
function isHashedPw_(v) { return /^h1\$[A-Za-z0-9_-]+\$[A-Za-z0-9_=-]+$/.test((v || "").toString()); }
function hashPassword_(plain) {
  var salt = Utilities.getUuid().replace(/[^A-Za-z0-9]/g, "").substring(0, 16);
  return "h1$" + salt + "$" + hmacB64_(salt + "|" + String(plain)).replace(/\./g, "_");
}
function passwordMatches_(stored, given) {
  stored = (stored === null || stored === undefined ? "" : stored).toString();
  given = (given === null || given === undefined ? "" : given).toString();
  if (!stored || !given) return false;
  if (isHashedPw_(stored)) {
    var m = /^h1\$([^$]+)\$(.+)$/.exec(stored);
    return safeEq_(hmacB64_(m[1] + "|" + given).replace(/\./g, "_"), m[2]);
  }
  return safeEq_(stored, given);   // जुना साधा Password (hash होईपर्यंत)
}
// Users मधून Password कधीही बाहेर पाठवायचे नसतील तेव्हा true (hash झाले असेल किंवा Token सक्ती चालू असेल)
function hidePasswordsInApi_() { return pwHashed_() || authEnforced_(); }
function pwPolicyError_(pw) {
  pw = String(pw || "");
  if (!(pwHashed_() || authEnforced_())) return "";   // पूर्वीसारखे — कोणतीही अट नाही
  if (pw.length < 8) return "नवा Password किमान ८ अक्षरी असावा.";
  if (pw === "Pass@1234" || pw === "Super@1234") return "हा डिफॉल्ट Password वापरता येत नाही — वेगळा निवडा.";
  return "";
}

function doGetUsers(p, cb) {
  try {
    if (p._authed && p.requesterRole !== "super") {
      return wrap(cb, {status:"error", message:"User यादी पाहण्याचा अधिकार फक्त Super Master ला आहे."});
    }
    var hide = hidePasswordsInApi_();
    var sh = getUsersSheet();
    ensureCols_(sh, 6);
    var rows = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow()-1, 6).getValues() : [];
    var out = [];
    for (var i=0;i<rows.length;i++) {
      if (!rows[i][0]) continue;
      out.push({ rowIndex:i+2, username:rows[i][0], password: hide ? "" : rows[i][1], hasPassword: !!rows[i][1], role:normRole_(rows[i][2]), label:rows[i][3], assignedClass:rows[i][4]||"", mobile:phoneDigits_(rows[i][5]) })
    }
    return wrap(cb, {status:"ok", data: out, passwordsHidden: hide});
  } catch(err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

function doSaveUser(p, cb) {
  try {
    // फक्त Super Master role असलेल्या logged-in user कडूनच call यायला हवा — frontend कडून व्हॅलिडेशन,
    // तसेच backend मध्येही requesterRole तपासतो
    if (p.requesterRole !== "super") {
      return wrap(cb, {status:"error", message:"User Management अधिकार फक्त Super Master User ला आहे."});
    }
    var sh = getUsersSheet();
    var username = (p.username||"").toString().trim();
    if (!username) return wrap(cb, {status:"error", message:"Username आवश्यक आहे."});
    var roleIn = normRole_(p.role || "cert");
    if (VALID_ROLES.indexOf(roleIn) === -1) {
      return wrap(cb, {status:"error", message:"Role चुकीचा आहे."});
    }
    ensureCols_(sh, 6);
    var rowToWrite = findRowByKey(sh, 1, username);
    // मोबाईल: पाठवला नसेल तर जुना तसाच राहतो; रिकामा पाठवला तर काढला जातो
    var mobile = rowToWrite ? sh.getRange(rowToWrite, 6).getValue() : "";
    if (p.mobile !== undefined) {
      mobile = phoneDigits_(p.mobile);
      if (mobile && (mobile.length < 10 || mobile.length > 12)) return wrap(cb, {status:"error", message:"मोबाईल क्रमांक १० अंकी असावा."});
    }
    var pwIn = (p.password === undefined || p.password === null) ? "" : String(p.password);
    var oldPw = rowToWrite ? sh.getRange(rowToWrite, 2).getValue() : "";
    var pwOut;
    if (hidePasswordsInApi_()) {
      // V19.52: Password रिकामा = जुना कायम (Edit मध्ये बदलायचा नसेल तर). नवा User साठी Password आवश्यक. hash आधीच असेल तर पुन्हा hash नाही.
      if (!pwIn) {
        if (!rowToWrite || !oldPw) return wrap(cb, {status:"error", message:"नवीन User साठी Password आवश्यक आहे."});
        pwOut = oldPw;
      } else if (isHashedPw_(pwIn)) {
        return wrap(cb, {status:"error", message:"Password चुकीच्या स्वरूपात आहे."});
      } else {
        var perr = pwPolicyError_(pwIn);
        if (perr) return wrap(cb, {status:"error", message:perr});
        pwOut = pwHashed_() ? hashPassword_(pwIn) : pwIn;
      }
    } else {
      pwOut = pwIn;   // पूर्वीसारखे (साधे)
    }
    var row = [username, pwOut, roleIn, p.label||username, p.assignedClass||"", mobile];
    var uOld = null;
    if (rowToWrite) { try { uOld = sh.getRange(rowToWrite, 1, 1, 6).getValues()[0]; } catch (eUo) {} }   // V19.61
    if (rowToWrite) {
      sh.getRange(rowToWrite, 1, 1, 6).setValues([row]);
    } else {
      sh.appendRow(row);
    }
    // V19.61: User_Audit — Password/hash कधीही नाही; फक्त "Password बदलला" ही घटना
    var uCh = userChangeList_(uOld, row);
    if (!uOld) uCh.unshift({field: "—", old: "", nw: "नवीन User (Role: " + roleIn + ")"});
    if ((hidePasswordsInApi_() ? !!pwIn : (uOld && String(pwOut) !== String(uOld[1])))) uCh.push({field: "Password", old: "", nw: "बदलला"});
    userAuditApply_(p, uOld ? "saveUser" : "addUser", username, uCh);
    logAudit(p.requesterUser, p.requesterRole, "saveUser", username);
    return wrap(cb, {status:"ok"});
  } catch(err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

function doDeleteUser(p, cb) {
  try {
    if (p.requesterRole !== "super") {
      return wrap(cb, {status:"error", message:"User Management अधिकार फक्त Super Master User ला आहे."});
    }
    var sh = getUsersSheet();
    var username = (p.username||"").toString().trim();
    var rowToWrite = findRowByKey(sh, 1, username);
    if (!rowToWrite) return wrap(cb, {status:"error", message:"User सापडला नाही."});
    var dRow = null; try { dRow = sh.getRange(rowToWrite, 1, 1, 6).getValues()[0]; } catch (eDr) {}   // V19.61
    sh.deleteRow(rowToWrite);
    userAuditApply_(p, "deleteUser", username, [{field: "—", old: dRow ? ("Role: " + auditNorm_(dRow[2]) + ", वर्ग: " + auditNorm_(dRow[4])) : "", nw: "User हटवला"}]);
    logAudit(p.requesterUser, p.requesterRole, "deleteUser", username);
    return wrap(cb, {status:"ok"});
  } catch(err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

function doChangePassword(p, cb) {
  try {
    var sh = getUsersSheet();
    var username = (p.username||"").toString().trim();
    if (p._authed && p.requesterRole !== "super") username = (p.requesterUser || "").toString().trim(); // स्वतःचाच Password बदलता येतो
    var rowToWrite = findRowByKey(sh, 1, username);
    if (!rowToWrite) return wrap(cb, {status:"error", message:"User सापडला नाही."});
    var current = sh.getRange(rowToWrite, 2).getValue();
    if (!passwordMatches_(current, p.oldPassword)) {   // V19.52: साधा किंवा hash — दोन्ही
      return wrap(cb, {status:"error", message:"जुना Password चुकीचा आहे."});
    }
    var perr = pwPolicyError_(p.newPassword);
    if (perr) return wrap(cb, {status:"error", message:perr});
    sh.getRange(rowToWrite, 2).setValue(pwHashed_() ? hashPassword_(p.newPassword || "") : (p.newPassword || ""));
    userAuditApply_(p, "changePassword", username, [{field: "Password", old: "", nw: "बदलला"}]);   // V19.61: फक्त घटना
    logAudit(username, p.requesterRole, "changePassword", username);
    return wrap(cb, {status:"ok"});
  } catch(err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

// =====================================================
// ✅ CERTIFICATE VERIFY PAGE — QR कोड scan केल्यावर उघडणारे पान (V19.9)
// =====================================================
function doVerifyPage(p, cb) {
  var type = (p.type||"").toString().toUpperCase();
  var serial = (p.serial||"").toString().trim();
  var regParam = (p.regNo||serial||"").toString().trim();
  var isJson = (p.format || "").toString().toLowerCase() === "json" || !!cb;
  var sheetMap = { LC:"LC", BF:"Bonafide", AT:"Attendance" };
  var sheetName = sheetMap[type];
  var found = null;
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    if (sheetName && serial) {
      var sh = ss.getSheetByName(sheetName);
      if (sh && sh.getLastRow() > 1) {
        var rows = sh.getRange(2, 1, sh.getLastRow()-1, sh.getLastColumn()).getValues();
        var issueIdx = type === "LC" ? 18 : (type === "BF" ? 12 : (type === "AT" ? 9 : -1));
        for (var i=0;i<rows.length;i++) {
          if ((rows[i][1]||"").toString() === serial) {
            var issueVal = (issueIdx >= 0 && rows[i].length > issueIdx) ? rows[i][issueIdx] : null;
            found = { serial:String(rows[i][1]||""), regNo:String(rows[i][2]||""), firstName:String(rows[i][3]||""),
              iyatta:String(rows[i][6]||""), date:resolveCertDateIso_(rows[i][0], issueVal) || fmt(rows[i][0]) };
            if (type === "LC" && rows[i].length > 37 && rows[i][37]) {
              found.approvedBy = String(rows[i][37] || "");
              found.approvedRole = String(rows[i][38] || "");
              found.approvedAt = String(rows[i][39] || "");
              found.issuedBy = String(rows[i][40] || "");
            }
            break;
          }
        }
      }
    } else if (type === "ID" && regParam) {
      var stSh = ss.getSheetByName("Students");
      if (stSh && stSh.getLastRow() > 1) {
        var rIdx = findRowByKey(stSh, 3, regParam) || findRowByKey(stSh, 4, regParam);
        if (rIdx) {
          var sr = stSh.getRange(rIdx, 1, 1, 31).getValues()[0];
          found = {
            serial: String(sr[2] || regParam),
            regNo: String(sr[2] || ""),
            studentId: String(sr[3] || ""),
            firstName: String(sr[10] || ""),
            iyatta: String(sr[6] || ""),
            tukdi: String(sr[7] || ""),
            dob: fmt(sr[16]),
            acYear: String(sr[1] || ""),
            date: String(sr[1] || currentAcYear_())
          };
        }
      }
    } else if (type === "FEE" && regParam) {
      feesEnsureMigrated_();
      var yr = normAcYear_(p.acYear);
      var fSh = findYearSheet_("Fees", yr);
      var total = getTotalFeePerStudent();
      var regKey = regParam.toLowerCase();
      if (fSh) {
        var hitRows = readRowsAt_(fSh, findRowsByValue_(fSh, 2, regKey), 11);
        var lastPaid = null, openDue = 0;
        for (var fi = 0; fi < hitRows.length; fi++) {
          var fr = hitRows[fi];
          if ((fr[10] || "").toString() === "OPENING") { openDue += parseFloat(fr[9]) || 0; continue; }
          lastPaid = fr;
        }
        if (lastPaid) {
          var yTotal = parseFloat(lastPaid[7]) || total;
          var yPaid = parseFloat(lastPaid[8]) || 0;
          var yPend = Math.max(0, openDue + yTotal - yPaid);
          found = {
            serial: String(lastPaid[1] || regParam),
            regNo: String(lastPaid[1] || regParam),
            studentId: String(lastPaid[2] || ""),
            firstName: String(lastPaid[3] || ""),
            iyatta: String(lastPaid[4] || ""),
            tukdi: String(lastPaid[5] || ""),
            acYear: String(lastPaid[6] || yr),
            totalFee: yTotal + openDue,
            feePaid: yPaid,
            pendingFee: yPend,
            date: fmt(lastPaid[0]) || String(lastPaid[0] || "")
          };
        }
      }
    }
  } catch(e) {}

  if (isJson) {
    if (found) return wrap(cb, {status:"ok", verified:true, type:type, data:found});
    return wrap(cb, {status:"notfound", verified:false, type:type, message:"सदर नोंद आमच्या records मध्ये आढळली नाही."});
  }

  var html;
  if (found) {
    var extraLines = "";
    if (type === "ID") {
      extraLines = "<p><b>Class:</b> " + (found.iyatta || "") + " " + (found.tukdi || "") + "</p>"
        + (found.studentId ? "<p><b>Student ID:</b> " + found.studentId + "</p>" : "")
        + (found.dob ? "<p><b>DOB:</b> " + found.dob + "</p>" : "");
    } else if (type === "FEE") {
      extraLines = "<p><b>Class:</b> " + (found.iyatta || "") + " " + (found.tukdi || "") + " (" + (found.acYear || "") + ")</p>"
        + "<p><b>Total Fee:</b> ₹" + (found.totalFee || 0) + " | <b>Paid:</b> ₹" + (found.feePaid || 0) + "</p>"
        + "<p><b>Pending:</b> ₹" + (found.pendingFee || 0) + "</p>";
    }
    var heading = type === "ID" ? "Student ID Verified" : (type === "FEE" ? "Fee Receipt Verified" : "Certificate Verified");
    html = "<div style='font-family:sans-serif;max-width:420px;margin:40px auto;padding:24px;border:2px solid #1a7a3a;border-radius:10px;text-align:center;background:#f4fff4'>"
      + "<div style='font-size:40px'>✅</div>"
      + "<h2 style='color:#1a7a3a'>" + heading + "</h2>"
      + "<p><b>Type:</b> " + type + "</p>"
      + "<p><b>Serial / Reg No:</b> " + found.serial + "</p>"
      + "<p><b>Reg No:</b> " + found.regNo + "</p>"
      + "<p><b>Name:</b> " + found.firstName + "</p>"
      + extraLines
      + "<p><b>Date / Year:</b> " + found.date + "</p>"
      + "<p style='font-size:12px;color:#666;margin-top:16px'>Shri Govindram Seksaria High School, Pachora</p>"
      + "</div>";
  } else {
    html = "<div style='font-family:sans-serif;max-width:420px;margin:40px auto;padding:24px;border:2px solid #7a1a1a;border-radius:10px;text-align:center;background:#fff4f4'>"
      + "<div style='font-size:40px'>❌</div>"
      + "<h2 style='color:#7a1a1a'>Not Verified</h2>"
      + "<p>सदर Certificate / नोंद आमच्या records मध्ये आढळले नाही.</p>"
      + "</div>";
  }
  return HtmlService.createHtmlOutput(html);
}

// =====================================================
// 📊 ANALYTICS & REPORTING (V19.9)
// =====================================================
function classifyLcReason(remarks) {
  var t = (remarks||"").toString().toLowerCase();
  if (t.indexOf("बदली") !== -1 || t.indexOf("transfer") !== -1) return "Transfer";
  if (t.indexOf("प्रगती") !== -1 || t.indexOf("progress") !== -1) return "Progress";
  return "Other";
}

function doGetAnalyticsData(p, cb) {
  try {
    var anaKey = "analytics_v2_" + rosterVer_() + "_" + dashVer_();
    if (p.nocache !== "1") {
      var hit = cacheGetBig_(anaKey);
      if (hit) return wrap(cb, hit);
    }
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var admissionsByYear = {};
    var genderCounts = {};
    var religionCounts = {};
    var casteCounts = {};
    var lcReasonCounts = { Transfer:0, Progress:0, Other:0 };

    var stSh = ss.getSheetByName("Students");
    if (stSh && stSh.getLastRow() > 1) {
      var rows = stSh.getRange(2, 1, stSh.getLastRow()-1, 26).getValues();
      for (var i=0;i<rows.length;i++) {
        var r = rows[i];
        if (!r[2] && !r[10]) continue;
        var admDate = r[22];
        if (admDate) {
          var yr = (admDate instanceof Date) ? admDate.getFullYear() : new Date(admDate).getFullYear();
          if (!isNaN(yr)) admissionsByYear[yr] = (admissionsByYear[yr]||0) + 1;
        }
        var gender = (r[12]||"Unknown").toString().trim() || "Unknown";
        genderCounts[gender] = (genderCounts[gender]||0) + 1;
        var religion = (r[13]||"Unknown").toString().trim();
        if (religion) religionCounts[religion] = (religionCounts[religion]||0) + 1;
        var caste = (r[14]||"Unknown").toString().trim();
        if (caste) casteCounts[caste] = (casteCounts[caste]||0) + 1;
      }
    }

    var lcSh = ss.getSheetByName("LC");
    if (lcSh && lcSh.getLastRow() > 1) {
      var lcRows = lcSh.getRange(2, 1, lcSh.getLastRow()-1, 24).getValues();
      for (var j=0;j<lcRows.length;j++) {
        if (!lcRows[j][2]) continue;
        var reason = classifyLcReason(lcRows[j][23]);
        lcReasonCounts[reason] = (lcReasonCounts[reason]||0) + 1;
      }
    }

    var out = {
      status:"ok",
      admissionsByYear: admissionsByYear,
      genderCounts: genderCounts,
      religionCounts: religionCounts,
      casteCounts: casteCounts,
      lcReasonCounts: lcReasonCounts
    };
    cachePutBig_(anaKey, out, 900);
    return wrap(cb, out);
  } catch(err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

// =====================================================
// 👩‍🏫 CLASS TEACHER MODULE (V19.32)
// =====================================================
function ckey(iyatta, tukdi) {
  return (iyatta||"").toString().trim() + "|" + (tukdi||"").toString().trim();
}
function todayStr() { return istTodayIso_(); }
function safeParseJson(s) {
  try { return JSON.parse(s || "[]"); } catch(e) { return []; }
}

// ----- Attendance (Daily register — only absentees are stored) -----
// V19.35: महिन्यानुसार स्वतंत्र Sheet (Attendance_YYYY_MM) — प्रत्येक Save फक्त त्या महिन्याची छोटी Sheet वाचते/लिहिते
var ATT_SHEET_PREFIX = "Attendance_";
var ATT_LEGACY_SHEET = "DailyAttendance";
var ATT_SHEET_RE = /^Attendance_(\d{4})_(\d{2})$/;
var ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function attMonthSheetName_(dateStr) {
  var m = ISO_DATE_RE.exec((dateStr || "").toString().trim());
  return m ? (ATT_SHEET_PREFIX + m[1] + "_" + m[2]) : null;
}

function getAttMonthSheet_(name) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (sh) return sh;
  sh = ss.insertSheet(name);
  trimNewSheet_(sh, DAILY_ATT_HEADERS.length);
  sh.appendRow(DAILY_ATT_HEADERS);
  sh.getRange("B:B").setNumberFormat("@"); // Date कॉलम plain text — Sheets ने तारीख बदलू नये
  sh.setFrozenRows(1);
  return sh;
}

// दिलेल्या तारीख-मर्यादेतील महिन्यांच्या Sheets (+ अजून Migrate न झालेली जुनी DailyAttendance, असल्यास)
function attMonthSheets_(fromDate, toDate) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var fromKey = ISO_DATE_RE.test(fromDate || "") ? fromDate.slice(0, 7).replace("-", "_") : "";
  var toKey = ISO_DATE_RE.test(toDate || "") ? toDate.slice(0, 7).replace("-", "_") : "";
  var out = [];
  ss.getSheets().forEach(function(sh) {
    var m = ATT_SHEET_RE.exec(sh.getName());
    if (!m) return;
    var k = m[1] + "_" + m[2];
    if (fromKey && k < fromKey) return;
    if (toKey && k > toKey) return;
    out.push(sh);
  });
  var legacy = ss.getSheetByName(ATT_LEGACY_SHEET);
  if (legacy) out.push(legacy);
  return out;
}

function readAttendanceRows_(fromDate, toDate) {
  var rows = [];
  attSheetsForRead_(fromDate, toDate).forEach(function(sh) {   // V19.53: Archive झालेल्या महिन्यांसह (फक्त वाचन)
    var last = sh.getLastRow();
    if (last > 1) rows = rows.concat(sh.getRange(2, 1, last - 1, 9).getValues());
  });
  return rows;
}

// जुनी DailyAttendance → महिनावार Sheets (एकदाच). Lock धरूनच call करा.
function migrateLegacyAttendance_() {
  var props = PropertiesService.getScriptProperties();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var old = ss.getSheetByName(ATT_LEGACY_SHEET);
  if (!old) { props.setProperty("ATT_MIGRATED", "1"); return {moved: 0, unparsed: 0}; }
  var last = old.getLastRow();
  var groups = {}, unparsed = [], moved = 0;
  if (last > 1) {
    var vals = old.getRange(2, 1, last - 1, 9).getValues();
    vals.forEach(function(r) {
      if (!r[1] && !r[4] && !r[6]) return;
      var ds = fmt(r[1]);
      var nm = attMonthSheetName_(ds);
      r[1] = ds;
      if (!nm) { unparsed.push(r); return; }
      (groups[nm] = groups[nm] || []).push(r);
    });
  }
  Object.keys(groups).forEach(function(nm) {
    var sh = getAttMonthSheet_(nm);
    var rows = groups[nm];
    ensureRows_(sh, sh.getLastRow() + rows.length);
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, 9).setValues(rows);
    moved += rows.length;
  });
  if (unparsed.length) {
    var up = ss.getSheetByName("DailyAttendance_Unparsed");
    if (!up) { up = ss.insertSheet("DailyAttendance_Unparsed"); trimNewSheet_(up, 9); }
    if (up.getLastRow() === 0) up.appendRow(DAILY_ATT_HEADERS);
    ensureRows_(up, up.getLastRow() + unparsed.length);
    up.getRange(up.getLastRow() + 1, 1, unparsed.length, 9).setValues(unparsed);
  }
  var stamp = Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyyMMdd_HHmm");
  old.setName("DailyAttendance_OLD_" + stamp);
  props.setProperty("ATT_MIGRATED", "1");
  return {moved: moved, unparsed: unparsed.length};
}

// Apps Script Editor मधून एकदा manually Run करता येते (Save वेळी हे आपोआपही होते)
function migrateDailyAttendanceToMonthly() {
  var lock = LockService.getScriptLock();
  lockWaitTimed_(lock, 30000);
  try {
    var res = migrateLegacyAttendance_();
    Logger.log("Migrated: " + JSON.stringify(res));
    return res;
  } finally { lock.releaseLock(); }
}

function doSaveAttendance(d) {
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    var iyatta = (d.iyatta||"").toString().trim();
    var tukdi = (d.tukdi||"").toString().trim();
    var date = (d.date||todayStr()).toString().trim();
    if (!iyatta) return {status:"error", message:"Class आवश्यक आहे."};
    var archErr = archivedWriteError_(date); if (archErr) return {status:"error", message: archErr};   // V19.53
    var shName = attMonthSheetName_(date);
    if (!shName) return {status:"error", message:"तारीख चुकीच्या स्वरूपात आहे (YYYY-MM-DD हवी)."};
    lockWaitTimed_(lock, 25000); locked = true;
    if (PropertiesService.getScriptProperties().getProperty("ATT_MIGRATED") !== "1") migrateLegacyAttendance_();

    var sh = getAttMonthSheet_(shName);
    var absentList = safeParseJson(d.absentJson);
    var ts = new Date().toLocaleString("en-IN");
    var newRows = absentList.map(function(a) {
      return [ts, date, iyatta, tukdi, a.regNo||"", a.studentId||"", a.fullName||"", a.reason||"", d.markedBy||""];
    });

    // त्या दिवसाच्या/वर्गाच्या जुन्या नोंदी वगळून (फक्त या महिन्याच्या छोट्या Sheet मध्ये) बाकीच्या ठेवा
    var last = sh.getLastRow();
    var keep = [], removed = 0, oldRows = [];
    if (last > 1) {
      var vals = sh.getRange(2, 1, last - 1, 9).getValues();
      for (var i = 0; i < vals.length; i++) {
        var r = vals[i];
        if (fmt(r[1]) === date && (r[2]||"").toString().trim() === iyatta && (r[3]||"").toString().trim() === tukdi) { removed++; r[1] = fmt(r[1]); oldRows.push(r); continue; }
        r[1] = fmt(r[1]);
        keep.push(r);
      }
    }
    if (removed === 0) {
      // पहिली Save — फक्त शेवटी जोडा (सर्वात जलद)
      if (newRows.length) { ensureRows_(sh, last + newRows.length); sh.getRange(last + 1, 1, newRows.length, 9).setValues(newRows); }
    } else {
      var all = keep.concat(newRows);
      ensureRows_(sh, 1 + all.length);
      sh.getRange(2, 1, last - 1, 9).clearContent();
      if (all.length) sh.getRange(2, 1, all.length, 9).setValues(all);
      // V19.40: पुन्हा Save मध्ये काढल्या/बदललेल्या (नवीन यादीत नसलेल्या) जुन्या नोंदींचा Backup
      var newKeys = {};
      newRows.forEach(function(nr) { newKeys[(nr[4] || "").toString().trim().toLowerCase() + "|" + (nr[7] || "").toString().trim()] = true; });
      var gone = oldRows.filter(function(orow) { return !newKeys[(orow[4] || "").toString().trim().toLowerCase() + "|" + (orow[7] || "").toString().trim()]; });
      if (gone.length) backupDeleted_("Attendance", DAILY_ATT_HEADERS, gone, d.markedBy || "", "हजेरी पुन्हा Save — जुनी आवृत्ती");
    }
    try { attMarksUpsert_(date, iyatta, tukdi, absentList.length, d.markedBy || ""); } catch (eM) { attBump_(); }   // V19.43: कोणत्या वर्गाची हजेरी कधी भरली — Log वाचावी लागू नये म्हणून
    return {rowIndex: sh.getLastRow(), mode: removed ? "updated" : "created", count: absentList.length, ref: iyatta+"-"+tukdi+" "+date};
  } catch(err) {
    return {status:"error", message:err.toString()};
  } finally {
    if (locked) lock.releaseLock();
  }
}

function doGetAttendance(p, cb) {
  try {
    var iyatta = (p.iyatta||"").toString().trim();
    var tukdi = (p.tukdi||"").toString().trim();
    var date = (p.date||"").toString().trim();
    var dateFrom = (p.dateFrom||"").toString().trim();
    var dateTo = (p.dateTo||"").toString().trim();
    var rows = (date && !dateFrom && !dateTo) ? readAttendanceDateRows_(date) : readAttendanceRows_(date || dateFrom, date || dateTo);
    var out = [];
    for (var i=0;i<rows.length;i++) {
      var r = rows[i];
      var rDate = fmt(r[1]);
      if (iyatta && (r[2]||"").toString().trim() !== iyatta) continue;
      if (tukdi && (r[3]||"").toString().trim() !== tukdi) continue;
      if (date && rDate !== date) continue;
      if (dateFrom && rDate < dateFrom) continue;
      if (dateTo && rDate > dateTo) continue;
      out.push({date:rDate, iyatta:r[2], tukdi:r[3], regNo:r[4], studentId:r[5], fullName:r[6], reason:r[7], markedBy:r[8]});
    }
    out.sort(function(a,b){ return (a.date < b.date) ? 1 : (a.date > b.date ? -1 : 0); });
    var resAt = {status:"ok", data: out};
    if (archivedFlagDate_(date || dateFrom)) resAt.archived = true;   // V19.53
    return wrap(cb, resAt);
  } catch(err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

// ----- Notices (posted by Super Master / Master, visible to Class Teachers) -----
function doSaveNotice(d) {
  if (!isMasterOrClerk_(d.requesterRole)) {
    return {status:"error", message:"सूचना पोस्ट करण्याचा अधिकार फक्त Super Master / Master / लिपिक (Certificate User) यांना आहे."};
  }
  try {
    var sh = getOrCreateSheet("Notices", NOTICE_HEADERS);
    var row = [new Date().toLocaleString("en-IN"), d.date||todayStr(), d.title||"", d.message||"", d.postedBy||d.requesterUser||"", d.targetClass||""];
    sh.appendRow(row);
    return {rowIndex: sh.getLastRow(), mode:"created", ref: d.title||""};
  } catch(err) {
    return {status:"error", message:err.toString()};
  }
}

function doGetNotices(p, cb) {
  try {
    var targetClass = (p.targetClass||"").toString().trim();
    var limit = parseInt(p.limit||"20",10);
    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Notices");
    var out = [];
    if (sh && sh.getLastRow() > 1) {
      var rows = sh.getRange(2,1,sh.getLastRow()-1,6).getValues();
      for (var i=0;i<rows.length;i++) {
        var r = rows[i];
        var tc = (r[5]||"").toString().trim();
        if (tc && targetClass && tc !== targetClass) continue;
        out.push({timestamp:r[0], date:fmt(r[1])||r[1], title:r[2], message:r[3], postedBy:r[4], targetClass:tc});
      }
    }
    out.sort(function(a,b){ return new Date(b.timestamp) - new Date(a.timestamp); });
    return wrap(cb, {status:"ok", data: out.slice(0, limit)});
  } catch(err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

// ----- Student Diary (Positive / Warning / Scholarship / वैयक्तिक नोंदी) — V19.42: वार्षिक Sheet "Diary_2026-27" -----
function doSaveDiary(d) {
  try {
    diaryEnsureMigrated_();
    var date = (d.date || todayStr()).toString();
    var archErrDi = archivedWriteError_(date); if (archErrDi) return {status:"error", message: archErrDi};   // V19.53
    var sh = diarySheet_(acYearOfDate_(date), true);
    var row = [new Date().toLocaleString("en-IN"), date, d.regNo||"", d.studentId||"", d.fullName||"",
      d.iyatta||"", d.tukdi||"", d.type||"", d.remark||"", d.enteredBy||""];
    sh.appendRow(row);
    return {rowIndex: sh.getLastRow(), mode:"created", ref: d.fullName||d.regNo||""};
  } catch(err) {
    return {status:"error", message:err.toString()};
  }
}

var DIARY_TAIL_ROWS = 3000;   // वर्ग-निहाय यादीत फक्त अलीकडच्या इतक्या ओळी वाचल्या जातात ("full=1" असल्यास सर्व)
function doGetDiary(p, cb) {
  try {
    diaryEnsureMigrated_();
    var regNo = (p.regNo||"").toString().trim().toLowerCase();
    var iyatta = (p.iyatta||"").toString().trim();
    var tukdi = (p.tukdi||"").toString().trim();
    var type = (p.type||"").toString().trim();
    var out = [], truncated = false;
    function add(r) {
      if (type && (r[7]||"").toString().trim() !== type) return;
      out.push({timestamp:r[0], date:fmt(r[1])||r[1], regNo:r[2], studentId:r[3], fullName:r[4], iyatta:r[5], tukdi:r[6], type:r[7], remark:r[8], enteredBy:r[9]});
    }
    if (regNo) {
      // एका विद्यार्थ्याचा इतिहास: सर्व वर्षांच्या Sheets मध्ये (TextFinder ने फक्त त्याच्याच ओळी)
      listYearSheets_("Diary").forEach(function(sh) {
        readRowsAt_(sh, findRowsByValue_(sh, 3, regNo), 10).forEach(add);
      });
      if (p.archive === "1") {     // Archive फाइल्समधील जुनी वर्षे (प्रत्येकी ~१ सेकंद जास्त)
        archivedYears_().forEach(function(y) {
          var ar = getArchiveSS_(y, false), ash = ar ? ar.getSheetByName("Diary_" + y) : null;
          if (ash) readRowsAt_(ash, findRowsByValue_(ash, 3, regNo), 10).forEach(add);
        });
      }
    } else {
      var year = p.year ? normAcYear_(p.year) : currentAcYear_();
      var sh2 = diarySheet_(year, false);
      if (sh2 && sh2.getLastRow() > 1) {
        var last = sh2.getLastRow();
        var startRow = (p.full === "1") ? 2 : Math.max(2, last - DIARY_TAIL_ROWS + 1);
        truncated = startRow > 2;
        sh2.getRange(startRow, 1, last - startRow + 1, 10).getValues().forEach(function(r) {
          if (iyatta && (r[5]||"").toString().trim() !== iyatta) return;
          if (tukdi && (r[6]||"").toString().trim() !== tukdi) return;
          add(r);
        });
      }
    }
    out.sort(function(a,b){ return new Date(b.timestamp) - new Date(a.timestamp); });
    return wrap(cb, {status:"ok", data: out, truncated: truncated, archivedYears: archivedYears_()});
  } catch(err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

// ----- Transport / Updown info (प्रत्येक विद्यार्थ्याची एक नोंद, upsert) — V19.42: वार्षिक Sheet "Transport_2026-27"; नवीन वर्षात मागील वर्षाची प्रत -----
function transportSheetForRead_(year) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName("Transport_" + year);
  if (sh) return sh;
  var all = listYearSheets_("Transport");                       // चालू वर्षाची Sheet नसेल तर सर्वात अलीकडची आधीच्या वर्षाची (फक्त वाचण्यासाठी)
  for (var i = 0; i < all.length; i++) if (all[i].getName() < "Transport_" + year) return all[i];
  return null;
}
function transportSheetForWrite_(year) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName("Transport_" + year);
  if (sh) return sh;
  var prev = null, all = listYearSheets_("Transport");
  for (var i = 0; i < all.length; i++) if (all[i].getName() < "Transport_" + year) { prev = all[i]; break; }
  sh = getYearSheet_("Transport", year, TRANSPORT_HEADERS, true);
  if (prev && prev.getLastRow() > 1) {                            // वर्षारंभी मागील वर्षाची प्रत
    var rows = prev.getRange(2, 1, prev.getLastRow() - 1, 10).getValues();
    ensureRows_(sh, 1 + rows.length);
    sh.getRange(2, 1, rows.length, 10).setValues(rows);
  }
  return sh;
}
function doSaveTransport(d) {
  try {
    transportEnsureMigrated_();
    var year = normAcYear_(d.acYear);
    var archErrTr = archivedWriteError_(year); if (archErrTr) return {status:"error", message: archErrTr};   // V19.53
    var sh = transportSheetForWrite_(year);
    var rowToWrite = findRowByKey(sh, 2, d.regNo);
    var row = [new Date().toLocaleString("en-IN"), d.regNo||"", d.studentId||"", d.fullName||"",
      d.iyatta||"", d.tukdi||"", d.nativeVillage||"", d.travelMode||"", d.transportContact||"", d.updatedBy||""];
    if (rowToWrite) {   // बदल होत असल्यास जुनी आवृत्ती Deleted_Transport मध्ये
      var old = sh.getRange(rowToWrite, 1, 1, 10).getValues()[0];
      if ([6, 7, 8].some(function(ix) { return (old[ix] || "").toString().trim() !== (row[ix] || "").toString().trim(); })) {
        backupDeleted_("Transport", TRANSPORT_HEADERS, [old], d.updatedBy || "", "प्रवास नोंद बदल — जुनी आवृत्ती");
      }
    }
    var res = writeRow(sh, rowToWrite, row);
    res.ref = d.fullName||d.regNo||"";
    return res;
  } catch(err) {
    return {status:"error", message:err.toString()};
  }
}

// ===== V19.54: फी / प्रवास (पैशाची व वैयक्तिक माहिती) वाचन-अधिकार =====
// Token असल्यास: super/master = सर्व; teacher = फक्त स्वतःच्या वर्गाचे विद्यार्थी (वर्ग Token मधून); deo/cert/peon = नाही.
// Token नसल्यास (जुना Login, AUTH_ENFORCE बंद असताना) = पूर्वीसारखेच चालते — ही मर्यादा सुरक्षा-टप्प्यात (Token सक्ती) संपते.
function feeAccessErr_(p, regNo) {
  if (!p._authed) return "";
  var r = p.requesterRole;
  if (isMasterOrClerk_(r)) return "";
  if (r === "teacher") {
    var tc = scholarClassOf_(p._tClass);
    if (!tc.iyatta) return "तुमच्या User ला वर्ग नेमलेला नाही — Master कडून Users मध्ये वर्ग भरून घ्या.";
    if (!regNo) return "";   // वर्ग-यादी मोड: वर्ग applyAuth_ ने Token मधून आधीच सक्त केला आहे
    var st = scholarFindStudent_(regNo);
    if (!st) return "विद्यार्थी सापडला नाही.";
    if (String(st.iyatta || "").trim() !== tc.iyatta || (tc.tukdi && String(st.tukdi || "").trim() !== tc.tukdi)) return "हा विद्यार्थी आपल्या वर्गाचा नाही.";
    return "";
  }
  return "फी/प्रवास माहिती पाहण्याचा अधिकार Super / Master / लिपिक / वर्ग शिक्षकाला आहे.";
}
// Profile वर्ष-dropdown साठी: चालू + Archive + मुख्य फाइलमधील वर्षे (फक्त नावे — कोणतीही Sheet/Archive फाइल उघडत नाही)
function feeYearList_() {
  var cur = currentAcYear_(), seen = {}, list = [];
  function add(y) { if (/^\d{4}-\d{2}$/.test(y) && !seen[y]) { seen[y] = 1; list.push(y); } }
  add(cur);
  ["Fees", "Transport"].forEach(function(b) { listYearSheets_(b).forEach(function(sh) { add(sh.getName().slice(b.length + 1)); }); });
  archivedYears_().forEach(add);
  list.sort().reverse();
  return list.map(function(y) { return {year: y, archived: isArchivedYear_(y), current: y === cur}; });
}
function doGetTransport(p, cb) {
  try {
    transportEnsureMigrated_();
    var regNo = (p.regNo||"").toString().trim().toLowerCase();
    var iyatta = (p.iyatta||"").toString().trim();
    var tukdi = (p.tukdi||"").toString().trim();
    var accErr = feeAccessErr_(p, regNo); if (accErr) return wrap(cb, {status:"error", code:"forbidden", message: accErr});   // V19.54
    var tYear = p.year ? normAcYear_(p.year) : currentAcYear_();
    var tArch = isArchivedYear_(tYear);
    var sh = tArch ? getYearSheet_("Transport", tYear, null, false) : transportSheetForRead_(tYear);   // V19.54: Archive वर्षासाठी नेमकी त्याच वर्षाची Sheet (दुसऱ्या वर्षाची नव्हे)
    if (tArch && !sh && !archiveSS_(tYear)) return wrap(cb, {status:"error", code:"archive_missing", message:"📦 " + tYear + " ची Archive फाइल उघडता आली नाही — रिकामे दाखवत नाही. Archive फाइल/परवानगी तपासा."});
    var out = [];
    if (sh && sh.getLastRow() > 1) {
      var classSet = null;
      if (!regNo && (iyatta || tukdi)) {      // वर्ग-बढती/तुकडी बदलानंतरही अचूक: विद्यार्थ्यांची सध्याची वर्ग-यादी वापरा
        classSet = {};
        getRosterCached_(iyatta, tukdi, false).data.forEach(function(st) { classSet[(st.regNo || "").toString().trim().toLowerCase()] = st; });
      }
      var rows = sh.getRange(2,1,sh.getLastRow()-1,10).getValues();
      for (var i=0;i<rows.length;i++) {
        var r = rows[i], key = (r[1]||"").toString().trim().toLowerCase();
        if (regNo && key !== regNo) continue;
        if (classSet && !classSet[key]) continue;
        var cur = classSet ? classSet[key] : null;
        out.push({regNo:r[1], studentId:r[2], fullName:r[3], iyatta: cur ? cur.iyatta : r[4], tukdi: cur ? cur.tukdi : r[5], nativeVillage:r[6], travelMode:r[7], transportContact:r[8], updatedBy:r[9]});
      }
    }
    var tRes = {status:"ok", data: out};
    if (tArch) tRes.archived = true;                                           // V19.54: फक्त Archive असल्यास
    if (sh) { try { var sy = sheetYearOf_(sh.getName()); if (sy && sy !== tYear) tRes.sourceYear = sy; } catch (eSy) {} }   // मागील वर्षाची नोंद दाखवली असल्यास
    return wrap(cb, tRes);
  } catch(err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}


// =====================================================================
// ===== V19.55 — "📦 Archive" स्क्रीन: जुन्या वर्षांचे अहवाल (फक्त वाचन; कोणतीही Sheet तयार/बदल/मिटवली जात नाही) =====
// • अधिकार: फक्त super/master, Token सह (p._authed) — शिक्षक/deo/cert/peon नाही.
// • फी: त्या वर्षाची "Fees_<वर्ष>" जमा-नोंदवही एकदा वाचून; वर्ग = त्या नोंदीत साठवलेला (आजचा नाही); एकूण फी = त्या वर्षाच्या नोंदीतील TotalFee.
// • हजेरी / शिष्यवृत्ती: विद्यमान getAttendanceOverview / getScholarship (Archive वर आधीच चालतात) — क्लायंट वापरतो.
// =====================================================================
function archAuth_(p) {
  if (!p._authed) return "📦 Archive स्क्रीनसाठी Token सह Login आवश्यक आहे — कृपया पुन्हा Login करा.";
  if (!isMasterOrClerk_(p.requesterRole)) return "📦 Archive स्क्रीनचा अधिकार फक्त Super / Master / लिपिक यांना आहे.";
  return "";
}
// फक्त वाचन: कधीही Sheet तयार करत नाही. परत: {sh, from, err}
function archReadSheet_(base, year) {
  var name = base + "_" + year;
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (sh) return {sh: sh, from: "main"};
  if (isArchivedYear_(year)) {
    var ar = archiveSS_(year);
    if (!ar) return {sh: null, err: "📦 " + year + " ची Archive फाइल उघडता आली नाही — रिकामे दाखवत नाही. Archive फाइल/परवानगी तपासा."};
    return {sh: ar.getSheetByName(name), from: "archive"};
  }
  return {sh: null, from: "none"};
}
function doGetArchiveYears(p, cb) {
  try {
    var e = archAuth_(p); if (e) return wrap(cb, {status: "error", code: "forbidden", message: e});
    var cur = currentAcYear_(), seen = {}, list = [], props = PropertiesService.getScriptProperties();
    function add(y) { if (/^\d{4}-\d{2}$/.test(y) && !seen[y]) { seen[y] = 1; list.push(y); } }
    add(cur);
    ["Fees", "Transport", "Scholarship"].forEach(function(b) { listYearSheets_(b).forEach(function(sh) { add(sh.getName().slice(b.length + 1)); }); });
    archivedYears_().forEach(add);
    list.sort().reverse();
    // Archive फाइल उघडत नाही (प्रत्येकी ~१ से.) — फक्त फाइलची नोंद (Script Property) आहे का ते पाहतो
    var years = list.map(function(y) { return {year: y, current: y === cur, archived: isArchivedYear_(y), hasFile: !!props.getProperty("ARCHIVE_ID_" + y)}; });
    return wrap(cb, {status: "ok", years: years, current: cur});
  } catch (err) {
    return wrap(cb, {status: "error", message: err.toString()});
  }
}
function arClassCmp_(a, b) { return classSortKey_(a) - classSortKey_(b) || (String(a) < String(b) ? -1 : (String(a) > String(b) ? 1 : 0)); }
function doGetArchiveReport(p, cb) {
  try {
    var e = archAuth_(p); if (e) return wrap(cb, {status: "error", code: "forbidden", message: e});
    var year = (p.year || "").toString().trim();
    if (!/^\d{4}-\d{2}$/.test(year)) return wrap(cb, {status: "error", message: "वर्ष YYYY-YY स्वरूपात हवे."});
    var section = (p.section || "").toString().trim();
    var archived = isArchivedYear_(year);
    var arCk = (archived && (section === "fees" || section === "transport")) ? "arr_" + archCacheVer_() + "_" + section + "_" + year : "";   // V19.57
    if (arCk) { var hit = cacheGetGz_(arCk); if (hit) { try { var ho = JSON.parse(hit); ho.cached = true; return wrap(cb, ho); } catch (eH) {} } }
    if (section === "fees") {
      feesEnsureMigrated_();
      var rd = archReadSheet_("Fees", year);
      if (rd.err) return wrap(cb, {status: "error", code: "archive_missing", message: rd.err});
      var ev = rd.sh, assumedTotal = getTotalFeePerStudent();
      var vals = (ev && ev.getLastRow() > 1) ? ev.getRange(2, 1, ev.getLastRow() - 1, 11).getValues() : [];
      var map = {}, order = [];
      vals.forEach(function(r) {
        var key = (r[1] || "").toString().trim().toLowerCase(); if (!key) return;
        var x = map[key];
        if (!x) { x = map[key] = {reg: r[1], name: r[3], cls: r[4], div: r[5], paid: 0, total: null, opening: 0, n: 0}; order.push(key); }
        if ((r[10] || "").toString() === "OPENING") { x.opening += parseFloat(r[9]) || 0; if (!x.n) { x.cls = r[4]; x.div = r[5]; x.name = r[3] || x.name; } return; }
        x.n++; x.paid = parseFloat(r[8]) || 0;
        var t = parseFloat(r[7]); if (t > 0) x.total = t;
        x.cls = r[4]; x.div = r[5]; x.name = r[3] || x.name;
      });
      var rows = [], byClass = {}, tot = {students: 0, payers: 0, paid: 0, opening: 0, balance: 0, assumed: 0};
      order.forEach(function(k) {
        var x = map[k], assumed = x.total === null, total = assumed ? assumedTotal : x.total;
        var bal = Math.max(0, x.opening + total - x.paid);
        rows.push([x.reg, x.name, x.cls, x.div, total, x.opening, x.paid, bal, x.n, assumed ? 1 : 0]);
        var c = byClass[x.cls] || (byClass[x.cls] = {cls: x.cls, students: 0, payers: 0, paid: 0, opening: 0, balance: 0});
        [c, tot].forEach(function(a) { a.students++; if (x.paid > 0) a.payers++; a.paid += x.paid; a.opening += x.opening; a.balance += bal; });
        if (assumed) tot.assumed++;
      });
      rows.sort(function(a, b) { return arClassCmp_(a[2], b[2]) || (String(a[3]) < String(b[3]) ? -1 : (String(a[3]) > String(b[3]) ? 1 : 0)) || (String(a[1]) < String(b[1]) ? -1 : 1); });
      var classes = Object.keys(byClass).map(function(k) { return byClass[k]; }).sort(function(a, b) { return arClassCmp_(a.cls, b.cls); });
      var res = {status: "ok", section: "fees", year: year, classes: classes, total: tot, rows: rows, hasSheet: !!ev};
      if (archived) res.archived = true;
      if (arCk) cachePutGz_(arCk, JSON.stringify(res));
      return wrap(cb, res);
    }
    if (section === "transport") {
      transportEnsureMigrated_();
      var rt = archReadSheet_("Transport", year);
      if (rt.err) return wrap(cb, {status: "error", code: "archive_missing", message: rt.err});
      var ts = rt.sh, tv = (ts && ts.getLastRow() > 1) ? ts.getRange(2, 1, ts.getLastRow() - 1, 10).getValues() : [];
      var trows = tv.filter(function(r) { return (r[1] || "").toString().trim(); }).map(function(r) { return [r[1], r[3], r[4], r[5], r[6], r[7], r[8]]; });
      trows.sort(function(a, b) { return arClassCmp_(a[2], b[2]) || (String(a[3]) < String(b[3]) ? -1 : (String(a[3]) > String(b[3]) ? 1 : 0)) || (String(a[1]) < String(b[1]) ? -1 : 1); });
      var tres = {status: "ok", section: "transport", year: year, rows: trows, hasSheet: !!ts};
      if (archived) tres.archived = true;
      if (arCk) cachePutGz_(arCk, JSON.stringify(tres));
      return wrap(cb, tres);
    }
    return wrap(cb, {status: "error", message: "अज्ञात विभाग (fees / transport). हजेरी व शिष्यवृत्तीसाठी विद्यमान action वापरा."});
  } catch (err) {
    return wrap(cb, {status: "error", message: err.toString()});
  }
}

// =====================================================================
// ===== V19.56 — एका विद्यार्थ्याचा सर्व वर्षांचा इतिहास (फक्त वाचन) =====
// • meta=1 → विद्यार्थी-ओळख + वर्ष-यादी (कोणतीही Archive फाइल उघडत नाही). नंतर क्लायंट वर्षागणिक विनंत्या करतो:
//   part=core (वर्ग, हजेरी, फी, शिष्यवृत्ती, Diary, प्रवास) आणि part=el (घरी गेलेले — आठवडानिहाय EL_ Sheets).
// • सर्व शोध findRowsByValue_ (TextFinder) ने — पूर्ण Sheet वाचत नाही (AttMarks फक्त त्या महिन्याची छोटी Sheet).
// • अधिकार: Token सह; super/master सर्व; teacher फक्त आज वर्ग-यादीत असलेल्या स्वतःच्या वर्गाचे; इतर नाही. पूर्वी-उत्तीर्ण (PassedOut_) विद्यार्थी = फक्त super/master.
// =====================================================================
function hsAuth_(p, regNo) {
  if (!p._authed) return "📚 इतिहासासाठी Token सह Login आवश्यक आहे — कृपया पुन्हा Login करा.";
  var r = p.requesterRole;
  if (isMasterOrClerk_(r)) return "";
  if (r === "teacher") {
    var tc = scholarClassOf_(p._tClass);
    if (!tc.iyatta) return "तुमच्या User ला वर्ग नेमलेला नाही — Master कडून Users मध्ये वर्ग भरून घ्या.";
    var st = scholarFindStudent_(regNo);
    if (!st || String(st.iyatta || "").trim() !== tc.iyatta || (tc.tukdi && String(st.tukdi || "").trim() !== tc.tukdi)) return "हा विद्यार्थी आपल्या वर्गाचा नाही.";
    return "";
  }
  return "सर्व वर्षांचा इतिहास पाहण्याचा अधिकार Super / Master / लिपिक / वर्ग शिक्षकाला आहे.";
}
function hsP2_(n) { return ("0" + n).slice(-2); }
function hsPassedOut_(regNo) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), found = null;
  ss.getSheets().forEach(function(sh) {
    if (found || sh.getName().indexOf(ARCHIVE_PREFIX) !== 0) return;
    var rows = findRowsByValue_(sh, 3, regNo);
    if (!rows.length) return;
    var r = readRowsAt_(sh, [rows[rows.length - 1]], 11)[0];
    found = {fullName: r[10], iyatta: (r[6] || "").toString(), tukdi: (r[7] || "").toString(), acYear: normAcYear_(r[1]), sheet: sh.getName()};
  });
  return found;
}
function hsYearList_() {
  var seen = {}, list = [];
  function add(y) { if (/^\d{4}-\d{2}$/.test(y) && !seen[y]) { seen[y] = 1; list.push(y); } }
  feeYearList_().forEach(function(o) { add(o.year); });
  ["Diary", "Scholarship"].forEach(function(b) { listYearSheets_(b).forEach(function(sh) { add(sh.getName().slice(b.length + 1)); }); });
  SpreadsheetApp.getActiveSpreadsheet().getSheets().forEach(function(sh) { var y = sheetYearOf_(sh.getName()); if (y) add(y); });
  list.sort().reverse();
  return list;
}
function hsClassOfYear_(regNo, year, passed) {
  var st = scholarFindStudent_(regNo);
  if (st && st.acYear && normAcYear_(st.acYear) === year) return {iyatta: String(st.iyatta || ""), tukdi: String(st.tukdi || ""), roll: st.rollNo || "", source: "Students"};
  var pl = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("PromotionLog");
  if (pl && pl.getLastRow() > 1) {
    var hit = null;
    readRowsAt_(pl, findRowsByValue_(pl, 3, regNo), 11).forEach(function(r) {
      if ((r[10] || "").toString() === "Y") return;
      if (normAcYear_(r[6]) === year) hit = r;
    });
    if (hit) return {iyatta: String(hit[4] || ""), tukdi: String(hit[5] || ""), roll: "", source: "PromotionLog"};
  }
  if (passed && passed.acYear === year) return {iyatta: passed.iyatta, tukdi: passed.tukdi, roll: "", source: "PassedOut"};
  return {iyatta: "", tukdi: "", roll: "", source: ""};
}
function hsRows_(base, year, col, regNo, ncols) {
  var sh = getYearSheet_(base, year, null, false);   // चालू फाइल, नसेल तर Archive (फक्त वाचन; Sheet तयार करत नाही)
  if (!sh) return {has: false, rows: []};
  return {has: true, rows: readRowsAt_(sh, findRowsByValue_(sh, col, regNo), ncols)};
}
function hsYearCore_(regNo, year, passed) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  feesEnsureMigrated_(); transportEnsureMigrated_(); diaryEnsureMigrated_();   // विद्यमान action प्रमाणेच (flag-नियंत्रित, एकदाच)
  var out = {year: year, archived: isArchivedYear_(year)};
  var cls = hsClassOfYear_(regNo, year, passed);

  // फी
  var f = hsRows_("Fees", year, 2, regNo, 11), inst = [], prev = 0, opening = 0, total = null, paid = 0;
  f.rows.forEach(function(r) {
    if ((r[10] || "").toString() === "OPENING") { opening += parseFloat(r[9]) || 0; if (!cls.iyatta) cls = {iyatta: String(r[4] || ""), tukdi: String(r[5] || ""), roll: "", source: "फी-नोंद"}; return; }
    var cum = parseFloat(r[8]) || 0;
    inst.push({date: fmt(r[0]) || r[0], amount: cum - prev, by: r[10]});
    prev = cum; paid = cum;
    var t = parseFloat(r[7]); if (t > 0) total = t;
    if (!cls.iyatta) cls = {iyatta: String(r[4] || ""), tukdi: String(r[5] || ""), roll: "", source: "फी-नोंद"};
  });
  var assumed = (f.rows.length > 0 && total === null) || (f.rows.length > 0 && !inst.length);
  var curTotal = getTotalFeePerStudent();
  var useTotal = total === null ? curTotal : total;
  out.fees = {has: f.rows.length > 0, total: useTotal, totalAssumed: f.rows.length > 0 && total === null, opening: opening, paid: paid,
    balance: Math.max(0, opening + useTotal - paid), installments: inst};

  // शिष्यवृत्ती
  var sc = hsRows_("Scholarship", year, 4, regNo, SCHOLAR_HEADERS.length);
  out.scholarship = sc.rows.map(function(r) { return scholarRowToObj_(r, null); });
  if (!cls.iyatta && out.scholarship.length) cls = {iyatta: String(out.scholarship[0].iyatta || ""), tukdi: String(out.scholarship[0].tukdi || ""), roll: "", source: "शिष्यवृत्ती-नोंद"};

  // Diary
  var dy = hsRows_("Diary", year, 3, regNo, 10);
  out.diary = dy.rows.map(function(r) { return {date: fmt(r[1]), type: (r[7] || "").toString(), remark: r[8], by: r[9]}; });
  if (!cls.iyatta && dy.rows.length) cls = {iyatta: String(dy.rows[0][5] || ""), tukdi: String(dy.rows[0][6] || ""), roll: "", source: "Diary-नोंद"};

  // प्रवास
  var tr = hsRows_("Transport", year, 2, regNo, 10);
  var tl = tr.rows.length ? tr.rows[tr.rows.length - 1] : null;
  out.transport = tl ? {nativeVillage: tl[6], travelMode: tl[7], transportContact: tl[8]} : null;
  if (!cls.iyatta && tl) cls = {iyatta: String(tl[4] || ""), tukdi: String(tl[5] || ""), roll: "", source: "प्रवास-नोंद"};

  // हजेरी — गैरहजर नोंदी (Attendance_YYYY_MM) + त्या वर्गाची हजेरी भरलेले दिवस (AttMarks_YYYY_MM)
  var ys = acYearStart_(year), months = [], totAbs = 0, totMarked = 0, anyMarked = false, absDates = [];
  for (var i = 0; i < 12; i++) {
    var m = 6 + i, yy = ys; if (m > 12) { m -= 12; yy = ys + 1; }
    var key = yy + "_" + hsP2_(m), nm = "Attendance_" + key;
    var ash = ss.getSheetByName(nm) || archiveSheet_(nm);
    var arows = ash ? readRowsAt_(ash, findRowsByValue_(ash, 5, regNo), 9) : [];
    var seenD = {}, list = [];
    arows.forEach(function(r) { var d = fmt(r[1]); if (seenD[d]) return; seenD[d] = 1; list.push({date: d, reason: (r[7] || "").toString()}); });
    var marked = null, mk = attMarksMonthRows_(key);
    if (mk && cls.iyatta) {
      var ds = {};
      mk.forEach(function(r) {
        if ((r[1] || "").toString().trim() !== cls.iyatta) return;
        if (cls.tukdi && (r[2] || "").toString().trim() !== cls.tukdi) return;
        ds[fmt(r[0])] = true;
      });
      marked = Object.keys(ds).length; anyMarked = true; totMarked += marked;
    }
    totAbs += list.length;
    list.forEach(function(x) { absDates.push(x); });
    if (list.length || marked) months.push({month: yy + "-" + hsP2_(m), absent: list.length, markedDays: marked});
  }
  out.attendance = {absentDays: totAbs, markedDays: anyMarked ? totMarked : null,
    pct: (anyMarked && totMarked > 0) ? Math.round(Math.max(0, totMarked - totAbs) * 1000 / totMarked) / 10 : null,
    months: months, absentDates: absDates};
  out.cls = cls;
  return out;
}
function hsYearEL_(regNo, year) {
  elEnsureMigrated_();
  var y = acYearStart_(year), lo = y + "-06-01", hi = (y + 1) + "-05-31", sheets = [];
  function collect(book) {
    book.getSheets().forEach(function(sh) {
      var m = /^EL_(\d{4}-\d{2}-\d{2})$/.exec(sh.getName());
      if (m && m[1] >= lo && m[1] <= hi) sheets.push(sh);
    });
  }
  collect(SpreadsheetApp.getActiveSpreadsheet());
  if (isArchivedYear_(year)) { var ar = archiveSS_(year); if (ar) collect(ar); }
  var recs = [];
  sheets.forEach(function(sh) {
    readRowsAt_(sh, findRowsByValue_(sh, 5, regNo), 14).forEach(function(r) {
      recs.push({date: fmt(r[1]), type: (r[7] || "").toString(), period: parseInt(r[8], 10) || 0, status: (r[11] || "").toString(), recordedBy: r[9], markedBy: r[12] || ""});
    });
  });
  recs.sort(function(a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : a.period - b.period); });
  var gone = recs.filter(function(x) { return x.status === "gone"; }).length;
  return {year: year, archived: isArchivedYear_(year), sheetsScanned: sheets.length, records: recs, gone: gone};
}
function doGetStudentYearHistory(p, cb) {
  try {
    var regNo = (p.regNo || "").toString().trim();
    if (!regNo) return wrap(cb, {status: "error", message: "Reg No आवश्यक आहे."});
    var e = hsAuth_(p, regNo); if (e) return wrap(cb, {status: "error", code: "forbidden", message: e});
    if (p.meta === "1") {
      var st = scholarFindStudent_(regNo), student;
      if (st) student = {status: "active", regNo: st.regNo, fullName: st.fullName, iyatta: st.iyatta, tukdi: st.tukdi, acYear: st.acYear, rollNo: st.rollNo || ""};
      else {
        var po = hsPassedOut_(regNo);
        student = po ? {status: "passedout", regNo: regNo, fullName: po.fullName, iyatta: po.iyatta, tukdi: po.tukdi, acYear: po.acYear} : {status: "unknown", regNo: regNo};
      }
      return wrap(cb, {status: "ok", student: student, years: hsYearList_(), current: currentAcYear_()});
    }
    var year = (p.year || "").toString().trim();
    if (!/^\d{4}-\d{2}$/.test(year)) return wrap(cb, {status: "error", message: "वर्ष YYYY-YY स्वरूपात हवे."});
    if (isArchivedYear_(year) && !archiveSS_(year)) return wrap(cb, {status: "error", code: "archive_missing", message: "📦 " + year + " ची Archive फाइल उघडता आली नाही — रिकामे दाखवत नाही. Archive फाइल/परवानगी तपासा."});
    var part0 = (p.part === "el") ? "el" : "core";
    var hsCk = isArchivedYear_(year) ? "hs_" + archCacheVer_() + "_" + rosterVer_() + "_" + part0 + "_" + year + "_" + regNo.toLowerCase().replace(/[^a-z0-9_-]/g, "_") : "";   // V19.57
    if (hsCk) { var hh = cacheGetGz_(hsCk); if (hh) { try { var ho2 = JSON.parse(hh); ho2.cached = true; return wrap(cb, ho2); } catch (eH2) {} } }
    var res;
    if ((p.part || "core") === "el") res = hsYearEL_(regNo, year);
    else {
      var passed = scholarFindStudent_(regNo) ? null : hsPassedOut_(regNo);
      res = hsYearCore_(regNo, year, passed);
    }
    res.status = "ok"; res.part = part0;
    if (hsCk) cachePutGz_(hsCk, JSON.stringify(res));
    return wrap(cb, res);
  } catch (err) {
    return wrap(cb, {status: "error", message: err.toString()});
  }
}

// =====================================================================
// ===== V19.57 — मोठे Cache (gzip+base64, तुकड्यांत), Archive आरोग्य तपासणी, Backup-गेट, Archive फाइलची प्रत =====
// =====================================================================
// CacheService ची 100KB/key मर्यादा टाळण्यासाठी: gzip → base64 → ९०,००० अक्षरांचे तुकडे. फक्त Archive झालेल्या (न बदलणाऱ्या) वर्षांसाठी वापरतो.
function cacheGetGz_(key) {
  try {
    var c = CacheService.getScriptCache(), head = c.get(key + "#n");
    if (!head) return null;
    var n = parseInt(head, 10), keys = [];
    for (var i = 0; i < n; i++) keys.push(key + "#" + i);
    var got = c.getAll(keys), b64 = "";
    for (var j = 0; j < n; j++) { var part = got[key + "#" + j]; if (!part) return null; b64 += part; }
    return Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(b64), "application/x-gzip")).getDataAsString();
  } catch (e) { return null; }
}
function cachePutGz_(key, str, ttl) {
  try {
    var b64 = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(str, "text/plain")).getBytes());
    var CH = 90000, n = Math.ceil(b64.length / CH);
    if (n > 20) return false;   // ~१.८ MB पेक्षा मोठे — cache करत नाही
    var o = {};
    for (var i = 0; i < n; i++) o[key + "#" + i] = b64.substr(i * CH, CH);
    o[key + "#n"] = String(n);
    CacheService.getScriptCache().putAll(o, ttl || 21600);
    return true;
  } catch (e) { return false; }
}
function archCacheVer_() { return PropertiesService.getScriptProperties().getProperty("ARCH_CACHE_VER") || "0"; }
function archCacheBump_() { PropertiesService.getScriptProperties().setProperty("ARCH_CACHE_VER", String(Date.now())); }

// Archive / नवे-वर्ष करण्यापूर्वी ताजा Backup हवा (शेवटचा यशस्वी Backup ४८ तासांच्या आत). Super ने जाणीवपूर्वक पुढे जायचे असेल तर ackNoBackup=1.
function backupStaleErr_(d) {
  if ((d.ackNoBackup || "") === "1") return "";
  var last = null;
  try { last = JSON.parse(PropertiesService.getScriptProperties().getProperty("LAST_BACKUP") || "null"); } catch (e) {}
  var t = (last && last.ok && last.time) ? new Date(last.time).getTime() : 0;
  if (t && (Date.now() - t) <= 48 * 3600 * 1000) return "";
  return "⚠️ ताजा Backup सापडला नाही" + (t ? " (शेवटचा यशस्वी Backup " + Math.round((Date.now() - t) / 3600000) + " तासांपूर्वी)" : " (एकही यशस्वी Backup नाही)") + ". आधी Backup घ्या, किंवा जाणीवपूर्वक पुढे जा.";
}
function doBackupArchiveFile(d) {
  if (d.requesterRole !== "super") return {status:"error", message:"अधिकार फक्त Super Master ला आहे."};
  var year = (d.year || "").toString().trim();
  if (!/^\d{4}-\d{2}$/.test(year) || !isArchivedYear_(year)) return {status:"error", message:"हे Archive झालेले वर्ष नाही."};
  var id = PropertiesService.getScriptProperties().getProperty("ARCHIVE_ID_" + year);
  if (!id) return {status:"error", message:"📦 " + year + " च्या Archive फाइलची नोंद (ID) सापडली नाही."};
  try {
    var stamp = Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyy-MM-dd_HHmm");
    var file = DriveApp.getFileById(id);
    var copy = file.makeCopy("SGS_Archive_" + year + "_ARCHIVECOPY_" + stamp, getBackupFolder_());   // स्वयंचलित pruning नावातील "_BACKUP_" वर चालते; ही प्रत त्यात येत नाही
    return {rowIndex: 0, mode: "updated", count: 1, ref: "backupArchiveFile " + year, extra: {name: copy.getName(), url: copy.getUrl()}};
  } catch (err) {
    return {status:"error", message:"प्रत बनवता आली नाही: " + err.toString()};
  }
}
function doGetArchiveHealth(p, cb) {
  try {
    var e = archAuth_(p); if (e) return wrap(cb, {status: "error", code: "forbidden", message: e});
    var props = PropertiesService.getScriptProperties(), bk = getBackupSpreadsheetIds_();
    var year = (p.year || "").toString().trim();
    if (!year) {   // यादी: कोणतीही फाइल उघडत नाही
      var yrs = archivedYears_(), all = props.getProperties(), orphans = [];
      Object.keys(all).forEach(function(k) { if (k.indexOf("ARCHIVE_ID_") === 0) { var y = k.slice(11); if (yrs.indexOf(y) === -1) orphans.push(y); } });
      return wrap(cb, {status: "ok", years: yrs.map(function(y) { var id = props.getProperty("ARCHIVE_ID_" + y); return {year: y, hasId: !!id, inBackupList: !!id && bk.indexOf(id) !== -1}; }), orphanIds: orphans});
    }
    if (!/^\d{4}-\d{2}$/.test(year)) return wrap(cb, {status: "error", message: "वर्ष YYYY-YY स्वरूपात हवे."});
    var id2 = props.getProperty("ARCHIVE_ID_" + year);
    var out = {status: "ok", year: year, hasId: !!id2, inBackupList: !!id2 && bk.indexOf(id2) !== -1, opened: false, problems: [], warnings: []};
    // मुख्य फाइलमध्ये त्या वर्षाच्या Sheets अजून राहिल्या आहेत का
    var left = [];
    SpreadsheetApp.getActiveSpreadsheet().getSheets().forEach(function(sh) { if (sheetYearOf_(sh.getName()) === year) left.push(sh.getName()); });
    out.leftoverInMain = left;
    if (left.length) out.warnings.push("मुख्य फाइलमध्ये या वर्षाच्या " + left.length + " Sheets अजून आहेत (Archive अर्धवट किंवा हेतुपुरस्सर).");
    if (!id2) { out.problems.push("Archive फाइलची नोंद (ARCHIVE_ID_" + year + ") नाही."); out.ok = false; return wrap(cb, out); }
    var ar;
    try { ar = SpreadsheetApp.openById(id2); out.opened = true; }
    catch (eo) { out.problems.push("Archive फाइल उघडता आली नाही: " + eo.toString()); out.ok = false; return wrap(cb, out); }
    var names = ar.getSheets().map(function(sh) { return sh.getName(); });
    var groups = {};
    names.forEach(function(n) { var m = /^([A-Za-z]+)_/.exec(n); var g = m ? m[1] : n; groups[g] = (groups[g] || 0) + 1; });
    out.sheetCount = names.length; out.groups = groups;
    var ys = acYearStart_(year), missing = [];
    for (var i = 0; i < 12; i++) { var m2 = 6 + i, yy = ys; if (m2 > 12) { m2 -= 12; yy = ys + 1; } var key = yy + "_" + ("0" + m2).slice(-2); if (names.indexOf("Attendance_" + key) === -1) missing.push(yy + "-" + ("0" + m2).slice(-2)); }
    out.attendanceMissingMonths = missing;
    if (missing.length === 12) out.warnings.push("हजेरीच्या एकही महिन्याची Sheet नाही.");
    else if (missing.length) out.warnings.push("हजेरी Sheet नसलेले महिने: " + missing.join(", ") + " (त्या महिन्यात हजेरी नसेल तर ठीक).");
    var rows = {};
    ["Fees", "FeesSummary", "Transport", "Diary", "Scholarship"].forEach(function(b) {
      var sh = ar.getSheetByName(b + "_" + year);
      rows[b] = sh ? Math.max(0, sh.getLastRow() - 1) : null;
    });
    out.rows = rows;
    if (rows.Fees === null) out.warnings.push("Fees_" + year + " नाही.");
    if (!names.length) out.problems.push("Archive फाइलमध्ये एकही Sheet नाही.");
    try { out.lastUpdated = DriveApp.getFileById(id2).getLastUpdated().toISOString(); } catch (eL) {}
    try { out.url = ar.getUrl(); } catch (eU) {}
    if (!out.inBackupList) out.warnings.push("ही Archive फाइल स्वयंचलित Backup यादीत नाही — एकदाची प्रत बनवा.");
    out.ok = out.problems.length === 0;
    return wrap(cb, out);
  } catch (err) {
    return wrap(cb, {status: "error", message: err.toString()});
  }
}

// =====================================================================
// ===== V19.59 — LC पानावर Reg No टाकल्यावर "LC" Sheet मधील पूर्वीची नोंद शोधून LC विशेष माहिती आपोआप भरणे =====
// • शोध Student ID/Reg No स्तंभ (३) वर TextFinder ने — पूर्ण Sheet वाचत नाही. एकाच Reg No ला अनेक नोंदी असू शकतात
//   (प्रत्येक Save नवी ओळ) → सर्वात शेवटची (खालची) ओळ वापरतो; एकूण नोंदी संख्या सांगतो. फक्त वाचन — काहीही लिहीत/तयार करत नाही.
// • अधिकार: Token असल्यास फक्त super/master (LC पान तेवढ्यांनाच आहे). Token नसलेला जुना Login = पूर्वीसारखाच (सुरक्षा-टप्प्यात संपेल).
// =====================================================================
function lcCellText_(v) { return (v === null || v === undefined) ? "" : (fmt(v) || "").toString().trim(); }
function doGetLCByReg(p, cb) {
  try {
    if (p._authed && !isMasterOrClerk_(p.requesterRole)) return wrap(cb, {status: "error", code: "forbidden", message: "LC माहिती पाहण्याचा अधिकार Super / Master / लिपिक यांना आहे."});
    var keys = [], seen = {};
    [p.regNo, p.studentId].forEach(function(k) { k = (k || "").toString().trim(); if (k && !seen[k.toLowerCase()]) { seen[k.toLowerCase()] = 1; keys.push(k); } });
    if (!keys.length) return wrap(cb, {status: "error", message: "Reg No आवश्यक आहे."});
    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("LC");
    if (!sh || sh.getLastRow() < 2) return wrap(cb, {status: "ok", found: false, count: 0});
    var rowsSeen = {}, all = [];
    keys.forEach(function(k) { findRowsByValue_(sh, 3, k).forEach(function(r) { if (!rowsSeen[r]) { rowsSeen[r] = 1; all.push(r); } }); });
    if (!all.length) return wrap(cb, {status: "ok", found: false, count: 0});
    var last = Math.max.apply(null, all);
    var r = readRowsAt_(sh, [last], LC_HEADERS.length)[0], t = lcCellText_;
    var data = {admissionDate: t(r[12]), admissionClass: t(r[13]), lcLeaveDate: t(r[14]), lcLeaveClass: t(r[15]), classStartDate: t(r[16]),
      lcNo: t(r[17]), lcDate: t(r[18]), conduct: t(r[19]), progress: t(r[20]), stxt75: t(r[21]), stxt76: t(r[22]), remarks: t(r[23]),
      medium: t(r[24]), nextSchool: t(r[25]), lcCount: t(r[26]), feeStatus: t(r[27]),
      stxt60: t(r[28]), stxt61: t(r[29]), stxt62: t(r[30]), stxt63: t(r[31]), stxt67: t(r[32]), stxt68: t(r[33]), stxt69: t(r[34]), stxt70: t(r[35]), nationalityType: t(r[36]),
      approvedBy: t(r[37]), approvedRole: t(r[38]), approvedAt: t(r[39]), issuedBy: t(r[40])};
    return wrap(cb, {status: "ok", found: true, count: all.length, serial: t(r[1]), timestamp: t(r[0]), data: data});
  } catch (err) {
    return wrap(cb, {status: "error", message: err.toString()});
  }
}

// =====================================================================
// ===== LC APPROVAL WORKFLOW (लिपिक Save → Super / Master / वर्गशिक्षक Approval → Issue LC) =====
// =====================================================================
function getLcRequestSheet_(create) {
  if (create) return getOrCreateSheet("LC_Requests", LC_REQUEST_HEADERS);
  return SpreadsheetApp.getActiveSpreadsheet().getSheetByName("LC_Requests");
}

function countLcRequestStats_(iyatta, tukdi) {
  var pending = 0, approved = 0;
  try {
    var sh = getLcRequestSheet_(false);
    if (!sh || sh.getLastRow() < 2) return {pending: 0, approved: 0};
    var rows = sh.getRange(2, 1, sh.getLastRow() - 1, LC_REQUEST_HEADERS.length).getValues();
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (!r[0]) continue;
      if (iyatta && String(r[7] || "").trim() !== iyatta) continue;
      if (tukdi && String(r[8] || "").trim() !== tukdi) continue;
      var st = String(r[9] || "").trim().toLowerCase();
      if (st === "pending") pending++;
      else if (st === "approved") approved++;
    }
  } catch (e) {}
  return {pending: pending, approved: approved};
}

function lcRequestRowToObj_(r) {
  var formObj = {};
  try {
    var rawJson = (r[17] || "").toString().trim();
    if (rawJson) formObj = JSON.parse(rawJson);
  } catch (e) {}
  return {
    requestId: String(r[0] || ""),
    timestamp: String(r[1] || ""),
    createdBy: String(r[2] || ""),
    createdRole: String(r[3] || ""),
    regNo: String(r[4] || ""),
    studentId: String(r[5] || ""),
    fullName: String(r[6] || ""),
    iyatta: String(r[7] || ""),
    tukdi: String(r[8] || ""),
    status: String(r[9] || "Pending"),
    approvedBy: String(r[10] || ""),
    approvedRole: String(r[11] || ""),
    approvedAt: String(r[12] || ""),
    approvalRemark: String(r[13] || ""),
    issuedSerial: String(r[14] || ""),
    issuedAt: String(r[15] || ""),
    issuedBy: String(r[16] || ""),
    form: formObj
  };
}

function resolveStudentClassForLc_(regNo, studentId, fallbackIyatta, fallbackTukdi, fallbackName) {
  var out = {
    iyatta: String(fallbackIyatta || "").trim(),
    tukdi: String(fallbackTukdi || "").trim(),
    fullName: String(fallbackName || "").trim(),
    regNo: String(regNo || "").trim(),
    studentId: String(studentId || "").trim()
  };
  try {
    var list = getRosterCached_("", "", false).data || [];
    var rKey = out.regNo.toLowerCase();
    var sKey = out.studentId.toLowerCase();
    for (var i = 0; i < list.length; i++) {
      var st = list[i];
      var sr = String(st.regNo || "").trim().toLowerCase();
      var ss = String(st.studentId || "").trim().toLowerCase();
      if ((rKey && sr === rKey) || (sKey && ss === sKey)) {
        if (st.iyatta) out.iyatta = String(st.iyatta).trim();
        if (st.tukdi !== undefined && st.tukdi !== null && String(st.tukdi).trim() !== "") out.tukdi = String(st.tukdi).trim();
        if (st.fullName) out.fullName = String(st.fullName).trim();
        if (st.regNo) out.regNo = String(st.regNo).trim();
        if (st.studentId) out.studentId = String(st.studentId).trim();
        break;
      }
    }
  } catch (e) {}
  return out;
}

function resolveUserDisplayName_(username) {
  var u = String(username || "").trim();
  if (!u) return "";
  try {
    var uSh = getUsersSheet();
    if (uSh && uSh.getLastRow() > 1) {
      var rows = uSh.getRange(2, 1, uSh.getLastRow() - 1, 5).getValues();
      for (var i = 0; i < rows.length; i++) {
        if (String(rows[i][0] || "").trim().toLowerCase() === u.toLowerCase()) {
          var lbl = String(rows[i][3] || "").trim();
          return lbl ? (lbl + " (" + u + ")") : u;
        }
      }
    }
  } catch (e) {}
  return u;
}

function doSaveLcRequest(d) {
  var role = normRole_(d.requesterRole);
  if (d._authed && !isMasterOrClerk_(role)) {
    return {status:"error", code:"forbidden", message:"LC विनंती जतन करण्याचा अधिकार Super / Master / लिपिक (Certificate User) यांना आहे."};
  }
  var payload = {};
  if (d.payloadJson) {
    try { payload = JSON.parse(d.payloadJson); } catch (e) { payload = {}; }
  }
  var regNo = String(d.stxt1 || d.regNo || payload.stxt1 || payload.regNo || "").trim();
  var studentId = String(d.studentId || payload.studentId || "").trim();
  var fullName = String(d.firstName || d.fullName || payload.firstName || payload.fullName || "").trim();
  if (!fullName) {
    return {status:"error", message:"विद्यार्थ्याचे संपूर्ण नाव आवश्यक आहे."};
  }
  var mergedForm = {
    stxt1: regNo,
    studentId: studentId,
    firstName: fullName,
    gender: String(d.gender || payload.gender || ""),
    dob: String(d.dob || payload.dob || ""),
    dobWords: String(d.dobWords || payload.dobWords || ""),
    iyatta: String(d.iyatta || payload.iyatta || ""),
    tukdi: String(d.tukdi || payload.tukdi || ""),
    religion: String(d.religion || payload.religion || ""),
    caste: String(d.caste || payload.caste || ""),
    subcaste: String(d.subcaste || payload.subcaste || ""),
    motherName: String(d.motherName || payload.motherName || ""),
    birthPlace: String(d.birthPlace || payload.birthPlace || ""),
    prevSchool: String(d.prevSchool || payload.prevSchool || ""),
    aadhar: String(d.aadhar || payload.aadhar || ""),
    pen: String(d.pen || payload.pen || ""),
    bookNo: String(d.bookNo || payload.bookNo || ""),
    nationality: String(d.nationality || payload.nationality || "भारतीय"),
    motherTongue: String(d.motherTongue || payload.motherTongue || "मराठी"),
    admissionDate: String(d.admissionDate || payload.admissionDate || ""),
    admissionClass: String(d.admissionClass || payload.admissionClass || ""),
    lcLeaveDate: String(d.lcLeaveDate || payload.lcLeaveDate || ""),
    lcLeaveClass: String(d.lcLeaveClass || payload.lcLeaveClass || ""),
    classStartDate: String(d.classStartDate || payload.classStartDate || ""),
    lcDate: String(d.lcDate || payload.lcDate || ""),
    conduct: String(d.conduct || payload.conduct || "चांगली"),
    progress: String(d.progress || payload.progress || "चांगली"),
    stxt75: String(d.stxt75 || payload.stxt75 || ""),
    stxt76: String(d.stxt76 || payload.stxt76 || ""),
    remarks: String(d.remarks || payload.remarks || ""),
    medium: String(d.medium || payload.medium || ""),
    nextSchool: String(d.nextSchool || payload.nextSchool || ""),
    lcCount: String(d.lcCount || payload.lcCount || "1"),
    feeStatus: String(d.feeStatus || payload.feeStatus || ""),
    stxt60: String(d.stxt60 || payload.stxt60 || ""),
    stxt61: String(d.stxt61 || payload.stxt61 || ""),
    stxt62: String(d.stxt62 || payload.stxt62 || ""),
    stxt63: String(d.stxt63 || payload.stxt63 || ""),
    stxt67: String(d.stxt67 || payload.stxt67 || ""),
    stxt68: String(d.stxt68 || payload.stxt68 || ""),
    stxt69: String(d.stxt69 || payload.stxt69 || ""),
    stxt70: String(d.stxt70 || payload.stxt70 || ""),
    nationalityType: String(d.nationalityType || payload.nationalityType || "जन्माने")
  };
  // Never store a pre-generated LC serial in draft request
  mergedForm.lcNo = "";

  var resolved = resolveStudentClassForLc_(regNo, studentId, mergedForm.iyatta || mergedForm.lcLeaveClass, mergedForm.tukdi, fullName);
  mergedForm.stxt1 = resolved.regNo || regNo;
  mergedForm.studentId = resolved.studentId || studentId;
  mergedForm.firstName = resolved.fullName || fullName;
  mergedForm.iyatta = resolved.iyatta || mergedForm.iyatta;
  mergedForm.tukdi = resolved.tukdi || mergedForm.tukdi;

  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    lockWaitTimed_(lock, 20000); locked = true;
    var sh = getLcRequestSheet_(true);
    var reqId = String(d.requestId || "").trim();
    var rowNum = reqId ? findRowByKey(sh, 1, reqId) : 0;
    var ts = istTimestamp_();
    var creator = resolveUserDisplayName_(d.requesterUser) || role || "cert";
    var payloadStr = JSON.stringify(mergedForm);

    if (rowNum) {
      var existing = sh.getRange(rowNum, 1, 1, LC_REQUEST_HEADERS.length).getValues()[0];
      var curStatus = String(existing[9] || "").trim();
      if (curStatus === "Issued") {
        return {status:"error", message:"हा LC आधीच Issue झाला आहे (लि.स.क्र. " + (existing[14] || "") + "). नवीन LC साठी Clear करून नवीन माहिती भरा."};
      }
      var updatedRow = [
        existing[0], ts, existing[2] || creator, existing[3] || role,
        mergedForm.stxt1, mergedForm.studentId, mergedForm.firstName,
        mergedForm.iyatta, mergedForm.tukdi,
        "Pending", "", "", "", "", "", "", "", payloadStr
      ];
      sh.getRange(rowNum, 1, 1, LC_REQUEST_HEADERS.length).setValues([updatedRow]);
      var objU = lcRequestRowToObj_(updatedRow);
      return {
        rowIndex: rowNum,
        mode: "updated",
        serial: String(existing[0]),
        ref: mergedForm.stxt1 + " " + mergedForm.firstName,
        extra: {request: objU},
        message: "✅ LC माहिती अपडेट होऊन परवानगीसाठी पाठवली (Request ID: " + existing[0] + "). परवानगी मिळाल्यानंतर 'Issue LC' सक्रिय होईल."
      };
    }

    var newReqId = "LCR" + Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyyMMddHHmmss") + Math.floor(100 + Math.random() * 900);
    var newRow = [
      newReqId, ts, creator, role,
      mergedForm.stxt1, mergedForm.studentId, mergedForm.firstName,
      mergedForm.iyatta, mergedForm.tukdi,
      "Pending", "", "", "", "", "", "", "", payloadStr
    ];
    ensureRows_(sh, sh.getLastRow() + 1);
    sh.appendRow(newRow);
    var objN = lcRequestRowToObj_(newRow);
    return {
      rowIndex: sh.getLastRow(),
      mode: "created",
      serial: newReqId,
      ref: mergedForm.stxt1 + " " + mergedForm.firstName,
      extra: {request: objN},
      message: "✅ LC माहिती Save झाली! Super Master / Master / वर्गशिक्षक (" + (mergedForm.iyatta || "—") + " " + (mergedForm.tukdi || "") + ") यांच्या परवानगीसाठी पाठवली."
    };
  } catch (err) {
    return {status:"error", message:err.toString()};
  } finally {
    if (locked) try { lock.releaseLock(); } catch (e) {}
  }
}

function doGetLcRequests(p, cb) {
  try {
    var role = normRole_(p.requesterRole);
    if (p._authed && !isMasterOrClerk_(role) && role !== "teacher") {
      return wrap(cb, {status:"error", code:"forbidden", message:"LC परवानगी यादी पाहण्याचा अधिकार Super / Master / लिपिक / वर्गशिक्षकांना आहे."});
    }
    var statusFilter = String(p.status || "").trim().toLowerCase();
    var tc = (role === "teacher") ? scholarClassOf_(p._tClass) : null;
    if (role === "teacher" && (!tc || !tc.iyatta)) {
      return wrap(cb, {status:"ok", data:[], pendingCount:0, approvedCount:0, myClassLabel:""});
    }

    var sh = getLcRequestSheet_(false);
    var out = [];
    if (sh && sh.getLastRow() > 1) {
      var rows = sh.getRange(2, 1, sh.getLastRow() - 1, LC_REQUEST_HEADERS.length).getValues();
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        if (!r[0]) continue;
        if (role === "teacher") {
          var rIya = String(r[7] || "").trim();
          var rTuk = String(r[8] || "").trim();
          if (rIya !== tc.iyatta) continue;
          if (tc.tukdi && rTuk && rTuk !== tc.tukdi) continue;
        }
        var obj = lcRequestRowToObj_(r);
        if (statusFilter && statusFilter !== "all" && obj.status.toLowerCase() !== statusFilter) continue;
        out.push(obj);
      }
    }
    var prio = {pending: 0, approved: 1, rejected: 2, issued: 3};
    out.sort(function(a, b) {
      var pa = prio[a.status.toLowerCase()]; if (pa === undefined) pa = 9;
      var pb = prio[b.status.toLowerCase()]; if (pb === undefined) pb = 9;
      if (pa !== pb) return pa - pb;
      return a.requestId > b.requestId ? -1 : 1;
    });
    var pendC = out.filter(function(x) { return x.status.toLowerCase() === "pending"; }).length;
    var appC = out.filter(function(x) { return x.status.toLowerCase() === "approved"; }).length;
    return wrap(cb, {
      status: "ok",
      data: out,
      pendingCount: pendC,
      approvedCount: appC,
      myClassLabel: tc ? (tc.iyatta + (tc.tukdi ? (" " + tc.tukdi) : "")) : ""
    });
  } catch (err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

function doReviewLcRequest(d) {
  var role = normRole_(d.requesterRole);
  if (!canApproveLcRole_(role)) {
    return {status:"error", code:"forbidden", message:"LC परवानगी देण्याचा अधिकार फक्त Super Master, Master किंवा संबंधित वर्गशिक्षकांना आहे. लिपिक (Certificate User) स्वतः परवानगी देऊ शकत नाहीत."};
  }
  var reqId = String(d.requestId || "").trim();
  var decision = String(d.decision || d.status || "").trim();
  if (decision.toLowerCase() === "approved" || decision.toLowerCase() === "approve") decision = "Approved";
  else if (decision.toLowerCase() === "rejected" || decision.toLowerCase() === "reject") decision = "Rejected";
  else return {status:"error", message:"RequestId व वैध निर्णय (Approved / Rejected) आवश्यक आहे."};
  if (!reqId) return {status:"error", message:"RequestId आवश्यक आहे."};

  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    lockWaitTimed_(lock, 20000); locked = true;
    var sh = getLcRequestSheet_(false);
    if (!sh || sh.getLastRow() < 2) return {status:"error", message:"LC परवानगी विनंती सापडली नाही."};
    var rowNum = findRowByKey(sh, 1, reqId);
    if (!rowNum) return {status:"error", message:"LC विनंती सापडली नाही (" + reqId + ")."};
    var row = sh.getRange(rowNum, 1, 1, LC_REQUEST_HEADERS.length).getValues()[0];
    if (String(row[9] || "").trim() === "Issued") {
      return {status:"error", message:"हा LC आधीच Issue झाला आहे (लि.स.क्र. " + (row[14] || "") + ")."};
    }
    if (role === "teacher") {
      var tc = scholarClassOf_(d._tClass);
      if (!tc.iyatta) return {status:"error", code:"forbidden", message:"तुमच्या User ला वर्ग नेमलेला नाही."};
      var rIya = String(row[7] || "").trim();
      var rTuk = String(row[8] || "").trim();
      if (rIya !== tc.iyatta || (tc.tukdi && rTuk && rTuk !== tc.tukdi)) {
        return {status:"error", code:"forbidden", message:"आपण फक्त स्वतःच्या वर्गाच्या (" + tc.iyatta + " " + tc.tukdi + ") विद्यार्थ्यांच्या LC ला परवानगी देऊ शकता."};
      }
    }
    var approverName = resolveUserDisplayName_(d.requesterUser) || (role === "teacher" ? "वर्ग शिक्षक" : role);
    var approvedAt = istTimestamp_();
    var remark = String(d.remark || d.remarks || "").trim();
    row[9] = decision;
    row[10] = approverName;
    row[11] = role;
    row[12] = approvedAt;
    row[13] = remark;
    sh.getRange(rowNum, 1, 1, LC_REQUEST_HEADERS.length).setValues([row]);
    var obj = lcRequestRowToObj_(row);
    var msg = decision === "Approved"
      ? ("✅ LC परवानगी मंजूर झाली! (" + approverName + ") — आता लिपिक 'Issue LC' करून क्रमांक काढू शकतात.")
      : ("❌ LC विनंती नामंजूर केली (" + approverName + ").");
    return {
      rowIndex: rowNum,
      mode: "updated",
      serial: reqId,
      ref: reqId + ":" + decision,
      extra: {request: obj},
      message: msg
    };
  } catch (err) {
    return {status:"error", message:err.toString()};
  } finally {
    if (locked) try { lock.releaseLock(); } catch (e) {}
  }
}

function doIssueLcFromRequest(d) {
  var role = normRole_(d.requesterRole);
  if (d._authed && !isMasterOrClerk_(role)) {
    return {status:"error", code:"forbidden", message:"LC Issue करण्याचा अधिकार Super / Master / लिपिक यांना आहे."};
  }
  var reqId = String(d.requestId || "").trim();
  if (!reqId) return {status:"error", message:"RequestId आवश्यक आहे. प्रथम LC माहिती Save करा आणि परवानगी घ्या."};

  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    lockWaitTimed_(lock, 25000); locked = true;
    var reqSh = getLcRequestSheet_(false);
    if (!reqSh || reqSh.getLastRow() < 2) return {status:"error", message:"LC विनंती सापडली नाही."};
    var rowNum = findRowByKey(reqSh, 1, reqId);
    if (!rowNum) return {status:"error", message:"LC विनंती सापडली नाही (" + reqId + ")."};
    var reqRow = reqSh.getRange(rowNum, 1, 1, LC_REQUEST_HEADERS.length).getValues()[0];
    var statusNow = String(reqRow[9] || "").trim();
    if (statusNow === "Issued") {
      return {status:"error", message:"हा LC आधीच Issue झाला आहे (लि.स.क्र. " + (reqRow[14] || "") + ")."};
    }
    if (statusNow === "Rejected") {
      return {status:"error", code:"rejected", message:"ही LC विनंती नामंजूर आहे (" + (reqRow[10] || "") + "). कृपया माहिती दुरुस्त करून पुन्हा Save करा."};
    }
    var appBy = String(reqRow[10] || "").trim();
    var appRole = String(reqRow[11] || "").trim();
    var appAt = String(reqRow[12] || "").trim();
    if (statusNow !== "Approved") {
      if (role === "super" || role === "master") {
        appBy = resolveUserDisplayName_(d.requesterUser) || role;
        appRole = role;
        appAt = istTimestamp_();
      } else {
        return {
          status: "error",
          code: "approval_required",
          message: "⏳ अद्याप Super Master / Master / वर्गशिक्षक यांची परवानगी मिळालेली नाही. परवानगी मिळाल्यानंतरच 'Issue LC' व क्रमांक तयार होईल."
        };
      }
    }

    var form = {};
    try { form = JSON.parse(String(reqRow[17] || "{}")); } catch (e) { form = {}; }
    if (d.payloadJson) {
      try {
        var latestP = JSON.parse(d.payloadJson);
        Object.keys(latestP).forEach(function(k) {
          if (k !== "lcNo" && latestP[k] !== undefined && latestP[k] !== null) form[k] = latestP[k];
        });
      } catch (e2) {}
    }

    var lcSh = getOrCreateSheet("LC", LC_HEADERS);
    var lcSerial = getNextSerial(lcSh);
    var issuedAt = istTimestamp_();
    var issuedBy = resolveUserDisplayName_(d.requesterUser) || role;
    var lcRow = [
      issuedAt,
      lcSerial,
      form.stxt1 || reqRow[4] || "",
      form.firstName || reqRow[6] || "",
      form.gender || "",
      form.dob || "",
      form.dobWords || "",
      form.iyatta || reqRow[7] || "",
      form.religion || "",
      form.caste || "",
      form.nationality || "भारतीय",
      form.motherTongue || "मराठी",
      form.admissionDate || "",
      form.admissionClass || "",
      form.lcLeaveDate || "",
      form.lcLeaveClass || "",
      form.classStartDate || "",
      String(lcSerial),
      form.lcDate || todayStr(),
      form.conduct || "चांगली",
      form.progress || "चांगली",
      form.stxt75 || "",
      form.stxt76 || "",
      form.remarks || "",
      form.medium || "",
      form.nextSchool || "",
      form.lcCount || "1",
      form.feeStatus || "",
      form.stxt60 || "",
      form.stxt61 || "",
      form.stxt62 || "",
      form.stxt63 || "",
      form.stxt67 || "",
      form.stxt68 || form.lcLeaveDate || "",
      form.stxt69 || "",
      form.stxt70 || "",
      form.nationalityType || "जन्माने",
      appBy,
      appRole,
      appAt,
      issuedBy
    ];
    var wRes = writeRow(lcSh, 0, lcRow);

    form.lcNo = String(lcSerial);
    reqRow[9] = "Issued";
    reqRow[10] = appBy;
    reqRow[11] = appRole;
    reqRow[12] = appAt;
    reqRow[14] = String(lcSerial);
    reqRow[15] = issuedAt;
    reqRow[16] = issuedBy;
    reqRow[17] = JSON.stringify(form);
    reqSh.getRange(rowNum, 1, 1, LC_REQUEST_HEADERS.length).setValues([reqRow]);
    var objOut = lcRequestRowToObj_(reqRow);

    return {
      rowIndex: wRes.rowIndex,
      mode: "issued",
      serial: String(lcSerial),
      ref: "LC#" + lcSerial + " (" + (reqRow[6] || "") + ")",
      extra: {request: objOut},
      message: "✅ LC Issue झाला! (लि.स.क्र. " + lcSerial + ") | मंजुरी: " + appBy + " — आता Print / PDF / Word उपलब्ध आहे."
    };
  } catch (err) {
    return {status:"error", message:err.toString()};
  } finally {
    if (locked) try { lock.releaseLock(); } catch (e) {}
  }
}

// =====================================================================
// ===== V19.60 — (१) बदलांचा इतिहास (Audit)  (२) डेटा तपासणी  (३) वर्ष-अखेर पूर्वतपासणी  (४) Sheet क्षमता  (५) वेळ-मोजणी =====
// सर्व नवे वाचन-action फक्त वाचतात. एकमेव नवे लिखाण: Student_Audit (Students update/upsert वर, try/catch मध्ये — Save कधीही अडवत नाही).
// =====================================================================
var AUDIT_HEADERS = ["Timestamp", "User", "Role", "RegNo", "Action", "Field", "Old", "New"];
function auditNorm_(v) {
  if (v === null || v === undefined) return "";
  if (Object.prototype.toString.call(v) === "[object Date]") return fmt(v) || "";
  return String(v).trim();
}
function auditShow_(field, v) {
  if (!v) return "";   // V19.61: फोन क्रमांक मास्क करत नाही (मालकाचा निर्णय); फक्त आधार मास्क
  if (field === "Aadhar") return v.length > 4 ? "XXXX-XXXX-" + v.slice(-4) : v;   // आधार पूर्ण साठवत नाही
  return v.length > 160 ? v.slice(0, 157) + "…" : v;
}
function auditStudentChange_(oldRow, newRow, d, action) {
  var regNo = auditNorm_(newRow[2]), rows = [], ts = new Date().toLocaleString("en-IN");
  var user = d.auditUser || d.requesterUser || "", role = d.auditRole || d.requesterRole || "";
  if (!regNo) return;
  if (!oldRow) {
    rows.push([ts, user, role, regNo, action, "—", "", "नवीन विद्यार्थी नोंद"]);
  } else {
    for (var i = 1; i < MAIN_HEADERS.length; i++) {
      var a = auditNorm_(oldRow[i]), b = auditNorm_(newRow[i]);
      if (a === b) continue;
      rows.push([ts, user, role, regNo, action, MAIN_HEADERS[i], auditShow_(MAIN_HEADERS[i], a), auditShow_(MAIN_HEADERS[i], b)]);
    }
  }
  if (!rows.length) return;
  var sh = getOrCreateSheet("Student_Audit", AUDIT_HEADERS);
  ensureRows_(sh, sh.getLastRow() + rows.length);
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, AUDIT_HEADERS.length).setValues(rows);
}
function auditTimeText_(v) {
  if (Object.prototype.toString.call(v) === "[object Date]") { try { return Utilities.formatDate(v, "Asia/Kolkata", "dd/MM/yyyy HH:mm"); } catch (e) { return String(v); } }
  return (v === null || v === undefined) ? "" : String(v);
}
function authSuperMaster_(p, what) {
  if (!p._authed) return "Token सह Login आवश्यक आहे — कृपया पुन्हा Login करा.";
  if (!isMasterOrClerk_(p.requesterRole)) return what + " पाहण्याचा अधिकार Super / Master / लिपिक यांना आहे.";
  return "";
}
function authSuperOnly_(p, what) {
  if (!p._authed) return "Token सह Login आवश्यक आहे — कृपया पुन्हा Login करा.";
  if (p.requesterRole !== "super") return what + " पाहण्याचा अधिकार फक्त Super ला आहे.";
  return "";
}
function doGetStudentAudit(p, cb) {
  try {
    var e = authSuperMaster_(p, "बदलांचा इतिहास"); if (e) return wrap(cb, {status: "error", code: "forbidden", message: e});
    var regNo = (p.regNo || "").toString().trim();
    if (!regNo) return wrap(cb, {status: "error", message: "Reg No आवश्यक आहे."});
    var ss = SpreadsheetApp.getActiveSpreadsheet(), CAP = 300;
    // (१) फील्ड-स्तरीय बदल
    var changes = [], ash = ss.getSheetByName("Student_Audit");
    if (ash && ash.getLastRow() > 1) {
      readRowsAt_(ash, findRowsByValue_(ash, 4, regNo), AUDIT_HEADERS.length).forEach(function(r) {
        changes.push({time: auditTimeText_(r[0]), user: r[1], role: r[2], action: r[4], field: r[5], oldVal: r[6], newVal: r[7]});
      });
      changes.reverse();
    }
    // (२) Activity Log (कोणी कोणती कृती केली — फील्ड नाही) — शेवटचे १२ महिने
    var logs = [], names = [];
    ss.getSheets().forEach(function(sh) { var n = sh.getName(); if (/^Log_\d{4}_\d{2}$/.test(n)) names.push(n); });
    names.sort().reverse();
    names.slice(0, 12).forEach(function(n) {
      if (logs.length >= CAP) return;
      var sh = ss.getSheetByName(n), rs = readRowsAt_(sh, findRowsByValue_(sh, 5, regNo), 5);
      rs.reverse().forEach(function(r) { if (logs.length < CAP) logs.push({time: auditTimeText_(r[0]), user: r[1], role: r[2], action: r[3]}); });
    });
    if (!logMigrated_()) {
      var lg = ss.getSheetByName("Log");
      if (lg && lg.getLastRow() > 1) readRowsAt_(lg, findRowsByValue_(lg, 5, regNo), 5).reverse().forEach(function(r) { if (logs.length < CAP) logs.push({time: auditTimeText_(r[0]), user: r[1], role: r[2], action: r[3]}); });
    }
    // (३) वर्ग-बढती
    var promos = [], pl = ss.getSheetByName("PromotionLog");
    if (pl && pl.getLastRow() > 1) {
      readRowsAt_(pl, findRowsByValue_(pl, 3, regNo), PROMO_LOG_HEADERS.length).forEach(function(r) {
        promos.push({time: auditTimeText_(r[0]), from: (r[4] || "") + (r[5] ? "-" + r[5] : "") + " (" + (r[6] || "") + ")", to: (r[7] || "") + " (" + (r[8] || "") + ")", by: r[9], undone: (r[10] || "") === "Y"});
      });
      promos.reverse();
    }
    return wrap(cb, {status: "ok", regNo: regNo, hasAuditSheet: !!ash, changes: changes.slice(0, CAP), logs: logs, promotions: promos});
  } catch (err) {
    return wrap(cb, {status: "error", message: err.toString()});
  }
}

// ---------- डेटा तपासणी (Super) ----------
var DQ_TYPES = ["dup_reg", "dob_missing", "dob_invalid", "wa_missing", "wa_bad", "age_mismatch", "photo_missing"];
function dqParseDob_(v) {
  var s = (v === null || v === undefined) ? "" : String(v).trim();
  if (!s) return null;
  var m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s), y, mo, d;
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else { m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/.exec(s); if (!m) return null; d = +m[1]; mo = +m[2]; y = +m[3]; }
  var dt = new Date(y, mo - 1, d);
  return (dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d) ? dt : null;
}
function dqWaState_(v) {   // "ok" | "missing" | "bad"
  var raw = (v === null || v === undefined) ? "" : String(v).trim();
  if (!raw) return "missing";
  var dg = raw.replace(/\D/g, "");
  if (dg.length === 12 && dg.indexOf("91") === 0) dg = dg.slice(2);
  else if (dg.length === 11 && dg.charAt(0) === "0") dg = dg.slice(1);
  return (dg.length === 10 && /^[6-9]/.test(dg)) ? "ok" : "bad";
}
// परत: {byStudent: {key: [types]}, rows: [[type, regNo, name, cls, tukdi, roll, detail], ...]}
function dqCompute_(roster, ageTol) {
  var now = new Date(), maxYear = now.getFullYear() - 4, rows = [], by = {}, cnt = {};
  function add(st, type, detail) {
    rows.push([type, st.regNo, st.fullName, st.iyatta, st.tukdi, st.rollNo, detail]);
    var k = (st.regNo || "").toString().trim().toLowerCase() || ("#" + rows.length);
    (by[k] = by[k] || []).push(type);
  }
  var seen = {};
  roster.forEach(function(st) { var k = (st.regNo || "").toString().trim().toLowerCase(); if (k) (seen[k] = seen[k] || []).push(st); });
  roster.forEach(function(st) {
    var k = (st.regNo || "").toString().trim().toLowerCase();
    if (k && seen[k].length > 1) add(st, "dup_reg", "हा Reg No " + seen[k].length + " वेळा आहे (" + seen[k].map(function(x) { return (x.iyatta || "") + (x.tukdi ? "-" + x.tukdi : "") + " / " + (x.fullName || ""); }).join("; ") + ")");
    var dobRaw = (st.dob === null || st.dob === undefined) ? "" : String(st.dob).trim(), dob = dqParseDob_(dobRaw);
    if (!dobRaw) add(st, "dob_missing", "जन्मतारीख रिकामी");
    else if (!dob) add(st, "dob_invalid", "जन्मतारीख वाचता येत नाही: " + dobRaw);
    else if (dob.getFullYear() < 1995 || dob.getFullYear() > maxYear) add(st, "dob_invalid", "जन्मतारीख अशक्य वाटते: " + dobRaw);
    else {
      var cn = parseInt(String(st.iyatta || "").replace(/\D/g, ""), 10);
      if (cn >= 5 && cn <= 10) {
        var ys = acYearStart_(normAcYear_(st.acYear)), ref = new Date(ys, 5, 1);
        var age = ref.getFullYear() - dob.getFullYear() - ((ref.getMonth() < dob.getMonth() || (ref.getMonth() === dob.getMonth() && ref.getDate() < dob.getDate())) ? 1 : 0);
        var exp = cn + 5;
        if (Math.abs(age - exp) >= ageTol) add(st, "age_mismatch", "वय " + age + " (१ जून " + ys + " रोजी) — इयत्ता " + cn + " साठी अपेक्षित ≈ " + exp);
      }
    }
    var ws = dqWaState_(st.whatsappMobile);
    if (ws === "missing") add(st, "wa_missing", "WhatsApp क्रमांक रिकामा");
    else if (ws === "bad") add(st, "wa_bad", "WhatsApp क्रमांक १० अंकी वैध नाही: " + String(st.whatsappMobile));
    if (!String(st.photoUrl || "").trim()) add(st, "photo_missing", "फोटो नाही");
  });
  rows.forEach(function(r) { cnt[r[0]] = (cnt[r[0]] || 0) + 1; });
  return {byStudent: by, rows: rows, counts: cnt};
}
function doGetDataQuality(p, cb) {
  try {
    var e = authSuperOnly_(p, "डेटा तपासणी"); if (e) return wrap(cb, {status: "error", code: "forbidden", message: e});
    var tol = Math.max(1, parseInt(p.ageTol, 10) || 3);
    var roster = getRosterCached_("", "", false).data;
    var q = dqCompute_(roster, tol), type = (p.type || "").toString().trim();
    if (type) {
      if (DQ_TYPES.indexOf(type) === -1) return wrap(cb, {status: "error", message: "अज्ञात प्रकार."});
      var list = q.rows.filter(function(r) { return r[0] === type; }), LIM = 3000;
      list.sort(function(a, b) { return arClassCmp_(a[3], b[3]) || (String(a[4]) < String(b[4]) ? -1 : (String(a[4]) > String(b[4]) ? 1 : 0)) || ((parseInt(a[5], 10) || 0) - (parseInt(b[5], 10) || 0)); });
      return wrap(cb, {status: "ok", type: type, total: list.length, truncated: list.length > LIM, rows: list.slice(0, LIM)});
    }
    var byClass = {};
    roster.forEach(function(st) {
      var c = (st.iyatta || "—").toString(), o = byClass[c] || (byClass[c] = {cls: c, students: 0, withIssues: 0, byType: {}});
      o.students++;
      var k = (st.regNo || "").toString().trim().toLowerCase(), t = q.byStudent[k] || [];
      if (t.length) o.withIssues++;
    });
    q.rows.forEach(function(r) { var o = byClass[(r[3] || "—").toString()]; if (o) o.byType[r[0]] = (o.byType[r[0]] || 0) + 1; });
    var studentsWithIssues = Object.keys(q.byStudent).length;
    return wrap(cb, {status: "ok", total: roster.length, studentsWithIssues: studentsWithIssues, counts: q.counts, ageTol: tol,
      classes: Object.keys(byClass).map(function(k) { return byClass[k]; }).sort(function(a, b) { return arClassCmp_(a.cls, b.cls); })});
  } catch (err) {
    return wrap(cb, {status: "error", message: err.toString()});
  }
}

// ---------- वर्ष-अखेर पूर्वतपासणी (Super) — फक्त वाचन ----------
function doGetYearEndCheck(p, cb) {
  try {
    var e = authSuperOnly_(p, "वर्ष-अखेर पूर्वतपासणी"); if (e) return wrap(cb, {status: "error", code: "forbidden", message: e});
    var cur = currentAcYear_(), ss = SpreadsheetApp.getActiveSpreadsheet();
    var roster = getRosterCached_("", "", false).data;
    var dues = computeCarryDues_(cur), dueMap = {};
    dues.list.forEach(function(x) { dueMap[(x.regNo || "").toString().trim().toLowerCase()] = x.due; });
    // LC: सर्व नोंदी एकाच वाचनात (Student ID = स्तंभ ३, LC No = १८, LC Date = १९); प्रत्येक Reg No ची शेवटची नोंद
    var lcMap = {}, lcSh = ss.getSheetByName("LC");
    if (lcSh && lcSh.getLastRow() > 1) {
      lcSh.getRange(2, 1, lcSh.getLastRow() - 1, 19).getValues().forEach(function(r) {
        var k = (r[2] || "").toString().trim().toLowerCase(); if (!k) return;
        var o = lcMap[k] || (lcMap[k] = {n: 0}); o.n++; o.lcNo = lcCellText_(r[17]); o.lcDate = lcCellText_(r[18]);
      });
    }
    var q = dqCompute_(roster, 3), last = CLASS_ORDER_SRV[CLASS_ORDER_SRV.length - 1];
    var classes = {}, duesList = [], lcList = [], unknown = 0;
    roster.forEach(function(st) {
      var c = (st.iyatta || "").toString().trim(), k = (st.regNo || "").toString().trim().toLowerCase();
      var idx = CLASS_ORDER_SRV.indexOf(c);
      if (idx === -1) unknown++;
      var o = classes[c || "—"] || (classes[c || "—"] = {cls: c || "—", next: idx === -1 ? "?" : (idx === CLASS_ORDER_SRV.length - 1 ? "उत्तीर्ण / Pass-out" : CLASS_ORDER_SRV[idx + 1]), students: 0, withDues: 0, dueSum: 0, withLC: 0, lcPending: 0, withDqIssues: 0});
      o.students++;
      var d = dueMap[k] || 0; if (d > 0) { o.withDues++; o.dueSum += d; duesList.push([st.regNo, st.fullName, c, st.tukdi, st.rollNo, d]); }
      var lc = lcMap[k]; if (lc) { o.withLC++; lcList.push([st.regNo, st.fullName, c, st.tukdi, lc.lcNo, lc.lcDate, lc.n]); }
      else if (c === last) o.lcPending++;
      if (q.byStudent[k] && q.byStudent[k].length) o.withDqIssues++;
    });
    var list = Object.keys(classes).map(function(k) { return classes[k]; }).sort(function(a, b) { return arClassCmp_(a.cls, b.cls); });
    var tot = {students: roster.length, withDues: dues.list.length, dueSum: dues.total, withLC: lcList.length, lcPending: 0, withDqIssues: Object.keys(q.byStudent).length};
    list.forEach(function(c) { tot.lcPending += c.lcPending; });
    duesList.sort(function(a, b) { return arClassCmp_(a[2], b[2]) || (String(a[3]) < String(b[3]) ? -1 : (String(a[3]) > String(b[3]) ? 1 : 0)) || ((parseInt(a[4], 10) || 0) - (parseInt(b[4], 10) || 0)); });
    lcList.sort(function(a, b) { return arClassCmp_(a[2], b[2]) || (String(a[1]) < String(b[1]) ? -1 : 1); });
    var lastBk = null;
    try { lastBk = JSON.parse(PropertiesService.getScriptProperties().getProperty("LAST_BACKUP") || "null"); } catch (eB) {}
    var bkT = (lastBk && lastBk.ok && lastBk.time) ? new Date(lastBk.time).getTime() : 0;
    var warnings = [];
    if (!bkT || (Date.now() - bkT) > 48 * 3600 * 1000) warnings.push("ताजा Backup (४८ तासांतील) नाही — नवे वर्ष/Archive करण्याआधी Backup घ्या.");
    if (tot.lcPending > 0) warnings.push(last + " मध्ये " + tot.lcPending + " विद्यार्थ्यांची LC नोंद नाही (उत्तीर्ण होण्यापूर्वी LC लागेल).");
    var nonLast = 0; list.forEach(function(c) { if (c.cls !== last) nonLast += c.withLC; });
    if (nonLast > 0) warnings.push(last + " खेरीज इतर वर्गांत " + nonLast + " विद्यार्थ्यांची LC नोंद आहे — ते शाळा सोडून गेले असतील तर यादीतून काढायचे का ते तपासा.");
    if (tot.withDues > 0) warnings.push(tot.withDues + " विद्यार्थ्यांची थकबाकी (एकूण ₹" + Math.round(tot.dueSum) + ") नव्या वर्षात OPENING म्हणून पुढे जाईल.");
    if (tot.withDqIssues > 0) warnings.push(tot.withDqIssues + " विद्यार्थ्यांच्या नोंदीत डेटा-त्रुटी आहेत (डेटा तपासणी पाहा).");
    if (unknown > 0) warnings.push(unknown + " विद्यार्थ्यांचा वर्ग ओळखीच्या वर्गांत (" + CLASS_ORDER_SRV.join(", ") + ") नाही — बढतीत सुटतील.");
    return wrap(cb, {status: "ok", current: cur, suggestedNew: nextAcYear_(cur), lastClass: last, classes: list, total: tot, dues: duesList, lc: lcList, warnings: warnings,
      backup: {ok: !!(bkT && (Date.now() - bkT) <= 48 * 3600 * 1000), hoursAgo: bkT ? Math.round((Date.now() - bkT) / 3600000) : null}});
  } catch (err) {
    return wrap(cb, {status: "error", message: err.toString()});
  }
}

// ---------- Sheet क्षमता (१ कोटी cells मर्यादा) ----------
var SHEET_CELL_LIMIT = 10000000;
function sheetCapacityCompute_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), cur = currentAcYear_(), total = 0, per = [], byYear = {};
  ss.getSheets().forEach(function(sh) {
    var c = sh.getMaxRows() * sh.getMaxColumns(), n = sh.getName(), y = sheetYearOf_(n);
    total += c; per.push({name: n, cells: c});
    if (y && acYearStart_(y) < acYearStart_(cur) && !isArchivedYear_(y)) byYear[y] = (byYear[y] || 0) + c;
  });
  per.sort(function(a, b) { return b.cells - a.cells; });
  var pct = Math.round(total * 1000 / SHEET_CELL_LIMIT) / 10;
  return {total: total, limit: SHEET_CELL_LIMIT, pct: pct, level: total >= SHEET_CELL_LIMIT * 0.85 ? "high" : (total >= SHEET_CELL_LIMIT * 0.70 ? "warn" : "ok"), sheets: ss.getSheets().length,
    top: per.slice(0, 12), archivable: Object.keys(byYear).sort().map(function(y) { return {year: y, cells: byYear[y]}; })};
}
function doGetSheetCapacity(p, cb) {
  try {
    var e = authSuperMaster_(p, "Sheet क्षमता"); if (e) return wrap(cb, {status: "error", code: "forbidden", message: e});
    var key = "sheetcap_v1", c = CacheService.getScriptCache(), hit = (p.nocache === "1") ? null : c.get(key);
    if (hit) { try { var o = JSON.parse(hit); o.cached = true; o.status = "ok"; return wrap(cb, o); } catch (eH) {} }
    var res = sheetCapacityCompute_();
    try { c.put(key, JSON.stringify(res), 600); } catch (eP) {}
    res.status = "ok";
    return wrap(cb, res);
  } catch (err) {
    return wrap(cb, {status: "error", message: err.toString()});
  }
}
// Editor मधून Run करा: क्षमता Log मध्ये. ≥ ८५% असेल तर (दिवसातून एकदाच) ईमेल.
function checkSheetCapacity() {
  var r = sheetCapacityCompute_();
  var msg = "Sheet क्षमता: " + r.pct + "% (" + r.total + " / " + r.limit + " cells), Sheets: " + r.sheets + " → " + (r.level === "ok" ? "✅ ठीक" : (r.level === "warn" ? "⚠️ ७०% ओलांडले" : "❌ ८५% ओलांडले — Archive करा"));
  Logger.log(msg);
  return msg;
}
function capacityDailyCheck() {
  var r = sheetCapacityCompute_();
  if (r.level !== "high") return r;
  var props = PropertiesService.getScriptProperties(), today = Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyy-MM-dd");
  if (props.getProperty("LAST_CAP_ALERT") === today) return r;
  try {
    var to = props.getProperty("BACKUP_ALERT_EMAIL") || ""; if (!to) { try { to = Session.getEffectiveUser().getEmail(); } catch (e0) {} }
    if (to) MailApp.sendEmail(to, "⚠️ SGS School System — Sheet क्षमता " + r.pct + "%", "मुख्य Spreadsheet मध्ये " + r.total + " / " + r.limit + " cells (" + r.pct + "%) वापरले आहेत.\n\nजुने वर्ष Archive करा (Super Admin → वर्ष-व्यवस्थापन).");
    props.setProperty("LAST_CAP_ALERT", today);
  } catch (e) {}
  return r;
}
function setupCapacityWatchTrigger() {   // एकदा Run करा — रोज सकाळी तपासणी
  ScriptApp.getProjectTriggers().forEach(function(t) { if (t.getHandlerFunction() === "capacityDailyCheck") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("capacityDailyCheck").timeBased().everyDays(1).atHour(7).create();
  return "रोज सकाळी ७ ला Sheet क्षमता तपासणी सुरू केली.";
}

// ---------- वेळ-मोजणी (Editor मधून Run करा) — २,५०० विद्यार्थी लक्ष्यासाठी ----------
function diagCall_(label, fn, p) {
  var t0 = Date.now(), o = {label: label, ms: 0, size: 0, status: "", note: ""};
  try {
    var r = fn(p, null);
    o.ms = Date.now() - t0;
    var txt = (r && r.getContent) ? r.getContent() : JSON.stringify(r);
    o.size = txt.length;
    var j = JSON.parse(txt); o.status = j.status || "";
    if (j.cached) o.note = "cached";
    if (j.status !== "ok") o.note = (o.note + " " + (j.message || "")).trim();
  } catch (e) { o.ms = Date.now() - t0; o.status = "EXC"; o.note = String(e); }
  return o;
}
function diagTimings() {
  var started = Date.now(), cur = currentAcYear_(), res = [];
  var now = new Date(), month = Utilities.formatDate(now, "Asia/Kolkata", "yyyy-MM");
  var base = {_authed: true, requesterRole: "super", requesterUser: "diag"};
  function P(x) { var o = {}, k; for (k in base) o[k] = base[k]; for (k in x) o[k] = x[k]; return o; }
  var t0 = Date.now(); var fresh = buildRoster_("", ""); res.push({label: "विद्यार्थी-यादी बांधणे (Cache शिवाय, " + fresh.length + " विद्यार्थी)", ms: Date.now() - t0, size: 0, status: "ok", note: ""});
  t0 = Date.now(); getRosterCached_("", "", false); res.push({label: "विद्यार्थी-यादी (Cache सह)", ms: Date.now() - t0, size: 0, status: "ok", note: ""});
  var sample = fresh[0] || {regNo: "", iyatta: "", tukdi: ""};
  res.push(diagCall_("getClassStudents (एक वर्ग)", doGetClassStudents, P({iyatta: sample.iyatta, tukdi: sample.tukdi})));
  res.push(diagCall_("getAttendanceOverview (" + month + ")", doGetAttendanceOverview, P({month: month})));
  res.push(diagCall_("getFees (संपूर्ण शाळा)", doGetFees, P({})));
  res.push(diagCall_("getScholarship (" + cur + ")", doGetScholarship, P({year: cur})));
  res.push(diagCall_("getLCByReg", doGetLCByReg, P({regNo: sample.regNo})));
  res.push(diagCall_("getDataQuality", doGetDataQuality, P({})));
  res.push(diagCall_("getYearEndCheck", doGetYearEndCheck, P({})));
  res.push(diagCall_("getSheetCapacity (Cache शिवाय)", doGetSheetCapacity, P({nocache: "1"})));
  res.push(diagCall_("getStudentAudit", doGetStudentAudit, P({regNo: sample.regNo})));
  [cur].concat(archivedYears_()).forEach(function(y) {
    res.push(diagCall_("इतिहास core " + y, doGetStudentYearHistory, P({regNo: sample.regNo, year: y, part: "core"})));
    res.push(diagCall_("इतिहास el " + y, doGetStudentYearHistory, P({regNo: sample.regNo, year: y, part: "el"})));
  });
  archivedYears_().forEach(function(y) {
    res.push(diagCall_("Archive अहवाल फी " + y, doGetArchiveReport, P({year: y, section: "fees"})));
    res.push(diagCall_("Archive अहवाल फी " + y + " (पुन्हा — Cache)", doGetArchiveReport, P({year: y, section: "fees"})));
  });
  var lines = res.map(function(r) {
    var flag = r.status !== "ok" ? "❌" : (r.ms > 30000 ? "❌ खूप धीमे" : (r.ms > 8000 ? "⚠️ धीमे" : "✅"));
    return flag + "  " + r.ms + " ms  |  " + Math.round(r.size / 1024) + " KB  |  " + r.label + (r.note ? "  [" + r.note + "]" : "");
  });
  var summary = "वेळ-मोजणी (" + cur + ", एकूण " + (Date.now() - started) + " ms)\n" + lines.join("\n") +
    "\n\nटीप: ८ से. पेक्षा जास्त = वापरकर्त्याला जाणवते; Apps Script ची कमाल मर्यादा ~६ मिनिटे. पहिली (cold) विनंती नेहमी जास्त वेळ घेते — दुसऱ्यांदा चालवून तुलना करा.";
  Logger.log(summary);
  return summary;
}

// ----- Fees (टप्प्याटप्प्याने जमा होणारी रक्कम — प्रत्येक एन्ट्री ही एक जमा नोंद, त्या क्षणापर्यंतच्या
//        cumulative TotalFee/FeePaid/PendingFee सह लॉग केली जाते — V19.33) -----
function doSaveFees(d) {
  try {
    if (!isMasterOrClerk_(d.requesterRole) && d.requesterRole !== "teacher") {
      return {status:"error", message:"Fees माहिती Save करण्याचा अधिकार Super Master / Master / लिपिक / Class Teacher ला आहे."};
    }
    // Class Teacher फक्त स्वतःच्या वर्गाच्याच विद्यार्थ्यांची Fees नोंद करू शकतो
    if (d.requesterRole === "teacher") {
      var tIyatta = (d.teacherIyatta||"").toString().trim();
      var tTukdi = (d.teacherTukdi||"").toString().trim();
      if ((d.iyatta||"").toString().trim() !== tIyatta || (d.tukdi||"").toString().trim() !== tTukdi) {
        return {status:"error", message:"आपण फक्त स्वतःच्या वर्गाच्याच विद्यार्थ्यांची Fees नोंद करू शकता."};
      }
    }
    var amount = parseFloat(d.amountPaid)||0;
    if (amount <= 0) return {status:"error", message:"जमा रक्कम बरोबर टाका."};
    var archErrFee = archivedWriteError_(normAcYear_(d.acYear)); if (archErrFee) return {status:"error", message: archErrFee};   // V19.53
    feesEnsureMigrated_();
    var feeLock = LockService.getScriptLock();
    lockWaitTimed_(feeLock, 20000);
    try {
      // V19.42: वार्षिक "Fees_<वर्ष>" (प्रत्येक जमा नोंद) + "FeesSummary_<वर्ष>" (प्रत्येक विद्यार्थ्याची एक ओळ) — जमा रक्कम सारांशातून मिळते, मोठी Sheet वाचावी लागत नाही
      var year = normAcYear_(d.acYear);
      var ev = feesEventSheet_(year, true);
      var sum = feesSummaryEnsure_(year) || feesSummarySheet_(year, true);
      var sumRow = findRowByKey(sum, 1, (d.regNo||"").toString().trim());
      ensureCols_(sum, 12);
      var prev = sumRow ? sum.getRange(sumRow, 1, 1, 12).getValues()[0] : null;
      var prevPaid = prev ? (parseFloat(prev[6]) || 0) : 0;
      var openingDue = prev ? (parseFloat(prev[11]) || 0) : 0;
      var totalFee = getTotalFeePerStudent();
      var feePaid = prevPaid + amount;
      var pendingFee = Math.max(0, openingDue + totalFee - feePaid);
      var nowStr = new Date().toLocaleString("en-IN");
      ev.appendRow([nowStr, d.regNo||"", d.studentId||"", d.fullName||"", d.iyatta||"", d.tukdi||"", year, totalFee, feePaid, pendingFee, d.enteredBy||""]);
      var sRow = [d.regNo||"", d.studentId||"", d.fullName||"", d.iyatta||"", d.tukdi||"", year, feePaid, nowStr, amount,
        (prev ? (parseInt(prev[9], 10) || 0) : 0) + 1, d.enteredBy||"", openingDue];
      if (sumRow) sum.getRange(sumRow, 1, 1, 12).setValues([sRow]); else sum.appendRow(sRow);
      return {rowIndex: ev.getLastRow(), mode:"created", ref: d.fullName||d.regNo||""};
    } finally { feeLock.releaseLock(); }
  } catch(err) {
    return {status:"error", message:err.toString()};
  }
}

function doGetFees(p, cb) {
  try {
    feesEnsureMigrated_();
    var total = getTotalFeePerStudent();
    if (p.totalOnly === "1") return wrap(cb, {status:"ok", data: [], totalFeePerStudent: total});   // फक्त "एकूण फी" हवी असल्यास काहीही वाचत नाही
    var regNo = (p.regNo||"").toString().trim().toLowerCase();
    var iyatta = (p.iyatta||"").toString().trim();
    var tukdi = (p.tukdi||"").toString().trim();
    var accErr = feeAccessErr_(p, regNo); if (accErr) return wrap(cb, {status:"error", code:"forbidden", message: accErr});   // V19.54
    if (p.yearsOnly === "1") return wrap(cb, {status:"ok", data: [], years: feeYearList_(), currentYear: currentAcYear_()});   // V19.54: Profile चे वर्ष-dropdown
    var year = normAcYear_(p.acYear);
    var out = [];
    if (regNo) {
      // एका विद्यार्थ्याचा जमा-इतिहास (प्रत्येक installment) — फक्त त्याच्या ओळी वाचल्या जातात
      var ev = findYearSheet_("Fees", year);          // चालू फाइल, नसेल तर त्या वर्षाची Archive फाइल
      var fArch = isArchivedYear_(year);
      if (fArch && !ev && !archiveSS_(year)) return wrap(cb, {status:"error", code:"archive_missing", message:"📦 " + year + " ची Archive फाइल उघडता आली नाही — रिकामे दाखवत नाही. Archive फाइल/परवानगी तपासा."});   // V19.54
      var openingH = 0;
      if (ev) {
        readRowsAt_(ev, findRowsByValue_(ev, 2, regNo), 11).forEach(function(r) {
          if ((r[10] || "").toString() === "OPENING") { openingH += parseFloat(r[9]) || 0; return; }
          out.push({date:fmt(r[0])||r[0], regNo:r[1], studentId:r[2], fullName:r[3], iyatta:r[4], tukdi:r[5],
            acYear:r[6], totalFee:r[7], feePaid:r[8], pendingFee:r[9], updatedBy:r[10]});
        });
      }
      // V19.54: त्या वर्षाची एकूण फी = त्या वर्षातील सर्वात अलीकडच्या जमा-नोंदीतील TotalFee (सध्याचे Setting नव्हे). नोंदच नसेल तर सध्याचे Setting — तसे स्पष्ट सांगतो.
      var haveRow = out.length > 0;
      var yearTotal = haveRow ? (parseFloat(out[out.length - 1].totalFee) || total) : total;
      var paidNow = haveRow ? (parseFloat(out[out.length - 1].feePaid) || 0) : 0;
      var fRes = {status:"ok", data: [], totalFeePerStudent: total, openingDue: openingH,
        acYear: year, yearTotalFee: yearTotal, totalFeeAssumed: !haveRow && year !== currentAcYear_(),
        balance: Math.max(0, openingH + yearTotal - paidNow)};
      out.reverse();   // नवीन-ते-जुने
      fRes.data = out;
      if (fArch) fRes.archived = true;
      return wrap(cb, fRes);
    } else {
      // वर्ग / संपूर्ण शाळा: प्रत्येक विद्यार्थ्याची सर्वात अलीकडची (cumulative) नोंद — सारांश Sheet मधून
      var classSet = null;
      if (iyatta || tukdi) {
        classSet = {};
        getRosterCached_(iyatta, tukdi, false).data.forEach(function(st) { classSet[(st.regNo || "").toString().trim().toLowerCase()] = st; });
      }
      feesSummaryRows_(year).forEach(function(r) {
        var key = (r[0]||"").toString().trim().toLowerCase();
        if (classSet && !classSet[key]) return;
        var cur = classSet ? classSet[key] : null;
        var paid = parseFloat(r[6]) || 0, opening = parseFloat(r[11]) || 0;
        out.push({date:(r[7]||"").toString(), regNo:r[0], studentId:r[1], fullName:r[2], iyatta: cur ? cur.iyatta : r[3], tukdi: cur ? cur.tukdi : r[4],
          acYear:r[5], totalFee:total, feePaid:paid, openingDue:opening, pendingFee:Math.max(0, opening + total - paid), updatedBy:r[10]});
      });
    }
    return wrap(cb, {status:"ok", data: out, totalFeePerStudent: total});
  } catch(err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

// ----- विद्यार्थी Delete करणे — पूर्ण माहिती आधी DeletedStudents Sheet मध्ये जतन करूनच (V19.32) -----
function doDeleteStudent(p, cb) {
  try {
    if (!isMasterOrClerk_(p.requesterRole)) {
      return wrap(cb, {status:"error", message:"विद्यार्थी Delete करण्याचा अधिकार Super Master / Master / लिपिक यांना आहे."});
    }
    var regNo = (p.regNo||"").toString().trim();
    if (!regNo) return wrap(cb, {status:"error", message:"Reg No आवश्यक आहे."});
    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Students");
    if (!sh) return wrap(cb, {status:"error", message:"Students sheet सापडली नाही."});
    var rowToWrite = findRowByKey(sh, 3, regNo); // कॉलम C = Reg No
    if (!rowToWrite) return wrap(cb, {status:"error", message:"हा Reg No असलेला विद्यार्थी सापडला नाही."});

    var rowData = sh.getRange(rowToWrite, 1, 1, 31).getValues()[0];
    backupDeleted_("Students", MAIN_HEADERS, [rowData], p.requesterUser || "", "विद्यार्थी Delete");   // V19.40: SGS_Deleted_Backup मध्ये (अपयश आल्यास मुख्य फाइलमध्ये)

    sh.deleteRow(rowToWrite);
    markStudentsBulkChange_();
    invalidateRosterCache_();
    auditApply_(p, "deleteStudent", [{reg: regNo, field: "—", old: "नोंद हटवली: " + auditNorm_(rowData[10]) + " (" + auditNorm_(rowData[6]) + " " + auditNorm_(rowData[7]) + ") — प्रत SGS_Deleted_Backup मध्ये", nw: ""}]);   // V19.61
    logAudit(p.requesterUser, p.requesterRole, "deleteStudent", regNo);
    return wrap(cb, {status:"ok", regNo: regNo});
  } catch(err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

// ----- वर्ग/तुकडी बदल — मेंटेनन्स (V19.20) -----
function doUpdateClassDivision(d) {
  try {
    if (!isMasterOrClerk_(d.requesterRole) && d.requesterRole !== "teacher") {
      return {status:"error", message:"अधिकार नाही."};
    }
    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Students");
    if (!sh) return {status:"error", message:"Students sheet सापडली नाही."};
    var rowToWrite = findRowByKey(sh, 3, d.regNo); // कॉलम C = Reg No
    if (!rowToWrite) return {status:"error", message:"विद्यार्थी सापडला नाही."};
    var curIyatta = sh.getRange(rowToWrite, 7).getValue().toString().trim();
    var curTukdi = sh.getRange(rowToWrite, 8).getValue().toString().trim();
    if (d.requesterRole === "teacher") {
      var tIyatta = (d.teacherIyatta||"").toString().trim();
      if (curIyatta !== tIyatta) {
        return {status:"error", message:"हा विद्यार्थी आपल्या वर्गाचा नाही."};
      }
      if ((d.iyatta||"").toString().trim() !== curIyatta) {
        return {status:"error", message:"Class Teacher फक्त तुकडी बदलू शकतो, वर्ग नाही."};
      }
    }
    sh.getRange(rowToWrite, 7, 1, 2).setValues([[d.iyatta||"", d.tukdi||""]]);
    recordStudentDelta_([d.regNo]);
    return {rowIndex: rowToWrite, mode:"updated", ref: d.regNo||"",
      oldIyatta: curIyatta, oldTukdi: curTukdi,
      auditChanges: [{reg: d.regNo, field: "Class", old: curIyatta, nw: d.iyatta||""}, {reg: d.regNo, field: "Division", old: curTukdi, nw: d.tukdi||""}]};   // V19.61
  } catch(err) {
    return {status:"error", message:err.toString()};
  }
}

// ===== शाळेची एकूण फी ठरवणे — फक्त Super Master / Master (Maintenance पान) =====
function doSaveTotalFee(d) {
  try {
    if (!isMasterOrClerk_(d.requesterRole)) {
      return {status:"error", message:"एकूण फी ठरवण्याचा अधिकार Super Master / Master / लिपिक यांना आहे."};
    }
    var amount = parseFloat(d.totalFee);
    if (isNaN(amount) || amount <= 0) {
      return {status:"error", message:"एकूण फीची रक्कम बरोबर टाका (0 पेक्षा जास्त)."};
    }
    var oldAmount = getTotalFeePerStudent();
    PropertiesService.getScriptProperties().setProperty('TOTAL_FEE_PER_STUDENT', String(amount));
    return {rowIndex: 0, mode: "updated", ref: "TotalFee:" + amount, oldTotalFee: oldAmount, newTotalFee: amount};
  } catch(err) {
    return {status:"error", message:err.toString()};
  }
}

// ----- सांख्यिकी अहवाल — एकाच call मध्ये सर्व माहिती एकत्र (Performance — V19.21) -----
function statsAge(dobStr, asOfStr) {
  if (!dobStr) return null;
  var d = new Date(dobStr);
  if (isNaN(d.getTime())) return null;
  var asOf = new Date(asOfStr);
  var age = asOf.getFullYear() - d.getFullYear();
  var mo = asOf.getMonth() - d.getMonth();
  if (mo < 0 || (mo === 0 && asOf.getDate() < d.getDate())) age--;
  return age;
}

function doGetStatsReport(p, cb) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var today = fmt(new Date());
    var asOf = (p.asOfDate || "2026-09-30").toString();
    var classMap = {};

    var stSh = ss.getSheetByName("Students");
    if (stSh && stSh.getLastRow() > 1) {
      var rows = stSh.getRange(2, 1, stSh.getLastRow()-1, 31).getValues();
      for (var i=0;i<rows.length;i++) {
        var r = rows[i];
        if (!r[10] && !r[2]) continue;
        var iyatta = (r[6]||"").toString().trim();
        var tukdi = (r[7]||"").toString().trim();
        var key = iyatta + "|" + tukdi;
        if (!classMap[key]) classMap[key] = {
          iyatta: iyatta, tukdi: tukdi, total: 0, absent: 0, fees: 0,
          female: {}, male: {}, ageCounts: {}
        };
        var c = classMap[key];
        c.total++;
        var gender = r[12];
        var cat = (r[29]||"").toString().trim();
        var minority = (r[30]||"").toString().trim().toLowerCase();
        var bucket = gender === "Female" ? c.female : (gender === "Male" ? c.male : null);
        if (bucket) {
          if (CATEGORY_LIST_SRV.indexOf(cat) !== -1) bucket[cat] = (bucket[cat]||0) + 1;
          if (minority === "yes") bucket.Minority = (bucket.Minority||0) + 1;
        }
        var age = statsAge(fmt(r[16]), asOf);
        if (age !== null) c.ageCounts[age] = (c.ageCounts[age]||0) + 1;
      }
    }

    var attRows = readAttendanceDateRows_(today);
    for (var j=0;j<attRows.length;j++) {
      var ar = attRows[j];
      if (fmt(ar[1]) !== today) continue;
      var key2 = (ar[2]||"").toString().trim() + "|" + (ar[3]||"").toString().trim();
      if (classMap[key2]) classMap[key2].absent++;
    }

    // Fees sheet मध्ये आता प्रत्येक installment ला cumulative FeePaid असतो, त्यामुळे सरळ बेरीज न करता
    // प्रत्येक विद्यार्थ्याची फक्त सर्वात अलीकडची (शेवटची) नोंद घ्यावी लागते, मगच वर्गनिहाय बेरीज करायची
    feesEnsureMigrated_();
    feesSummaryRows_(currentAcYear_()).forEach(function(fr) {      // V19.42: चालू वर्षाच्या FeesSummary मधून (प्रत्येक विद्यार्थ्याची एक ओळ)
      var key3 = (fr[3]||"").toString().trim() + "|" + (fr[4]||"").toString().trim();
      if (classMap[key3]) classMap[key3].fees += parseFloat(fr[6]) || 0;
    });

    var classes = Object.keys(classMap).map(function(k){ return classMap[k]; });
    classes.sort(function(a,b){
      var ka = a.iyatta+"|"+a.tukdi, kb = b.iyatta+"|"+b.tukdi;
      return ka < kb ? -1 : (ka > kb ? 1 : 0);
    });
    return wrap(cb, {status:"ok", classes: classes, today: today, asOfDate: asOf, categoryList: CATEGORY_LIST_SRV});
  } catch(err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

// ----- विद्यार्थ्याचे WhatsApp Mobile + इतर Mobile (Class Teacher entry) -----
function doSaveStudentContact(d) {
  try {
    var sh = getOrCreateSheet("StudentContacts", CONTACTS_HEADERS);
    var rowToWrite = findRowByKey(sh, 2, d.regNo);
    var oldC = null;
    if (rowToWrite) { try { oldC = sh.getRange(rowToWrite, 1, 1, CONTACTS_HEADERS.length).getValues()[0]; } catch (eOc) {} }   // V19.61: Audit साठी
    var row = [new Date().toLocaleString("en-IN"), d.regNo||"", d.studentId||"", d.fullName||"",
      d.iyatta||"", d.tukdi||"", d.whatsappMobile||"", d.otherMobile||"", d.updatedBy||""];
    var res = writeRow(sh, rowToWrite, row);
    res.ref = d.fullName||d.regNo||"";
    res.auditChanges = [   // V19.61: फोन क्रमांक पूर्ण (मास्क नाही)
      {reg: d.regNo, field: "WhatsApp Mobile No", old: oldC ? oldC[6] : "", nw: row[6]},
      {reg: d.regNo, field: "Alternate Mobile No", old: oldC ? oldC[7] : "", nw: row[7]}];
    return res;
  } catch(err) {
    return {status:"error", message:err.toString()};
  }
}

function doGetStudentContacts(p, cb) {
  try {
    var regNo = (p.regNo||"").toString().trim().toLowerCase();
    var iyatta = (p.iyatta||"").toString().trim();
    var tukdi = (p.tukdi||"").toString().trim();
    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("StudentContacts");
    var out = [];
    if (sh && sh.getLastRow() > 1) {
      var rows = sh.getRange(2,1,sh.getLastRow()-1,9).getValues();
      for (var i=0;i<rows.length;i++) {
        var r = rows[i];
        if (regNo && (r[1]||"").toString().trim().toLowerCase() !== regNo) continue;
        if (!regNo && iyatta && (r[4]||"").toString().trim() !== iyatta) continue;
        if (!regNo && tukdi && (r[5]||"").toString().trim() !== tukdi) continue;
        out.push({regNo:r[1], studentId:r[2], fullName:r[3], iyatta:r[4], tukdi:r[5], whatsappMobile:r[6], otherMobile:r[7], updatedBy:r[8]});
      }
    }
    return wrap(cb, {status:"ok", data: out});
  } catch(err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

// ----- Class Teacher's student list (filtered by their assigned class) — V19.35: CacheService सह -----
var ROSTER_CACHE_TTL = 600; // सेकंद (१० मिनिटे) — कोणतीही Student-बदल Save झाल्यास Cache आपोआप रद्द होतो

function rosterVer_() {
  try {
    var c = CacheService.getScriptCache();
    var v = c.get("roster_ver");
    if (!v) { v = String(Date.now()); c.put("roster_ver", v, 21600); }
    return v;
  } catch (e) { return "0"; }
}
function invalidateRosterCache_() {
  try { CacheService.getScriptCache().put("roster_ver", String(Date.now()), 21600); } catch (e) {}
}
function dashVer_() {
  try {
    var c = CacheService.getScriptCache();
    var v = c.get("dash_ver");
    if (!v) { v = String(Date.now()); c.put("dash_ver", v, 21600); }
    return v;
  } catch (e) { return "0"; }
}
function invalidateDashCache_() {
  try { CacheService.getScriptCache().put("dash_ver", String(Date.now()), 21600); } catch (e) {}
}
// V19.57: gzip + base64 (cacheGetGz_/cachePutGz_) वर आधारित. आधी: ३०,००० अक्षरे × १२ तुकडे = ३,६०,००० अक्षरांची मर्यादा होती;
// प्रत्यक्ष विद्यार्थी-यादी (२,१२२ विद्यार्थी) ६,५६,८५८ अक्षरांची असल्याने ती Cache होतच नव्हती व प्रत्येक विनंतीत Students Sheet वाचली जात होती.
// नवे key-नाव ("z:" उपसर्ग) असल्याने जुन्या स्वरूपातील नोंदी फक्त miss होतात — कोणताही गोंधळ नाही. Signature तोच (वस्तू आत, वस्तू बाहेर).
function cacheGetBig_(key) {
  var s = cacheGetGz_("z:" + key);
  if (s === null || s === undefined) return null;
  try { return JSON.parse(s); } catch (e) { return null; }
}
function cachePutBig_(key, obj, ttl) {
  try { cachePutGz_("z:" + key, JSON.stringify(obj), ttl); } catch (e) {}
}

function buildRoster_(iyatta, tukdi) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Students");
  var out = [];
  if (sh && sh.getLastRow() > 1) {
    var rows = sh.getRange(2,1,sh.getLastRow()-1,31).getValues();
    for (var i=0;i<rows.length;i++) {
      var r = rows[i];
      if (!r[10] && !r[2]) continue;
      if (iyatta && (r[6]||"").toString().trim() !== iyatta) continue;
      if (tukdi && (r[7]||"").toString().trim() !== tukdi) continue;
      out.push({
        regNo:r[2], studentId:r[3], acYear:r[1], pen:r[8], rollNo:r[9], fullName:r[10],
        motherName:r[11], gender:r[12], dob:fmt(r[16]), contact:r[24], address:r[25], photoUrl:r[26],
        whatsappMobile:r[27]||"", alternateMobile:r[28]||"",
        category:(r[29]||"").toString().trim(), minority:(r[30]||"").toString().trim(),
        iyatta:r[6], tukdi:r[7]
      });
    }
  }
  out.sort(function(a,b){ return (parseInt(a.rollNo,10)||0) - (parseInt(b.rollNo,10)||0); });
  return out;
}

function getRosterCached_(iyatta, tukdi, noCache) {
  var key = "roster_" + rosterVer_() + "_" + encodeURIComponent(iyatta + "|" + tukdi);
  if (!noCache) {
    var hit = cacheGetBig_(key);
    if (hit) return {data: hit, cached: true};
  }
  var data = buildRoster_(iyatta, tukdi);
  cachePutBig_(key, data, ROSTER_CACHE_TTL);
  return {data: data, cached: false};
}

function doGetClassStudents(p, cb) {
  try {
    var iyatta = (p.iyatta||"").toString().trim();
    var tukdi = (p.tukdi||"").toString().trim();
    var res = getRosterCached_(iyatta, tukdi, p.nocache === "1");
    return wrap(cb, {status:"ok", data: res.data, cached: res.cached});
  } catch(err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

// ----- Notice Board साठी वर्ग-तुकडी यादी — Students sheet मध्ये प्रत्यक्षात असलेल्या इयत्ता-तुकडी जोड्या (V19.34) -----
function doGetClassList(p, cb) {
  try {
    var clKey = "classlist_" + rosterVer_();
    var clHit = cacheGetBig_(clKey);
    if (clHit) return wrap(cb, {status:"ok", data: clHit, cached: true});
    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Students");
    var out = [];
    var seen = {};
    if (sh && sh.getLastRow() > 1) {
      var rows = sh.getRange(2, 7, sh.getLastRow()-1, 2).getValues(); // कॉलम G=Class, H=Division
      for (var i=0;i<rows.length;i++) {
        var iyatta = (rows[i][0]||"").toString().trim();
        var tukdi = (rows[i][1]||"").toString().trim();
        if (!iyatta) continue;
        var key = iyatta + "|" + tukdi;
        if (seen[key]) continue;
        seen[key] = true;
        out.push({iyatta: iyatta, tukdi: tukdi});
      }
    }
    out.sort(function(a,b){
      var ka = a.iyatta+"|"+a.tukdi, kb = b.iyatta+"|"+b.tukdi;
      return ka < kb ? -1 : (ka > kb ? 1 : 0);
    });
    cachePutBig_(clKey, out, ROSTER_CACHE_TTL);
    return wrap(cb, {status:"ok", data: out});
  } catch(err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

// ----- आज वाढदिवस असलेले विद्यार्थी — संपूर्ण शाळेतील (Super Master / Master Dashboard — V19.34) -----
function doGetTodayBirthdays(p, cb) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var today = fmt(new Date());
    var todayMD = today.slice(5); // MM-DD
    var todayYear = new Date().getFullYear();
    var sh = ss.getSheetByName("Students");
    var out = [];
    if (sh && sh.getLastRow() > 1) {
      var rows = sh.getRange(2, 1, sh.getLastRow()-1, 31).getValues();
      for (var i=0;i<rows.length;i++) {
        var r = rows[i];
        if (!r[10] && !r[2]) continue; // रिकामी row वगळा
        var dobStr = fmt(r[16]);
        if (!dobStr || dobStr.slice(5) !== todayMD) continue;
        var birthYear = parseInt(dobStr.slice(0,4), 10);
        var age = !isNaN(birthYear) ? (todayYear - birthYear) : null;
        out.push({
          iyatta: r[6], tukdi: r[7], regNo: r[2], studentId: r[3], rollNo: r[9],
          fullName: r[10], dob: dobStr, age: age,
          whatsappMobile: r[27]||"", alternateMobile: r[28]||"", contact: r[24]||"",
          photoUrl: r[26]||""
        });
      }
    }
    out.sort(function(a,b){
      var ka = (a.iyatta||"").toString()+"|"+(a.tukdi||"").toString();
      var kb = (b.iyatta||"").toString()+"|"+(b.tukdi||"").toString();
      return ka < kb ? -1 : (ka > kb ? 1 : 0);
    });
    return wrap(cb, {status:"ok", data: out, today: today});
  } catch(err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

// ----- Combined Teacher Dashboard (V19.35: Roster Cache + महिनावार Attendance) -----
function doGetTeacherDashboard(p, cb) {
  try {
    var iyatta = (p.iyatta||"").toString().trim();
    var tukdi = (p.tukdi||"").toString().trim();
    var date = (p.date||todayStr()).toString().trim();
    // V19.43: थोड्या वेळासाठी Cache (हजेरी Save / विद्यार्थी बदल झाल्यास आपोआप रद्द)
    var ckey = "tdash_" + encodeURIComponent(iyatta + "|" + tukdi) + "_" + date + "_" + attVer_() + "_" + rosterVer_() + "_" + dashVer_();
    if (p.nocache !== "1") { var hit = cacheGetBig_(ckey); if (hit) { hit.cached = true; return wrap(cb, hit); } }
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    var roster = getRosterCached_(iyatta, tukdi, p.nocache === "1").data;
    var totalStudents = roster.length;
    var birthdayStudents = [];
    var todayMD = date.slice(5); // MM-DD
    for (var i=0;i<roster.length;i++) {
      var st = roster[i];
      if (st.dob && st.dob.slice(5) === todayMD) {
        birthdayStudents.push({regNo:st.regNo, fullName:st.fullName, dob:st.dob, contact:st.contact});
      }
    }

    var absentList = [];
    var attRows = readAttendanceDateRows_(date);
    for (var j=0;j<attRows.length;j++) {
      var ar = attRows[j];
      if (fmt(ar[1]) !== date) continue;
      if (iyatta && (ar[2]||"").toString().trim() !== iyatta) continue;
      if (tukdi && (ar[3]||"").toString().trim() !== tukdi) continue;
      absentList.push({regNo:ar[4], studentId:ar[5], fullName:ar[6], reason:ar[7]});
    }

    var notices = [];
    var noticeSh = ss.getSheetByName("Notices");
    if (noticeSh && noticeSh.getLastRow() > 1) {
      var nLast = noticeSh.getLastRow();
      var nStart = Math.max(2, nLast - 199);               // फक्त शेवटच्या २०० सूचना — Sheet वाढली तरी वेग तोच
      var nRows = noticeSh.getRange(nStart, 1, nLast - nStart + 1, 6).getValues();
      for (var k=0;k<nRows.length;k++) {
        var nr = nRows[k];
        var tc = (nr[5]||"").toString().trim();
        if (tc && tc !== iyatta+"|"+tukdi && tc !== iyatta) continue;
        notices.push({timestamp:nr[0], date:fmt(nr[1])||nr[1], title:nr[2], message:nr[3], postedBy:nr[4]});
      }
      notices.sort(function(a,b){ return new Date(b.timestamp) - new Date(a.timestamp); });
      notices = notices.slice(0,5);
    }

    var lcReqSummaryT = countLcRequestStats_(iyatta, tukdi);
    var res = {
      status:"ok",
      totalStudents: totalStudents,
      absentCount: absentList.length,
      presentCount: totalStudents - absentList.length,
      absentList: absentList,
      birthdayStudents: birthdayStudents,
      notices: notices,
      pendingLcRequestsCount: lcReqSummaryT.pending
    };
    cachePutBig_(ckey, res, 90);
    return wrap(cb, res);
  } catch(err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

function doGetMyLog(p, cb) {
  try {
    var username = (p.username||"").toString().trim().toLowerCase();
    var limit = parseInt(p.limit||"100",10);
    // V19.48: एकावेळी फक्त चालू + मागील महिना (Log_YYYY_MM); स्थलांतरापूर्वी जुनी "Log" सुद्धा
    var curKey = logMonthKey_(new Date());
    var rows = logLegacyTail_(5000).concat(logTailRows_(logPrevKey_(curKey), 20000), logTailRows_(curKey, 20000));
    var tmp = [];
    for (var i=0;i<rows.length;i++) {
      var r = rows[i];
      if (username && (r[1]||"").toString().trim().toLowerCase() !== username) continue;
      var dt = parseLogDate_(r[0]);
      tmp.push({seq: i, t: dt ? dt.getTime() : 0, o: {timestamp:r[0], user:r[1], role:r[2], action:r[3], reference:r[4]}});
    }
    tmp.sort(function(a,b){ return (b.t - a.t) || (b.seq - a.seq); });   // नवे आधी (तारीख, नंतर नोंदीचा क्रम)
    return wrap(cb, {status:"ok", data: tmp.slice(0, limit).map(function(x){ return x.o; })});
  } catch(err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

function wrap(cb, obj) {
  try { USAGE_CTX_.st = (obj && obj.status) || ""; } catch (eU) {}   // V19.62: वापर-मोजणीसाठी (यश/त्रुटी)
  var json = JSON.stringify(obj);
  if (cb) {
    return ContentService.createTextOutput(cb + "(" + json + ");")
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json)
    .setMimeType(ContentService.MimeType.JSON);
}

function doGetAllAction(p, cb) {
  try {
    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Students");
    if (!sh || sh.getLastRow() < 2) return wrap(cb, {status:"ok", data:[]});
    var rows = sh.getRange(2, 1, sh.getLastRow()-1, 31).getValues();
    var all = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (!r[10] && !r[2]) continue; // रिकामी row वगळा
      all.push({
        _rowIndex: i + 2,
        acYear:r[1], regNo:r[2], studentId:r[3], bookNo:r[4], aadhar:r[5],
        iyatta:r[6], tukdi:r[7], pen:r[8], rollNo:r[9],
        firstName:r[10], motherName:r[11], gender:r[12],
        religion:r[13], caste:r[14], subcaste:r[15], dob:fmt(r[16]), dobWords:r[17],
        nationality:r[18], motherTongue:r[19], birthVillage:r[20],
        prevSchool:r[21], admissionDate:fmt(r[22]), admissionClass:r[23],
        contact:r[24], address:r[25], photoUrl:r[26],
        whatsappMobile:r[27]||"", alternateMobile:r[28]||"",
        category:r[29]||"", minority:r[30]||""
      });
    }
    return wrap(cb, {status:"ok", data:all, rosterVer: deltaVer_(), serverTimeMs: Date.now(), totalActive: all.length});
  } catch(err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

// =====================================================
// ⚡ DELTA SYNC + REALTIME DUPLICATE CHECK HELPERS
// =====================================================
function deltaVer_() {
  try {
    var p = PropertiesService.getScriptProperties();
    var v = p.getProperty("STUDENTS_DELTA_VER");
    if (!v) { v = String(Date.now()); p.setProperty("STUDENTS_DELTA_VER", v); }
    return v;
  } catch (e) { return rosterVer_(); }
}

function recordStudentDelta_(regNos) {
  try {
    if (!regNos || !regNos.length) return;
    var now = Date.now();
    var props = PropertiesService.getScriptProperties();
    var list = [];
    try { list = JSON.parse(props.getProperty("STUDENTS_DELTA_LOG") || "[]"); } catch (e) { list = []; }
    if (!Array.isArray(list)) list = [];
    var seen = {};
    var cleaned = [];
    for (var i = 0; i < regNos.length; i++) {
      var rg = (regNos[i] || "").toString().trim();
      if (!rg) continue;
      var k = rg.toLowerCase();
      if (!seen[k]) {
        seen[k] = true;
        cleaned.push({reg: rg, ts: now});
      }
    }
    var cutoff = now - (7 * 24 * 60 * 60 * 1000);
    for (var j = 0; j < list.length && cleaned.length < 250; j++) {
      var it = list[j];
      if (!it || !it.reg || (it.ts || 0) < cutoff) continue;
      var lk = it.reg.toString().trim().toLowerCase();
      if (!seen[lk]) {
        seen[lk] = true;
        cleaned.push({reg: it.reg, ts: it.ts});
      }
    }
    props.setProperties({
      STUDENTS_DELTA_LOG: JSON.stringify(cleaned),
      STUDENTS_DELTA_VER: String(now)
    });
  } catch (e) {}
}

function markStudentsBulkChange_() {
  try {
    var now = String(Date.now());
    PropertiesService.getScriptProperties().setProperties({
      STUDENTS_BULK_TS: now,
      STUDENTS_DELTA_VER: now
    });
  } catch (e) {}
}

function mapStudentRowObj_(r, rowIdx) {
  return {
    _rowIndex: rowIdx,
    acYear:r[1], regNo:r[2], studentId:r[3], bookNo:r[4], aadhar:r[5],
    iyatta:r[6], tukdi:r[7], pen:r[8], rollNo:r[9],
    firstName:r[10], motherName:r[11], gender:r[12],
    religion:r[13], caste:r[14], subcaste:r[15], dob:fmt(r[16]), dobWords:r[17],
    nationality:r[18], motherTongue:r[19], birthVillage:r[20],
    prevSchool:r[21], admissionDate:fmt(r[22]), admissionClass:r[23],
    contact:r[24], address:r[25], photoUrl:r[26],
    whatsappMobile:r[27]||"", alternateMobile:r[28]||"",
    category:r[29]||"", minority:r[30]||""
  };
}

function doGetStudentsDelta(p, cb) {
  try {
    var sinceMs = parseFloat(p.sinceMs || "0") || 0;
    var clientVer = (p.rosterVer || "").toString().trim();
    var clientCount = parseInt(p.clientCount || "-1", 10);
    var props = PropertiesService.getScriptProperties();
    var rVer = deltaVer_();
    var bulkTs = parseFloat(props.getProperty("STUDENTS_BULK_TS") || "0") || 0;
    var nowMs = Date.now();

    if (clientVer && clientVer === rVer && sinceMs > 0 && bulkTs <= sinceMs) {
      return wrap(cb, {status:"ok", mode:"unchanged", rosterVer:rVer, serverTimeMs:nowMs, totalActive: isNaN(clientCount) ? -1 : clientCount, data:[]});
    }

    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Students");
    if (!sh || sh.getLastRow() < 2) {
      return wrap(cb, {status:"ok", mode:"full", rosterVer:rVer, serverTimeMs:nowMs, totalActive:0, data:[]});
    }
    var rows = sh.getRange(2, 1, sh.getLastRow()-1, 31).getValues();
    var totalActive = 0;
    for (var c = 0; c < rows.length; c++) {
      if (rows[c][10] || rows[c][2]) totalActive++;
    }

    var tooOld = !sinceMs || sinceMs <= 0 || (nowMs - sinceMs) > (7 * 24 * 60 * 60 * 1000);
    var needFull = tooOld || (bulkTs > sinceMs);

    var changedMap = {}, changedCount = 0;
    if (!needFull) {
      var list = [];
      try { list = JSON.parse(props.getProperty("STUDENTS_DELTA_LOG") || "[]"); } catch (eL) { list = []; }
      for (var k = 0; k < list.length; k++) {
        var entry = list[k];
        if (!entry || !entry.reg) continue;
        if ((entry.ts || 0) >= sinceMs) {
          var rk = entry.reg.toString().trim().toLowerCase();
          if (rk && !changedMap[rk]) { changedMap[rk] = true; changedCount++; }
        }
      }
      if (changedCount === 0) {
        if (!isNaN(clientCount) && clientCount >= 0 && clientCount !== totalActive) {
          needFull = true;
        } else {
          return wrap(cb, {status:"ok", mode:"unchanged", rosterVer:rVer, serverTimeMs:nowMs, totalActive:totalActive, data:[]});
        }
      } else if (changedCount > 150) {
        needFull = true;
      }
    }

    if (needFull) {
      var all = [];
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        if (!r[10] && !r[2]) continue;
        all.push(mapStudentRowObj_(r, i + 2));
      }
      return wrap(cb, {status:"ok", mode:"full", rosterVer:rVer, serverTimeMs:nowMs, totalActive:totalActive, data:all});
    }

    var deltaRows = [];
    for (var j = 0; j < rows.length; j++) {
      var dr = rows[j];
      if (!dr[10] && !dr[2]) continue;
      var rgKey = (dr[2] || "").toString().trim().toLowerCase();
      if (rgKey && changedMap[rgKey]) {
        deltaRows.push(mapStudentRowObj_(dr, j + 2));
      }
    }
    return wrap(cb, {status:"ok", mode:"delta", rosterVer:rVer, serverTimeMs:nowMs, totalActive:totalActive, data:deltaRows});
  } catch (err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

function normDigits_(s) {
  return (s || "").toString().replace(/[^0-9]/g, "");
}

function findDuplicateStudent_(sh, aadhar, studentId, regNo, excludeRow, isNewSave) {
  try {
    if (!sh || sh.getLastRow() < 2) return null;
    var nAad = normDigits_(aadhar);
    if (nAad.length !== 12) nAad = "";
    var nSid = (studentId || "").toString().trim().toLowerCase();
    var nReg = (regNo || "").toString().trim().toLowerCase();
    if (!nAad && !nSid && !(isNewSave && nReg)) return null;
    var rows = sh.getRange(2, 3, sh.getLastRow() - 1, 9).getValues(); // C..K
    for (var i = 0; i < rows.length; i++) {
      var rIdx = i + 2;
      if (excludeRow && rIdx === excludeRow) continue;
      var r = rows[i];
      if (!r[8] && !r[0]) continue;
      var rReg = (r[0] || "").toString().trim();
      var rSid = (r[1] || "").toString().trim();
      var rAad = normDigits_(r[3]);
      var rName = (r[8] || "").toString().trim();
      var rCls = ((r[4] || "") + " " + (r[5] || "")).trim();
      if (isNewSave && nReg && rReg.toLowerCase() === nReg) {
        return { field:"regNo", regNo:rReg, studentId:rSid, fullName:rName, classLabel:rCls,
          message:"⚠️ Reg No '" + rReg + "' आधीच नोंदवला आहे: " + rName + (rCls ? " (" + rCls + ")" : "") + ". कृपया Update वापरा." };
      }
      if (nAad && rAad === nAad) {
        return { field:"aadhar", regNo:rReg, studentId:rSid, fullName:rName, classLabel:rCls,
          message:"⚠️ हा आधार क्रमांक आधीच नोंदवला आहे: " + rName + " (Reg: " + rReg + ")" };
      }
      if (nSid && rSid.toLowerCase() === nSid) {
        return { field:"studentId", regNo:rReg, studentId:rSid, fullName:rName, classLabel:rCls,
          message:"⚠️ हा Student ID आधीच नोंदवला आहे: " + rName + " (Reg: " + rReg + ")" };
      }
    }
  } catch (e) {}
  return null;
}

function doCheckDuplicate(p, cb) {
  try {
    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Students");
    var exRow = parseInt(p.excludeRow || p.rowIndex || "0", 10) || 0;
    var dup = findDuplicateStudent_(sh, p.aadhar, p.studentId, p.regNo, exRow, p.isNew === "1");
    if (dup) return wrap(cb, {status:"ok", duplicate:true, match:dup});
    return wrap(cb, {status:"ok", duplicate:false, match:null});
  } catch (err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

function doSearchAction(p, cb) {
  try {
    var q = (p.q || "").toString().trim().toLowerCase();
    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Students");
    if (!sh || sh.getLastRow() < 2) return wrap(cb,{status:"notfound"});
    var rows = sh.getRange(2,1,sh.getLastRow()-1,31).getValues();
    for (var i=0;i<rows.length;i++) {
      var r=rows[i];
      var cands=[
        (r[2]||"").toString().trim().toLowerCase(),
        (r[3]||"").toString().trim().toLowerCase(),
        (r[5]||"").toString().trim().toLowerCase(),
        (r[10]||"").toString().trim().toLowerCase()
      ];
      if (cands.indexOf(q)!==-1) {
        return wrap(cb,{status:"found",rowIndex:i+2,data:{
          acYear:r[1],regNo:r[2],studentId:r[3],bookNo:r[4],aadhar:r[5],
          iyatta:r[6],tukdi:r[7],pen:r[8],rollNo:r[9],
          firstName:r[10],motherName:r[11],gender:r[12],
          religion:r[13],caste:r[14],subcaste:r[15],dob:fmt(r[16]),dobWords:r[17],nationality:r[18],
          motherTongue:r[19],birthVillage:r[20],
          prevSchool:r[21],admissionDate:fmt(r[22]),admissionClass:r[23],
          contact:r[24],address:r[25],photoUrl:r[26],
          whatsappMobile:r[27]||"",alternateMobile:r[28]||"",
          category:r[29]||"",minority:r[30]||""
        }});
      }
    }
    return wrap(cb,{status:"notfound"});
  } catch(err) {
    return wrap(cb,{status:"error",message:err.toString()});
  }
}
function fmt(v){
  if(!v) return "";
  if(v instanceof Date){
    return Utilities.formatDate(v, sheetTz_(), "yyyy-MM-dd");
  }
  return v.toString();
}

function cleanRegFileName(regNo) {
  var text = (regNo || "student").toString().trim();
  var bad = '\\/:*?"<>|#%&{}$!\'@+=~';
  var out = "";
  for (var i = 0; i < text.length; i++) {
    var ch = text.charAt(i);
    out += bad.indexOf(ch) >= 0 ? "_" : ch;
  }
  return out || "student";
}

function publicDriveUrl(fileId) {
  return "https://drive.google.com/thumbnail?id=" + fileId + "&sz=w1000";
}

function testPhotoFolderAccess() {
  try {
    var folder = DriveApp.getFolderById(PHOTO_FOLDER_ID);
    var blob = Utilities.newBlob("ok", "text/plain", "_sgs_upload_test.txt");
    var file = folder.createFile(blob);
    file.setTrashed(true);
    return {status:"ok", folderName:folder.getName(), folderId:PHOTO_FOLDER_ID};
  } catch(err) {
    return {status:"error", message:err.toString()};
  }
}

// V19.45: एकाच नावाच्या अनेक फाइल्स असल्यास सर्वात अलीकडे बदललेली फाइल निवडतो.
function latestFileByName_(folder, name) {
  var best = null, bestT = -1;
  var it = folder.getFilesByName(name);
  while (it.hasNext()) {
    var f = it.next();
    var t = 0;
    try { t = f.getLastUpdated().getTime(); } catch (e) {}
    if (!best || t > bestT) { best = f; bestT = t; }
  }
  return best;
}

function savePhotoData(regNo, photoData, mimeType) {
  var stage = "सुरुवात";   // V19.46.1: त्रुटी-संदेशात कोणता Drive/Sheet कॉल अडला ते दिसावे म्हणून
  try {
    regNo = (regNo || "").toString().trim();
    if (!regNo) return {status:"error", message:"regNo required"};
    if (!photoData) return {status:"error", message:"photoData required"};

    // V19.45: आकार आधी तपासा — पूर्वी जुना फोटो आधी Trash होऊन मग आकार-त्रुटी यायची (जुना फोटो वाया).
    var bytes = Utilities.base64Decode(photoData);
    if (bytes.length > 10240) return {status:"error", message:"Photo size is " + bytes.length + " bytes. Please compress below 10 KB."};

    stage = "getFolderById (Photo फोल्डर)";
    var folder = DriveApp.getFolderById(PHOTO_FOLDER_ID);
    var fileName = cleanRegFileName(regNo) + ".jpg";
    stage = "getFilesByName (जुनी फाइल शोध)";
    var oldFiles = [];
    var existing = folder.getFilesByName(fileName);
    while (existing.hasNext()) oldFiles.push(existing.next());

    stage = "createFile (नवी फाइल)";
    var blob = Utilities.newBlob(bytes, mimeType || "image/jpeg", fileName);
    var file = folder.createFile(blob);
    stage = "setSharing (Anyone with link — View)";
    var shareWarning = "";
    try {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (eShare) {
      // V19.47.1: फाइल-स्तरावर sharing नाकारले (उदा. Workspace धोरण) तरी फोल्डरच "Anyone" असेल तर फाइलला तोच प्रवेश मिळतो — चालू ठेवा.
      // फोल्डर खाजगी असल्यास फोटो कोणालाच दिसणार नाही, म्हणून तेव्हा पूर्वीप्रमाणेच अपयश (नवी फाइल Trash, जुनी तशीच).
      var folderPublic = false;
      try {
        var fa = folder.getSharingAccess();
        folderPublic = (fa === DriveApp.Access.ANYONE || fa === DriveApp.Access.ANYONE_WITH_LINK);
      } catch (eFa) {}
      if (!folderPublic) {
        try { file.setTrashed(true); } catch (eT) {}
        throw eShare;
      }
      shareWarning = "फाइल-स्तरावर sharing नाकारले; फोल्डरच्या sharing वर अवलंबून.";
    }
    stage = "setTrashed (जुनी फाइल)";
    oldFiles.forEach(function(f) { try { f.setTrashed(true); } catch (eOld) {} });   // नवी फाइल यशस्वी झाल्यावरच जुनी काढा

    stage = "Students मध्ये लिंक लिहिणे";
    var photoUrl = publicDriveUrl(file.getId());
    var upd = updateStudentPhotoUrl(regNo, photoUrl);
    var okRes = {status:"ok", regNo:regNo, photoUrl:photoUrl, fileId:file.getId(), studentFound:!!upd.found, sheetUpdated:!!upd.updated};
    if (shareWarning) okRes.shareWarning = shareWarning;
    return okRes;
  } catch(err) {
    return {status:"error", message:err.toString() + " [चरण: " + stage + "]"};
  }
}

function handlePhotoUpload(p) {
  return savePhotoData(p.regNo, p.photoData, p.mimeType);
}

function startPhotoChunkUpload(p) {
  try {
    if (!p.uploadId) return {status:"error", message:"uploadId required"};
    var cache = CacheService.getScriptCache();
    cache.put("photo_" + p.uploadId + "_meta", JSON.stringify({
      regNo:p.regNo || "",
      mimeType:p.mimeType || "image/jpeg",
      count:parseInt(p.count || "0", 10)
    }), 600);
    return {status:"ok", uploadId:p.uploadId};
  } catch(err) {
    return {status:"error", message:err.toString()};
  }
}

function savePhotoChunk(p) {
  try {
    if (!p.uploadId) return {status:"error", message:"uploadId required"};
    if (p.idx === undefined) return {status:"error", message:"idx required"};
    if (p.chunk === undefined) return {status:"error", message:"chunk required"};
    CacheService.getScriptCache().put("photo_" + p.uploadId + "_" + p.idx, p.chunk, 600);
    return {status:"ok", idx:p.idx};
  } catch(err) {
    return {status:"error", message:err.toString()};
  }
}

function finishPhotoChunkUpload(p) {
  try {
    var uploadId = p.uploadId || "";
    var count = parseInt(p.count || "0", 10);
    if (!uploadId) return {status:"error", message:"uploadId required"};
    if (!count || count < 1) return {status:"error", message:"count required"};
    var cache = CacheService.getScriptCache();
    var keys = [];
    for (var i = 0; i < count; i++) keys.push("photo_" + uploadId + "_" + i);
    var got = cache.getAll(keys);
    var parts = [];
    for (var j = 0; j < count; j++) {
      var part = got["photo_" + uploadId + "_" + j];
      if (part === null || part === undefined) return {status:"error", message:"Missing photo chunk " + (j + 1) + "/" + count};
      parts.push(part);
    }
    return savePhotoData(p.regNo, parts.join(""), p.mimeType || "image/jpeg");
  } catch(err) {
    return {status:"error", message:err.toString()};
  }
}

// V19.45: Students मधील Photo URL (PHOTO_COL) अद्ययावत. फक्त बदल असेल तेव्हाच लिहितो व roster cache रद्द करतो
// (पूर्वी प्रत्येक वेळी लिहून cache रद्द व्हायचा). परत: {found, updated}
function updateStudentPhotoUrl(regNo, photoUrl) {
  var sh = getOrCreateSheet("Students", MAIN_HEADERS);
  var row = findRowByKey(sh, 3, regNo) || findRowByKey(sh, 4, regNo);
  if (!row) return {found:false, updated:false};
  var cur = (sh.getRange(row, PHOTO_COL).getValue() || "").toString();
  if (cur === String(photoUrl)) return {found:true, updated:false, same:true};
  sh.getRange(row, PHOTO_COL).setValue(photoUrl);
  SpreadsheetApp.flush();
  recordStudentDelta_([regNo]);
  invalidateRosterCache_();
  auditApply_({}, cur ? "photoLinkChange" : "photoLinkSet", [{reg: regNo, field: "Photo URL", old: cur, nw: photoUrl}]);   // V19.61: User = Token वरून (AUDIT_CTX_)
  return {found:true, updated:true};
}

function getPhotoUrlByRegNo(regNo) {
  try {
    regNo = (regNo || "").toString().trim();
    if (!regNo) return {status:"error", message:"regNo required"};
    var sh = getOrCreateSheet("Students", MAIN_HEADERS);
    var row = findRowByKey(sh, 3, regNo) || findRowByKey(sh, 4, regNo);
    var folder = DriveApp.getFolderById(PHOTO_FOLDER_ID);
    var file = latestFileByName_(folder, cleanRegFileName(regNo) + ".jpg");
    if (file) {
      var photoUrl = publicDriveUrl(file.getId());
      updateStudentPhotoUrl(regNo, photoUrl);
      return {status:"ok", photoUrl:photoUrl};
    }
    if (row) {
      var savedUrl = sh.getRange(row, PHOTO_COL).getValue();   // V19.45: पूर्वी स्तंभ 33 (अस्तित्वात नसलेला) वाचला जायचा
      if (savedUrl) return {status:"ok", photoUrl:savedUrl.toString()};
    }
    return {status:"notfound", photoUrl:""};
  } catch(err) {
    return {status:"error", message:err.toString()};
  }
}


// =====================================================================
// ===== V19.47 — शिष्यवृत्ती नोंदवही (Diary मधील "Scholarship" प्रकारापासून स्वतंत्र) =====
// वार्षिक Sheet "Scholarship_<शै.वर्ष>". नोंद/अद्ययावत: super, master, वर्ग शिक्षक (फक्त स्वतःच्या वर्गाचे — Token मधून सक्ती).
// मिटवणे: फक्त super/master, आधी Deleted_Scholarship मध्ये Backup. नाव/वर्ग server वर विद्यार्थी-यादीतून भरले जाते.
// एकाच विद्यार्थ्याची, एकाच वर्षातील, एकाच नावाची नोंद दुबार होत नाही — अद्ययावत होते.
// =====================================================================
var SCHOLAR_HEADERS = ["Id","Timestamp","AcYear","RegNo","StudentId","FullName","Class","Division","ScholarshipName","Scheme","Amount","Status","Remark","UpdatedBy","UpdatedAt"];
var SCHOLAR_STATUSES = ["प्रलंबित","मंजूर","वितरित"];

function scholarSheet_(year, create) { return getYearSheet_("Scholarship", year, SCHOLAR_HEADERS, create, 4); }
function scholarNorm_(v) { return (v === null || v === undefined ? "" : v).toString().trim().replace(/\s+/g, " ").toLowerCase(); }
function scholarClassOf_(s) { var c = String(s || "").split("|"); return {iyatta: (c[0] || "").trim(), tukdi: (c[1] || "").trim()}; }

// भूमिका तपासणी. परत: {err} किंवा {role, teacherClass:{iyatta,tukdi}|null}
function scholarAuth_(p, forWrite) {
  if (!p._authed) return {err: "शिष्यवृत्ती नोंदवहीसाठी Token सह Login आवश्यक आहे — कृपया पुन्हा Login करा."};
  var r = p.requesterRole;
  if (!isMasterOrClerk_(r) && r !== "teacher") return {err: "शिष्यवृत्ती नोंदवहीचा अधिकार Super / Master / लिपिक / वर्ग शिक्षकाला आहे."};
  if (r === "teacher") {
    var tc = scholarClassOf_(p._tClass);
    if (!tc.iyatta) return {err: "तुमच्या User ला वर्ग नेमलेला नाही — Master कडून Users मध्ये वर्ग भरून घ्या."};
    return {role: r, teacherClass: tc};
  }
  return {role: r, teacherClass: null};
}
var SCH_MEMO_ = {};   // V19.57: एका execution मध्ये एकाच Reg No साठी roster पुन्हा पुन्हा शोधू नये (इतिहास/फी अधिकार-तपासणी अनेकदा बोलावते)
function scholarFindStudent_(regNo) {
  var key = scholarNorm_(regNo);
  if (!key) return null;
  if (SCH_MEMO_.hasOwnProperty(key)) return SCH_MEMO_[key];
  var list = getRosterCached_("", "", false).data || [], found = null;
  for (var i = 0; i < list.length; i++) if (scholarNorm_(list[i].regNo) === key) { found = list[i]; break; }
  SCH_MEMO_[key] = found;
  return found;
}
// Editor मधून Run करा (फक्त वाचन): पूर्ण विद्यार्थी-यादी Cache मध्ये बसते का? (मर्यादा: ३०,००० अक्षरे × १२ तुकडे = ३,६०,००० अक्षरे)
function diagRosterCacheSize() {
  var data = buildRoster_("", ""), str = JSON.stringify(data);
  var b64 = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(str, "text/plain")).getBytes());
  var chunks = Math.ceil(b64.length / 90000);
  var msg = "विद्यार्थी: " + data.length + " | JSON अक्षरे: " + str.length + " | gzip+base64: " + b64.length + " | तुकडे: " + chunks + " (मर्यादा 20) → " + (chunks <= 20 ? "✅ Cache मध्ये बसते" : "❌ बसत नाही");
  Logger.log(msg); return msg;
}
function scholarRowToObj_(r, cur) {
  return {id: r[0], timestamp: r[1], acYear: r[2], regNo: r[3], studentId: r[4], fullName: r[5],
    iyatta: cur ? cur.iyatta : r[6], tukdi: cur ? cur.tukdi : r[7], scholarshipName: r[8], scheme: r[9],
    amount: parseFloat(r[10]) || 0, status: r[11], remark: r[12], updatedBy: r[13], updatedAt: r[14]};
}
function scholarNewId_() { return "SCH" + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36); }

function doSaveScholarship(d) {
  var lock = null;
  try {
    var a = scholarAuth_(d, true);
    if (a.err) return {status: "error", message: a.err};
    var name = (d.scholarshipName || "").toString().trim();
    if (!name) return {status: "error", message: "शिष्यवृत्तीचे नाव आवश्यक आहे."};
    if (name.length > 120) return {status: "error", message: "शिष्यवृत्तीचे नाव खूप मोठे आहे."};
    var status = (d.status || "प्रलंबित").toString().trim();
    if (SCHOLAR_STATUSES.indexOf(status) === -1) return {status: "error", message: "स्थिती: " + SCHOLAR_STATUSES.join(" / ") + " यापैकी हवी."};
    var amtRaw = (d.amount === undefined || d.amount === null || d.amount === "") ? 0 : parseFloat(d.amount);
    if (isNaN(amtRaw) || amtRaw < 0 || amtRaw > 100000000) return {status: "error", message: "रक्कम बरोबर टाका (० किंवा जास्त)."};
    var amount = Math.round(amtRaw * 100) / 100;
    var year = normAcYear_(d.acYear);
    if (isArchivedYear_(year)) return {status: "error", message: archivedMsg_(year)};   // V19.53
    var by = d.auditUser || d.requesterUser || "";
    var ts = new Date().toLocaleString("en-IN");

    lock = LockService.getScriptLock();
    lockWaitTimed_(lock, 20000);
    var sh = scholarSheet_(year, !!!d.id);
    var id = (d.id || "").toString().trim();
    var rowNo = 0, old = null, regNo = (d.regNo || "").toString().trim();

    if (id) {   // Edit: Id ने ओळ शोधा; विद्यार्थी त्या ओळीतूनच ठरतो (क्लायंटच्या regNo वर विश्वास नाही)
      if (!sh) return {status: "error", message: "नोंद सापडली नाही (" + year + ")."};
      var hits = findRowsByValue_(sh, 1, id);
      if (!hits.length) return {status: "error", message: "नोंद सापडली नाही — कदाचित मिटवली गेली आहे."};
      rowNo = hits[0]; old = sh.getRange(rowNo, 1, 1, SCHOLAR_HEADERS.length).getValues()[0];
      regNo = (old[3] || "").toString().trim();
    }
    var stu = scholarFindStudent_(regNo);
    if (!stu) return {status: "error", message: "विद्यार्थी (Reg No: " + regNo + ") सापडला नाही."};
    if (a.teacherClass) {   // शिक्षक: विद्यार्थ्याचा खरा (server वरील) वर्ग == Token मधील वर्ग
      if ((stu.iyatta || "").toString().trim() !== a.teacherClass.iyatta || (stu.tukdi || "").toString().trim() !== a.teacherClass.tukdi) {
        return {status: "error", message: "आपण फक्त स्वतःच्या वर्गाच्या विद्यार्थ्यांची शिष्यवृत्ती नोंद करू शकता."};
      }
    }
    if (!sh) sh = scholarSheet_(year, true);

    // दुबार तपासणी: एकाच विद्यार्थ्याची एकाच वर्षातील एकाच नावाची नोंद (Edit मध्ये स्वतःची ओळ वगळून)
    var sameRows = readRowsAt_(sh, findRowsByValue_(sh, 4, regNo), SCHOLAR_HEADERS.length);
    var rowsList = findRowsByValue_(sh, 4, regNo);
    var dupRow = 0;
    for (var i = 0; i < sameRows.length; i++) {
      if (rowsList[i] === rowNo) continue;
      if (scholarNorm_(sameRows[i][8]) === scholarNorm_(name)) { dupRow = rowsList[i]; break; }
    }
    var mode = "created";
    if (dupRow && !id) { rowNo = dupRow; old = sh.getRange(rowNo, 1, 1, SCHOLAR_HEADERS.length).getValues()[0]; id = (old[0] || "").toString(); mode = "updated"; }
    else if (dupRow && id) return {status: "error", message: "या विद्यार्थ्याची '" + name + "' नावाची नोंद या वर्षात आधीच आहे."};
    else if (id) mode = "updated";

    var row = [id || scholarNewId_(), old ? old[1] : ts, year, regNo, stu.studentId || "", stu.fullName || "",
      (stu.iyatta || "").toString(), (stu.tukdi || "").toString(), name, (d.scheme || "").toString().trim().slice(0, 150), amount, status,
      (d.remark || "").toString().trim().slice(0, 500), by, ts];
    if (rowNo) {
      sh.getRange(rowNo, 1, 1, row.length).setValues([row]);
    } else {
      rowNo = sh.getLastRow() + 1;
      ensureRows_(sh, rowNo);
      sh.getRange(rowNo, 1, 1, row.length).setValues([row]);
    }
    return {rowIndex: rowNo, mode: mode, ref: regNo + " " + name, extra: {id: row[0], acYear: year, fullName: row[5], status: status, amount: amount}};
  } catch (err) {
    return {status: "error", message: err.toString()};
  } finally {
    if (lock) { try { lock.releaseLock(); } catch (eL) {} }
  }
}

function doGetScholarship(p, cb) {
  try {
    var a = scholarAuth_(p, false);
    if (a.err) return wrap(cb, {status: "error", message: a.err});
    var year = p.year ? normAcYear_(p.year) : currentAcYear_();
    var iyatta = (p.iyatta || "").toString().trim(), tukdi = (p.tukdi || "").toString().trim();
    if (a.teacherClass) { iyatta = a.teacherClass.iyatta; tukdi = a.teacherClass.tukdi; }   // शिक्षकाचा वर्ग सक्तीचा
    var regNo = scholarNorm_(p.regNo);
    var sh = scholarSheet_(year, false);
    var out = [];
    if (sh && sh.getLastRow() > 1) {
      var classSet = null;
      if (iyatta || tukdi) {   // वर्ग-बढती/तुकडी बदलानंतरही अचूक: विद्यार्थ्यांची सध्याची वर्ग-यादी वापरा
        classSet = {};
        getRosterCached_(iyatta, tukdi, false).data.forEach(function(st) { classSet[scholarNorm_(st.regNo)] = st; });
      }
      var rows = sh.getRange(2, 1, sh.getLastRow() - 1, SCHOLAR_HEADERS.length).getValues();
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i], key = scholarNorm_(r[3]);
        if (!key) continue;
        if (regNo && key !== regNo) continue;
        if (classSet && !classSet[key]) continue;
        out.push(scholarRowToObj_(r, classSet ? classSet[key] : null));
      }
    }
    out.sort(function(x, y) { return (x.iyatta + x.tukdi + x.fullName) < (y.iyatta + y.tukdi + y.fullName) ? -1 : 1; });
    var years = listYearSheets_("Scholarship").map(function(s2) { return s2.getName().replace("Scholarship_", ""); });
    var cur = currentAcYear_(); if (years.indexOf(cur) === -1) years.unshift(cur);
    var archYears = archivedYears_();   // V19.53: Archive झालेल्या वर्षांच्या नोंदीही पाहता येतात (फक्त वाचन)
    archYears.forEach(function(ay) { if (years.indexOf(ay) === -1) years.push(ay); });
    years.sort().reverse();
    var isArch = isArchivedYear_(year);
    var resS = {status: "ok", year: year, data: out, years: years, statuses: SCHOLAR_STATUSES, canDelete: !isArch && isMasterOrClerk_(a.role)};
    if (archYears.length) resS.archivedYears = archYears;
    if (isArch) resS.archived = true;
    return wrap(cb, resS);
  } catch (err) {
    return wrap(cb, {status: "error", message: err.toString()});
  }
}

function doDeleteScholarship(p, cb) {
  var lock = null;
  try {
    if (!p._authed || !isMasterOrClerk_(p.requesterRole)) {
      return wrap(cb, {status: "error", message: "शिष्यवृत्ती नोंद मिटवण्याचा अधिकार Super / Master / लिपिक यांना आहे (Token सह Login आवश्यक)."});
    }
    var id = (p.id || "").toString().trim();
    if (!id) return wrap(cb, {status: "error", message: "Id आवश्यक आहे."});
    var year = p.year ? normAcYear_(p.year) : currentAcYear_();
    if (isArchivedYear_(year)) return wrap(cb, {status: "error", message: archivedMsg_(year)});   // V19.53
    lock = LockService.getScriptLock();
    lockWaitTimed_(lock, 20000);
    var sh = scholarSheet_(year, false);
    if (!sh) return wrap(cb, {status: "error", message: "नोंद सापडली नाही (" + year + ")."});
    var hits = findRowsByValue_(sh, 1, id);
    if (!hits.length) return wrap(cb, {status: "error", message: "नोंद सापडली नाही — कदाचित आधीच मिटवली आहे."});
    var rowNo = hits[0];
    var old = sh.getRange(rowNo, 1, 1, SCHOLAR_HEADERS.length).getValues()[0];
    var by = p.auditUser || p.requesterUser || "";
    var okBk = backupDeleted_("Scholarship", SCHOLAR_HEADERS, [old], by, "शिष्यवृत्ती नोंद मिटवली");
    if (!okBk) {   // Backup फाइल न जमल्यास मुख्य फाइलमधील Deleted_Scholarship मध्ये प्रत असल्याची खात्री करा; नसल्यास मिटवू नका
      var main = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Deleted_Scholarship");
      var found = main && main.getLastRow() > 1 && findRowsByValue_(main, 4, id).length > 0;
      if (!found) return wrap(cb, {status: "error", message: "Backup जतन झाला नाही म्हणून नोंद मिटवली नाही. पुन्हा प्रयत्न करा."});
    }
    sh.deleteRows(rowNo, 1);
    logAudit(by, p.auditRole || p.requesterRole, "deleteScholarship", (old[3] || "") + " " + (old[8] || ""));
    return wrap(cb, {status: "ok", deleted: id});
  } catch (err) {
    return wrap(cb, {status: "error", message: err.toString()});
  } finally {
    if (lock) { try { lock.releaseLock(); } catch (eL) {} }
  }
}


// ===== V19.48 — एकदाचे स्थलांतर: Log + Log_Archive → Log_YYYY_MM (+ Log_Unparsed) =====
// • फक्त Super, पुष्टी-शब्द "LOG"; Script Lock (स्वतः घेतो — दुसऱ्या Lock आत बोलावू नका).
// • पुन्हा चालवणे सुरक्षित: Sheet मध्ये आधी असलेल्या सारख्या ओळी (multiset) पुन्हा लिहिल्या जात नाहीत; वेळ-बजेट संपल्यास done=false.
// • सर्व ओळी तपासल्यावरच जुन्या Sheets "Log_OLD_..." नावाने लपवल्या जातात (मिटवत नाही) व flag LOG_MIGRATED=1 बसतो.
function logSig_(r) { return [r[0], r[1], r[2], r[3], r[4]].join("\u0001"); }
function logNormRow_(r) {
  var ts = r[0];
  var raw = ts;
  if (ts instanceof Date) ts = ts.toLocaleString("en-IN");
  return {row: [ts, r[1], r[2], r[3], r[4]], raw: raw};
}
function doMigrateLogs(p, cb) {
  var lock = null;
  try {
    if (!p._authed || p.requesterRole !== "super") return wrap(cb, {status:"error", message:"Log स्थलांतराचा अधिकार फक्त Super Master ला आहे (Token सह Login आवश्यक)."});
    if (String(p.confirm || "") !== "LOG") return wrap(cb, {status:"error", message:"पुष्टीसाठी LOG टाइप करा."});
    if (logMigrated_()) return wrap(cb, {status:"ok", done:true, already:true, message:"स्थलांतर आधीच झाले आहे."});
    lock = LockService.getScriptLock();
    lockWaitTimed_(lock, 30000);
    if (logMigrated_()) return wrap(cb, {status:"ok", done:true, already:true, message:"स्थलांतर आधीच झाले आहे."});
    var t0 = Date.now();
    var budget = parseInt(p.budgetMs || "", 10);
    if (isNaN(budget)) budget = 240000;
    budget = Math.max(3000, Math.min(budget, 270000));
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sources = [];
    ["Log", "Log_Archive"].forEach(function(n) { var sh = ss.getSheetByName(n); if (sh) sources.push(sh); });

    // 1) वाचा व महिन्यानुसार गट करा
    var byKey = {}, unparsed = [], total = 0;
    sources.forEach(function(sh) {
      var n = sh.getLastRow();
      if (n < 2) return;
      sh.getRange(2, 1, n - 1, 5).getValues().forEach(function(r) {
        if (!r[0] && !r[1] && !r[2] && !r[3] && !r[4]) return;
        var nr = logNormRow_(r), dt = parseLogDate_(nr.raw);
        total++;
        if (!dt || isNaN(dt.getTime())) { unparsed.push(nr.row); return; }
        var key = Utilities.formatDate(dt, "Asia/Kolkata", "yyyy_MM");
        (byKey[key] = byKey[key] || []).push(nr.row);
      });
    });

    // 2) लिहा (आधीच असलेल्या सारख्या ओळी वगळून)
    function writeInto(sh, rows) {
      var have = {}, last = sh.getLastRow();
      if (last > 1) sh.getRange(2, 1, last - 1, 5).getValues().forEach(function(r) { var g = logSig_(logNormRow_(r).row); have[g] = (have[g] || 0) + 1; });
      var todo = [];
      rows.forEach(function(r) { var g = logSig_(r); if (have[g] > 0) have[g]--; else todo.push(r); });
      if (!todo.length) return 0;
      var start = Math.max(sh.getLastRow(), 1) + 1;
      ensureRows_(sh, start + todo.length - 1);
      sh.getRange(start, 1, todo.length, 5).setValues(todo);
      return todo.length;
    }
    var keys = Object.keys(byKey).sort(), written = 0, doneKeys = 0;
    for (var i = 0; i < keys.length; i++) {
      if (Date.now() - t0 > budget) break;
      written += writeInto(logSheet_(keys[i], true), byKey[keys[i]]);
      doneKeys++;
    }
    if (doneKeys < keys.length) {
      return wrap(cb, {status:"ok", done:false, remainingMonths:keys.length - doneKeys, message:"वेळ-बजेट संपले — पुन्हा चालवा (सुरक्षित)."});
    }
    var unSh = null;
    if (unparsed.length) {
      unSh = ss.getSheetByName("Log_Unparsed");
      if (!unSh) { unSh = ss.insertSheet("Log_Unparsed"); trimNewSheet_(unSh, 5); unSh.appendRow(LOG_HEADERS); }
      written += writeInto(unSh, unparsed);
    }

    // 3) पडताळणी: स्त्रोतातील प्रत्येक ओळ लक्ष्य Sheet मध्ये आहे का
    function covered(sh, rows) {
      var have = {}, last = sh.getLastRow();
      if (last > 1) sh.getRange(2, 1, last - 1, 5).getValues().forEach(function(r) { var g = logSig_(logNormRow_(r).row); have[g] = (have[g] || 0) + 1; });
      for (var j = 0; j < rows.length; j++) { var g2 = logSig_(rows[j]); if (!(have[g2] > 0)) return false; have[g2]--; }
      return true;
    }
    for (var k = 0; k < keys.length; k++) {
      if (!covered(logSheet_(keys[k], false), byKey[keys[k]])) return wrap(cb, {status:"error", message:"पडताळणी अयशस्वी (" + keys[k] + ") — जुने Sheets तसेच ठेवले; पुन्हा चालवा."});
    }
    if (unparsed.length && !covered(unSh, unparsed)) return wrap(cb, {status:"error", message:"पडताळणी अयशस्वी (Log_Unparsed) — जुने Sheets तसेच ठेवले."});

    // 4) जुन्या Sheets लपवा (मिटवू नका) व flag बसवा
    var stamp = Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyyMMdd"), hidden = [];
    sources.forEach(function(sh) {
      var base = "Log_OLD_" + (sh.getName() === "Log_Archive" ? "Archive_" : "") + stamp, nm = base, c = 1;
      while (ss.getSheetByName(nm)) { c++; nm = base + "_" + c; }
      sh.setName(nm);
      try { sh.hideSheet(); } catch (eH) {}
      hidden.push(nm);
    });
    PropertiesService.getScriptProperties().setProperty("LOG_MIGRATED", "1");
    logAudit(p.auditUser || p.requesterUser, p.auditRole || p.requesterRole, "migrateLogs", "rows=" + total + ", months=" + keys.length + ", unparsed=" + unparsed.length);
    return wrap(cb, {status:"ok", done:true, report:{rows: total, written: written, months: keys, unparsed: unparsed.length, hiddenSheets: hidden}});
  } catch (err) {
    return wrap(cb, {status:"error", message:err.toString()});
  } finally {
    if (lock) { try { lock.releaseLock(); } catch (eR) {} }
  }
}


// =====================================================================
// ===== V19.46 — Photo link recall (फक्त Super) =====
// PHOTO_FOLDER मधील फोटो फाइल्सच्या नावावरून (विस्तारशिवाय == cleanRegFileName(RegNo)) Students स्तंभ PHOTO_COL (27) मध्ये योग्य लिंक भरतो.
// • गटांमध्ये चालतो: प्रत्येक विनंती ~४ मिनिटांचा वेळ-बजेट वापरते व continuation token परत देते; क्लायंट "पुढील गट" आपोआप मागवतो.
// • पुन्हा चालवणे सुरक्षित (idempotent): आधीच बरोबर लिंक पुन्हा लिहिली जात नाही.
// • dry=1 (डीफॉल्ट): काहीही लिहीत नाही, फक्त अहवाल. फाइल sharing/Trash/मूळ डेटा बदलत नाही; फक्त Photo URL स्तंभ.
// • सत्र-स्थिती (token, आकडे, दावे) Script Cache मध्ये ६ तास (runId नुसार); cache गेल्यास "पुन्हा सुरू करा" संदेश — डेटाला धोका नाही.
// =====================================================================
var PHOTO_RECALL_BUDGET_MS = 240000;
var PHOTO_RECALL_SHARDS = 16;
var PHOTO_RECALL_TTL = 21600;

function photoRecallShard_(key) {
  var h = 0;
  for (var i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 1000003;
  return h % PHOTO_RECALL_SHARDS;
}
function photoIdFromUrl_(url) {
  var m = /[?&]id=([\w-]+)|\/d\/([\w-]+)/.exec((url || "").toString());
  return m ? (m[1] || m[2]) : "";
}
function photoBaseName_(name) {
  name = (name || "").toString();
  var i = name.lastIndexOf(".");
  return i > 0 ? name.substring(0, i) : name;
}

function doPhotoRecall(p, cb) {
  var lock = null;
  try {
    if (!p._authed || p.requesterRole !== "super") {
      return wrap(cb, {status:"error", message:"Photo link recall चा अधिकार फक्त Super Master ला आहे (Token सह Login आवश्यक)."});
    }
    var dry = (p.dry === undefined || p.dry === null || p.dry === "") ? true : (String(p.dry) !== "0");
    var budget = parseInt(p.budgetMs || "", 10);
    if (isNaN(budget)) budget = PHOTO_RECALL_BUDGET_MS;
    budget = Math.max(3000, Math.min(budget, 270000));
    var t0 = Date.now();
    var cache = CacheService.getScriptCache();

    // ---- सत्र-स्थिती ----
    var runId = (p.runId || "").toString().replace(/[^\w-]/g, "");
    var st;
    if (!runId) {
      runId = Utilities.getUuid().replace(/[^\w]/g, "").substring(0, 12);
      st = {dry: dry, token: "", files: 0, nonImage: 0, orphans: 0, orphanSample: [], batches: 0};
    } else {
      var raw = cache.get("prs_" + runId);
      if (!raw) return wrap(cb, {status:"error", code:"runlost", message:"सत्र-स्थिती संपली (cache). कृपया पुन्हा सुरू करा — आधी झालेले बदल सुरक्षित आहेत व पुन्हा चालवणे सुरक्षित आहे."});
      st = JSON.parse(raw);
      dry = !!st.dry;   // सत्राचा मोड बदलता येत नाही
    }

    if (!dry) {
      lock = LockService.getScriptLock();
      try { lockWaitTimed_(lock, 20000); } catch (eL) { lock = null; return wrap(cb, {status:"error", message:"दुसरी प्रक्रिया चालू आहे — थोड्या वेळाने पुन्हा प्रयत्न करा."}); }
    }

    // ---- विद्यार्थी: key (cleanRegFileName(RegNo)) → ओळ, सध्याची लिंक ----
    var sh = getOrCreateSheet("Students", MAIN_HEADERS);
    var last = sh.getLastRow();
    var regVals = last >= 2 ? sh.getRange(2, 3, last - 1, 1).getValues() : [];
    var urlVals = last >= 2 ? sh.getRange(2, PHOTO_COL, last - 1, 1).getValues() : [];
    var byKey = {}, dupRegs = 0;
    for (var i = 0; i < regVals.length; i++) {
      var rg = (regVals[i][0] || "").toString().trim();
      if (!rg) continue;
      var k = cleanRegFileName(rg);
      if (byKey[k]) { dupRegs++; continue; }
      byKey[k] = {row: i + 2, reg: rg, url: (urlVals[i][0] || "").toString()};
    }

    // ---- दावे (claims) shards: key → {i: fileId, t: modified ms, o: मूळ लिंकचा id ("" रिकामी, "x" अनोळखी स्वरूप)} ----
    var shardKeys = [];
    for (var sI = 0; sI < PHOTO_RECALL_SHARDS; sI++) shardKeys.push("prc_" + runId + "_" + sI);
    var got = cache.getAll(shardKeys);
    var shards = [], dirty = {};
    for (var sJ = 0; sJ < PHOTO_RECALL_SHARDS; sJ++) shards.push(got[shardKeys[sJ]] ? JSON.parse(got[shardKeys[sJ]]) : {});

    var folder = DriveApp.getFolderById(PHOTO_FOLDER_ID);
    var it = st.token ? DriveApp.continueFileIterator(st.token) : folder.getFiles();
    var changed = {};    // row → url (या गटात लिहायचे)
    var processed = 0, finished = false;
    while (true) {
      if (!it.hasNext()) { finished = true; break; }
      if (Date.now() - t0 > budget) break;
      var f = it.next();
      processed++; st.files++;
      var mt = "image/jpeg";
      try { mt = f.getMimeType ? f.getMimeType() : mt; } catch (eM) {}
      if ((mt || "").toString().indexOf("image/") !== 0) { st.nonImage++; continue; }
      var key = photoBaseName_(f.getName());
      var stu = byKey[key];
      if (!stu) {
        st.orphans++;
        if (st.orphanSample.length < 30) st.orphanSample.push(f.getName());
        continue;
      }
      var fid = f.getId(), ft = 0;
      try { ft = f.getLastUpdated().getTime(); } catch (eT) {}
      var sd = shards[photoRecallShard_(key)];
      var c = sd[key];
      if (c && ft <= c.t) continue;           // एकाच नावाची जुनी/समान फाइल — सर्वात अलीकडील आधीच निवडली
      var origId = c ? c.o : (stu.url ? (photoIdFromUrl_(stu.url) || "x") : "");
      sd[key] = {i: fid, t: ft, o: origId};
      dirty[photoRecallShard_(key)] = 1;
      var want = publicDriveUrl(fid);
      if (stu.url !== want) changed[stu.row] = want;
      else delete changed[stu.row];
    }

    // ---- लेखन: एकाच setValues (फक्त बदललेल्या ओळींच्या पल्ल्यात; लेखनापूर्वी ताजे वाचन) ----
    var wrote = 0;
    var rows = Object.keys(changed).map(function(x) { return parseInt(x, 10); });
    if (!dry && rows.length) {
      var minR = Math.min.apply(null, rows), maxR = Math.max.apply(null, rows);
      var fresh = sh.getRange(minR, PHOTO_COL, maxR - minR + 1, 1).getValues();
      var photoAud = [], regByRow = {};   // V19.61: Audit — प्रत्येक बदललेल्या विद्यार्थ्याची जुनी/नवी फोटो-लिंक
      Object.keys(byKey).forEach(function(k) { regByRow[byKey[k].row] = byKey[k].reg; });
      rows.forEach(function(r) { photoAud.push({reg: regByRow[r], field: "Photo URL", old: fresh[r - minR][0], nw: changed[r]}); fresh[r - minR][0] = changed[r]; wrote++; });
      sh.getRange(minR, PHOTO_COL, maxR - minR + 1, 1).setValues(fresh);
      SpreadsheetApp.flush();
      invalidateRosterCache_();
      auditApply_(p, "photoRecall", photoAud);
    }

    // ---- स्थिती जतन ----
    st.batches++;
    st.token = finished ? "" : it.getContinuationToken();
    var putAll = {};
    Object.keys(dirty).forEach(function(d) { putAll[shardKeys[d]] = JSON.stringify(shards[d]); });
    putAll["prs_" + runId] = JSON.stringify(st);
    Object.keys(putAll).forEach(function(k2) { cache.put(k2, putAll[k2], PHOTO_RECALL_TTL); });

    var res = {status:"ok", runId: runId, dry: dry, done: finished, batchFiles: processed, batchWrote: wrote,
      progress: {files: st.files, batches: st.batches}};

    if (finished) {
      var matched = 0, updated = 0, same = 0, claimed = {};
      shards.forEach(function(sd2) {
        Object.keys(sd2).forEach(function(k3) { matched++; claimed[k3] = 1; if (sd2[k3].i === sd2[k3].o) same++; else updated++; });
      });
      var noPhoto = [], noPhotoCount = 0;
      Object.keys(byKey).forEach(function(k4) {
        if (!claimed[k4]) { noPhotoCount++; if (noPhoto.length < 30) noPhoto.push(byKey[k4].reg); }
      });
      res.report = {files: st.files, nonImage: st.nonImage, matched: matched, updated: updated, alreadyCorrect: same,
        studentsWithoutPhoto: noPhotoCount, studentsWithoutPhotoSample: noPhoto,
        filesWithoutStudent: st.orphans, filesWithoutStudentSample: st.orphanSample, duplicateRegNos: dupRegs,
        dry: dry, wouldUpdate: dry ? updated : 0};
      // cache स्वच्छ करा
      shardKeys.forEach(function(k5) { cache.remove(k5); }); cache.remove("prs_" + runId);
      if (!dry) logAudit(p.auditUser || p.requesterUser, p.auditRole || p.requesterRole, "photoRecall", "files=" + st.files + ", updated=" + updated + ", ok=" + same);
    }
    return wrap(cb, res);
  } catch (err) {
    return wrap(cb, {status:"error", message:err.toString()});
  } finally {
    if (lock) { try { lock.releaseLock(); } catch (eR) {} }
  }
}


// =====================================================================
// ===== V19.35 — नवीन Admin सुविधा (Backup / थकबाकी यादी / वर्ग-बढती / हजेरी देखरेख) =====
// =====================================================================

// ---------- 1. आपोआप Backup (Time-driven Trigger) ----------
var BACKUP_KEEP_COPIES = 14;          // प्रत्येक Spreadsheet च्या शेवटच्या किती प्रती ठेवायच्या
var BACKUP_FOLDER_NAME = "SGS_Auto_Backups";
var BACKUP_FOLDER_ID_DEFAULT = "1rRre0FbMJd9BoBbHp9iOHm3nj-aLbQVv";

function getBackupFolder_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty("BACKUP_FOLDER_ID") || BACKUP_FOLDER_ID_DEFAULT;
  if (id) {
    try {
      var existing = DriveApp.getFolderById(id);
      if (!props.getProperty("BACKUP_FOLDER_ID")) props.setProperty("BACKUP_FOLDER_ID", id);
      return existing;
    } catch (e) { /* Folder delete झाला असल्यास नवीन बनवा */ }
  }
  var folder = DriveApp.createFolder(BACKUP_FOLDER_NAME);
  props.setProperty("BACKUP_FOLDER_ID", folder.getId());
  return folder;
}

// Spreadsheet IDs: चालू (Students/Users इ.) + Script Property "EXTRA_BACKUP_SS_IDS" मधील (comma-separated) इतर Spreadsheets
function getBackupSpreadsheetIds_() {
  var ids = [];
  try { ids.push(SpreadsheetApp.getActiveSpreadsheet().getId()); } catch (e) {}
  if (typeof SALARY_SHEET_ID === "string" && SALARY_SHEET_ID && ids.indexOf(SALARY_SHEET_ID) === -1) {
    ids.push(SALARY_SHEET_ID);
  }
  var extra = PropertiesService.getScriptProperties().getProperty("EXTRA_BACKUP_SS_IDS") || "";
  extra.split(",").forEach(function(x) {
    x = x.trim();
    if (x && ids.indexOf(x) === -1) ids.push(x);
  });
  return ids;
}

// Trigger या function ला call करतो. Editor मधून manually Run केले तरी चालते.
function backupSpreadsheets() {
  var props = PropertiesService.getScriptProperties();
  var stamp = Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyy-MM-dd_HHmm");
  var result = {time: new Date().toISOString(), stamp: stamp, files: [], errors: []};
  try {
    var folder = getBackupFolder_();
    getBackupSpreadsheetIds_().forEach(function(id) {
      try {
        var file = DriveApp.getFileById(id);
        var baseName = file.getName();
        var copy = file.makeCopy(baseName + "_BACKUP_" + stamp, folder);
        result.files.push({name: copy.getName(), url: copy.getUrl()});
        // जुन्या प्रती काढा — फक्त शेवटच्या BACKUP_KEEP_COPIES ठेवा
        var prefix = baseName + "_BACKUP_";
        var all = [];
        var it = folder.getFiles();
        while (it.hasNext()) {
          var f = it.next();
          if (f.getName().indexOf(prefix) === 0) all.push(f);
        }
        all.sort(function(a, b) { return a.getName() < b.getName() ? 1 : (a.getName() > b.getName() ? -1 : 0); });
        for (var i = BACKUP_KEEP_COPIES; i < all.length; i++) all[i].setTrashed(true);
      } catch (e1) {
        result.errors.push(id + ": " + e1.toString());
      }
    });
  } catch (e) {
    result.errors.push(e.toString());
  }
  result.ok = result.errors.length === 0 && result.files.length > 0;
  if (result.ok) {
    // Backup यशस्वी झाल्यावरच जुन्या Log नोंदी (९० दिवसांपेक्षा जुन्या) Archive करा
    try { result.logArchived = archiveOldLog_(90); } catch (eLg) { result.logArchived = -1; }
  } else {
    notifyBackupFailure_(result);
  }
  props.setProperty("LAST_BACKUP", JSON.stringify(result));
  logAudit("system", "trigger", "autoBackup", result.ok ? (result.files.length + " प्रती") : ("त्रुटी: " + result.errors.join(" | ")));
  return result;
}

function removeBackupTriggers() {
  ScriptApp.getProjectTriggers().forEach(function(t) {
    if (t.getHandlerFunction() === "backupSpreadsheets") ScriptApp.deleteTrigger(t);
  });
  PropertiesService.getScriptProperties().setProperty("BACKUP_SCHEDULE", "off");
}
// Editor मधून एकदा Run करा → रोज पहाटे ~२ वा. Backup
function setupDailyBackupTrigger() {
  removeBackupTriggers();
  ScriptApp.newTrigger("backupSpreadsheets").timeBased().everyDays(1).atHour(2).create();
  PropertiesService.getScriptProperties().setProperty("BACKUP_SCHEDULE", "daily");
}
// किंवा दर रविवारी पहाटे ~२ वा.
function setupWeeklyBackupTrigger() {
  removeBackupTriggers();
  ScriptApp.newTrigger("backupSpreadsheets").timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(2).create();
  PropertiesService.getScriptProperties().setProperty("BACKUP_SCHEDULE", "weekly");
}
// दुसऱ्या Spreadsheet(s) चे ID Backup यादीत जोडण्यासाठी Editor मधून Run करा: setExtraBackupSpreadsheetIds("ID1,ID2")
function setExtraBackupSpreadsheetIds(csv) {
  PropertiesService.getScriptProperties().setProperty("EXTRA_BACKUP_SS_IDS", (csv || "").toString());
}

function doRunBackup(d) {
  if (d.requesterRole !== "super") return {status:"error", message:"Backup चा अधिकार फक्त Super Master ला आहे."};
  var res = backupSpreadsheets();
  if (!res.ok) return {status:"error", message:"Backup अपूर्ण: " + res.errors.join(" | ")};
  return {rowIndex:0, mode:"created", count: res.files.length, ref:"backup", extra: res};
}

function notifyBackupFailure_(result) {
  try {
    var to = PropertiesService.getScriptProperties().getProperty("BACKUP_ALERT_EMAIL") || "";
    if (!to) { try { to = Session.getEffectiveUser().getEmail(); } catch (e0) {} }
    if (!to) return;
    MailApp.sendEmail(to, "⚠️ SGS School System — Backup अयशस्वी",
      "स्वयंचलित Backup अयशस्वी झाला.\n\nवेळ: " + result.time + "\nत्रुटी:\n" + (result.errors || []).join("\n") +
      "\n\nकृपया Apps Script Editor मध्ये backupSpreadsheets एकदा Run करून परवानग्या/जागा तपासा.");
  } catch (e) { /* Mail पाठवता न आल्यास Backup status मध्ये त्रुटी दिसतेच */ }
}

function doSetBackupSchedule(d) {
  if (d.requesterRole !== "super") return {status:"error", message:"Backup चा अधिकार फक्त Super Master ला आहे."};
  try {
    if (typeof d.alertEmail === "string") {
      var em = d.alertEmail.trim();
      if (em && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return {status:"error", message:"Email चुकीचा आहे."};
      PropertiesService.getScriptProperties().setProperty("BACKUP_ALERT_EMAIL", em);
    }
    if (typeof d.extraIds === "string") {
      var cleaned = d.extraIds.split(",").map(function(x){ return x.trim(); }).filter(function(x){ return !!x; }).join(",");
      setExtraBackupSpreadsheetIds(cleaned);
    }
    var mode = (d.mode || "").toString();
    if (mode === "daily") setupDailyBackupTrigger();
    else if (mode === "weekly") setupWeeklyBackupTrigger();
    else if (mode === "off") removeBackupTriggers();
    else if (mode) return {status:"error", message:"अपेक्षित mode: daily / weekly / off"};
    return {rowIndex:0, mode:"updated", ref:"backupSchedule:" + mode};
  } catch (err) {
    return {status:"error", message:"Trigger सेट करता आला नाही — Apps Script Editor मध्ये setupDailyBackupTrigger एकदा Run करून परवानगी द्या. (" + err.toString() + ")"};
  }
}

function doGetBackupStatus(p, cb) {
  try {
    if (p.requesterRole !== "super") return wrap(cb, {status:"error", message:"अधिकार फक्त Super Master ला आहे."});
    var props = PropertiesService.getScriptProperties();
    var last = null;
    try { last = JSON.parse(props.getProperty("LAST_BACKUP") || "null"); } catch (e) {}
    return wrap(cb, {status:"ok", last: last, schedule: props.getProperty("BACKUP_SCHEDULE") || "off",
      extraIds: props.getProperty("EXTRA_BACKUP_SS_IDS") || "", keep: BACKUP_KEEP_COPIES,
      alertEmail: props.getProperty("BACKUP_ALERT_EMAIL") || ""});
  } catch (err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

// ---------- 2. शाळा-व्यापी थकबाकी (बाकी-फी) यादी — फक्त Super Master ----------
var CLASS_ORDER_SRV = ["5th","6th","7th","8th","9th","10th"];
function classSortKey_(c) { var i = CLASS_ORDER_SRV.indexOf((c || "").toString().trim()); return i === -1 ? 99 : i; }

function doGetPendingFeesAll(p, cb) {
  try {
    if (p.requesterRole !== "super") return wrap(cb, {status:"error", message:"ही यादी पाहण्याचा अधिकार फक्त Super Master ला आहे."});
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var totalFee = getTotalFeePerStudent();
    var students = getRosterCached_("", "", p.nocache === "1").data;

    // V19.42: चालू (किंवा निवडलेल्या) वर्षाच्या FeesSummary मधून — प्रत्येक विद्यार्थ्याची एक ओळ
    feesEnsureMigrated_();
    var feeMap = {};
    feesSummaryRows_(normAcYear_(p.acYear)).forEach(function(fr) {
      var rg = (fr[0] || "").toString().trim().toLowerCase();
      if (rg) feeMap[rg] = {paid: parseFloat(fr[6]) || 0, date: (fr[7] || "").toString(), opening: parseFloat(fr[11]) || 0};
    });

    var out = [], collectedAll = 0, pendingTotal = 0;
    for (var k = 0; k < students.length; k++) {
      var st = students[k];
      var key = (st.regNo || "").toString().trim().toLowerCase();
      var chosen = feeMap[key] || null;
      var paid = chosen ? chosen.paid : 0, opening = chosen ? chosen.opening : 0;
      collectedAll += paid;
      var pending = Math.max(0, opening + totalFee - paid);
      if (pending <= 0) continue;
      pendingTotal += pending;
      out.push({
        regNo: st.regNo, fullName: st.fullName, iyatta: st.iyatta, tukdi: st.tukdi, rollNo: st.rollNo,
        acYear: st.acYear, paid: paid, opening: opening, pending: pending, hasEntry: !!chosen,
        lastPaidDate: chosen ? chosen.date : "",
        mobile: (st.whatsappMobile || st.alternateMobile || st.contact || "").toString()
      });
    }
    out.sort(function(a, b) {
      if (b.pending !== a.pending) return b.pending - a.pending;
      var ca = classSortKey_(a.iyatta), cb2 = classSortKey_(b.iyatta);
      if (ca !== cb2) return ca - cb2;
      return (a.fullName || "").toString().localeCompare((b.fullName || "").toString());
    });
    return wrap(cb, {status:"ok", data: out, totalFee: totalFee,
      summary: {totalStudents: students.length, pendingCount: out.length, pendingTotal: pendingTotal, collectedTotal: collectedAll}});
  } catch (err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

// ---------- 3. वर्ग-बढती (Promotion) Tool — फक्त Super Master ----------
var PROMO_LOG_HEADERS = ["Timestamp","BatchId","RegNo","FullName","OldClass","OldDivision","OldAcYear","NewClass","NewAcYear","By","Undone"];

function doPreviewPromotion(p, cb) {
  try {
    if (p.requesterRole !== "super") return wrap(cb, {status:"error", message:"वर्ग-बढतीचा अधिकार फक्त Super Master ला आहे."});
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName("Students");
    var counts = {};
    if (sh && sh.getLastRow() > 1) {
      var rows = sh.getRange(2, 1, sh.getLastRow() - 1, 11).getValues();
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        if (!r[10] && !r[2]) continue;
        var c = (r[6] || "").toString().trim();
        if (!c) continue;
        counts[c] = (counts[c] || 0) + 1;
      }
    }
    var classes = Object.keys(counts).sort(function(a, b) { return classSortKey_(a) - classSortKey_(b) || (a < b ? -1 : 1); })
      .map(function(c) {
        var idx = CLASS_ORDER_SRV.indexOf(c);
        var next = (idx !== -1 && idx < CLASS_ORDER_SRV.length - 1) ? CLASS_ORDER_SRV[idx + 1] : "";
        return {iyatta: c, count: counts[c], suggestedNext: next};
      });

    var batches = {};
    var logSh = ss.getSheetByName("PromotionLog");
    if (logSh && logSh.getLastRow() > 1) {
      var lr = logSh.getRange(2, 1, logSh.getLastRow() - 1, 11).getValues();
      for (var j = 0; j < lr.length; j++) {
        if ((lr[j][10] || "").toString() === "Y") continue;
        var b = lr[j][1];
        if (!b) continue;
        if (!batches[b]) batches[b] = {batchId: b, time: lr[j][0], count: 0, by: lr[j][9]};
        batches[b].count++;
      }
    }
    var recent = Object.keys(batches).map(function(k) { return batches[k]; }).slice(-5).reverse();
    return wrap(cb, {status:"ok", classes: classes, recentBatches: recent, classOrder: CLASS_ORDER_SRV, archiveBatches: listArchiveBatches_()});
  } catch (err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

function doPromoteStudents(d) {
  if (d.requesterRole !== "super") return {status:"error", message:"वर्ग-बढतीचा अधिकार फक्त Super Master ला आहे."};
  if ((d.confirm || "") !== "PROMOTE") return {status:"error", message:"खात्रीसाठी PROMOTE टाइप करणे आवश्यक आहे."};
  var map = {};
  try { map = JSON.parse(d.mapJson || "{}"); } catch (e) { return {status:"error", message:"वर्ग-नकाशा वाचता आला नाही."}; }
  var newAcYear = (d.newAcYear || "").toString().trim();
  if (!newAcYear) return {status:"error", message:"नवीन शैक्षणिक वर्ष (उदा. 2026-27) आवश्यक आहे."};
  // V19.65: वर्ष-स्वरूप व क्रम पडताळा — चुकीचे वर्ष (उदा. 2026-26) Students च्या column B मध्ये जाऊ नये
  var nyM = /^(\d{4})-(\d{2})$/.exec(newAcYear);
  if (!nyM || ("0" + ((parseInt(nyM[1], 10) + 1) % 100)).slice(-2) !== nyM[2]) return {status:"error", message:"नवीन शैक्षणिक वर्ष 2026-27 या स्वरूपात (शेवटचे अंक = पुढचे वर्ष) हवे. मिळाले: " + newAcYear};
  var nyDiff = acYearStart_(newAcYear) - acYearStart_(currentAcYear_());
  if (nyDiff !== 0 && nyDiff !== 1) return {status:"error", message:"नवीन वर्ष (" + newAcYear + ") चालू वर्ष (" + currentAcYear_() + ") च्या पुढचे (किंवा तेच, नवे वर्ष आधीच सुरू झाले असल्यास) हवे."};
  var keys = Object.keys(map).filter(function(k) { return map[k] && map[k] !== k; });
  if (!keys.length) return {status:"error", message:"बढती द्यायचा किमान एक वर्ग निवडा."};

  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    lockWaitTimed_(lock, 30000); locked = true;
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName("Students");
    if (!sh || sh.getLastRow() < 2) return {status:"error", message:"Students sheet रिकामी आहे."};
    var n = sh.getLastRow() - 1;

    // सुरक्षेसाठी बढतीपूर्वीची Students sheet ची प्रत (लपवलेली) याच Spreadsheet मध्ये ठेवा
    var stamp = Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyyMMdd_HHmm");
    var bkName = "Students_BeforePromotion_" + stamp;
    var bk = makeStudentsBackup_(sh, bkName, "Students_BeforePromotion_");   // V19.40: SGS_Deleted_Backup फाइलमध्ये (मुख्य फाइल हलकी)
    // V19.65: बढती सुरू करण्यापूर्वी Backup खरोखर पूर्ण आहे का ते पडताळा (ओळी/स्तंभ + पहिली/शेवटची Reg No); नसेल तर बढती होत नाही
    var bkOk = false;
    try {
      var lastR = sh.getLastRow(), bsh = bk && bk.sheet;
      bkOk = !!bsh && bsh.getLastRow() === lastR && bsh.getLastColumn() === sh.getLastColumn() &&
        String(bsh.getRange(2, 3).getValue()) === String(sh.getRange(2, 3).getValue()) && String(bsh.getRange(lastR, 3).getValue()) === String(sh.getRange(lastR, 3).getValue());
    } catch (eBk) { bkOk = false; }
    if (!bkOk) { try { dropBackup_(bk); } catch (eDr) {} return {status:"error", message:"Students चा Backup पडताळणीत अयशस्वी (ओळी/स्तंभ जुळले नाहीत) — बढती केलेली नाही. पुन्हा प्रयत्न करा."}; }

    var base = sh.getRange(2, 1, n, 11).getValues();             // A..K
    var accYearCol = base.map(function(r) { return [r[1]]; });    // B
    var classDiv = base.map(function(r) { return [r[6], r[7]]; }); // G:H
    var batchId = "P" + stamp;
    var ts = new Date().toLocaleString("en-IN");
    var logRows = [], perClass = {};

    for (var i = 0; i < n; i++) {
      var r = base[i];
      if (!r[10] && !r[2]) continue;
      var oldCls = (r[6] || "").toString().trim();
      var newCls = map[oldCls];
      if (!newCls || newCls === oldCls) continue;
      logRows.push([ts, batchId, r[2], r[10], oldCls, r[7], r[1], newCls, newAcYear, d.requesterUser || "", ""]);
      classDiv[i][0] = newCls;
      accYearCol[i][0] = newAcYear;
      perClass[oldCls + " → " + newCls] = (perClass[oldCls + " → " + newCls] || 0) + 1;
    }
    if (!logRows.length) { dropBackup_(bk); return {status:"error", message:"निवडलेल्या वर्गांमध्ये बढती देण्यासारखे विद्यार्थी सापडले नाहीत."}; }

    sh.getRange(2, 2, n, 1).setValues(accYearCol);
    sh.getRange(2, 7, n, 2).setValues(classDiv);

    var logSh = getOrCreateSheet("PromotionLog", PROMO_LOG_HEADERS);
    ensureRows_(logSh, logSh.getLastRow() + logRows.length);
    logSh.getRange(logSh.getLastRow() + 1, 1, logRows.length, PROMO_LOG_HEADERS.length).setValues(logRows);
    markStudentsBulkChange_();
    invalidateRosterCache_();
    return {rowIndex: 0, mode: "updated", count: logRows.length, ref: "promotion " + batchId,
      extra: {batchId: batchId, backupSheet: bkName, backupExternal: !!bk.external, backupRows: n, perClass: perClass}};
  } catch (err) {
    return {status:"error", message:err.toString()};
  } finally {
    if (locked) lock.releaseLock();
  }
}

function doUndoPromotion(d) {
  if (d.requesterRole !== "super") return {status:"error", message:"अधिकार फक्त Super Master ला आहे."};
  var batchId = (d.batchId || "").toString().trim();
  if (!batchId) return {status:"error", message:"Batch ID आवश्यक आहे."};
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    lockWaitTimed_(lock, 30000); locked = true;
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName("Students");
    var logSh = ss.getSheetByName("PromotionLog");
    if (!sh || !logSh || logSh.getLastRow() < 2) return {status:"error", message:"PromotionLog सापडला नाही."};
    var n = sh.getLastRow() - 1;
    var base = sh.getRange(2, 1, n, 11).getValues();
    var accYearCol = base.map(function(r) { return [r[1]]; });
    var classDiv = base.map(function(r) { return [r[6], r[7]]; });
    var rowByReg = {};
    for (var i = 0; i < n; i++) {
      var rg = (base[i][2] || "").toString().trim().toLowerCase();
      if (rg) rowByReg[rg] = i;
    }
    var lm = logSh.getLastRow() - 1;
    var lr = logSh.getRange(2, 1, lm, 11).getValues();
    var undone = [], restored = 0, skipped = 0, found = 0;
    for (var j = 0; j < lm; j++) {
      undone.push([lr[j][10]]);
      if ((lr[j][1] || "").toString() !== batchId || (lr[j][10] || "").toString() === "Y") continue;
      found++;
      var idx = rowByReg[(lr[j][2] || "").toString().trim().toLowerCase()];
      if (idx === undefined) { skipped++; continue; }
      // विद्यार्थी बढतीनंतर पुन्हा हलवला/बदलला असल्यास त्याला हात लावू नका
      if ((classDiv[idx][0] || "").toString().trim() !== (lr[j][7] || "").toString().trim()) { skipped++; continue; }
      classDiv[idx][0] = lr[j][4];
      if (lr[j][8]) accYearCol[idx][0] = lr[j][6];
      undone[j][0] = "Y";
      restored++;
    }
    if (!found) return {status:"error", message:"हा Batch सापडला नाही किंवा आधीच Undo झाला आहे."};
    sh.getRange(2, 2, n, 1).setValues(accYearCol);
    sh.getRange(2, 7, n, 2).setValues(classDiv);
    logSh.getRange(2, 11, lm, 1).setValues(undone);
    markStudentsBulkChange_();
    invalidateRosterCache_();
    return {rowIndex: 0, mode: "updated", count: restored, ref: "undo " + batchId, extra: {restored: restored, skipped: skipped}};
  } catch (err) {
    return {status:"error", message:err.toString()};
  } finally {
    if (locked) lock.releaseLock();
  }
}

// ---------- 4. "आज कोणी हजेरी भरली नाही" — प्रशासकीय देखरेख ----------
function doGetAttendancePending(p, cb) {
  try {
    if (!isMasterOrClerk_(p.requesterRole)) {
      return wrap(cb, {status:"error", message:"ही माहिती पाहण्याचा अधिकार Super Master / Master / लिपिक यांना आहे."});
    }
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var date = ISO_DATE_RE.test((p.date || "").toString().trim()) ? p.date.toString().trim() : todayStr();
    var dm = ISO_DATE_RE.exec(date);
    var isSunday = new Date(parseInt(dm[1], 10), parseInt(dm[2], 10) - 1, parseInt(dm[3], 10)).getDay() === 0;

    // अपेक्षित वर्ग-शिक्षक: Users sheet मधील role=teacher + AssignedClass + मोबाईल (स्तंभ F)
    var teachers = [];
    var uSh = ss.getSheetByName("Users");
    if (uSh && uSh.getLastRow() > 1) {
      var ucols = Math.min(6, uSh.getMaxColumns());
      var uRows = uSh.getRange(2, 1, uSh.getLastRow() - 1, ucols).getValues();
      for (var i = 0; i < uRows.length; i++) {
        var u = uRows[i];
        if (normRole_(u[2]) !== "teacher") continue;
        var parts = (u[4] || "").toString().split("|");
        if (!parts[0]) continue;
        teachers.push({username: u[0], label: u[3] || u[0], iyatta: parts[0].trim(), tukdi: (parts[1] || "").trim(), mobile: ucols >= 6 ? phoneDigits_(u[5]) : ""});
      }
    }

    // हजेरी भरल्याची नोंद: AttMarks (प्रत्येक Save ची एक ओळ — शून्य-अनुपस्थित Save सुद्धा). AttMarks नसेल तरच Log चा शेवटचा भाग.
    var marked = {};
    var marks = attMarksRowsForDate_(date);
    if (marks !== null) {
      marks.forEach(function(m) {
        marked[(m[1] || "").toString().trim() + "-" + (m[2] || "").toString().trim()] = {by: m[6], time: (m[7] || "").toString().split(",").pop().trim()};
      });
    } else {
      {   // V19.48: त्या तारखेच्या महिन्याची Log_YYYY_MM (स्थलांतरापूर्वी जुनी Log सुद्धा)
        var lRows = logRowsForMonth_(date.slice(0, 7).replace("-", "_"), 4000);
        for (var j = 0; j < lRows.length; j++) {
          var lr = lRows[j];
          if ((lr[3] || "").toString() !== "saveAttendance") continue;
          var ref = (lr[4] || "").toString();
          var sp = ref.lastIndexOf(" ");
          if (sp < 1 || ref.slice(sp + 1) !== date) continue;
          var tm = lr[0] instanceof Date ? Utilities.formatDate(lr[0], "Asia/Kolkata", "HH:mm") : (lr[0] || "").toString();
          marked[ref.slice(0, sp)] = {by: lr[1], time: tm};
        }
      }
    }
    // त्या दिवशी अनुपस्थित विद्यार्थी नोंदवलेले वर्गही "भरले" समजा
    readAttendanceDateRows_(date).forEach(function(r) {
      if (fmt(r[1]) !== date) return;
      var k2 = (r[2] || "").toString().trim() + "-" + (r[3] || "").toString().trim();
      if (!marked[k2]) marked[k2] = {by: r[8], time: ""};
    });

    var pending = [], done = [], covered = {};
    teachers.forEach(function(t) {
      var key = t.iyatta + "-" + t.tukdi;
      covered[key] = true;
      var m = marked[key];
      if (m) done.push({username: t.username, label: t.label, iyatta: t.iyatta, tukdi: t.tukdi, mobile: t.mobile, by: m.by, time: m.time});
      else pending.push({username: t.username, label: t.label, iyatta: t.iyatta, tukdi: t.tukdi, mobile: t.mobile});
    });
    pending.sort(function(a, b) { return classSortKey_(a.iyatta) - classSortKey_(b.iyatta) || (a.tukdi < b.tukdi ? -1 : 1); });

    // Students मध्ये आहेत पण कोणत्याही वर्ग-शिक्षकाला नेमलेले नाहीत असे वर्ग (वर्ग-यादी Cache मधून)
    var unassigned = [], seen = {};
    getRosterCached_("", "", false).data.forEach(function(st) {
      var ci = (st.iyatta || "").toString().trim(), ct = (st.tukdi || "").toString().trim();
      if (!ci) return;
      var ck = ci + "-" + ct;
      if (seen[ck]) return;
      seen[ck] = true;
      if (!covered[ck]) unassigned.push({iyatta: ci, tukdi: ct});
    });
    return wrap(cb, {status:"ok", date: date, isSunday: isSunday, totalExpected: teachers.length,
      pending: pending, done: done, unassigned: unassigned});
  } catch (err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}


// =====================================================================
// ===== V19.36 — सुरक्षा: Server-side Login + स्वाक्षरी केलेला Token =====
// =====================================================================
// पूर्वी Role फक्त browser पाठवत होता (कोणीही requesterRole=super पाठवू शकत होता). आता Login ला server Username/Password तपासतो
// व HMAC ने स्वाक्षरी केलेला Token देतो; पुढील प्रत्येक विनंतीत Token तपासून Role server स्वतः ठरवतो.
// स्थलांतर: (१) setSuperCredentials('user_s','पासवर्ड') (२) नवीन Deploy (३) Login चाचणी (४) enableAuthEnforcement()
var TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
var VALID_ROLES = ["super","master","deo","cert","teacher","peon","staff"];
// Users sheet मध्ये "Peon" / " Teacher " / " Staff " असे मोठ्या अक्षरात किंवा space सह लिहिले तरी लहान अक्षरात बदलून तपासतो.
function normRole_(r) { return (r || "").toString().trim().toLowerCase(); }
var AUTH_PUBLIC_ACTIONS = {ping:1, login:1, verify:1};
var TEACHER_CLASS_ACTIONS = {getClassStudents:1, getTeacherDashboard:1, saveAttendance:1, getAttendance:1, getAttendanceAnalytics:1, getEarlyLeave:1, saveEarlyLeave:1, getScholarship:1, saveScholarship:1, getFees:1, getTransport:1};   // V19.54: getFees/getTransport जोडले — शिक्षक वर्ग-यादी मोडमध्ये दुसऱ्या वर्गाची/संपूर्ण शाळेची फी मागवू शकत नाही
// Peon (शिपाई) फक्त हेच करू शकतो: विद्यार्थी शोध/प्रोफाइल (getAll), घरी जाणाऱ्यांची यादी, मार्क-आउट, स्वतःचा Password बदल, स्वतःचा पगार दाखला, स्वतःची रजा नोंदवही
var PEON_ACTIONS = {getAll:1, getStudentsDelta:1, getEarlyLeavePeon:1, markEarlyLeaveOut:1, changePassword:1, getPhotoData:1, getClassTeachers:1, getSalaryMeta:1, getSalaryRecord:1, getAnnualSalary:1, getForm16ArchiveList:1, getForm16ArchivePdf:1, getStaffLeaves:1, applyStaffLeave:1, logClientErrors:1};   // V19.61: logClientErrors — सर्व भूमिका (Token सह)
// Staff (गैर-वर्गशिक्षक कर्मचारी) फक्त स्वतःचा पगार दाखला / वार्षिक विवरणपत्र / जुने Form 16, स्वतःची रजा नोंदवही आणि स्वतःचा Password बदलू शकतो
var STAFF_ACTIONS = {getSalaryMeta:1, getSalaryRecord:1, getAnnualSalary:1, getForm16ArchiveList:1, getForm16ArchivePdf:1, getStaffLeaves:1, applyStaffLeave:1, changePassword:1, logClientErrors:1};
var _authSecretMem = null;

function authSecret_() {
  if (_authSecretMem) return _authSecretMem;
  var props = PropertiesService.getScriptProperties();
  var s = props.getProperty("AUTH_SECRET");
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); props.setProperty("AUTH_SECRET", s); }
  _authSecretMem = s;
  return s;
}
function hmacB64_(msg) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(msg, authSecret_()));
}
function safeEq_(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  var d = 0;
  for (var i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
function signToken_(payload) {
  var b64 = Utilities.base64EncodeWebSafe(JSON.stringify(payload), Utilities.Charset.UTF_8);
  return b64 + "." + hmacB64_(b64);
}
function verifyToken_(tok) {
  try {
    if (!tok) return null;
    var parts = String(tok).split(".");
    if (parts.length !== 2) return null;
    if (!safeEq_(hmacB64_(parts[0]), parts[1])) return null;
    var payload = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString("UTF-8"));
    if (!payload || !payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch (e) { return null; }
}
function authEnforced_() {
  return PropertiesService.getScriptProperties().getProperty("AUTH_ENFORCE") === "1";
}

// प्रत्येक doGet/doPost च्या सुरुवातीला. null = पुढे जा; object = त्रुटी परत करा.
function applyAuth_(p) {
  var act = (p.action || "").toString();
  // बाहेरून आलेल्या (browser ने पाठवलेल्या) अंतर्गत चिन्हांना मान्यता नाही
  delete p._authed;
  delete p._tClass;   // V19.47: शिक्षकाचा वर्ग फक्त Token मधून (browser ने पाठवलेला नाही)
  AUDIT_CTX_ = {user: "", role: ""};   // V19.61
  if (AUTH_PUBLIC_ACTIONS[act]) return null;
  var payload = verifyToken_(p.token);
  if (payload) {
    p._authed = true;
    p.requesterRole = payload.r;
    p.requesterUser = payload.u;
    p.auditUser = payload.u;
    p.auditRole = payload.r;
    AUDIT_CTX_ = {user: String(payload.u || ""), role: String(payload.r || "")};   // V19.61: d/p नसलेल्या सहाय्यक फंक्शन्ससाठी (उदा. फोटो-लिंक)
    p._tClass = (payload.r === "teacher") ? String(payload.c || "") : "";   // V19.47
    if (payload.r === "peon" && !PEON_ACTIONS[act]) {
      return {status:"error", code:"forbidden", message:"या User ला हे करण्याचा अधिकार नाही."};
    }
    if (payload.r === "staff" && !STAFF_ACTIONS[act]) {
      return {status:"error", code:"forbidden", message:"फक्त स्वतःचा पगार दाखला आणि Password बदलण्याचा अधिकार आहे."};
    }
    if (payload.r === "teacher" && TEACHER_CLASS_ACTIONS[act] && payload.c) {
      var cp = String(payload.c).split("|");
      p.iyatta = (cp[0] || "").trim();
      p.tukdi = (cp[1] || "").trim();
    }
    return null;
  }
  if (authEnforced_()) {
    return {status:"error", code:"auth", message:"Session संपले किंवा Login झाले नाही — कृपया पुन्हा Login करा."};
  }
  return null; // जुने (अजून Enforce न केलेले) व्यवहार जसे आहेत तसे चालतात
}

function doLogin(p, cb) {
  try {
    var username = (p.username || "").toString().trim();
    var password = (p.password || "").toString();
    if (!username || !password) return wrap(cb, {status:"error", code:"badcred", message:"Username व Password आवश्यक आहे."});
    var cache = CacheService.getScriptCache();
    var fk = "lf_" + username.toLowerCase();
    var fails = parseInt(cache.get(fk) || "0", 10) || 0;
    if (fails >= 8) return wrap(cb, {status:"error", code:"locked", message:"खूप चुकीचे प्रयत्न झाले — १५ मिनिटांनी पुन्हा प्रयत्न करा."});

    var user = null;
    var sh = getUsersSheet();
    if (sh.getLastRow() > 1) {
      var rows = sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues();
      for (var i = 0; i < rows.length; i++) {
        if ((rows[i][0] || "").toString().trim() === username && passwordMatches_(rows[i][1], password)) {
          var rl = normRole_(rows[i][2]);
          if (VALID_ROLES.indexOf(rl) === -1) {
            return wrap(cb, {status:"error", code:"badrole", message:"या User चा Role (" + (rows[i][2] || "रिकामा") + ") अमान्य आहे. Users sheet मध्ये Role: super / master / deo / cert / teacher / peon / staff यापैकी एक हवा."});
          }
          user = {role: rl, label: rows[i][3] || username, assignedClass: (rows[i][4] || "").toString()};
          break;
        }
      }
    }
    if (!user) {
      var props = PropertiesService.getScriptProperties();
      var su = props.getProperty("SUPER_USER"), sp = props.getProperty("SUPER_PASS");
      if (su && sp && username === su && safeEq_(password, sp)) user = {role: "super", label: "Super Master User", assignedClass: ""};
    }
    if (!user) {
      cache.put(fk, String(fails + 1), 900);
      logAudit(username, "", "loginFailed", "");
      return wrap(cb, {status:"error", code:"badcred", message:"Username किंवा Password चुकीचा आहे."});
    }
    cache.remove(fk);
    try { PropertiesService.getScriptProperties().setProperty("LOGIN_SEEN_" + user.role, String(Date.now())); } catch (eSeen) {}   // V19.52: या भूमिकेचा Token-Login चालल्याची नोंद (सक्तीपूर्वी पूर्व-तपासणीसाठी)
    var exp = Date.now() + TOKEN_TTL_MS;
    var token = signToken_({u: username, r: user.role, c: user.assignedClass, exp: exp});
    logAudit(username, user.role, "login", "");
    return wrap(cb, {status:"ok", token: token, exp: exp,
      user: {username: username, role: user.role, label: user.label, assignedClass: user.assignedClass}});
  } catch (err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

// ---- Apps Script Editor मधून Run करण्याचे functions ----
function setSuperCredentials(username, password) {
  if (!username || !password || String(password).length < 8) throw new Error("Username द्या व Password किमान ८ अक्षरी असावा.");
  var props = PropertiesService.getScriptProperties();
  props.setProperty("SUPER_USER", String(username));
  props.setProperty("SUPER_PASS", String(password));
  Logger.log("Super credentials सेट झाले. आता नवीन Deploy करून Login तपासा, मग enableAuthEnforcement() Run करा.");
}
// V19.52: Token सक्ती चालू करण्यापूर्वी — Users मधील प्रत्येक भूमिकेने Token-Login यशस्वीपणे केल्याची खात्री (अन्यथा त्यांना बाहेर पडावे लागेल)
function securityPreflight() {
  var props = PropertiesService.getScriptProperties();
  var roles = {}, defaults = 0, plain = 0, hashed = 0;
  var sh = getUsersSheet();
  if (sh.getLastRow() > 1) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues().forEach(function(r) {
      if (!r[0]) return;
      var rl = normRole_(r[2]); roles[rl] = (roles[rl] || 0) + 1;
      var pw = (r[1] || "").toString();
      if (isHashedPw_(pw)) hashed++; else if (pw) plain++;
      if (pw === "Pass@1234") defaults++;
    });
  }
  var seen = {}, missing = [];
  Object.keys(roles).forEach(function(rl) {
    var t = props.getProperty("LOGIN_SEEN_" + rl);
    seen[rl] = t ? new Date(parseInt(t, 10)).toISOString() : "";
    if (!t) missing.push(rl);
  });
  var superOk = !!(props.getProperty("SUPER_USER") && props.getProperty("SUPER_PASS"));
  var rep = {superConfigured: superOk, rolesInUsers: roles, tokenLoginSeen: seen, rolesNeverLoggedInWithToken: missing,
    enforced: authEnforced_(), passwordsHashed: pwHashed_(), plainPasswords: plain, hashedPasswords: hashed, defaultPasswordUsers: defaults,
    readyForEnforcement: superOk && !missing.length};
  Logger.log(JSON.stringify(rep, null, 1));
  return rep;
}
function enableAuthEnforcement() {
  var rep = securityPreflight();
  if (!rep.superConfigured) {
    throw new Error("आधी setSuperCredentials('user_s','पासवर्ड') Run करा, नाहीतर Super Master ला बाहेर पडावे लागेल.");
  }
  if (rep.rolesNeverLoggedInWithToken.length) {
    throw new Error("या भूमिकांनी नवीन (Token) Login अजून एकदाही केलेला नाही: " + rep.rolesNeverLoggedInWithToken.join(", ") +
      ". आधी प्रत्येक भूमिकेच्या एका User ने ॲपमध्ये Login करून पाहा. नंतर पुन्हा Run करा — किंवा तरीही सक्ती करायची असेल तर enableAuthEnforcementForce() Run करा.");
  }
  authSecret_();
  PropertiesService.getScriptProperties().setProperty("AUTH_ENFORCE", "1");
  Logger.log("Token सक्ती चालू. आता Token शिवाय कोणतीही विनंती नाकारली जाईल. (परत जाण्यासाठी: disableAuthEnforcement)");
}
function enableAuthEnforcementForce() {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty("SUPER_USER") || !props.getProperty("SUPER_PASS")) throw new Error("आधी setSuperCredentials Run करा.");
  authSecret_();
  props.setProperty("AUTH_ENFORCE", "1");
  Logger.log("Token सक्ती (Force) चालू. पूर्व-तपासणी वगळली.");
}
// सर्व साधे Password hash करा. पूर्वअट: Token सक्ती चालू + Super Password सर्व्हरवर. आधी Users ची पूर्ण प्रत "Users_BACKUP_<वेळ>" (लपवलेली) बनते.
function hashAllPasswords() {
  var props = PropertiesService.getScriptProperties();
  if (!authEnforced_()) throw new Error("आधी Token सक्ती चालू करा (enableAuthEnforcement) — नाहीतर जुना Login (साधे Password वाचणारा) बंद पडेल.");
  if (!props.getProperty("SUPER_USER") || !props.getProperty("SUPER_PASS")) throw new Error("आधी setSuperCredentials Run करा.");
  var lock = LockService.getScriptLock();
  lockWaitTimed_(lock, 30000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = getUsersSheet();
    var n = sh.getLastRow();
    if (n < 2) { props.setProperty("PW_HASHED", "1"); return {hashed: 0, backup: ""}; }
    var stamp = Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyyMMdd_HHmm");
    var bk = sh.copyTo(ss); bk.setName("Users_BACKUP_" + stamp);
    try { bk.hideSheet(); } catch (eH) {}
    if (bk.getLastRow() !== n) { ss.deleteSheet(bk); throw new Error("Backup पडताळणी अयशस्वी — काहीही बदलले नाही."); }
    var rng = sh.getRange(2, 2, n - 1, 1), vals = rng.getValues(), cnt = 0;
    for (var i = 0; i < vals.length; i++) {
      var v = (vals[i][0] || "").toString();
      if (v && !isHashedPw_(v)) { vals[i][0] = hashPassword_(v); cnt++; }
    }
    rng.setValues(vals);
    props.setProperty("PW_HASHED", "1");
    Logger.log("Password hash झाले: " + cnt + ". Backup Sheet: Users_BACKUP_" + stamp + " (लपवलेली — पूर्ण साधे Password तिथे आहेत; पडताळणी झाल्यावर ती मिटवा).");
    return {hashed: cnt, backup: "Users_BACKUP_" + stamp};
  } finally { try { lock.releaseLock(); } catch (e) {} }
}
// आणीबाणी: सर्वात ताज्या Users_BACKUP_* मधून Password स्तंभ परत आणतो व PW_HASHED=0 करतो
function restoreUsersFromBackup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var names = ss.getSheets().map(function(x) { return x.getName(); }).filter(function(n) { return /^Users_BACKUP_/.test(n); }).sort();
  if (!names.length) throw new Error("Users_BACKUP_* Sheet सापडली नाही.");
  var bk = ss.getSheetByName(names[names.length - 1]), sh = getUsersSheet();
  var src = bk.getRange(2, 1, bk.getLastRow() - 1, 2).getValues(), cur = sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues();
  var map = {}; src.forEach(function(r) { map[(r[0] || "").toString().trim()] = r[1]; });
  var restored = 0;
  for (var i = 0; i < cur.length; i++) { var k = (cur[i][0] || "").toString().trim(); if (map.hasOwnProperty(k)) { cur[i][1] = map[k]; restored++; } }
  sh.getRange(2, 2, cur.length, 1).setValues(cur.map(function(r) { return [r[1]]; }));
  PropertiesService.getScriptProperties().setProperty("PW_HASHED", "0");
  Logger.log("Password परत आणले: " + restored + " (स्त्रोत: " + names[names.length - 1] + ").");
  return {restored: restored, from: names[names.length - 1]};
}
function disableAuthEnforcement() {
  PropertiesService.getScriptProperties().setProperty("AUTH_ENFORCE", "0");
}
// सर्व चालू Login Session तात्काळ रद्द करण्यासाठी (गुप्त की बदलते)
function revokeAllSessions() {
  PropertiesService.getScriptProperties().setProperty("AUTH_SECRET", Utilities.getUuid() + Utilities.getUuid());
  _authSecretMem = null;
}

function doGetSecurityStatus(p, cb) {
  try {
    if (p.requesterRole !== "super") return wrap(cb, {status:"error", message:"अधिकार फक्त Super Master ला आहे."});
    var props = PropertiesService.getScriptProperties();
    var seedPass = false;
    var sh = getUsersSheet();
    if (sh.getLastRow() > 1) {
      var rows = sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues();
      for (var i = 0; i < rows.length; i++) if ((rows[i][1] || "").toString() === "Pass@1234") seedPass = true;
    }
    var pre = securityPreflight();
    return wrap(cb, {status:"ok", enforced: authEnforced_(), tokenActive: !!p._authed,
      superConfigured: !!(props.getProperty("SUPER_USER") && props.getProperty("SUPER_PASS")), defaultPasswordsPresent: seedPass,
      passwordsHashed: pre.passwordsHashed, plainPasswords: pre.plainPasswords, hashedPasswords: pre.hashedPasswords,
      rolesNeverLoggedInWithToken: pre.rolesNeverLoggedInWithToken, readyForEnforcement: pre.readyForEnforcement});
  } catch (err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

// =====================================================================
// ===== V19.36 — हजेरी विश्लेषण (उपस्थिती % + सलग गैरहजेरी) =====
// =====================================================================
function doGetAttendanceAnalytics(p, cb) {
  try {
    var role = p.requesterRole;
    if (!isMasterOrClerk_(role) && role !== "teacher") {
      return wrap(cb, {status:"error", message:"हे विश्लेषण पाहण्याचा अधिकार नाही."});
    }
    var iyatta = (p.iyatta || "").toString().trim();
    var tukdi = (p.tukdi || "").toString().trim();
    var month = (p.month || "").toString().trim();
    var minRun = Math.max(2, parseInt(p.minRun, 10) || 3);
    if (!iyatta) return wrap(cb, {status:"error", message:"वर्ग निवडा."});
    if (!/^\d{4}-\d{2}$/.test(month)) return wrap(cb, {status:"error", message:"महिना YYYY-MM स्वरूपात हवा."});
    var from = month + "-01", to = month + "-31";
    var ckey = "ana_" + month + "_" + encodeURIComponent(iyatta + "|" + tukdi) + "_" + minRun + "_" + attVer_() + "_" + rosterVer_();
    var hitA = cacheGetBig_(ckey);
    if (hitA) { hitA.cached = true; return wrap(cb, hitA); }

    var roster = getRosterCached_(iyatta, tukdi, false).data;

    // कार्यदिवस = त्या वर्ग-तुकडीसाठी ज्या तारखांना हजेरी Save झाली (शून्य अनुपस्थित असलेल्या Save सह)
    var workByDiv = {};
    function addWork(div, date) {
      if (date < from || date > to) return;
      (workByDiv[div] = workByDiv[div] || {})[date] = true;
    }
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    // कार्यदिवस: AttMarks (प्रत्येक वर्गाची प्रत्येक दिवशीची Save) — नसेल तरच जुनी पद्धत (Log)
    var marksRows = attMarksMonthRows_(month.replace("-", "_"));
    if (marksRows !== null) {
      marksRows.forEach(function(m) {
        var div = (m[1] || "").toString().trim() + "-" + (m[2] || "").toString().trim();
        if (div.indexOf(iyatta + "-") !== 0) return;
        if (tukdi && div !== iyatta + "-" + tukdi) return;
        addWork(div, fmt(m[0]));
      });
    } else {
      {   // V19.48: त्या महिन्याची Log_YYYY_MM (स्थलांतरापूर्वी जुनी Log सुद्धा)
        var lRows = logRowsForMonth_(month.replace("-", "_"), 20000);   // [3]=Action, [4]=Reference
        for (var i = 0; i < lRows.length; i++) {
          if ((lRows[i][3] || "").toString() !== "saveAttendance") continue;
          var ref = (lRows[i][4] || "").toString();
          var sp = ref.lastIndexOf(" ");
          if (sp < 1) continue;
          var div2 = ref.slice(0, sp), dt = ref.slice(sp + 1);
          if (div2.indexOf(iyatta + "-") !== 0) continue;
          if (tukdi && div2 !== iyatta + "-" + tukdi) continue;
          addWork(div2, dt);
        }
      }
    }
    var attRows = readAttendanceRows_(from, to);
    var absByReg = {};
    for (var a = 0; a < attRows.length; a++) {
      var r = attRows[a];
      var d0 = fmt(r[1]);
      if (d0 < from || d0 > to) continue;
      if ((r[2] || "").toString().trim() !== iyatta) continue;
      if (tukdi && (r[3] || "").toString().trim() !== tukdi) continue;
      addWork(iyatta + "-" + (r[3] || "").toString().trim(), d0); // अनुपस्थित नोंद असलेला दिवसही कार्यदिवस
      var rg = (r[4] || "").toString().trim().toLowerCase();
      (absByReg[rg] = absByReg[rg] || {})[d0] = true;
    }

    var students = [], streaks = [], totalPct = 0, counted = 0;
    for (var k = 0; k < roster.length; k++) {
      var st = roster[k];
      var div2 = st.iyatta + "-" + st.tukdi;
      var days = Object.keys(workByDiv[div2] || {}).sort();
      var absDates = absByReg[(st.regNo || "").toString().trim().toLowerCase()] || {};
      var absent = 0, run = 0, maxRun = 0, runStart = "", bestFrom = "", bestTo = "";
      for (var d = 0; d < days.length; d++) {
        if (absDates[days[d]]) {
          absent++;
          if (run === 0) runStart = days[d];
          run++;
          if (run > maxRun) { maxRun = run; bestFrom = runStart; bestTo = days[d]; }
        } else { run = 0; }
      }
      var present = Math.max(0, days.length - absent);
      var pct = days.length ? Math.round(present * 1000 / days.length) / 10 : null;
      if (pct !== null) { totalPct += pct; counted++; }
      var mobile = (st.whatsappMobile || st.alternateMobile || st.contact || "").toString();
      students.push({regNo: st.regNo, fullName: st.fullName, rollNo: st.rollNo, iyatta: st.iyatta, tukdi: st.tukdi,
        workingDays: days.length, absent: absent, present: present, pct: pct, maxRun: maxRun, mobile: mobile});
      if (maxRun >= minRun) streaks.push({regNo: st.regNo, fullName: st.fullName, iyatta: st.iyatta, tukdi: st.tukdi,
        run: maxRun, from: bestFrom, to: bestTo, mobile: mobile});
    }
    students.sort(function(a, b) {
      if (a.tukdi !== b.tukdi) return a.tukdi < b.tukdi ? -1 : 1;
      return (parseInt(a.rollNo, 10) || 0) - (parseInt(b.rollNo, 10) || 0);
    });
    streaks.sort(function(a, b) { return b.run - a.run; });
    var workingDays = 0;
    Object.keys(workByDiv).forEach(function(kk) { workingDays = Math.max(workingDays, Object.keys(workByDiv[kk]).length); });
    var resA = {status:"ok", month: month, iyatta: iyatta, tukdi: tukdi, minRun: minRun, workingDays: workingDays,
      avgPct: counted ? Math.round(totalPct * 10 / counted) / 10 : null, students: students, streaks: streaks};
    if (archivedFlagMonth_(month)) resA.archived = true;   // V19.53
    cachePutBig_(ckey, resA, 600);
    return wrap(cb, resA);
  } catch (err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

// =====================================================================
// ===== V19.36 — वर्षअखेर: 10th Pass-out Archive, Roll No. पुन्हा क्रमांक, Log Archive =====
// =====================================================================
var ARCHIVE_PREFIX = "PassedOut_";

function pruneHiddenBackups_(prefix, keep) { pruneBackupSheets_(SpreadsheetApp.getActiveSpreadsheet(), prefix, keep); }
function pruneBackupSheets_(ss, prefix, keep) {
  try {
    var list = ss.getSheets().filter(function(sh) { return sh.getName().indexOf(prefix) === 0; });
    list.sort(function(a, b) { return a.getName() < b.getName() ? 1 : (a.getName() > b.getName() ? -1 : 0); });
    for (var i = keep; i < list.length; i++) ss.deleteSheet(list[i]);
  } catch (e) {}
}

function listArchiveBatches_() {
  var out = [];
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    ss.getSheets().forEach(function(sh) {
      if (sh.getName().indexOf(ARCHIVE_PREFIX) !== 0 || sh.getLastRow() < 2) return;
      var lc = sh.getLastColumn();
      var rows = sh.getRange(2, 1, sh.getLastRow() - 1, lc).getValues();
      var map = {};
      rows.forEach(function(r) {
        var b = (r[lc - 2] || "").toString();
        if (!b) return;
        if (!map[b]) map[b] = {batchId: b, sheet: sh.getName(), time: r[lc - 3], iyatta: (r[6] || "").toString(), count: 0};
        map[b].count++;
      });
      Object.keys(map).forEach(function(k) { out.push(map[k]); });
    });
  } catch (e) {}
  out.sort(function(a, b) { return a.batchId < b.batchId ? 1 : -1; });
  return out.slice(0, 5);
}

function doArchivePassedOut(d) {
  if (d.requesterRole !== "super") return {status:"error", message:"अधिकार फक्त Super Master ला आहे."};
  if ((d.confirm || "") !== "ARCHIVE") return {status:"error", message:"खात्रीसाठी ARCHIVE टाइप करणे आवश्यक आहे."};
  var cls = (d.iyatta || "").toString().trim();
  var label = (d.label || "").toString().trim();
  if (!cls) return {status:"error", message:"वर्ग निवडा."};
  if (!/^[0-9A-Za-z_\- ]{3,20}$/.test(label)) return {status:"error", message:"Archive चे नाव (उदा. 2026-27) द्या."};
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    lockWaitTimed_(lock, 30000); locked = true;
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName("Students");
    if (!sh || sh.getLastRow() < 2) return {status:"error", message:"Students sheet रिकामी आहे."};
    var sc = sh.getLastColumn(), n = sh.getLastRow() - 1;
    var header = sh.getRange(1, 1, 1, sc).getValues()[0];
    var all = sh.getRange(2, 1, n, sc).getValues();
    var stamp = Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyyMMdd_HHmm");

    var moved = [], kept = [];
    for (var i = 0; i < all.length; i++) {
      var r = all[i];
      if ((r[6] || "").toString().trim() === cls && (r[10] || r[2])) moved.push(r); else kept.push(r);
    }
    if (!moved.length) return {status:"error", message:"त्या वर्गात विद्यार्थी सापडले नाहीत."};

    makeStudentsBackup_(sh, "Students_BeforeArchive_" + stamp, "Students_BeforeArchive_");

    var arName = ARCHIVE_PREFIX + label.replace(/\s+/g, "_");
    var ar = ss.getSheetByName(arName);
    if (!ar) {
      ar = ss.insertSheet(arName);
      trimNewSheet_(ar, sc + 3);
      ar.getRange(1, 1, 1, sc + 3).setValues([header.concat(["ArchivedAt", "BatchId", "ArchivedBy"])]);
      ar.setFrozenRows(1);
    }
    var batchId = "A" + stamp;
    var ts = new Date().toLocaleString("en-IN");
    var outRows = moved.map(function(r) { return r.concat([ts, batchId, d.requesterUser || ""]); });
    ensureRows_(ar, ar.getLastRow() + outRows.length); ensureCols_(ar, sc + 3);
    ar.getRange(ar.getLastRow() + 1, 1, outRows.length, sc + 3).setValues(outRows);

    sh.getRange(2, 1, n, sc).clearContent();
    if (kept.length) sh.getRange(2, 1, kept.length, sc).setValues(kept);
    markStudentsBulkChange_();
    invalidateRosterCache_();
    return {rowIndex: 0, mode: "updated", count: moved.length, ref: "archive " + batchId,
      extra: {batchId: batchId, archiveSheet: arName},
      auditChanges: moved.map(function(r) { return {reg: r[2], field: "Status", old: "Students (" + cls + ")", nw: arName + " [" + batchId + "]"}; })};   // V19.61
  } catch (err) {
    return {status:"error", message:err.toString()};
  } finally {
    if (locked) lock.releaseLock();
  }
}

function doRestorePassedOut(d) {
  if (d.requesterRole !== "super") return {status:"error", message:"अधिकार फक्त Super Master ला आहे."};
  var batchId = (d.batchId || "").toString().trim();
  if (!batchId) return {status:"error", message:"Batch ID आवश्यक आहे."};
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    lockWaitTimed_(lock, 30000); locked = true;
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName("Students");
    var sc = sh.getLastColumn();
    var existing = {};
    if (sh.getLastRow() > 1) {
      sh.getRange(2, 3, sh.getLastRow() - 1, 1).getValues().forEach(function(r) { existing[(r[0] || "").toString().trim().toLowerCase()] = true; });
    }
    var back = [], skipped = 0, found = 0;
    ss.getSheets().forEach(function(ar) {
      if (ar.getName().indexOf(ARCHIVE_PREFIX) !== 0 || ar.getLastRow() < 2) return;
      var lc = ar.getLastColumn();
      var rows = ar.getRange(2, 1, ar.getLastRow() - 1, lc).getValues();
      var keep = [], changed = false;
      rows.forEach(function(r) {
        if ((r[lc - 2] || "").toString() !== batchId) { keep.push(r); return; }
        found++;
        var key = (r[2] || "").toString().trim().toLowerCase();
        if (key && existing[key]) { skipped++; keep.push(r); return; }
        back.push(r.slice(0, sc));
        changed = true;
      });
      if (changed) {
        ar.getRange(2, 1, rows.length, lc).clearContent();
        if (keep.length) ar.getRange(2, 1, keep.length, lc).setValues(keep);
      }
    });
    if (!found) return {status:"error", message:"हा Batch सापडला नाही."};
    if (back.length) { ensureRows_(sh, sh.getLastRow() + back.length); sh.getRange(sh.getLastRow() + 1, 1, back.length, sc).setValues(back); }
    markStudentsBulkChange_();
    invalidateRosterCache_();
    return {rowIndex: 0, mode: "updated", count: back.length, ref: "restore " + batchId, extra: {restored: back.length, skipped: skipped},
      auditChanges: back.map(function(r) { return {reg: r[2], field: "Status", old: "PassedOut_ [" + batchId + "]", nw: "Students (" + auditNorm_(r[6]) + ")"}; })};   // V19.61
  } catch (err) {
    return {status:"error", message:err.toString()};
  } finally {
    if (locked) lock.releaseLock();
  }
}

function nameCmp_(a, b) {
  a = (a || "").toString(); b = (b || "").toString();
  try { return a.localeCompare(b, "mr"); } catch (e) { return a < b ? -1 : (a > b ? 1 : 0); }
}
function isGirl_(g) { return /female|मुलगी|girl|स्त्री/i.test((g || "").toString()); }

function doRenumberRolls(d) {
  if (d.requesterRole !== "super") return {status:"error", message:"अधिकार फक्त Super Master ला आहे."};
  if ((d.confirm || "") !== "RENUMBER") return {status:"error", message:"खात्रीसाठी RENUMBER टाइप करणे आवश्यक आहे."};
  var order = (d.order || "name").toString();
  if (["name", "boys_first", "girls_first"].indexOf(order) === -1) return {status:"error", message:"क्रम चुकीचा आहे."};
  var classes = [];
  try { classes = JSON.parse(d.classesJson || "[]"); } catch (e) { return {status:"error", message:"वर्ग यादी वाचता आली नाही."}; }
  if (!classes.length) return {status:"error", message:"किमान एक वर्ग निवडा."};
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    lockWaitTimed_(lock, 30000); locked = true;
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName("Students");
    if (!sh || sh.getLastRow() < 2) return {status:"error", message:"Students sheet रिकामी आहे."};
    var n = sh.getLastRow() - 1;
    var base = sh.getRange(2, 1, n, 13).getValues(); // A..M
    var stamp = Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyyMMdd_HHmm");
    makeStudentsBackup_(sh, "Students_BeforeRoll_" + stamp, "Students_BeforeRoll_");

    var groups = {};
    for (var i = 0; i < n; i++) {
      var r = base[i];
      if (!r[10] && !r[2]) continue;
      var cls = (r[6] || "").toString().trim();
      if (classes.indexOf(cls) === -1) continue;
      var key = cls + "|" + (r[7] || "").toString().trim();
      (groups[key] = groups[key] || []).push({i: i, name: r[10], girl: isGirl_(r[12]), reg: (r[2] || "").toString()});
    }
    var rollCol = base.map(function(r) { return [r[9]]; });
    var changedCount = 0, rollAud = [];
    Object.keys(groups).forEach(function(k) {
      var list = groups[k];
      list.sort(function(a, b) {
        if (order !== "name" && a.girl !== b.girl) return (order === "boys_first") ? (a.girl ? 1 : -1) : (a.girl ? -1 : 1);
        var c = nameCmp_(a.name, b.name);
        return c !== 0 ? c : (a.reg < b.reg ? -1 : (a.reg > b.reg ? 1 : 0));
      });
      list.forEach(function(it, idx) {
        if (String(rollCol[it.i][0]) !== String(idx + 1)) { changedCount++; rollAud.push({reg: it.reg, field: "Roll No", old: rollCol[it.i][0], nw: idx + 1}); }   // V19.61
        rollCol[it.i][0] = idx + 1;
      });
    });
    sh.getRange(2, 10, n, 1).setValues(rollCol);
    markStudentsBulkChange_();
    invalidateRosterCache_();
    return {rowIndex: 0, mode: "updated", count: changedCount, ref: "renumber " + classes.join(","),
      extra: {groups: Object.keys(groups).length, backupSheet: "Students_BeforeRoll_" + stamp}, auditChanges: rollAud};
  } catch (err) {
    return {status:"error", message:err.toString()};
  } finally {
    if (locked) lock.releaseLock();
  }
}

// ---- Log Archive ----
function parseLogDate_(v) {
  if (v instanceof Date) return v;
  var s = (v || "").toString();
  var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s); // en-IN: dd/mm/yyyy
  if (m) return new Date(parseInt(m[3], 10), parseInt(m[2], 10) - 1, parseInt(m[1], 10));
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
  return null;
}
function archiveOldLog_(days) {
  if (logMigrated_()) return 0;   // V19.48: मासिक Log_ मुळे आता गरज नाही
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName("Log");
  if (!sh || sh.getLastRow() < 2) return 0;
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    lockWaitTimed_(lock, 20000); locked = true;
    var n = sh.getLastRow() - 1;
    var rows = sh.getRange(2, 1, n, 5).getValues();
    var cutoff = new Date(Date.now() - days * 86400000);
    var old = [], keep = [];
    rows.forEach(function(r) {
      var dt = parseLogDate_(r[0]);
      if (dt && dt < cutoff) old.push(r); else keep.push(r);
    });
    if (!old.length) return 0;
    var ar = ss.getSheetByName("Log_Archive");
    if (!ar) { ar = ss.insertSheet("Log_Archive"); trimNewSheet_(ar, 5); ar.appendRow(["Timestamp","User","Role","Action","Reference"]); }
    ensureRows_(ar, ar.getLastRow() + old.length);
    // आधी Archive मध्ये लिहा, मग Log मधून काढा — मध्येच अपयश आल्यास नोंदी हरवत नाहीत
    ar.getRange(ar.getLastRow() + 1, 1, old.length, 5).setValues(old.map(function(r) { r[0] = (r[0] instanceof Date) ? r[0].toLocaleString("en-IN") : r[0]; return r; }));
    sh.getRange(2, 1, n, 5).clearContent();
    if (keep.length) sh.getRange(2, 1, keep.length, 5).setValues(keep);
    return old.length;
  } finally {
    if (locked) lock.releaseLock();
  }
}
function doArchiveLogNow(d) {
  if (d.requesterRole !== "super") return {status:"error", message:"अधिकार फक्त Super Master ला आहे."};
  var days = Math.max(30, parseInt(d.days, 10) || 90);
  try {
    var moved = archiveOldLog_(days);
    return {rowIndex: 0, mode: "updated", count: moved, ref: "archiveLog " + days + "d"};
  } catch (err) {
    return {status:"error", message:err.toString()};
  }
}


// =====================================================================
// ===== V19.37 — घरी जाणारे विद्यार्थी (Early Leave) =====
// =====================================================================
// नोंद: Master/Super = कोणताही वर्ग-तुकडी; वर्ग-शिक्षक = फक्त स्वतःचा वर्ग; Peon = फक्त आजची "परवानगी" यादी पाहून मार्क-आउट.
// एका विद्यार्थ्याची एका दिवसाची एकच नोंद (date + regNo). हजर विद्यार्थ्यांचीच नोंद; गैरहजर (हजेरी नोंदवहीनुसार) नाकारली जाते.
var EL_LEGACY_SHEET = "EarlyLeave";   // जुनी एकच Sheet — आता आठवडानिहाय "EL_<सोमवारची तारीख>" Sheets (V19.41)
var EL_HEADERS = ["Timestamp","Date","Class","Division","RegNo","StudentId","FullName","Type","Period","RecordedBy","RecordedRole","Status","MarkedBy","MarkedAt"];
var EL_TYPES = {permitted:1, unpermitted:1};

// ---- V19.41: आठवडानिहाय Sheet (सोमवार ते रविवार) — "EL_2026-10-05" (सोमवारची तारीख) ----
function elWeekStart_(date) {
  var m = ISO_DATE_RE.exec(date);
  var t = Date.UTC(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
  var back = (new Date(t).getUTCDay() + 6) % 7;          // सोमवार=0 … रविवार=6
  var d = new Date(t - back * 86400000);
  function p2(n) { return ("0" + n).slice(-2); }
  return d.getUTCFullYear() + "-" + p2(d.getUTCMonth() + 1) + "-" + p2(d.getUTCDate());
}
function elWeekSheetName_(date) { return "EL_" + elWeekStart_(date); }
function getELWeekSheet_(date, create) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(elWeekSheetName_(date));
  if (sh) return sh;
  if (!create) return archiveSheet_(elWeekSheetName_(date));   // V19.53 (फक्त वाचन — लेखनापूर्वी archivedWriteError_ तपासली जाते)
  sh = ss.insertSheet(elWeekSheetName_(date));
  trimNewSheet_(sh, EL_HEADERS.length);
  sh.appendRow(EL_HEADERS);
  sh.getRange("B:B").setNumberFormat("@");
  sh.setFrozenRows(1);
  return sh;
}
// जुनी "EarlyLeave" Sheet एकदाच आठवडानिहाय Sheets मध्ये वाटून (जुनी Sheet "EarlyLeave_OLD_..." नावाने लपवली जाते — काहीही हरवत नाही).
// Lock स्वतः घेतो — म्हणून हे function दुसऱ्या Lock च्या आत बोलावू नये.
function elEnsureMigrated_() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty("EL_WEEKLY_MIGRATED") === "1") return;
  var lock = LockService.getScriptLock();
  lockWaitTimed_(lock, 30000);
  try {
    if (props.getProperty("EL_WEEKLY_MIGRATED") === "1") return;
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var old = ss.getSheetByName(EL_LEGACY_SHEET);
    if (old) {
      var n = old.getLastRow() - 1;
      if (n > 0) {
        var groups = {};
        old.getRange(2, 1, n, 14).getValues().forEach(function(r) {
          var d = fmt(r[1]);
          if (!elDateValid_(d)) return;
          r[1] = d;
          var wk = elWeekStart_(d);
          (groups[wk] = groups[wk] || []).push(r);
        });
        Object.keys(groups).forEach(function(wk) {
          var sh = getELWeekSheet_(wk, true), rows = groups[wk];
          ensureRows_(sh, sh.getLastRow() + rows.length);
          sh.getRange(sh.getLastRow() + 1, 1, rows.length, 14).setValues(rows);
        });
      }
      old.setName("EarlyLeave_OLD_" + Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyyMMdd_HHmm"));
      try { old.hideSheet(); } catch (e) {}
    }
    props.setProperty("EL_WEEKLY_MIGRATED", "1");
  } finally {
    lock.releaseLock();
  }
}
function elDateValid_(d) { return ISO_DATE_RE.test(d || ""); }

function elStudentMap_() {
  var map = {};
  getRosterCached_("", "", false).data.forEach(function(st) { map[(st.regNo || "").toString().trim().toLowerCase()] = st; });
  return map;
}
function elRowToObj_(r, stMap) {
  var st = stMap[(r[4] || "").toString().trim().toLowerCase()] || {};
  return {date: fmt(r[1]), iyatta: (r[2] || "").toString(), tukdi: (r[3] || "").toString(), regNo: (r[4] || "").toString(), studentId: r[5],
    fullName: r[6], type: (r[7] || "").toString(), period: parseInt(r[8], 10) || 0, recordedBy: r[9], recordedRole: r[10],
    status: (r[11] || "").toString(), markedBy: r[12] || "", markedAt: r[13] || "",
    gender: st.gender || "", rollNo: st.rollNo || "", contact: (st.contact || "").toString(), whatsapp: (st.whatsappMobile || "").toString(),
    alt: (st.alternateMobile || "").toString(), photoUrl: st.photoUrl || ""};
}
function elReadAll_(sh) {
  var n = sh.getLastRow() - 1;
  return n > 0 ? sh.getRange(2, 1, n, 14).getValues() : [];
}
function elSort_(list) {
  list.sort(function(a, b) {
    var c = classSortKey_(a.iyatta) - classSortKey_(b.iyatta);
    if (c) return c;
    if (a.tukdi !== b.tukdi) return a.tukdi < b.tukdi ? -1 : 1;
    if (a.period !== b.period) return a.period - b.period;
    return (parseInt(a.rollNo, 10) || 0) - (parseInt(b.rollNo, 10) || 0);
  });
  return list;
}
function elAbsentSet_(date, iyatta, tukdi) {
  var set = {};
  readAttendanceDateRows_(date).forEach(function(r) {
    if (fmt(r[1]) !== date) return;
    if ((r[2] || "").toString().trim() !== iyatta) return;
    if (tukdi && (r[3] || "").toString().trim() !== tukdi) return;
    set[(r[4] || "").toString().trim().toLowerCase()] = true;
  });
  return set;
}

function doGetEarlyLeave(p, cb) {
  try {
    var role = p.requesterRole;
    if (!isMasterOrClerk_(role) && role !== "teacher") return wrap(cb, {status:"error", message:"हे पान पाहण्याचा अधिकार नाही."});
    var date = (p.date || todayStr()).toString().trim();
    if (!elDateValid_(date)) return wrap(cb, {status:"error", message:"तारीख YYYY-MM-DD स्वरूपात हवी."});
    var iyatta = (p.iyatta || "").toString().trim();
    var tukdi = (p.tukdi || "").toString().trim();
    if (role === "teacher" && !iyatta) return wrap(cb, {status:"error", message:"वर्ग-शिक्षकाला वर्ग नेमलेला नाही."});
    elEnsureMigrated_();
    var sh = getELWeekSheet_(date, false);      // फक्त त्या आठवड्याची Sheet (सोमवार–रविवार) वाचली जाते
    var stMap = elStudentMap_();
    var out = [];
    (sh ? elReadAll_(sh) : []).forEach(function(r) {
      if (fmt(r[1]) !== date) return;
      if (iyatta && (r[2] || "").toString().trim() !== iyatta) return;
      if (tukdi && (r[3] || "").toString().trim() !== tukdi) return;
      out.push(elRowToObj_(r, stMap));
    });
    var absent = [];
    if (iyatta) absent = Object.keys(elAbsentSet_(date, iyatta, tukdi));
    var resEl = {status:"ok", date: date, records: elSort_(out), absentRegNos: absent};
    if (archivedFlagDate_(date)) resEl.archived = true;   // V19.53
    return wrap(cb, resEl);
  } catch (err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

function doSaveEarlyLeave(d) {
  var role = d.requesterRole;
  if (!isMasterOrClerk_(role) && role !== "teacher") return {status:"error", message:"नोंद करण्याचा अधिकार नाही."};
  var date = (d.date || todayStr()).toString().trim();
  if (!elDateValid_(date)) return {status:"error", message:"तारीख YYYY-MM-DD स्वरूपात हवी."};
  if (date > todayStr()) return {status:"error", message:"भविष्यातील तारखेची नोंद करता येत नाही."};
  var archErrEl = archivedWriteError_(date); if (archErrEl) return {status:"error", message: archErrEl};   // V19.53
  var iyatta = (d.iyatta || "").toString().trim();
  var tukdi = (d.tukdi || "").toString().trim();
  if (!iyatta || !tukdi) return {status:"error", message:"वर्ग व तुकडी निवडा."};
  var entries = safeParseJson(d.entriesJson), removes = safeParseJson(d.removeJson);
  if (!entries.length && !removes.length) return {status:"error", message:"जतन करण्यासाठी काहीही बदल नाही."};

  elEnsureMigrated_();
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    lockWaitTimed_(lock, 25000); locked = true;
    var roster = {};
    getRosterCached_(iyatta, tukdi, true).data.forEach(function(st) { roster[(st.regNo || "").toString().trim().toLowerCase()] = st; });
    var absent = elAbsentSet_(date, iyatta, tukdi);
    var sh = getELWeekSheet_(date, true);
    var all = elReadAll_(sh);
    var idxOf = {};
    for (var i = 0; i < all.length; i++) idxOf[fmt(all[i][1]) + "|" + (all[i][4] || "").toString().trim().toLowerCase()] = i;

    var ts = new Date().toLocaleString("en-IN");
    var updates = [], appends = [], dels = [], rejected = [];
    entries.forEach(function(e) {
      var key = (e.regNo || "").toString().trim().toLowerCase();
      var st = roster[key];
      if (!st) { rejected.push({regNo: e.regNo, reason: "विद्यार्थी या वर्ग-तुकडीत नाही"}); return; }
      if (absent[key]) { rejected.push({regNo: e.regNo, reason: "गैरहजर विद्यार्थ्याची नोंद करता येत नाही"}); return; }
      var type = (e.type || "").toString();
      var period = parseInt(e.period, 10);
      if (!EL_TYPES[type]) { rejected.push({regNo: e.regNo, reason: "प्रकार चुकीचा"}); return; }
      if (!(period >= 1 && period <= 9)) { rejected.push({regNo: e.regNo, reason: "तासिका क्रमांक १ ते ९ हवा"}); return; }
      var ix = idxOf[date + "|" + key];
      if (ix !== undefined) {
        var row = all[ix];
        var typeChanged = (row[7] || "").toString() !== type;
        row[0] = ts; row[7] = type; row[8] = period; row[9] = d.requesterUser || ""; row[10] = role;
        if (typeChanged) { row[11] = ""; row[12] = ""; row[13] = ""; }
        updates.push(ix);
      } else {
        appends.push([ts, date, iyatta, tukdi, st.regNo, st.studentId || "", st.fullName || "", type, period, d.requesterUser || "", role, "", "", ""]);
      }
    });
    removes.forEach(function(rg) {
      var ix = idxOf[date + "|" + (rg || "").toString().trim().toLowerCase()];
      if (ix !== undefined && (all[ix][2] || "").toString().trim() === iyatta && (all[ix][3] || "").toString().trim() === tukdi) dels.push(ix);
    });

    var delRows = dels.map(function(ix) { return all[ix].slice(0, 14); });
    if (delRows.length) backupDeleted_("EarlyLeave", EL_HEADERS, delRows, d.requesterUser || "", "शिक्षक/Master ने नोंद काढली");
    updates.forEach(function(ix) { sh.getRange(ix + 2, 1, 1, 14).setValues([all[ix]]); });
    if (appends.length) { ensureRows_(sh, sh.getLastRow() + appends.length); sh.getRange(sh.getLastRow() + 1, 1, appends.length, 14).setValues(appends); }
    dels.sort(function(a, b) { return b - a; }).forEach(function(ix) { sh.deleteRow(ix + 2); });

    var saved = updates.length + appends.length;
    if (!saved && !dels.length && rejected.length) return {status:"error", message: rejected[0].reason + (rejected.length > 1 ? " (+" + (rejected.length - 1) + " इतर)" : "")};
    return {rowIndex: 0, mode: "updated", count: saved, ref: iyatta + "-" + tukdi + " " + date, extra: {saved: saved, removed: dels.length, rejected: rejected}};
  } catch (err) {
    return {status:"error", message:err.toString()};
  } finally {
    if (locked) lock.releaseLock();
  }
}

// Peon: आजच्या "परवानगी" दिलेल्या विद्यार्थ्यांची यादी
function doGetEarlyLeavePeon(p, cb) {
  try {
    var role = p.requesterRole;
    if (role !== "peon" && !isMasterOrClerk_(role)) return wrap(cb, {status:"error", message:"अधिकार नाही."});
    var date = todayStr();
    elEnsureMigrated_();
    var stMap = elStudentMap_();
    var out = [];
    var elSh = getELWeekSheet_(date, false);    // आजच्या आठवड्याची Sheet (~३०० ओळी)
    (elSh ? elReadAll_(elSh) : []).forEach(function(r) {
      if (fmt(r[1]) !== date || (r[7] || "").toString() !== "permitted") return;
      out.push(elRowToObj_(r, stMap));
    });
    return wrap(cb, {status:"ok", date: date, records: elSort_(out)});
  } catch (err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

// Peon: विद्यार्थी गेला / गेला नाही / पूर्ववत
function doMarkEarlyLeaveOut(d) {
  var role = d.requesterRole;
  if (role !== "peon" && !isMasterOrClerk_(role)) return {status:"error", message:"अधिकार नाही."};
  var status = (d.status || "").toString();
  if (["gone", "notgone", ""].indexOf(status) === -1) return {status:"error", message:"स्थिती चुकीची आहे."};
  var date = (role === "peon") ? todayStr() : (d.date || todayStr()).toString().trim();
  var key = (d.regNo || "").toString().trim().toLowerCase();
  if (!key) return {status:"error", message:"RegNo आवश्यक आहे."};
  var archErrMk = archivedWriteError_(date); if (archErrMk) return {status:"error", message: archErrMk};   // V19.53
  elEnsureMigrated_();
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    lockWaitTimed_(lock, 20000); locked = true;
    var sh = getELWeekSheet_(date, false);
    if (!sh) return {status:"error", message:"त्या दिवसाची नोंद सापडली नाही (शिक्षकाने ती बदलली/काढली असू शकते) — यादी Refresh करा."};
    var all = elReadAll_(sh);
    for (var i = 0; i < all.length; i++) {
      var r = all[i];
      if (fmt(r[1]) !== date || (r[4] || "").toString().trim().toLowerCase() !== key) continue;
      if ((r[7] || "").toString() !== "permitted") return {status:"error", message:"फक्त परवानगी दिलेल्या विद्यार्थ्याचीच मार्क-आउट नोंद करता येते."};
      var when = status ? new Date().toLocaleString("en-IN") : "";
      sh.getRange(i + 2, 12, 1, 3).setValues([[status, status ? (d.requesterUser || "") : "", when]]);
      return {rowIndex: i + 2, mode: "updated", count: 1, ref: (r[6] || "") + " " + (status || "reset") + " " + date, extra: {status: status}};
    }
    return {status:"error", message:"आजची नोंद सापडली नाही (शिक्षकाने ती बदलली/काढली असू शकते) — यादी Refresh करा."};
  } catch (err) {
    return {status:"error", message:err.toString()};
  } finally {
    if (locked) lock.releaseLock();
  }
}


// =====================================================================
// ===== V19.38 — Profile Share Card साठी फोटो (base64) =====
// Drive thumbnail वर CORS नसल्याने browser (html2canvas) तो Canvas वर घेऊ शकत नाही → server वरून data: URL म्हणून देतो.
// =====================================================================
function doGetPhotoData(p, cb) {
  try {
    var regNo = (p.regNo || "").toString().trim();
    if (!regNo) return wrap(cb, {status:"error", message:"regNo required"});
    var file = null;
    // १) Photo फोल्डरमधील <regNo>.jpg
    try {
      file = latestFileByName_(DriveApp.getFolderById(PHOTO_FOLDER_ID), cleanRegFileName(regNo) + ".jpg");
    } catch (e1) {}
    // २) Students मध्ये साठवलेल्या Photo URL मधील File ID
    if (!file) {
      var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Students");
      var row = sh ? (findRowByKey(sh, 3, regNo) || findRowByKey(sh, 4, regNo)) : 0;
      var url = row ? (sh.getRange(row, PHOTO_COL).getValue() || "").toString() : "";
      var m = /[?&]id=([\w-]+)|\/d\/([\w-]+)/.exec(url);
      if (m) { try { file = DriveApp.getFileById(m[1] || m[2]); } catch (e2) {} }
    }
    if (!file) return wrap(cb, {status:"notfound", message:"फोटो सापडला नाही"});
    var blob = file.getBlob();
    var bytes = blob.getBytes();
    if (bytes.length > 700000) {   // मोठा फोटो — लहान Thumbnail वापरा म्हणजे Response हलका राहतो
      try { blob = file.getThumbnail(); bytes = blob.getBytes(); } catch (e3) {}
    }
    var mime = (blob.getContentType() || "image/jpeg").toString();
    if (mime.indexOf("image/") !== 0) mime = "image/jpeg";
    return wrap(cb, {status:"ok", dataUrl: "data:" + mime + ";base64," + Utilities.base64Encode(bytes)});
  } catch (err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}


// =====================================================================
// ===== V19.39 — वर्ग शिक्षक यादी (Sheet: "Class_Teacher") =====
// स्तंभ: A Class (5th-A) | B Class (5 वी) | C Div (अ) | D EMPLOYEE NAME | E कर्मचारी नाव | F MOB NO | G Emp Short Name
// पाहण्याचा अधिकार: Super Master, Master, Data Operator (deo), Peon
// =====================================================================
function doGetClassTeachers(p, cb) {
  try {
    var role = p.requesterRole;
    if (["super", "master", "cert", "deo", "peon"].indexOf(role) === -1) return wrap(cb, {status:"error", message:"वर्ग शिक्षक यादी पाहण्याचा अधिकार नाही."});
    var ctKey = "class_teachers_v1";
    if (p.nocache !== "1") {
      var hit = cacheGetBig_(ctKey);
      if (hit) return wrap(cb, {status:"ok", data: hit, cached: true});
    }
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName("Class_Teacher");
    if (!sh) {
      ss.getSheets().forEach(function(x) { if (!sh && x.getName().toString().toLowerCase().replace(/[\s_\-]+/g, "") === "classteacher") sh = x; });
    }
    if (!sh) return wrap(cb, {status:"error", message:"\"Class_Teacher\" नावाची Sheet विद्यार्थी-माहितीच्या Google Sheet मध्ये सापडली नाही."});
    var n = sh.getLastRow() - 1;
    var out = [];
    if (n > 0) {
      var rows = sh.getRange(2, 1, n, 7).getValues();
      rows.forEach(function(r, idx) {
        var nameEn = (r[3] || "").toString().trim(), nameMr = (r[4] || "").toString().trim();
        if (!nameEn && !nameMr) return;
        var mob = r[5];
        mob = (typeof mob === "number") ? String(mob) : (mob || "").toString().trim();
        out.push({classKey: (r[0] || "").toString().trim(), classMr: (r[1] || "").toString().trim(), div: (r[2] || "").toString().trim(),
          nameEn: nameEn, nameMr: nameMr, mobile: mob, short: (r[6] || "").toString().trim(), _i: idx});
      });
      out.sort(function(a, b) {
        var c = classSortKey_(a.classKey.split("-")[0]) - classSortKey_(b.classKey.split("-")[0]);
        return c || (a._i - b._i);
      });
      out.forEach(function(o) { delete o._i; });
    }
    cachePutBig_(ctKey, out, 3600);
    return wrap(cb, {status:"ok", data: out});
  } catch (err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}


// =====================================================================
// ===== V19.40 — टप्पा १: पाया (लहान Sheet, वेळेचे मोजमाप, साठवण-मीटर, Deleted Backup) =====
// =====================================================================

// ---------- १. लहान आकाराच्या Sheet ----------
// Google ची १ कोटी cells मर्यादा "वाटप केलेले" सर्व cells मोजते — नवीन रिकामी Sheet सुद्धा १०००×२६ = २६,००० cells घेते.
var GRID_MIN_ROWS = 300, GRID_COL_MARGIN = 3, GRID_GROW_CHUNK = 500, GRID_MIN_COLS_SHRINK = 15, SHEET_CELL_LIMIT = 10000000;

function trimNewSheet_(sh, nCols, minRows) {
  try {
    var rows = minRows || GRID_MIN_ROWS, cols = Math.max((nCols || 1) + GRID_COL_MARGIN, 1);
    // नवीन Sheet २६ स्तंभांची असते — जास्त स्तंभ हवे असल्यास वाढवा, कमी हवे असल्यास काढा
    if (sh.getMaxColumns() < cols) sh.insertColumnsAfter(sh.getMaxColumns(), cols - sh.getMaxColumns());
    else if (sh.getMaxColumns() > cols) sh.deleteColumns(cols + 1, sh.getMaxColumns() - cols);
    if (sh.getMaxRows() > rows) sh.deleteRows(rows + 1, sh.getMaxRows() - rows);
  } catch (e) { /* आकार कमी करता आला नाही तरी Sheet चालतेच */ }
}
// setValues ने शेवटच्या ओळीनंतर लिहिण्याआधी जागा वाढवा (appendRow स्वतः वाढवते)
function ensureRows_(sh, needLastRow) {
  var max = sh.getMaxRows();
  if (needLastRow > max) sh.insertRowsAfter(max, Math.max(needLastRow - max, GRID_GROW_CHUNK));
}
function ensureCols_(sh, needCols) {
  var max = sh.getMaxColumns();
  if (needCols > max) sh.insertColumnsAfter(max, needCols - max);
}

// ---------- २. वेळेचे मोजमाप ----------
// प्रत्येक विनंतीचा सर्व्हर-वेळ मोजतो. सर्व विनंत्या न नोंदवता ~३४% नमुना + २ सेकंदांहून जास्त (हळू) सर्व विनंत्या नोंदवल्या जातात
// म्हणजे मोजमापाचाच अतिरिक्त भार कमी राहतो.
var PERF_SLOW_MS = 2000, PERF_SAMPLE = 0.34, PERF_LOG_MAX = 400;
function doGet(e) {
  var t0 = Date.now();
  USAGE_CTX_ = {st: "", lw: 0, lwN: 0, lwMax: 0, lf: 0};   // V19.62: प्रत्येक विनंतीसाठी नवा संदर्भ
  var out = doGetCore_(e);
  var ms = Date.now() - t0, act = (e && e.parameter && e.parameter.action) || "";
  perfRecord_(act, ms);
  usageRecord_(act, ms);
  return out;
}
function doPost(e) {
  var t0 = Date.now();
  USAGE_CTX_ = {st: "", lw: 0, lwN: 0, lwMax: 0, lf: 0};
  var out = doPostCore_(e);
  var ms = Date.now() - t0, act = (e && e.parameter && e.parameter.action) || "";
  perfRecord_(act, ms);
  usageRecord_(act, ms);
  return out;
}
function perfRecord_(action, ms) {
  try {
    if (!action || action === "ping") return;
    var slow = ms >= PERF_SLOW_MS;
    if (!slow && Math.random() > PERF_SAMPLE) return;
    var cache = CacheService.getScriptCache();
    var raw = cache.get("perf_agg");
    var agg = raw ? JSON.parse(raw) : {};
    var a = agg[action] || {n: 0, sum: 0, max: 0, slow: 0};
    a.n++; a.sum += ms; a.last = ms;
    if (ms > a.max) a.max = ms;
    if (slow) a.slow++;
    agg[action] = a;
    cache.put("perf_agg", JSON.stringify(agg), 21600);
    if (slow) {
      var ss = SpreadsheetApp.getActiveSpreadsheet();
      var sh = ss.getSheetByName("Perf_Log");
      if (!sh) { sh = ss.insertSheet("Perf_Log"); trimNewSheet_(sh, 3); sh.appendRow(["Timestamp", "Action", "ServerMs"]); }
      sh.appendRow([new Date().toLocaleString("en-IN"), action, ms]);
      if (sh.getLastRow() > PERF_LOG_MAX) sh.deleteRows(2, 100);
    }
  } catch (err) { /* मोजमाप अपयशी झाले तरी मूळ विनंती चालतेच */ }
}

// ---------- ३. Deleted Backup (स्वतंत्र फाइल) ----------
// "SGS_Deleted_Backup" फाइल Drive मधील "SGS_Data" फोल्डरमध्ये; प्रत्येक नोंद-प्रकारासाठी स्वतंत्र Sheet: Deleted_Students, Deleted_Attendance, Deleted_EarlyLeave, ...
function getDataFolder_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty("DATA_FOLDER_ID");
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  var f = DriveApp.createFolder("SGS_Data");
  props.setProperty("DATA_FOLDER_ID", f.getId());
  return f;
}
function getDeletedBackupSS_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty("DELETED_BACKUP_ID");
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) {} }
  var ss2 = SpreadsheetApp.create("SGS_Deleted_Backup");
  try { DriveApp.getFileById(ss2.getId()).moveTo(getDataFolder_()); } catch (e2) {}
  props.setProperty("DELETED_BACKUP_ID", ss2.getId());
  return ss2;
}
// type: "Students" | "Attendance" | "EarlyLeave" | "Fees" | "Diary" | "Transport" | "Scholarship"
// Backup यशस्वी न झाल्यास मुख्य फाइलमध्येच "Deleted_<type>" मध्ये ठेवतो — नोंद कधीही हरवू नये.
function backupDeleted_(type, headers, rows, by, reason) {
  if (!rows || !rows.length) return false;
  var allHeaders = ["DeletedAt", "DeletedBy", "Reason"].concat(headers);
  var ts = new Date().toLocaleString("en-IN");
  var out = rows.map(function(r) { return [ts, by || "", reason || ""].concat(r); });
  function write(ss) {
    var name = "Deleted_" + type;
    var sh = ss.getSheetByName(name);
    if (!sh) {
      sh = ss.insertSheet(name);
      trimNewSheet_(sh, allHeaders.length);
      sh.getRange(1, 1, 1, allHeaders.length).setValues([allHeaders]);
      sh.setFrozenRows(1);
    }
    ensureRows_(sh, sh.getLastRow() + out.length); ensureCols_(sh, allHeaders.length);
    sh.getRange(sh.getLastRow() + 1, 1, out.length, allHeaders.length).setValues(out);
  }
  try {
    var bk = getDeletedBackupSS_();
    write(bk);
    try { var def = bk.getSheetByName("Sheet1"); if (def && bk.getSheets().length > 1) bk.deleteSheet(def); } catch (e0) {}
    return true;
  } catch (e) {
    try { write(SpreadsheetApp.getActiveSpreadsheet()); } catch (e2) {}
    return false;
  }
}
// Students ची बदलापूर्वीची प्रत (बढती/Archive/Roll No.) — Backup फाइलमध्ये; ते न जमल्यास मुख्य फाइलमध्ये लपवलेली.
function makeStudentsBackup_(sh, name, prefix) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  try {
    var bk = getDeletedBackupSS_();
    var cp = sh.copyTo(bk);
    cp.setName(name);
    pruneBackupSheets_(bk, prefix, 5);
    return {ss: bk, sheet: cp, external: true};
  } catch (e) {
    var cp2 = sh.copyTo(ss);
    cp2.setName(name);
    cp2.hideSheet();
    pruneBackupSheets_(ss, prefix, 3);
    return {ss: ss, sheet: cp2, external: false};
  }
}
function dropBackup_(b) { try { b.ss.deleteSheet(b.sheet); } catch (e) {} }

// ---------- ४. साठवण-मीटर, कामगिरी, रिकामी जागा कमी करणे (फक्त Super) ----------
function shrinkTarget_(sh) {
  return {rows: Math.max(sh.getLastRow() + GRID_MIN_ROWS, GRID_MIN_ROWS), cols: Math.max(sh.getLastColumn() + GRID_COL_MARGIN, GRID_MIN_COLS_SHRINK)};
}
function doGetSheetSizes(p, cb) {
  try {
    if (p.requesterRole !== "super") return wrap(cb, {status:"error", message:"अधिकार फक्त Super Master ला आहे."});
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var total = 0, savable = 0, list = [];
    ss.getSheets().forEach(function(sh) {
      var cells = sh.getMaxRows() * sh.getMaxColumns();
      var hidden = false; try { hidden = sh.isSheetHidden(); } catch (e) {}
      var save = 0;
      if (!hidden) { var t = shrinkTarget_(sh); save = Math.max(0, cells - Math.min(sh.getMaxRows(), t.rows) * Math.min(sh.getMaxColumns(), t.cols)); }
      total += cells; savable += save;
      list.push({name: sh.getName(), rows: sh.getLastRow(), cols: sh.getLastColumn(), cells: cells, hidden: hidden, savable: save});
    });
    list.sort(function(a, b) { return b.cells - a.cells; });

    var perf = [];
    try {
      var agg = JSON.parse(CacheService.getScriptCache().get("perf_agg") || "{}");
      Object.keys(agg).forEach(function(k) { perf.push({action: k, n: agg[k].n, avg: Math.round(agg[k].sum / agg[k].n), max: agg[k].max, slow: agg[k].slow}); });
      perf.sort(function(a, b) { return b.avg - a.avg; });
    } catch (e) {}
    var slowLog = [];
    var pl = ss.getSheetByName("Perf_Log");
    if (pl && pl.getLastRow() > 1) {
      var n = Math.min(pl.getLastRow() - 1, 25);
      slowLog = pl.getRange(pl.getLastRow() - n + 1, 1, n, 3).getValues().reverse().map(function(r) { return {time: r[0], action: r[1], ms: r[2]}; });
    }
    var backup = {configured: false};
    var bid = PropertiesService.getScriptProperties().getProperty("DELETED_BACKUP_ID");
    if (bid) {
      try {
        var bk = SpreadsheetApp.openById(bid), counts = {};
        bk.getSheets().forEach(function(sh) { if (sh.getName().indexOf("Deleted_") === 0) counts[sh.getName().slice(8)] = Math.max(0, sh.getLastRow() - 1); });
        backup = {configured: true, url: bk.getUrl(), counts: counts};
      } catch (e) { backup = {configured: true, error: "Backup फाइल उघडता आली नाही"}; }
    }
    return wrap(cb, {status:"ok", total: total, limit: SHEET_CELL_LIMIT, savable: savable, sheetCount: list.length, sheets: list.slice(0, 40), perf: perf, slow: slowLog, backup: backup});
  } catch (err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

function doShrinkSheets(d) {
  if (d.requesterRole !== "super") return {status:"error", message:"अधिकार फक्त Super Master ला आहे."};
  if ((d.confirm || "") !== "SHRINK") return {status:"error", message:"खात्रीसाठी SHRINK टाइप करणे आवश्यक आहे."};
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    lockWaitTimed_(lock, 30000); locked = true;
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var saved = 0, done = [], failed = [];
    ss.getSheets().forEach(function(sh) {
      try {
        if (sh.isSheetHidden()) return;          // लपवलेल्या (जुन्या डेटाच्या) Sheets ला हात लावत नाही
        var t = shrinkTarget_(sh), before = sh.getMaxRows() * sh.getMaxColumns();
        if (sh.getMaxColumns() > t.cols) sh.deleteColumns(t.cols + 1, sh.getMaxColumns() - t.cols);
        if (sh.getMaxRows() > t.rows) sh.deleteRows(t.rows + 1, sh.getMaxRows() - t.rows);
        var gain = before - sh.getMaxRows() * sh.getMaxColumns();
        if (gain > 0) { saved += gain; done.push(sh.getName()); }
      } catch (e) { failed.push(sh.getName()); }
    });
    return {rowIndex: 0, mode: "updated", count: done.length, ref: "shrink " + saved, extra: {saved: saved, sheets: done, failed: failed}};
  } catch (err) {
    return {status:"error", message:err.toString()};
  } finally {
    if (locked) lock.releaseLock();
  }
}


// =====================================================================
// ===== V19.42 — टप्पा ३: वार्षिक Sheets (Fees + FeesSummary, Diary, Transport) =====
// =====================================================================
// शैक्षणिक वर्ष जून–मे: 2026-06-15 → "2026-27"; 2027-03-10 → "2026-27"
function acYearOfDate_(dateStr) {
  var m = ISO_DATE_RE.exec((dateStr || "").toString());
  if (!m) return currentAcYear_();
  var y = parseInt(m[1], 10), mo = parseInt(m[2], 10);
  var start = mo >= 6 ? y : y - 1;
  return start + "-" + String(start + 1).slice(-2);
}
function currentAcYear_() {
  try {
    var v = PropertiesService.getScriptProperties().getProperty("CURRENT_AC_YEAR");
    if (v && /^\d{4}-\d{2}$/.test(v)) return v;
  } catch (e) {}
  return acYearOfDate_(todayStr());
}
function normAcYear_(v) {
  v = (v || "").toString().trim();
  if (/^\d{4}-\d{2}$/.test(v)) return v;
  var m = /^(\d{4})-(\d{4})$/.exec(v);
  return m ? (m[1] + "-" + m[2].slice(2)) : currentAcYear_();
}

function getYearSheet_(base, year, headers, create, textCol) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var name = base + "_" + year;
  var sh = ss.getSheetByName(name);
  if (sh) return sh;
  if (!create) return archiveSheet_(name);   // V19.53: Archive झालेल्या वर्षाची Sheet (फक्त वाचन)
  sh = ss.insertSheet(name);
  trimNewSheet_(sh, headers.length);
  sh.appendRow(headers);
  if (textCol) sh.getRange(1, textCol, 1, 1).setNumberFormat("@");
  sh.setFrozenRows(1);
  return sh;
}
function listYearSheets_(base) {
  var re = new RegExp("^" + base + "_\\d{4}-\\d{2}$");
  var list = SpreadsheetApp.getActiveSpreadsheet().getSheets().filter(function(sh) { return re.test(sh.getName()); });
  list.sort(function(a, b) { return a.getName() < b.getName() ? 1 : (a.getName() > b.getName() ? -1 : 0); });   // नवीन वर्ष आधी
  return list;
}

// एका स्तंभातील मूल्य (उदा. RegNo) असलेल्या ओळींचे क्रमांक — TextFinder ने (मोठी Sheet वाचल्याशिवाय); न चालल्यास स्तंभ वाचतो
function findRowsByValue_(sh, col, key) {
  key = (key || "").toString().trim();
  if (!key || !sh || sh.getLastRow() < 2) return [];
  var n = sh.getLastRow() - 1;
  try {
    var found = sh.getRange(2, col, n, 1).createTextFinder(key).matchEntireCell(true).findAll();
    return found.map(function(r) { return r.getRow(); }).sort(function(a, b) { return a - b; });
  } catch (e) {
    var vals = sh.getRange(2, col, n, 1).getValues(), out = [], lk = key.toLowerCase();
    for (var i = 0; i < vals.length; i++) if ((vals[i][0] || "").toString().trim().toLowerCase() === lk) out.push(i + 2);
    return out;
  }
}
function readRowsAt_(sh, rows, ncols) {
  if (!rows.length) return [];
  if (rows.length <= 25) return rows.map(function(r) { return sh.getRange(r, 1, 1, ncols).getValues()[0]; });
  var lo = rows[0], hi = rows[rows.length - 1];
  var block = sh.getRange(lo, 1, hi - lo + 1, ncols).getValues();
  return rows.map(function(r) { return block[r - lo]; });
}

// ---------- जुन्या एकाच Sheet चे वार्षिक Sheets मध्ये एकदाचे स्थलांतर ----------
// जुनी Sheet रिकामी असेल तर काढली जाते; नोंदी असतील तर "<नाव>_OLD_<वेळ>" नावाने लपवली जाते (काहीही हरवत नाही). Lock स्वतः घेतो — दुसऱ्या Lock आत बोलावू नये.
function migrateLegacyToYearly_(spec) {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty(spec.flag) === "1") return;
  var lock = LockService.getScriptLock();
  lockWaitTimed_(lock, 30000);
  try {
    if (props.getProperty(spec.flag) === "1") return;
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var old = ss.getSheetByName(spec.legacy);
    if (old) {
      var n = old.getLastRow() - 1;
      if (n > 0) {
        var groups = {};
        old.getRange(2, 1, n, spec.ncols).getValues().forEach(function(r) {
          if (!r.some(function(v) { return v !== "" && v !== null; })) return;
          var y = spec.yearOf(r);
          (groups[y] = groups[y] || []).push(r);
        });
        Object.keys(groups).forEach(function(y) {
          var sh = spec.target(y), rows = groups[y];
          ensureRows_(sh, sh.getLastRow() + rows.length);
          sh.getRange(sh.getLastRow() + 1, 1, rows.length, spec.ncols).setValues(rows);
        });
        if (spec.after) spec.after(Object.keys(groups));
        old.setName(spec.legacy + "_OLD_" + Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyyMMdd_HHmm"));
        try { old.hideSheet(); } catch (e) {}
      } else {
        try { if (ss.getSheets().length > 1) ss.deleteSheet(old); } catch (e) {}
      }
    }
    props.setProperty(spec.flag, "1");
  } finally {
    lock.releaseLock();
  }
}

// ---------- Fees ----------
var FEES_SUMMARY_HEADERS = ["RegNo","StudentId","FullName","Class","Division","AcYear","FeePaid","LastPaidAt","LastAmount","Installments","UpdatedBy","OpeningDue"];
function feesEventSheet_(year, create) { return getYearSheet_("Fees", year, FEES_HEADERS, create); }
function feesSummarySheet_(year, create) { return getYearSheet_("FeesSummary", year, FEES_SUMMARY_HEADERS, create); }
function feesEnsureMigrated_() {
  migrateLegacyToYearly_({legacy: "Fees", flag: "FEES_YEARLY_MIGRATED", ncols: 11,
    yearOf: function(r) { return normAcYear_(r[6]); },
    target: function(y) { return feesEventSheet_(y, true); },
    after: function(years) { years.forEach(rebuildFeesSummary_); }});
}
// सारांश Sheet मिळवा; ती नसेल पण जमा-नोंदी असतील तर त्यावरून आपोआप पुन्हा बांधा
function feesSummaryEnsure_(year) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("FeesSummary_" + year);
  if (sh) return sh;
  var ev = feesEventSheet_(year, false);
  if (ev && ev.getLastRow() > 1) { rebuildFeesSummary_(year); return SpreadsheetApp.getActiveSpreadsheet().getSheetByName("FeesSummary_" + year); }
  return null;
}
function feesSummaryRows_(year) {
  var sh = feesSummaryEnsure_(year);
  if (!sh || sh.getLastRow() < 2) return [];
  ensureCols_(sh, 12);
  return sh.getRange(2, 1, sh.getLastRow() - 1, 12).getValues();
}
function rebuildFeesSummary_(year) {
  var ev = feesEventSheet_(year, false);
  var sum = feesSummarySheet_(year, true);
  var latest = {}, order = [];
  if (ev && ev.getLastRow() > 1) {
    ev.getRange(2, 1, ev.getLastRow() - 1, 11).getValues().forEach(function(r) {
      var rg = (r[1] || "").toString().trim().toLowerCase();
      if (!rg) return;
      var e = latest[rg];
      if (!e) { e = latest[rg] = {n: 0, prev: 0, opening: 0}; order.push(rg); }
      if ((r[10] || "").toString() === "OPENING") {        // वर्ष-बदलातील मागील वर्षाची बाकी (जमा नाही)
        e.opening += parseFloat(r[9]) || 0;
        if (!e.row) e.row = r;
        return;
      }
      var paid = parseFloat(r[8]) || 0;
      e.row = r; e.n++; e.last = paid - e.prev; e.prev = paid;
    });
  }
  var out = order.map(function(rg) {
    var e = latest[rg], r = e.row;
    return [r[1], r[2], r[3], r[4], r[5], year, e.prev, e.n ? r[0] : "", e.last || 0, e.n, e.n ? r[10] : "OPENING", e.opening || 0];
  });
  ensureCols_(sum, 12);
  try { if (!sum.getRange(1, 12).getValue()) sum.getRange(1, 12).setValue("OpeningDue"); } catch (eh) {}
  if (sum.getLastRow() > 1) sum.getRange(2, 1, sum.getLastRow() - 1, 12).clearContent();
  if (out.length) { ensureRows_(sum, 1 + out.length); sum.getRange(2, 1, out.length, 12).setValues(out); }
  return out.length;
}
// Super Admin: सारांश चुकीचा वाटल्यास जमा-नोंदींवरून पुन्हा बांधा (जमा-नोंदी हीच मूळ माहिती आहे)
function doRebuildFeesSummary(d) {
  if (d.requesterRole !== "super") return {status:"error", message:"अधिकार फक्त Super Master ला आहे."};
  var year = normAcYear_(d.year);
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    feesEnsureMigrated_();
    lockWaitTimed_(lock, 30000); locked = true;
    var n = rebuildFeesSummary_(year);
    return {rowIndex: 0, mode: "updated", count: n, ref: "feesSummary " + year, extra: {year: year, students: n}};
  } catch (err) {
    return {status:"error", message:err.toString()};
  } finally {
    if (locked) lock.releaseLock();
  }
}

// ---------- Diary / Transport ----------
function diarySheet_(year, create) { return getYearSheet_("Diary", year, DIARY_HEADERS, create, 2); }
function diaryEnsureMigrated_() {
  migrateLegacyToYearly_({legacy: "DiaryRemarks", flag: "DIARY_YEARLY_MIGRATED", ncols: 10,
    yearOf: function(r) { return acYearOfDate_(fmt(r[1])); },
    target: function(y) { return diarySheet_(y, true); }});
}
function transportEnsureMigrated_() {
  migrateLegacyToYearly_({legacy: "StudentTransport", flag: "TRANSPORT_YEARLY_MIGRATED", ncols: 10,
    yearOf: function() { return currentAcYear_(); },
    target: function(y) { return getYearSheet_("Transport", y, TRANSPORT_HEADERS, true); }});
}


// =====================================================================
// ===== V19.43 — टप्पा ४: हजेरी (AttMarks, Cache, वर्गनिहाय सारांश) =====
// =====================================================================
function phoneDigits_(v) {
  if (v === null || v === undefined) return "";
  return (typeof v === "number" ? String(Math.round(v)) : v.toString()).replace(/[^0-9]/g, "");
}

// हजेरीची "आवृत्ती" — प्रत्येक हजेरी Save वर बदलते; ती Cache keys मध्ये असल्याने जुना Cache आपोआप निरुपयोगी होतो
function attVer_() {
  try {
    var c = CacheService.getScriptCache(), v = c.get("att_ver");
    if (!v) { v = String(Date.now()); c.put("att_ver", v, 21600); }
    return v;
  } catch (e) { return "0"; }
}
function attBump_() { try { CacheService.getScriptCache().put("att_ver", String(Date.now()), 21600); } catch (e) {} }

// ---- AttMarks_YYYY_MM: प्रत्येक वर्ग-तुकडीची प्रत्येक दिवसाची हजेरी-Save ची एक ओळ (विद्यार्थी, गैरहजर, हजर, कोणी, केव्हा) ----
var ATT_MARKS_HEADERS = ["Date","Class","Division","Total","Absent","Present","MarkedBy","SavedAt"];
function attMarksSheet_(date, create) {
  var m = ISO_DATE_RE.exec((date || "").toString());
  if (!m) return null;
  var ss = SpreadsheetApp.getActiveSpreadsheet(), name = "AttMarks_" + m[1] + "_" + m[2];
  var sh = ss.getSheetByName(name);
  if (sh) return sh;
  if (!create) return archiveSheet_(name);   // V19.53
  sh = ss.insertSheet(name);
  trimNewSheet_(sh, ATT_MARKS_HEADERS.length);
  sh.appendRow(ATT_MARKS_HEADERS);
  sh.getRange("A:A").setNumberFormat("@");
  sh.setFrozenRows(1);
  return sh;
}
function attMarksRowsForDate_(date) {            // null = त्या महिन्याची AttMarks Sheet अस्तित्वातच नाही
  var sh = attMarksSheet_(date, false);
  if (!sh) return null;
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 8).getValues().filter(function(r) { return fmt(r[0]) === date; });
}
function attMarksMonthRows_(monthKey) {          // monthKey = "YYYY_MM"
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("AttMarks_" + monthKey) || archiveSheet_("AttMarks_" + monthKey);   // V19.53
  if (!sh) return null;
  return sh.getLastRow() < 2 ? [] : sh.getRange(2, 1, sh.getLastRow() - 1, 8).getValues();
}
function attMarksUpsert_(date, iyatta, tukdi, absentCount, by) {
  var sh = attMarksSheet_(date, true);
  var total = getRosterCached_(iyatta, tukdi, false).data.length;
  var last = sh.getLastRow(), rowIx = 0;
  if (last > 1) {
    var vals = sh.getRange(2, 1, last - 1, 3).getValues();
    for (var i = 0; i < vals.length; i++) {
      if (fmt(vals[i][0]) === date && (vals[i][1] || "").toString().trim() === iyatta && (vals[i][2] || "").toString().trim() === tukdi) { rowIx = i + 2; break; }
    }
  }
  var row = [date, iyatta, tukdi, total, absentCount, Math.max(0, total - absentCount), by || "", new Date().toLocaleString("en-IN")];
  if (rowIx) sh.getRange(rowIx, 1, 1, 8).setValues([row]); else sh.appendRow(row);
  attBump_();
}

// एका तारखेच्या सर्व गैरहजर नोंदी — महिन्याची मोठी Sheet पूर्ण न वाचता (TextFinder). जुनी "DailyAttendance" Sheet असल्यास ती पूर्ण वाचतो.
function readAttendanceDateRows_(date) {
  var out = [];
  attSheetsForRead_(date, date).forEach(function(sh) {
    if (sh.getName() === ATT_LEGACY_SHEET) {
      if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 9).getValues().forEach(function(r) { if (fmt(r[1]) === date) out.push(r); });
    } else {
      out = out.concat(readRowsAt_(sh, findRowsByValue_(sh, 2, date), 9));
    }
  });
  return out;
}

// ---- Master/Super: सर्व वर्गांचा महिन्याचा उपस्थिती सारांश (फक्त AttMarks वाचतो) ----
function doGetAttendanceOverview(p, cb) {
  try {
    if (!isMasterOrClerk_(p.requesterRole)) return wrap(cb, {status:"error", message:"हे पाहण्याचा अधिकार Super Master / Master / लिपिक यांना आहे."});
    var month = (p.month || todayStr().slice(0, 7)).toString().trim();
    if (!/^\d{4}-\d{2}$/.test(month)) return wrap(cb, {status:"error", message:"महिना YYYY-MM स्वरूपात हवा."});
    var today = todayStr();
    var ckey = "attov_" + month + "_" + today + "_" + attVer_() + "_" + rosterVer_();
    var hit = cacheGetBig_(ckey);
    if (hit) { hit.cached = true; return wrap(cb, hit); }

    var students = {};
    getRosterCached_("", "", false).data.forEach(function(st) {
      var k = (st.iyatta || "").toString().trim() + "|" + (st.tukdi || "").toString().trim();
      if (!st.iyatta) return;
      students[k] = (students[k] || 0) + 1;
    });
    var agg = {}, todayMark = {};
    var rows = attMarksMonthRows_(month.replace("-", "_"));
    (rows || []).forEach(function(m) {
      var d = fmt(m[0]);
      var k = (m[1] || "").toString().trim() + "|" + (m[2] || "").toString().trim();
      var a = agg[k] || (agg[k] = {days: {}, total: 0, absent: 0, last: ""});
      a.days[d] = true;
      a.total += parseInt(m[3], 10) || 0;
      a.absent += parseInt(m[4], 10) || 0;
      if (d > a.last) a.last = d;
      if (d === today) todayMark[k] = {absent: parseInt(m[4], 10) || 0};
    });
    var out = Object.keys(students).map(function(k) {
      var parts = k.split("|"), a = agg[k];
      return {iyatta: parts[0], tukdi: parts[1], students: students[k],
        days: a ? Object.keys(a.days).length : 0,
        avgPct: (a && a.total) ? Math.round((a.total - a.absent) * 1000 / a.total) / 10 : null,
        absentDays: a ? a.absent : 0, lastDate: a ? a.last : "",
        todayMarked: !!todayMark[k], todayAbsent: todayMark[k] ? todayMark[k].absent : null};
    });
    out.sort(function(a, b) { return classSortKey_(a.iyatta) - classSortKey_(b.iyatta) || (a.tukdi < b.tukdi ? -1 : (a.tukdi > b.tukdi ? 1 : 0)); });
    var res = {status:"ok", month: month, rows: out, hasMarks: rows !== null && rows.length > 0};
    if (archivedFlagMonth_(month)) res.archived = true;   // V19.53
    cachePutBig_(ckey, res, 300);
    return wrap(cb, res);
  } catch (err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}


// =====================================================================
// ===== V19.44 — टप्पा ५: शैक्षणिक वर्ष बदल व Archive =====
// =====================================================================
// क्रम: (१) 10th Pass-out Archive (२) वर्ग-बढती (३) "नवे वर्ष सुरू करा" (४) तपासणी (५) "जुने वर्ष Archive करा"
function acYearStart_(y) { return parseInt((y || "").toString().slice(0, 4), 10) || 0; }
function nextAcYear_(y) { var s = acYearStart_(y) + 1; return s + "-" + String(s + 1).slice(-2); }
// कॅलेंडरनुसार नवे शैक्षणिक वर्ष सुरू होऊन (१५ जूननंतर) "चालू वर्ष" अजून जुनेच असेल तर true
function needsRollover_() {
  var cur = currentAcYear_(), calc = acYearOfDate_(todayStr());
  if (acYearStart_(calc) <= acYearStart_(cur)) return false;
  return todayStr() >= (acYearStart_(calc) + "-06-15");
}
function archivedYears_() {
  var v = PropertiesService.getScriptProperties().getProperty("ARCHIVED_YEARS") || "";
  return v ? v.split(",").filter(function(x) { return /^\d{4}-\d{2}$/.test(x); }) : [];
}
function getArchiveSS_(year, create) {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty("ARCHIVE_ID_" + year);
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) {} }
  if (!create) return null;
  var ss2 = SpreadsheetApp.create("SGS_Archive_" + year);
  try { DriveApp.getFileById(ss2.getId()).moveTo(getDataFolder_()); } catch (e2) {}
  props.setProperty("ARCHIVE_ID_" + year, ss2.getId());
  try { props.setProperty("ARCHIVE_URL_" + year, ss2.getUrl()); } catch (e3) {}
  return ss2;
}
// चालू फाइलमध्ये नसेल तर त्या वर्षाच्या Archive फाइलमधून
function findYearSheet_(base, year) {
  var sh = getYearSheet_(base, year, null, false);
  if (sh) return sh;
  var ar = getArchiveSS_(year, false);
  return ar ? ar.getSheetByName(base + "_" + year) : null;
}

// =====================================================================
// ===== V19.53 — Archive झालेल्या वर्षांची माहिती अॅपमध्ये फक्त पाहणे =====
// • वाचन-मार्गात: चालू फाइलमध्ये Sheet नसेल आणि ती Archive झालेल्या वर्षाची असेल तर त्या वर्षाच्या SGS_Archive_<वर्ष> फाइलमधून वाचतो.
// • लेखन-मार्गात: Archive झालेल्या वर्षात/तारखेत कोणतीही नोंद/बदल/मिटवणे नाकारले जाते (नाहीतर मुख्य फाइलमध्ये अर्धवट दुबार Sheet बनेल).
// • प्रतिसादात फक्त Archive असल्यास "archived: true" (क्लायंट "📦 Archive — फक्त पाहणे" दाखवतो); इतर वेळी प्रतिसाद पूर्वीसारखाच.
// =====================================================================
var _archMemo = {};
function isArchivedYear_(y) { return !!y && archivedYears_().indexOf(String(y)) !== -1; }
function archiveSS_(year) {
  if (_archMemo[year]) return _archMemo[year];
  var ar = null;
  try { ar = getArchiveSS_(year, false); } catch (e) { ar = null; }
  if (ar) _archMemo[year] = ar;
  return ar;
}
function archiveSheet_(name) {
  var y = sheetYearOf_(name);
  if (!y || !isArchivedYear_(y)) return null;
  var ar = archiveSS_(y);
  return ar ? ar.getSheetByName(name) : null;
}
function archivedFlagYear_(y) { return isArchivedYear_((y || "").toString().trim()); }
function archivedFlagDate_(d) { d = (d || "").toString().trim(); return /^\d{4}-\d{2}-\d{2}$/.test(d) && isArchivedYear_(acYearOfDate_(d)); }
function archivedFlagMonth_(m) { m = (m || "").toString().trim(); return /^\d{4}-(0[1-9]|1[0-2])$/.test(m) && isArchivedYear_(acYearOfDate_(m + "-15")); }
function archivedMsg_(y) { return "📦 " + y + " ची माहिती Archive झाली आहे — ती फक्त पाहता येते, बदलता येत नाही."; }
// लेखनापूर्वी: वर्ष (YYYY-YY) किंवा तारीख (YYYY-MM-DD) Archive झालेल्या वर्षाची असल्यास त्रुटी-संदेश, नाहीतर ""
function archivedWriteError_(v) {
  v = (v || "").toString().trim();
  var y = "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) y = acYearOfDate_(v);
  else if (/^\d{4}-\d{2}$/.test(v)) y = v;
  return (y && isArchivedYear_(y)) ? archivedMsg_(y) : "";
}
// दिलेल्या तारीख-मर्यादेच्या Archive झालेल्या वर्षांतील महिन्यांच्या हजेरी Sheets (फक्त वाचनासाठी; मर्यादा न दिल्यास कधीही नाही — पूर्ण स्कॅन टाळण्यासाठी)
function attArchiveSheets_(fromDate, toDate, skipNames) {
  var fromKey = ISO_DATE_RE.test(fromDate || "") ? fromDate.slice(0, 7).replace("-", "_") : "";
  var toKey = ISO_DATE_RE.test(toDate || "") ? toDate.slice(0, 7).replace("-", "_") : "";
  var out = [];
  if (!fromKey && !toKey) return out;
  archivedYears_().forEach(function(y) {
    var ys = acYearStart_(y), yFrom = ys + "_06", yTo = (ys + 1) + "_05";
    if (fromKey && yTo < fromKey) return;
    if (toKey && yFrom > toKey) return;
    var ar = archiveSS_(y);
    if (!ar) return;
    ar.getSheets().forEach(function(sh) {
      var m = ATT_SHEET_RE.exec(sh.getName());
      if (!m) return;
      var k = m[1] + "_" + m[2];
      if (k < yFrom || k > yTo || (fromKey && k < fromKey) || (toKey && k > toKey)) return;
      if (skipNames && skipNames[sh.getName()]) return;
      out.push(sh);
    });
  });
  return out;
}
function attSheetsForRead_(fromDate, toDate) {
  var main = attMonthSheets_(fromDate, toDate), names = {};
  main.forEach(function(sh) { names[sh.getName()] = true; });
  return main.concat(attArchiveSheets_(fromDate, toDate, names));
}

// एका शैक्षणिक वर्षाच्या (जून–मे) सर्व Sheets: वार्षिक + महिनावार हजेरी + AttMarks + आठवडानिहाय घरी-जाणारे
function sheetsOfYear_(ss, year) {
  var y = acYearStart_(year), from = y + "-06", to = (y + 1) + "-05";
  var out = [];
  ss.getSheets().forEach(function(sh) {
    var n = sh.getName(), m;
    if (n === "Fees_" + year || n === "FeesSummary_" + year || n === "Diary_" + year || n === "Transport_" + year || n === "Scholarship_" + year) { out.push(sh); return; }
    if ((m = /^(Attendance|AttMarks|Log)_(\d{4})_(\d{2})$/.exec(n))) { var k = m[2] + "-" + m[3]; if (k >= from && k <= to) out.push(sh); return; }
    if ((m = /^EL_(\d{4}-\d{2}-\d{2})$/.exec(n))) { if (m[1] >= y + "-06-01" && m[1] <= (y + 1) + "-05-31") out.push(sh); }
  });
  return out;
}
function sheetYearOf_(name) {
  var m;
  if ((m = /^(?:Fees|FeesSummary|Diary|Transport|Scholarship)_(\d{4}-\d{2})$/.exec(name))) return m[1];
  if ((m = /^(?:Attendance|AttMarks|Log)_(\d{4})_(\d{2})$/.exec(name))) return acYearOfDate_(m[1] + "-" + m[2] + "-15");
  if ((m = /^EL_(\d{4}-\d{2}-\d{2})$/.exec(name))) return acYearOfDate_(m[1]);
  return "";
}

// मागील वर्षाची बाकी = (सुरुवातीची बाकी + एकूण फी − जमा), फक्त सध्या Students मध्ये असलेल्या विद्यार्थ्यांसाठी
function computeCarryDues_(prevYear) {
  var total = getTotalFeePerStudent(), map = {};
  feesSummaryRows_(prevYear).forEach(function(r) {
    var rg = (r[0] || "").toString().trim().toLowerCase();
    if (rg) map[rg] = {paid: parseFloat(r[6]) || 0, opening: parseFloat(r[11]) || 0};
  });
  var list = [], sum = 0;
  getRosterCached_("", "", true).data.forEach(function(st) {
    var rg = (st.regNo || "").toString().trim().toLowerCase();
    if (!rg) return;
    var m = map[rg] || {paid: 0, opening: 0};
    var due = Math.max(0, m.opening + total - m.paid);
    if (due > 0) { list.push({regNo: st.regNo, studentId: st.studentId || "", fullName: st.fullName || "", iyatta: st.iyatta, tukdi: st.tukdi, due: due}); sum += due; }
  });
  return {list: list, total: sum, feePerStudent: total};
}

function doGetYearStatus(p, cb) {
  try {
    if (p.requesterRole !== "super") return wrap(cb, {status:"error", message:"अधिकार फक्त Super Master ला आहे."});
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var cur = currentAcYear_();
    var byYear = {};
    getRosterCached_("", "", false).data.forEach(function(st) { var y = (st.acYear || "").toString().trim() || "—"; byYear[y] = (byYear[y] || 0) + 1; });
    var years = {};
    ss.getSheets().forEach(function(sh) {
      var y = sheetYearOf_(sh.getName());
      if (!y) return;
      var o = years[y] || (years[y] = {year: y, sheets: [], cells: 0});
      o.sheets.push({name: sh.getName(), rows: sh.getLastRow(), cells: sh.getMaxRows() * sh.getMaxColumns()});
      o.cells += sh.getMaxRows() * sh.getMaxColumns();
    });
    var props = PropertiesService.getScriptProperties();
    var archives = archivedYears_().map(function(y) { return {year: y, url: props.getProperty("ARCHIVE_URL_" + y) || ""}; });
    var dues = computeCarryDues_(cur);
    return wrap(cb, {status:"ok", current: cur, suggested: nextAcYear_(cur), calendarYear: acYearOfDate_(todayStr()), needsRollover: needsRollover_(),
      studentsByYear: byYear, dues: {count: dues.list.length, total: dues.total, feePerStudent: dues.feePerStudent},
      years: Object.keys(years).sort().reverse().map(function(k) { return years[k]; }), archives: archives});
  } catch (err) {
    return wrap(cb, {status:"error", message:err.toString()});
  }
}

function doStartNewYear(d) {
  if (d.requesterRole !== "super") return {status:"error", message:"अधिकार फक्त Super Master ला आहे."};
  if ((d.confirm || "") !== "NEWYEAR") return {status:"error", message:"खात्रीसाठी NEWYEAR टाइप करणे आवश्यक आहे."};
  var newYear = (d.newYear || "").toString().trim();
  if (!/^\d{4}-\d{2}$/.test(newYear)) return {status:"error", message:"नवे वर्ष 2027-28 या स्वरूपात टाका."};
  var prev = currentAcYear_();
  if (acYearStart_(newYear) <= acYearStart_(prev)) return {status:"error", message:"नवे वर्ष चालू वर्षापेक्षा (" + prev + ") पुढचे हवे."};
  if (acYearStart_(newYear) > acYearStart_(prev) + 1) return {status:"error", message:"एकावेळी फक्त पुढचेच वर्ष (" + nextAcYear_(prev) + ") सुरू करता येते."};
  var bkErr = backupStaleErr_(d); if (bkErr) return {status:"error", code:"backup_stale", message: bkErr};   // V19.57
  var carry = (d.carry || "1") !== "0";
  feesEnsureMigrated_(); diaryEnsureMigrated_(); transportEnsureMigrated_();
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    lockWaitTimed_(lock, 30000); locked = true;
    var dues = carry ? computeCarryDues_(prev) : {list: [], total: 0, feePerStudent: getTotalFeePerStudent()};
    var ev = feesEventSheet_(newYear, true);
    feesSummarySheet_(newYear, true);
    diarySheet_(newYear, true);
    transportSheetForWrite_(newYear);                         // मागील वर्षाची प्रवास-नोंदींची प्रत
    var existing = {};
    if (ev.getLastRow() > 1) ev.getRange(2, 1, ev.getLastRow() - 1, 11).getValues().forEach(function(r) { if ((r[10] || "").toString() === "OPENING") existing[(r[1] || "").toString().trim().toLowerCase()] = true; });
    var ts = new Date().toLocaleString("en-IN");
    var rows = dues.list.filter(function(x) { return !existing[(x.regNo || "").toString().trim().toLowerCase()]; })
      .map(function(x) { return [ts, x.regNo, x.studentId, x.fullName, x.iyatta, x.tukdi, newYear, dues.feePerStudent, 0, x.due, "OPENING"]; });
    if (rows.length) { ensureRows_(ev, ev.getLastRow() + rows.length); ev.getRange(ev.getLastRow() + 1, 1, rows.length, 11).setValues(rows); }
    rebuildFeesSummary_(newYear);
    PropertiesService.getScriptProperties().setProperty("CURRENT_AC_YEAR", newYear);
    invalidateRosterCache_(); attBump_();
    return {rowIndex: 0, mode: "updated", count: rows.length, ref: "newYear " + prev + " → " + newYear,
      extra: {prev: prev, newYear: newYear, carried: rows.length, carriedTotal: dues.total}};
  } catch (err) {
    return {status:"error", message:err.toString()};
  } finally {
    if (locked) lock.releaseLock();
  }
}

function doArchiveYear(d) {
  if (d.requesterRole !== "super") return {status:"error", message:"अधिकार फक्त Super Master ला आहे."};
  if ((d.confirm || "") !== "ARCHIVEYEAR") return {status:"error", message:"खात्रीसाठी ARCHIVEYEAR टाइप करणे आवश्यक आहे."};
  var year = (d.year || "").toString().trim();
  if (!/^\d{4}-\d{2}$/.test(year)) return {status:"error", message:"वर्ष 2026-27 या स्वरूपात टाका."};
  var cur = currentAcYear_();
  if (acYearStart_(year) >= acYearStart_(cur)) return {status:"error", message:"चालू (" + cur + ") किंवा पुढचे वर्ष Archive करता येत नाही."};
  var bkErr = backupStaleErr_(d); if (bkErr) return {status:"error", code:"backup_stale", message: bkErr};   // V19.57
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    lockWaitTimed_(lock, 30000); locked = true;
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var list = sheetsOfYear_(ss, year);
    if (!list.length) return {status:"error", message:year + " ची Archive करण्यासारखी कोणतीही Sheet मुख्य फाइलमध्ये नाही."};
    var ar = getArchiveSS_(year, true);
    var moved = [], skipped = [], failed = [], freed = 0;
    list.forEach(function(sh) {
      var name = sh.getName();
      try {
        // प्रवासाची Sheet तेव्हाच हलवा जेव्हा चालू वर्षाची प्रत मुख्य फाइलमध्ये आहे (नाहीतर वाचन अडेल)
        if (name === "Transport_" + year && !ss.getSheetByName("Transport_" + cur)) { skipped.push(name + " (चालू वर्षाची Transport Sheet अजून नाही)"); return; }
        var target = ar.getSheetByName(name);
        if (target && target.getLastRow() !== sh.getLastRow()) { ar.deleteSheet(target); target = null; }   // अर्धवट आधीची प्रत — पुन्हा करा
        if (!target) {
          var cp = sh.copyTo(ar);
          cp.setName(name);
          if (cp.getLastRow() !== sh.getLastRow()) { ar.deleteSheet(cp); failed.push(name); return; }   // पडताळणी अयशस्वी — मूळ Sheet तशीच
        }
        freed += sh.getMaxRows() * sh.getMaxColumns();
        ss.deleteSheet(sh);
        moved.push(name);
      } catch (e1) { failed.push(name); }
    });
    try { var def = ar.getSheetByName("Sheet1"); if (def && ar.getSheets().length > 1) ar.deleteSheet(def); } catch (e2) {}
    if (moved.length) {
      var yrs = archivedYears_();
      if (yrs.indexOf(year) === -1) { yrs.push(year); yrs.sort(); PropertiesService.getScriptProperties().setProperty("ARCHIVED_YEARS", yrs.join(",")); }
      archCacheBump_();   // V19.57: Archive वर्षांचे cache केलेले अहवाल/इतिहास रद्द
      attBump_(); invalidateRosterCache_();   // V19.53: Archive नंतर जुने (cache केलेले) हजेरी-उत्तर वापरले जाऊ नये — "archived" पट्टी लगेच दिसावी
    }
    return {rowIndex: 0, mode: "updated", count: moved.length, ref: "archiveYear " + year,
      extra: {year: year, moved: moved, skipped: skipped, failed: failed, freedCells: freed, url: ar.getUrl()}};
  } catch (err) {
    return {status:"error", message:err.toString()};
  } finally {
    if (locked) lock.releaseLock();
  }
}


// =====================================================================
// ===== V19.61 — अ-४ वापरकर्त्यांच्या फोनवरील त्रुटींची नोंद (ClientErrors) + अ-६ Audit ची व्याप्ती =====
// =====================================================================
// ---------- अ-६: Audit (विद्यार्थी + Users) ----------
// Audit मधील फोन क्रमांक मास्क केले जात नाहीत (मालकाचा निर्णय, V19.61); आधार फक्त शेवटचे ४ अंक (auditShow_); Password/hash कधीही नोंदवला जात नाही.
var AUDIT_CTX_ = {user: "", role: ""};     // applyAuth_ मधून (Token वरून) — d/p नसलेल्या सहाय्यक फंक्शन्ससाठी
var USER_AUDIT_HEADERS = ["Timestamp", "By", "ByRole", "Username", "Action", "Field", "Old", "New"];
var AUDIT_BULK_CAP = 600;                  // एका कृतीत जास्तीत जास्त इतक्या Audit ओळी; जास्त असल्यास एक सारांश-ओळ
function auditWho_(d) {
  d = d || {};
  return {user: d.auditUser || d.requesterUser || AUDIT_CTX_.user || "", role: d.auditRole || d.requesterRole || AUDIT_CTX_.role || ""};
}
function auditAppendRows_(name, headers, rows) {
  var sh = getOrCreateSheet(name, headers);
  ensureRows_(sh, sh.getLastRow() + rows.length);
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, headers.length).setValues(rows);
}
// changes: [{reg, field, old, nw}] — field "—" = घटना-ओळ (नेहमी नोंदवली जाते); अन्यथा old == new असल्यास ओळ नाही.
// कधीही अपवाद फेकत नाही — Audit अपयशाने मूळ Save अडत नाही. परत: नोंदवलेल्या ओळी.
function auditApply_(d, action, changes) {
  try {
    if (!changes || !changes.length) return 0;
    var who = auditWho_(d), ts = new Date().toLocaleString("en-IN"), rows = [];
    for (var i = 0; i < changes.length; i++) {
      var c = changes[i] || {}, f = c.field || "—";
      var a = auditNorm_(c.old), b = auditNorm_(c.nw);
      if (f !== "—" && a === b) continue;
      rows.push([ts, who.user, who.role, auditNorm_(c.reg), action, f, auditShow_(f, a), auditShow_(f, b)]);
    }
    if (!rows.length) return 0;
    var total = rows.length;
    if (total > AUDIT_BULK_CAP) {
      rows = rows.slice(0, AUDIT_BULK_CAP);
      rows.push([ts, who.user, who.role, "—", action, "—", "", "एकूण " + total + " बदल; पहिले " + AUDIT_BULK_CAP + " नोंदवले"]);
    }
    auditAppendRows_("Student_Audit", AUDIT_HEADERS, rows);
    return rows.length;
  } catch (e) { return 0; }
}
// Users व्यवस्थापन: Password किंवा hash कधीही नाही — फक्त "Password बदलला" ही घटना
function userAuditApply_(p, action, username, changes) {
  try {
    if (!changes || !changes.length) return 0;
    var who = auditWho_(p), ts = new Date().toLocaleString("en-IN"), rows = [];
    for (var i = 0; i < changes.length; i++) {
      var c = changes[i] || {}, f = c.field || "—";
      if (/pass/i.test(f)) { f = "Password"; c = {field: "Password", old: "", nw: "बदलला"}; }   // मूल्य कधीही साठवू नका
      var a = auditNorm_(c.old), b = auditNorm_(c.nw);
      if (f !== "—" && f !== "Password" && a === b) continue;
      rows.push([ts, who.user, who.role, username || "", action, f, auditShow_(f, a), auditShow_(f, b)]);
    }
    if (!rows.length) return 0;
    auditAppendRows_("User_Audit", USER_AUDIT_HEADERS, rows);
    return rows.length;
  } catch (e) { return 0; }
}
function userChangeList_(oldRow, newRow) {   // [Username, Password, Role, Label, AssignedClass, Mobile] — Password स्तंभ (१) वगळला जातो
  var names = {2: "Role", 3: "Label", 4: "AssignedClass", 5: "Mobile No."}, out = [];
  for (var i = 2; i <= 5; i++) out.push({field: names[i], old: oldRow ? oldRow[i] : "", nw: newRow[i]});
  return out;
}
function doGetUserAudit(p, cb) {
  try {
    var e = authSuperOnly_(p, "User बदलांचा इतिहास"); if (e) return wrap(cb, {status: "error", code: "forbidden", message: e});
    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("User_Audit"), out = [];
    if (sh && sh.getLastRow() > 1) {
      var un = (p.username || "").toString().trim().toLowerCase();
      var n = sh.getLastRow() - 1, take = Math.min(n, 2000);
      var rows = sh.getRange(sh.getLastRow() - take + 1, 1, take, USER_AUDIT_HEADERS.length).getValues();
      for (var i = rows.length - 1; i >= 0 && out.length < 300; i--) {
        var r = rows[i];
        if (un && String(r[3]).trim().toLowerCase() !== un) continue;
        out.push({time: auditTimeText_(r[0]), by: r[1], byRole: r[2], username: r[3], action: r[4], field: r[5], oldVal: r[6], newVal: r[7]});
      }
    }
    return wrap(cb, {status: "ok", data: out});
  } catch (err) { return wrap(cb, {status: "error", message: err.toString()}); }
}
// Editor मधून (केवळ वाचन): Student_Audit/User_Audit ची वाढ — cells, वर्षनिहाय ओळी; पर्याय निवडण्यासाठी
function auditGrowthReport() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), out = [];
  ["Student_Audit", "User_Audit", "ClientErrors"].forEach(function(nm) {
    var sh = ss.getSheetByName(nm); if (!sh) { out.push(nm + ": Sheet नाही"); return; }
    var rows = Math.max(sh.getLastRow() - 1, 0), byYear = {};
    if (rows) sh.getRange(2, 1, rows, 1).getValues().forEach(function(r) {
      var m = /(\d{4})/.exec(auditTimeText_(r[0]) + "") ; var y = m ? m[1] : "?"; byYear[y] = (byYear[y] || 0) + 1; });
    out.push(nm + ": " + rows + " ओळी, वाटप केलेले cells = " + (sh.getMaxRows() * sh.getMaxColumns()) + ", वर्षनिहाय " + JSON.stringify(byYear));
  });
  Logger.log(out.join("\n")); return out;
}

// ---------- अ-४: ClientErrors ----------
var CLIENT_ERR_HEADERS = ["Time", "User", "Role", "AppVer", "Page", "UA", "Type", "Message", "Stack", "Count"];
var CLIENT_ERR_MAX_ROWS = 10000;       // यापेक्षा जास्त झाल्यास सर्वात जुन्या ओळी पुसल्या जातात
var CLIENT_ERR_KEEP_DAYS = 90;         // purgeClientErrors() — पर्याय ब (मध्यम)
var CLIENT_ERR_BATCH_MAX = 10;         // एका विनंतीत जास्तीत जास्त नोंदी
var CLIENT_ERR_HOURLY_MAX = 120;       // एका User कडून तासाला जास्तीत जास्त ओळी (धावत्या त्रुटींपासून संरक्षण)
// सर्व्हरवरही पुन्हा scrub (क्लायंट scrub चुकल्यास): ईमेल, ६+ अंकांचे गट (फोन/Reg No/आधार), regNo=… नमुने
function clientErrScrub_(v, maxLen) {
  var t = String(v === null || v === undefined ? "" : v);
  t = t.replace(/[\w.+\-]+@[\w\-]+\.[\w.\-]+/g, "<email>")
       .replace(/\b(regNo|reg_no|studentId|mobile|phone|aadhar|aadhaar|username|password|token)\s*[=:]\s*[^\s&,;"')]+/gi, "$1=<x>")
       .replace(/(?:\d[ \-]?){6,}/g, "<num>");
  return t.length > maxLen ? t.slice(0, maxLen) : t;
}
function clientErrTime_() { return Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyy-MM-dd HH:mm:ss"); }
function doLogClientErrors(p, cb) {
  try {
    if (!p._authed) return wrap(cb, {status: "error", code: "needauth", message: "Token सह Login आवश्यक आहे."});   // "auth" कोड नाही — क्लायंट Logout होऊ नये
    var list = [];
    try { list = JSON.parse(p.errors || "[]"); } catch (eJ) { return wrap(cb, {status: "error", message: "errors वाचता आले नाही."}); }
    if (!Array.isArray(list) || !list.length) return wrap(cb, {status: "ok", saved: 0});
    list = list.slice(0, CLIENT_ERR_BATCH_MAX);
    var user = String(p.requesterUser || ""), role = String(p.requesterRole || "");
    // तासाला दर-मर्यादा (Cache) — मर्यादा ओलांडल्यास शांतपणे सोडून द्या (ok परत; क्लायंटने पुन्हा पाठवू नये)
    var cache = CacheService.getScriptCache(), rk = "cerr_" + user.toLowerCase().slice(0, 40), used = parseInt(cache.get(rk) || "0", 10) || 0;
    if (used >= CLIENT_ERR_HOURLY_MAX) return wrap(cb, {status: "ok", saved: 0, limited: true});
    var rows = [], now = clientErrTime_();
    for (var i = 0; i < list.length && used + rows.length < CLIENT_ERR_HOURLY_MAX; i++) {
      var x = list[i] || {}, cnt = Math.max(1, Math.min(9999, parseInt(x.c, 10) || 1));
      rows.push([now, user, role, clientErrScrub_(x.v, 20), clientErrScrub_(x.pg, 40), clientErrScrub_(x.ua, 60),
                 clientErrScrub_(x.t, 20), clientErrScrub_(x.m, 300), clientErrScrub_(x.s, 500), cnt]);
    }
    if (!rows.length) return wrap(cb, {status: "ok", saved: 0});
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(5000)) return wrap(cb, {status: "error", code: "busy", message: "सर्व्हर व्यस्त — नंतर पुन्हा."});   // क्लायंट रांगेत ठेवून नंतर पाठवतो
    try {
      auditAppendRows_("ClientErrors", CLIENT_ERR_HEADERS, rows);
      var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("ClientErrors"), over = sh.getLastRow() - 1 - CLIENT_ERR_MAX_ROWS;
      if (over > 0) sh.deleteRows(2, over);
    } finally { lock.releaseLock(); }
    try { cache.put(rk, String(used + rows.length), 3600); } catch (eC) {}
    return wrap(cb, {status: "ok", saved: rows.length});
  } catch (err) { return wrap(cb, {status: "error", message: err.toString()}); }
}
// फक्त Super — संदेशानुसार गट (Type+Message): एकूण संख्या, किती user, शेवटची वेळ, आवृत्त्या
function doGetClientErrors(p, cb) {
  try {
    var e = authSuperOnly_(p, "त्रुटी-नोंद"); if (e) return wrap(cb, {status: "error", code: "forbidden", message: e});
    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("ClientErrors"), groups = {}, total = 0, rowsRead = 0;
    if (sh && sh.getLastRow() > 1) {
      var n = sh.getLastRow() - 1, take = Math.min(n, 5000);
      var rows = sh.getRange(sh.getLastRow() - take + 1, 1, take, CLIENT_ERR_HEADERS.length).getValues();
      rowsRead = rows.length;
      rows.forEach(function(r) {
        var key = r[6] + "|" + r[7], g = groups[key];
        var cnt = parseInt(r[9], 10) || 1; total += cnt;
        if (!g) g = groups[key] = {type: String(r[6]), message: String(r[7]), stack: String(r[8]), count: 0, users: {}, first: String(r[0]), last: String(r[0]), vers: {}, pages: {}};
        g.count += cnt; g.users[String(r[1])] = 1; g.vers[String(r[3])] = 1; if (r[4]) g.pages[String(r[4])] = 1;
        if (String(r[0]) > g.last) g.last = String(r[0]);
        if (String(r[0]) < g.first) g.first = String(r[0]);
      });
    }
    var out = Object.keys(groups).map(function(k) {
      var g = groups[k];
      return {type: g.type, message: g.message, stack: g.stack, count: g.count, users: Object.keys(g.users).length, first: g.first, last: g.last,
              vers: Object.keys(g.vers).join(", "), pages: Object.keys(g.pages).slice(0, 5).join(", ")};
    }).sort(function(a, b) { return a.last < b.last ? 1 : (a.last > b.last ? -1 : 0); }).slice(0, 300);
    return wrap(cb, {status: "ok", data: out, total: total, rowsRead: rowsRead});
  } catch (err) { return wrap(cb, {status: "error", message: err.toString()}); }
}
// Editor/trigger: ९० दिवसांपेक्षा जुन्या ओळी पुसा (ओळी वेळेनुसार क्रमाने असतात — फक्त सुरुवातीचा भाग पुसतो). परत: पुसलेल्या ओळी.
function purgeClientErrors() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("ClientErrors");
  if (!sh || sh.getLastRow() < 2) return 0;
  var lock = LockService.getScriptLock(); if (!lock.tryLock(20000)) return 0;
  try {
    var cutoff = Utilities.formatDate(new Date(Date.now() - CLIENT_ERR_KEEP_DAYS * 86400000), "Asia/Kolkata", "yyyy-MM-dd HH:mm:ss");
    var times = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues(), k = 0;
    while (k < times.length && String(times[k][0]) < cutoff) k++;
    if (k > 0) sh.deleteRows(2, k);
    Logger.log("purgeClientErrors: " + k + " ओळी पुसल्या"); return k;
  } finally { lock.releaseLock(); }
}
function setupClientErrorPurgeTrigger() {   // Editor मधून एकदा: दर आठवड्याला purge
  ScriptApp.getProjectTriggers().forEach(function(t) { if (t.getHandlerFunction() === "purgeClientErrors") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("purgeClientErrors").timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(3).create();
}


// =====================================================================
// ===== V19.62 — अ-७ Backup "restore drill" (फक्त वाचन) + अ-८ वापर-मोजणी / ताण-अंदाज =====
// =====================================================================
// ---------- अ-८: वापर-मोजणी (Usage_YYYY_MM) ----------
// • doGet/doPost भोवती वेळ + यश/त्रुटी; प्रत्येक Lock (waitLock → lockWaitTimed_) ची प्रतीक्षा-वेळ व अपयश.
// • थेट Sheet मध्ये प्रत्येक विनंती लिहीत नाही: CacheService मध्ये तासानुसार counters (usg_<yyyyMMddHH>), तासाला एकदा Usage_YYYY_MM मध्ये flush.
// • नमुना-दर USAGE_SAMPLE_RATE (डीफॉल्ट १०%): न निवडलेल्या सामान्य विनंतीला शून्य अतिरिक्त Cache/Sheet कॉल. त्रुटी व Lock अपयश नेहमी नोंदवतो (दुर्मिळ). सर्व काही try/catch मध्ये — मोजणी चुकली तरी मूळ विनंती चालतेच.
// • Cache वर लिखाण Lock शिवाय (read-modify-write) → समवर्ती विनंत्यांत थोडी संख्या हरवू शकते; म्हणून आकडे "अंदाज" आहेत.
var USAGE_SAMPLE_RATE = 0.1;
var USAGE_CACHE_TTL = 21600;      // CacheService कमाल ६ तास
var USAGE_CTX_ = {st: "", lw: 0, lwN: 0, lwMax: 0, lf: 0};
var USAGE_HEADERS = ["Hour", "Action", "Samples", "EstCount", "AvgMs", "MaxMs", "Errors", "LockWaitAvgMs", "LockWaitMaxMs", "LockFails", "SampleRate"];
// diagTimings चा तुमचा निकाल (2026-11-02, खरी Sheet; २ धाव) — ८ से. पेक्षा धीमी कृती नाही; सर्वात धीमी getYearEndCheck
var USAGE_DIAG_BASELINE = {source: "diagTimings (Editor, खऱ्या Sheet वर, २०२६-११-०२)", maxAction: "getYearEndCheck", maxMs: 4276, over8s: 0, saveAssumedMs: 1500};

function lockWaitTimed_(lock, ms) {
  var t = Date.now();
  try { lock.waitLock(ms); }
  catch (e) { try { USAGE_CTX_.lf++; USAGE_CTX_.lw += Date.now() - t; } catch (e2) {} throw e; }   // अपयश — मूळ अपवाद तसाच
  try { var w = Date.now() - t; USAGE_CTX_.lw += w; USAGE_CTX_.lwN++; if (w > USAGE_CTX_.lwMax) USAGE_CTX_.lwMax = w; } catch (e3) {}
}
function usageHourKey_(d) { return "usg_" + Utilities.formatDate(d || new Date(), "Asia/Kolkata", "yyyyMMddHH"); }
function usageRecord_(action, ms) {
  try {
    if (!action || action === "ping") return;
    var c = USAGE_CTX_ || {}, err = (c.st === "error") ? 1 : 0, lf = c.lf || 0;
    var sampled = USAGE_SAMPLE_RATE > 0 && Math.random() < USAGE_SAMPLE_RATE;
    if (!sampled && !err && !lf) return;                      // सामान्य न-निवडलेली विनंती: शून्य अतिरिक्त कॉल
    var cache = CacheService.getScriptCache(), key = usageHourKey_();
    var raw = cache.get(key), b = raw ? JSON.parse(raw) : null, isNew = !b;
    if (!b) b = {r: USAGE_SAMPLE_RATE, a: {}};
    var a = b.a[action] || (b.a[action] = [0, 0, 0, 0, 0, 0, 0, 0]);   // n, sumMs, maxMs, err, lwN, lwSum, lwMax, lf
    if (sampled) { a[0]++; a[1] += ms; if (ms > a[2]) a[2] = ms; a[4] += c.lwN || 0; a[5] += c.lw || 0; if ((c.lwMax || 0) > a[6]) a[6] = c.lwMax; }
    a[3] += err; a[7] += lf;
    cache.put(key, JSON.stringify(b), USAGE_CACHE_TTL);
    if (isNew) usageFlushClosed_(key);                        // नवा तास सुरू = मागील तास Sheet मध्ये (तासाला एकदा)
  } catch (e) { /* मोजणी अपयशी झाली तरी मूळ विनंती चालतेच */ }
}
function usageBucketRows_(key, b) {
  var h = key.slice(4), hourText = h.slice(0, 4) + "-" + h.slice(4, 6) + "-" + h.slice(6, 8) + " " + h.slice(8, 10), rate = b.r || 1, rows = [];
  Object.keys(b.a || {}).forEach(function(act) {
    var a = b.a[act], n = a[0], est = n ? Math.round(n / rate) : 0;
    if (!n && !a[3] && !a[7]) return;
    rows.push([hourText, act, n, Math.max(est, a[3]), n ? Math.round(a[1] / n) : 0, a[2], a[3], a[4] ? Math.round(a[5] / a[4]) : 0, a[6], a[7], rate]);
  });
  return rows;
}
// बंद झालेले (चालू तास वगळून) तासांचे buckets → Usage_YYYY_MM; Lock मिळाला नाही तर पुढच्या वेळी
function usageFlushClosed_(curKey) {
  var cache = CacheService.getScriptCache(), idx = [];
  try { idx = JSON.parse(cache.get("usg_idx") || "[]"); } catch (e0) { idx = []; }
  if (curKey && idx.indexOf(curKey) < 0) idx.push(curKey);
  var closed = idx.filter(function(k) { return k !== curKey; });
  if (!closed.length) { cache.put("usg_idx", JSON.stringify(idx.slice(-30)), USAGE_CACHE_TTL); return 0; }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(500)) { cache.put("usg_idx", JSON.stringify(idx.slice(-30)), USAGE_CACHE_TTL); return 0; }
  var written = 0;
  try {
    var byMonth = {}, done = [];
    closed.forEach(function(k) {
      var raw = cache.get(k); done.push(k); if (!raw) return;
      var b = JSON.parse(raw), rows = usageBucketRows_(k, b); if (!rows.length) return;
      var m = k.slice(4, 8) + "_" + k.slice(8, 10); (byMonth[m] = byMonth[m] || []).push.apply(byMonth[m], rows);
    });
    Object.keys(byMonth).forEach(function(m) { auditAppendRows_("Usage_" + m, USAGE_HEADERS, byMonth[m]); written += byMonth[m].length; });
    done.forEach(function(k) { cache.remove(k); });
    idx = idx.filter(function(k) { return done.indexOf(k) < 0; });
  } finally { lock.releaseLock(); }
  cache.put("usg_idx", JSON.stringify(idx.slice(-30)), USAGE_CACHE_TTL);
  return written;
}
function usageFlush() { return usageFlushClosed_(usageHourKey_()); }   // तासाचा Trigger
function setupUsageFlushTrigger() {                                      // Editor मधून एकदा: दर तासाला (Trigger संख्या मर्यादा २०; रोजचा runtime नगण्य)
  ScriptApp.getProjectTriggers().forEach(function(t) { if (t.getHandlerFunction() === "usageFlush") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("usageFlush").timeBased().everyHours(1).create();
}
function usageFlushNow() {                                               // Editor/चाचणी: चालू तासासह सर्व flush
  var cache = CacheService.getScriptCache(), idx = []; try { idx = JSON.parse(cache.get("usg_idx") || "[]"); } catch (e) {}
  var cur = usageHourKey_(); if (idx.indexOf(cur) < 0) { idx.push(cur); cache.put("usg_idx", JSON.stringify(idx), USAGE_CACHE_TTL); }
  return usageFlushClosed_("usg_none");
}
function usageLoadRows_(sinceText) {   // [{hour, action, n, est, avg, max, err, lwAvg, lwMax, lf}] — Sheets (flush झालेले) + Cache (अजून flush नसलेले)
  var out = [], ss = SpreadsheetApp.getActiveSpreadsheet(), seenMonths = {};
  var now = new Date(), months = [];
  for (var i = 0; i < 2; i++) { var d = new Date(now.getTime() - i * 31 * 86400000); var m = Utilities.formatDate(d, "Asia/Kolkata", "yyyy_MM"); if (!seenMonths[m]) { seenMonths[m] = 1; months.push(m); } }
  months.forEach(function(m) {
    var sh = ss.getSheetByName("Usage_" + m); if (!sh || sh.getLastRow() < 2) return;
    sh.getRange(2, 1, sh.getLastRow() - 1, USAGE_HEADERS.length).getValues().forEach(function(r) {
      var hour = String(r[0]); if (hour < sinceText) return;
      out.push({hour: hour, action: String(r[1]), n: +r[2] || 0, est: +r[3] || 0, avg: +r[4] || 0, max: +r[5] || 0, err: +r[6] || 0, lwAvg: +r[7] || 0, lwMax: +r[8] || 0, lf: +r[9] || 0});
    });
  });
  var cache = CacheService.getScriptCache(), idx = []; try { idx = JSON.parse(cache.get("usg_idx") || "[]"); } catch (e) {}
  var cur = usageHourKey_(); if (idx.indexOf(cur) < 0) idx.push(cur);
  idx.forEach(function(k) {
    try {
      var raw = cache.get(k); if (!raw) return;
      usageBucketRows_(k, JSON.parse(raw)).forEach(function(r) { if (String(r[0]) >= sinceText) out.push({hour: String(r[0]), action: r[1], n: r[2], est: r[3], avg: r[4], max: r[5], err: r[6], lwAvg: r[7], lwMax: r[8], lf: r[9]}); });
    } catch (e) {}
  });
  return out;
}
function clampInt_(v, lo, hi, def) { var n = parseInt(v, 10); if (isNaN(n)) n = def; return Math.max(lo, Math.min(hi, n)); }
// ताण-अंदाज: T शिक्षक W मिनिटांत हजेरी Save करतात; Save Lock मध्ये एकामागून एक (वरची मर्यादा: संपूर्ण विनंती Lock मध्ये) — खरी चाचणी नव्हे, अंदाज
function usageScenarios_(avgSaveMs, avgLockWaitMs, teachers) {
  var S = avgSaveMs / 1000, out = [];
  [2, 5, 15].forEach(function(W) {
    var span = W * 60, serial = teachers * S, rho = serial / span, maxWait = Math.max(0, serial - span) + S;
    var concurrent = (teachers / span) * (S + avgLockWaitMs / 1000);
    var level = maxWait > 20 ? "high" : (rho > 0.7 ? "mid" : "ok");
    out.push({windowMin: W, teachers: teachers, util: Math.round(rho * 100), maxWaitSec: Math.round(maxWait), concurrent: Math.round(concurrent * 10) / 10, level: level});
  });
  return out;
}
function doGetUsageStats(p, cb) {
  try {
    var e = authSuperOnly_(p, "वापर-आकडेवारी"); if (e) return wrap(cb, {status: "error", code: "forbidden", message: e});
    var days = clampInt_(p.days, 1, 31, 7), teachers = clampInt_(p.teachers, 1, 1000, 100);
    var since = Utilities.formatDate(new Date(Date.now() - days * 86400000), "Asia/Kolkata", "yyyy-MM-dd HH");
    var rows = usageLoadRows_(since), byA = {}, byH = {}, byHD = {}, totalEst = 0, totalErr = 0, totalLf = 0;
    rows.forEach(function(r) {
      var a = byA[r.action] || (byA[r.action] = {action: r.action, n: 0, est: 0, sumMs: 0, max: 0, err: 0, lwSum: 0, lwMax: 0, lf: 0});
      a.n += r.n; a.est += r.est; a.sumMs += r.avg * r.n; if (r.max > a.max) a.max = r.max; a.err += r.err; a.lwSum += r.lwAvg * r.n; if (r.lwMax > a.lwMax) a.lwMax = r.lwMax; a.lf += r.lf;
      totalEst += r.est; totalErr += r.err; totalLf += r.lf;
      byH[r.hour] = (byH[r.hour] || 0) + r.est;
      var hh = r.hour.slice(11, 13); byHD[hh] = (byHD[hh] || 0) + r.est;
    });
    var actions = Object.keys(byA).map(function(k) { var a = byA[k]; return {action: a.action, samples: a.n, est: a.est, avgMs: a.n ? Math.round(a.sumMs / a.n) : 0, maxMs: a.max, err: a.err, lockAvgMs: a.n ? Math.round(a.lwSum / a.n) : 0, lockMaxMs: a.lwMax, lockFails: a.lf}; })
      .sort(function(x, y) { return y.est - x.est; });
    var peak = null; Object.keys(byH).forEach(function(h) { if (!peak || byH[h] > peak.est) peak = {hour: h, est: byH[h]}; });
    var hours = Object.keys(byHD).sort().map(function(h) { return {h: h, est: byHD[h]}; });
    var sv = byA["saveAttendance"], measured = !!(sv && sv.n >= 20), saveMs = measured ? Math.round(sv.sumMs / sv.n) : USAGE_DIAG_BASELINE.saveAssumedMs, lockAvg = (sv && sv.n) ? Math.round(sv.lwSum / sv.n) : 0;
    var tips = [];
    tips.push("diagTimings (तुमचा निकाल): ८ से. पेक्षा धीमी कृती " + USAGE_DIAG_BASELINE.over8s + "; सर्वात धीमी " + USAGE_DIAG_BASELINE.maxAction + " ≈ " + (USAGE_DIAG_BASELINE.maxMs / 1000).toFixed(1) + " से. (Super साठी, क्वचित) — म्हणून कोणतेही ऑप्टिमायझेशन केलेले नाही.");
    if (!measured) tips.push("saveAttendance चे पुरेसे नमुने अजून नाहीत (" + (sv ? sv.n : 0) + "/20) — ताण-अंदाजात गृहीत " + saveMs + " ms वापरले आहे. सकाळच्या हजेरीनंतर पुन्हा पाहा.");
    if (totalLf > 0) tips.push("⚠️ Lock अपयश " + totalLf + " — एकाच वेळी जास्त Save होत आहेत. क्लायंटची Pending Saves रांग नोंदी वाचवते; वर्गांना हजेरी थोड्या वेळाने भरण्यास सांगण्याचा विचार करा.");
    if (totalEst && totalErr / totalEst > 0.05) tips.push("⚠️ त्रुटींचे प्रमाण " + Math.round(totalErr * 100 / totalEst) + "% — 🐞 त्रुटी टॅब पाहा.");
    tips.push("Google मर्यादा (अधिकृत पान, २०२६-०९-०३ अद्ययावत): एका वापरकर्त्याचे एकाच वेळी ३० executions, प्रति script १,०००; प्रत्येक execution कमाल ६ मिनिटे. वेब-ॲप 'मी' म्हणून चालत असल्यास सर्व शिक्षक एकाच खात्याच्या ३० मर्यादेत मोजले जातात.");
    return wrap(cb, {status: "ok", days: days, sampleRate: USAGE_SAMPLE_RATE, hasData: rows.length > 0, totalEst: totalEst, totalErr: totalErr, totalLockFails: totalLf, actions: actions.slice(0, 40), peak: peak, hours: hours,
      scenarios: usageScenarios_(saveMs, lockAvg, teachers), scenarioBasis: {saveMs: saveMs, measured: measured, lockAvgMs: lockAvg, teachers: teachers}, baseline: USAGE_DIAG_BASELINE, tips: tips,
      note: "आकडे नमुन्यावरून काढलेले अंदाज (दर " + Math.round(USAGE_SAMPLE_RATE * 100) + "%); खऱ्या Sheet/Apps Script वर मोजलेले."});
  } catch (err) { return wrap(cb, {status: "error", message: err.toString()}); }
}
// Usage_YYYY_MM चे जतन-धोरण (पर्याय ब: १२ महिने) — पुसण्याआधी यादी; स्वयंचलित पुसणे नाही (ब-११ मध्ये मंजुरी)
function usageRetentionReport() {
  var cutoff = Utilities.formatDate(new Date(Date.now() - 365 * 86400000), "Asia/Kolkata", "yyyy_MM"), out = [];
  SpreadsheetApp.getActiveSpreadsheet().getSheets().forEach(function(sh) { var m = /^Usage_(\d{4}_\d{2})$/.exec(sh.getName()); if (m && m[1] < cutoff) out.push(sh.getName() + " (" + sh.getLastRow() + " ओळी)"); });
  Logger.log("१२ महिन्यांपेक्षा जुन्या Usage Sheets: " + (out.join(", ") || "नाहीत")); return out;
}

// ---------- अ-७: Backup restore drill — फक्त वाचन (स्रोतावर किंवा प्रतीवर काहीही लिहित नाही; logAudit सुद्धा नाही) ----------
// निकाल: Logger + Script Property LAST_DRILL {time, ok, level, details}; अपयश/इशारा असल्यास ईमेल (BACKUP_ALERT_EMAIL). Restore स्वयंचलित नाही — RESTORE_चेकलिस्ट.md पाहा.
var DRILL_MAX_FILES_PER_RUN = 2;
var DRILL_BUDGET_MS = 270000;                // ६ मिनिटांच्या मर्यादेपेक्षा खूप आधी थांबतो
var DRILL_WEB_BUDGET_MS = 15000;             // Super बटण (वेब विनंती) — क्लायंट Timeout पूर्वी
function drillStamp_(name) {
  var m = /_BACKUP_(\d{4})-(\d{2})-(\d{2})_(\d{2})(\d{2})$/.exec(String(name));
  return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - 5, +m[5] - 30)) : null;   // नावातील वेळ IST → UTC
}
function drillSources_() {
  var out = [];
  getBackupSpreadsheetIds_().forEach(function(id) {
    var name = ""; try { name = DriveApp.getFileById(id).getName(); } catch (e) { name = ""; }
    out.push({id: id, name: name});
  });
  return out;
}
function drillLatestCopy_(folder, baseName) {
  var prefix = baseName + "_BACKUP_", best = null, it = folder.getFiles();
  while (it.hasNext()) { var f = it.next(); if (f.getName().indexOf(prefix) === 0 && (!best || f.getName() > best.getName())) best = f; }
  return best;
}
function drillCheckSource_(src) {
  var r = {id: src.id, name: src.name || src.id, level: "ok", notes: []};
  function note(level, msg) { r.notes.push({level: level, msg: msg}); if (level === "fail" || (level === "warn" && r.level === "ok")) r.level = level; }
  try {
    if (!src.name) { note("fail", "स्रोत फाइल उघडता/नाव मिळाले नाही"); return r; }
    var copyFile = drillLatestCopy_(getBackupFolder_(), src.name);
    if (!copyFile) { note("fail", "Backup फोल्डरमध्ये प्रत सापडली नाही"); return r; }
    r.copy = copyFile.getName();
    // (१) प्रतीचे वय
    var st = drillStamp_(r.copy), sched = PropertiesService.getScriptProperties().getProperty("BACKUP_SCHEDULE") || "off";
    if (!st) note("warn", "प्रतीच्या नावावरून वेळ कळली नाही");
    else {
      var ageH = (Date.now() - st.getTime()) / 3600000; r.ageH = Math.round(ageH);
      var warnH = sched === "daily" ? 36 : 8 * 24, failH = sched === "daily" ? 8 * 24 : 15 * 24;
      if (ageH > failH) note("fail", "प्रत खूप जुनी — " + Math.round(ageH / 24) + " दिवस"); else if (ageH > warnH) note("warn", "प्रत जुनी — " + Math.round(ageH / 24 * 10) / 10 + " दिवस (वेळापत्रक: " + sched + ")");
      else note("ok", "प्रतीचे वय ~" + Math.round(ageH) + " तास");
    }
    var copySS, srcSS, isMain = false;
    try { copySS = SpreadsheetApp.openById(copyFile.getId()); } catch (eo) { note("fail", "प्रत उघडत नाही: " + String(eo).slice(0, 80)); return r; }
    try { isMain = SpreadsheetApp.getActiveSpreadsheet().getId() === src.id; } catch (e1) {}
    try { srcSS = isMain ? SpreadsheetApp.getActiveSpreadsheet() : SpreadsheetApp.openById(src.id); } catch (e2) { note("warn", "स्रोत उघडता आला नाही — तुलना करता आली नाही"); srcSS = null; }
    // (२)(३)(४) महत्त्वाच्या Sheets
    var names = [];
    if (isMain && srcSS) {
      ["Students", "Users", "LC", "Class_Teacher", "Student_Audit"].forEach(function(n) { names.push({n: n, must: n === "Students" || n === "Users" || n === "LC"}); });
      var cy = currentAcYear_(), ym = Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyy_MM");
      ["Fees_" + cy, "Attendance_" + ym].forEach(function(n) { names.push({n: n, must: false}); });
    } else if (srcSS) { srcSS.getSheets().slice(0, 12).forEach(function(sh) { names.push({n: sh.getName(), must: false}); }); }
    var checked = 0;
    names.forEach(function(x) {
      var sSh = srcSS ? srcSS.getSheetByName(x.n) : null, cSh = copySS.getSheetByName(x.n);
      if (!sSh && !x.must) return;                                   // स्रोतात नाही = तपासायचे नाही
      if (!cSh) { note(x.must ? "fail" : "warn", "प्रतीत Sheet नाही: " + x.n); return; }
      var sRows = sSh ? sSh.getLastRow() : 0, cRows = cSh.getLastRow(), cCols = Math.max(1, Math.min(cSh.getLastColumn(), 8));
      checked++;
      if (cRows <= 1 && sRows > 1) { note("fail", x.n + ": प्रत रिकामी (स्रोत " + sRows + " ओळी)"); return; }
      if (sSh && cRows > sRows) note("warn", x.n + ": प्रत स्रोतापेक्षा मोठी (" + cRows + " > " + sRows + ")");
      else if (sSh && sRows > 20 && cRows < sRows * 0.8) note("warn", x.n + ": प्रतीत खूप कमी ओळी (" + cRows + " / " + sRows + ")");
      try { cSh.getRange(1, 1, 1, cCols).getValues(); if (cRows > 0) cSh.getRange(cRows, 1, 1, cCols).getValues(); }
      catch (er) { note("fail", x.n + ": पहिली/शेवटची ओळ वाचता आली नाही"); }
    });
    r.sheetsChecked = checked;
    // (५) Users मध्ये किमान एक super
    if (isMain) {
      var us = copySS.getSheetByName("Users");
      if (us && us.getLastRow() > 1) {
        var hasSuper = us.getRange(2, 3, us.getLastRow() - 1, 1).getValues().some(function(v) { return String(v[0]).trim().toLowerCase() === "super"; });
        if (!hasSuper) note("fail", "प्रतीतील Users मध्ये एकही super नाही");
        else note("ok", "Users मध्ये super आहे");
      }
    }
    if (r.level === "ok" && !r.notes.some(function(n) { return n.level !== "ok"; })) r.notes.push({level: "ok", msg: "सर्व तपासण्या ठीक (" + checked + " Sheets)"});
  } catch (e) { note("fail", "तपासणी त्रुटी: " + String(e).slice(0, 120)); }
  return r;
}
function drillNotify_(res) {
  try {
    var to = PropertiesService.getScriptProperties().getProperty("BACKUP_ALERT_EMAIL") || "";
    if (!to) { try { to = Session.getEffectiveUser().getEmail(); } catch (e0) {} }
    if (!to) return;
    MailApp.sendEmail(to, (res.level === "fail" ? "❌" : "⚠️") + " SGS School System — Backup तपासणी: " + (res.level === "fail" ? "अपयश" : "इशारा"),
      "Backup restore-तपासणी (फक्त वाचन) चा निकाल: " + res.level + "\nवेळ: " + res.time + "\n\n" + res.details.join("\n") + "\n\nपुनर्संचयनाच्या पायऱ्यांसाठी RESTORE_चेकलिस्ट.md पाहा.");
  } catch (e) { /* ईमेल जाऊ शकला नाही तरी LAST_DRILL मध्ये निकाल आहे */ }
}
// एक टप्पा: DRILL_MAX_FILES_PER_RUN फाइल्स / budgetMs. अपूर्ण असल्यास स्थिती DRILL_STATE मध्ये (२४ तास); पूर्ण = LAST_DRILL.
function drillRun_(budgetMs) {
  var props = PropertiesService.getScriptProperties(), t0 = Date.now(), st = null;
  try { st = JSON.parse(props.getProperty("DRILL_STATE") || "null"); } catch (e) { st = null; }
  if (!st || (Date.now() - st.startedAt) > 24 * 3600000) st = {startedAt: Date.now(), done: [], results: []};
  var sources = drillSources_(), processed = 0;
  for (var i = 0; i < sources.length; i++) {
    var s = sources[i]; if (st.done.indexOf(s.id) >= 0) continue;
    if (processed >= DRILL_MAX_FILES_PER_RUN || (Date.now() - t0) > budgetMs) break;
    st.results.push(drillCheckSource_(s)); st.done.push(s.id); processed++;
  }
  var complete = sources.every(function(s) { return st.done.indexOf(s.id) >= 0; });
  if (!complete) { props.setProperty("DRILL_STATE", JSON.stringify(st).slice(0, 8500)); return {complete: false, done: st.done.length, total: sources.length}; }
  var level = "ok", lines = [];
  st.results.forEach(function(r) {
    if (r.level === "fail") level = "fail"; else if (r.level === "warn" && level === "ok") level = "warn";
    r.notes.forEach(function(n) { if (n.level !== "ok" || r.notes.length === 1) lines.push((n.level === "fail" ? "❌ " : (n.level === "warn" ? "⚠️ " : "✅ ")) + r.name + (r.copy ? " [" + r.copy + "]" : "") + " — " + n.msg); });
    if (r.level === "ok" && !lines.some(function(l) { return l.indexOf(r.name) >= 0; })) lines.push("✅ " + r.name + " — ठीक");
  });
  var res = {time: new Date().toISOString(), ok: level === "ok", level: level, files: st.results.length, details: lines.slice(0, 30)};
  var json = JSON.stringify(res); if (json.length > 8500) { res.details = res.details.slice(0, 8); json = JSON.stringify(res); }
  props.setProperty("LAST_DRILL", json); props.deleteProperty("DRILL_STATE");
  Logger.log("Backup तपासणी: " + level + "\n" + lines.join("\n"));
  if (level !== "ok") drillNotify_(res);
  return {complete: true, last: res};
}
function backupRestoreDrill() {              // Editor / मासिक Trigger
  var t0 = Date.now(), r;
  do { r = drillRun_(DRILL_BUDGET_MS); } while (!r.complete && (Date.now() - t0) < DRILL_BUDGET_MS - 20000);   // अपूर्ण राहिल्यास स्थिती DRILL_STATE मध्ये — पुढच्या धावेत/बटणाने पुढे
  return r;
}
function setupRestoreDrillTrigger() {        // Editor मधून एकदा: दर महिन्याच्या १ तारखेला पहाटे ~४ वा.
  ScriptApp.getProjectTriggers().forEach(function(t) { if (t.getHandlerFunction() === "backupRestoreDrill") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("backupRestoreDrill").timeBased().onMonthDay(1).atHour(4).create();
}
function doRunRestoreDrill(p, cb) {
  try {
    var e = authSuperOnly_(p, "Backup तपासणी"); if (e) return wrap(cb, {status: "error", code: "forbidden", message: e});
    var r = drillRun_(DRILL_WEB_BUDGET_MS);
    return wrap(cb, {status: "ok", complete: r.complete, done: r.done, total: r.total, last: r.last || null});
  } catch (err) { return wrap(cb, {status: "error", message: err.toString()}); }
}
function doGetRestoreDrill(p, cb) {
  try {
    var e = authSuperOnly_(p, "Backup तपासणी"); if (e) return wrap(cb, {status: "error", code: "forbidden", message: e});
    var props = PropertiesService.getScriptProperties(), last = null, st = null;
    try { last = JSON.parse(props.getProperty("LAST_DRILL") || "null"); } catch (e1) {}
    try { st = JSON.parse(props.getProperty("DRILL_STATE") || "null"); } catch (e2) {}
    return wrap(cb, {status: "ok", last: last, running: !!st, progress: st ? st.done.length : 0});
  } catch (err) { return wrap(cb, {status: "error", message: err.toString()}); }
}


// =====================================================================
// ===== V19.63 — ब-९ वर्ष-अखेर मार्गदर्शक (wizard) + ब-१० मुख्याध्यापकांचा रोजचा सारांश =====
// =====================================================================
// ---------- ब-९: वर्ष-अखेर मार्गदर्शक ----------
// कोणताही नवा विध्वंसक तर्क नाही: प्रत्येक पायरी विद्यमान action ला (runBackup, archivePassedOut, promoteStudents, startNewYear, archiveYear) क्लायंटकडून बोलावते;
// त्यांचे गेट/पुष्टी (ARCHIVE / PROMOTE / NEWYEAR / ARCHIVEYEAR, backupStaleErr_) तसेच राहतात. हे सर्व्हर-कोड फक्त स्थिती ओळखते व "पायरी पूर्ण/वगळली + कारण" नोंदवते (Script Property YEAREND_<वर्ष>).
// क्रम (विद्यमान कोडच्या टिप्पणीप्रमाणे, doArchivePassedOut वर्गानुसार निवडतो म्हणून Pass-out बढतीच्या आधी): १ Backup → २ डेटा तपासणी → ३ थकबाकी आढावा → ४ शेवटच्या वर्गाची LC → ५ Pass-out Archive → ६ बढती → ७ नवे वर्ष → ८ जुने वर्ष Archive → ९ अंतिम पडताळणी
var YE_STEP_COUNT = 9;
function prevAcYear_(y) { var s = acYearStart_(y) - 1; return s + "-" + String(s + 1).slice(-2); }
function yeKey_(year) { return "YEAREND_" + year; }
function yeLoad_(year) {
  try { var o = JSON.parse(PropertiesService.getScriptProperties().getProperty(yeKey_(year)) || "null"); if (o && o.steps) return o; } catch (e) {}
  return {steps: {}};
}
function yeSave_(year, rec) {
  var json = JSON.stringify(rec); if (json.length > 8500) { Object.keys(rec.steps).forEach(function(k) { if (rec.steps[k].r) rec.steps[k].r = String(rec.steps[k].r).slice(0, 60); }); json = JSON.stringify(rec); }
  PropertiesService.getScriptProperties().setProperty(yeKey_(year), json);
}
function yeIsComplete_(st) { return st === "done" || st === "auto" || st === "skipped"; }
function yeClosingYear_(p) {
  var y = String((p && p.year) || "").trim(), cur = currentAcYear_();
  if (/^\d{4}-\d{2}$/.test(y)) return y;
  var prev = prevAcYear_(cur), rec = yeLoad_(prev);
  if (rec.steps && Object.keys(rec.steps).length && !yeIsComplete_(rec.steps[9] ? rec.steps[9].s : "")) return prev;   // नवे वर्ष सुरू झाल्यावरही (पायरी ९ बाकी) मागील वर्षाचा wizard चालू
  return cur;
}
function yeCompute_(closing) {
  var cur = currentAcYear_(), newYear = nextAcYear_(closing), rec = yeLoad_(closing), ss = SpreadsheetApp.getActiveSpreadsheet();
  var roster = getRosterCached_("", "", false).data, last = CLASS_ORDER_SRV[CLASS_ORDER_SRV.length - 1], counts = {};
  roster.forEach(function(st) { var c = (st.iyatta || "").toString().trim() || "—"; counts[c] = (counts[c] || 0) + 1; });
  var lastCount = counts[last] || 0, det = {}, info = {};
  // १ Backup (४८ तास)
  var lastBk = null; try { lastBk = JSON.parse(PropertiesService.getScriptProperties().getProperty("LAST_BACKUP") || "null"); } catch (e1) {}
  var bkT = (lastBk && lastBk.ok && lastBk.time) ? new Date(lastBk.time).getTime() : 0, fresh = !!(bkT && (Date.now() - bkT) <= 48 * 3600000);
  det[1] = fresh; info[1] = {fresh: fresh, hoursAgo: bkT ? Math.round((Date.now() - bkT) / 3600000) : null};
  // २ डेटा तपासणी
  var q = dqCompute_(roster, 3), dqN = Object.keys(q.byStudent).length; det[2] = dqN === 0; info[2] = {issues: dqN};
  // ३ थकबाकी आढावा — फक्त नवे वर्ष सुरू होण्यापूर्वी मोजतो
  info[3] = {};
  if (acYearStart_(cur) <= acYearStart_(closing)) { try { var dues = computeCarryDues_(closing); info[3] = {count: dues.list.length, total: Math.round(dues.total), lastClassCount: dues.list.filter(function(x) { return (x.iyatta || "").toString().trim() === last; }).length}; } catch (e2) {} }
  // ४ शेवटच्या वर्गाची LC
  var lcSet = {}, lcSh = ss.getSheetByName("LC");
  if (lcSh && lcSh.getLastRow() > 1) lcSh.getRange(2, 3, lcSh.getLastRow() - 1, 1).getValues().forEach(function(r) { var k = (r[0] || "").toString().trim().toLowerCase(); if (k) lcSet[k] = 1; });
  var lcPending = 0; roster.forEach(function(st) { if ((st.iyatta || "").toString().trim() === last && !lcSet[(st.regNo || "").toString().trim().toLowerCase()]) lcPending++; });   // doGetYearEndCheck प्रमाणेच: LC स्तंभ ३ च्या मूल्याशी regNo जुळवतो
  det[4] = lastCount === 0 || lcPending === 0; info[4] = {lastClass: last, lastCount: lastCount, lcPending: lcPending};
  // ६ बढती: PromotionLog मध्ये newYear साठी (Undo न झालेल्या) ओळी
  var promoN = 0, pl = ss.getSheetByName("PromotionLog");
  if (pl && pl.getLastRow() > 1) pl.getRange(2, 1, pl.getLastRow() - 1, 11).getValues().forEach(function(r) { if ((r[8] || "").toString().trim() === newYear && (r[10] || "").toString() !== "Y") promoN++; });
  det[6] = promoN > 0; info[6] = {promoted: promoN};
  det[5] = lastCount === 0 || promoN > 0; info[5] = {lastClass: last, count: lastCount, label: closing};
  det[7] = acYearStart_(cur) >= acYearStart_(newYear); info[7] = {newYear: newYear, cur: cur};
  det[8] = archivedYears_().indexOf(closing) >= 0; info[8] = {year: closing, startedAt: rec.steps[7] ? rec.steps[7].t : null};
  // बढतीपूर्वीची वर्गनिहाय संख्या (पडताळणीसाठी) — फक्त ५/६/७ आढळण्यापूर्वी एकदाच
  if (!rec.snap && !det[6] && !det[7] && lastCount > 0) { rec.snap = {t: new Date().toISOString(), counts: counts, total: roster.length}; try { yeSave_(closing, rec); } catch (e3) {} }
  // ९ अंतिम पडताळणी
  var verify = null;
  if (det[7]) {
    var snap = rec.snap ? rec.snap.counts : null, rows = [], allOk = (cur === newYear);
    CLASS_ORDER_SRV.forEach(function(c, i) {
      var before = snap ? (snap[c] || 0) : null, expected = null;
      if (snap && i > 0) expected = snap[CLASS_ORDER_SRV[i - 1]] || 0;     // पाचवी: नवे प्रवेश अज्ञात → तुलना नाही
      var actual = counts[c] || 0, ok = (expected === null) ? true : (expected === actual);
      if (expected !== null && !ok) allOk = false;
      rows.push({cls: c, before: before, expected: expected, actual: actual, ok: ok});
    });
    var poName = ARCHIVE_PREFIX + closing, poSh = ss.getSheetByName(poName), poActual = poSh ? Math.max(0, poSh.getLastRow() - 1) : null, poExp = snap ? (snap[last] || 0) : null;
    if (poExp !== null && poActual !== null && poActual !== poExp) allOk = false;
    var notNew = roster.filter(function(st) { return (st.acYear || "").toString().trim() !== newYear; }).length;
    if (notNew > 0) allOk = false;
    verify = {curOk: cur === newYear, current: cur, newYear: newYear, noSnapshot: !snap, classes: rows, passedOut: {sheet: poName, expected: poExp, actual: poActual}, notNewYear: notNew, allOk: allOk && !!snap, archived: det[8]};
  }
  var steps = [], active = 0;
  for (var n = 1; n <= YE_STEP_COUNT; n++) {
    var r = rec.steps[n], status = r ? r.s : (det[n] ? "auto" : "pending");
    steps.push({n: n, status: status, by: r ? r.by : (det[n] ? "आपोआप" : ""), time: r ? r.t : null, reason: r ? (r.r || "") : "", info: info[n] || {}});
  }
  for (var k = 0; k < steps.length; k++) { if (!yeIsComplete_(steps[k].status)) { active = steps[k].n; steps[k].status = "active"; break; } }
  if (active) for (var m = active; m < steps.length; m++) { if (steps[m].n > active && !yeIsComplete_(steps[m].status)) steps[m].status = "locked"; }
  return {closing: closing, newYear: newYear, current: cur, lastClass: last, active: active, complete: active === 0, steps: steps, verify: verify, det: det, hasSnapshot: !!rec.snap};
}
function doGetYearEndWizard(p, cb) {
  try {
    var e = authSuperOnly_(p, "वर्ष-अखेर मार्गदर्शक"); if (e) return wrap(cb, {status: "error", code: "forbidden", message: e});
    var st = yeCompute_(yeClosingYear_(p)); delete st.det; st.status = "ok";
    return wrap(cb, st);
  } catch (err) { return wrap(cb, {status: "error", message: err.toString()}); }
}
function doSetYearEndStep(p, cb) {
  try {
    var e = authSuperOnly_(p, "वर्ष-अखेर मार्गदर्शक"); if (e) return wrap(cb, {status: "error", code: "forbidden", message: e});
    var closing = String(p.year || "").trim();
    if (!/^\d{4}-\d{2}$/.test(closing)) return wrap(cb, {status: "error", message: "वर्ष 2026-27 या स्वरूपात हवे."});
    var n = parseInt(p.step, 10); if (!(n >= 1 && n <= YE_STEP_COUNT)) return wrap(cb, {status: "error", message: "पायरी १ ते ९ मध्ये हवी."});
    var status = String(p.status || ""); if (status !== "done" && status !== "skipped") return wrap(cb, {status: "error", message: "स्थिती done किंवा skipped हवी."});
    var reason = String(p.reason || "").trim().slice(0, 150);
    if (status === "skipped" && reason.length < 5) return wrap(cb, {status: "error", message: "वगळण्याचे/स्वीकारण्याचे कारण (किमान ५ अक्षरे) लिहा."});
    var st = yeCompute_(closing);
    for (var i = 1; i < n; i++) if (!yeIsComplete_(st.steps[i - 1].status)) return wrap(cb, {status: "error", message: "आधी पायरी " + i + " पूर्ण करा किंवा कारणासह वगळा."});
    var cs = st.steps[n - 1].status;
    if (cs === "done" || cs === "skipped") return wrap(cb, {status: "error", message: "ही पायरी आधीच नोंदवलेली आहे."});   // "auto" (डेटावरून आढळलेली) पायरी "done" म्हणून नोंदवता येते (कोणी/केव्हा)
    if (status === "done") {
      var okDone = (n === 3) ? true : (n === 9 ? !!(st.verify && st.verify.allOk) : !!st.det[n]);
      if (!okDone) return wrap(cb, {status: "error", message: "या पायरीची पूर्वअट पूर्ण नाही — तपशील पाहा, किंवा कारण लिहून वगळा/स्वीकारा."});
    }
    var rec = yeLoad_(closing); rec.steps[n] = {s: status, by: String(p.requesterUser || ""), t: new Date().toISOString(), r: reason};
    yeSave_(closing, rec);
    logAudit(p.requesterUser, p.requesterRole, "yearEndStep", closing + ":" + n + ":" + status + (reason ? ":" + reason : ""));
    var out = yeCompute_(closing); delete out.det; out.status = "ok";
    return wrap(cb, out);
  } catch (err) { return wrap(cb, {status: "error", message: err.toString()}); }
}

// ---------- ब-१०: मुख्याध्यापकांचा रोजचा सारांश (super / master) ----------
// फक्त वाचन; एक तारीख. स्रोत: AttMarks_YYYY_MM (वर्गनिहाय हजेरी), Users (वर्ग-शिक्षक), EL_<सोमवार> (घरी जाणारे), Fees_<वर्ष> (जमा = cumulative FeePaid मधील फरक), Notices, Student_Audit.
// टीप: Timestamp स्तंभ en-IN स्वरूपात (दिवस/महिना/वर्ष) लिहिले जातात — Sheet चे locale भारत असल्याचे गृहीत; Date मूल्य आल्यास IST मध्ये बदलतो.
function dsParseDay_(v) {
  if (Object.prototype.toString.call(v) === "[object Date]") { try { return Utilities.formatDate(v, "Asia/Kolkata", "yyyy-MM-dd"); } catch (e) { return ""; } }
  var t = String(v === null || v === undefined ? "" : v).trim(), m;
  if ((m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t))) return m[1] + "-" + m[2] + "-" + m[3];
  if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(t))) return m[3] + "-" + (m[2].length < 2 ? "0" : "") + m[2] + "-" + (m[1].length < 2 ? "0" : "") + m[1];
  return "";
}
function dsTeachers_() {
  var out = [], uSh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Users");
  if (!uSh || uSh.getLastRow() < 2) return out;
  var ucols = Math.min(6, uSh.getMaxColumns());
  uSh.getRange(2, 1, uSh.getLastRow() - 1, ucols).getValues().forEach(function(u) {
    if (normRole_(u[2]) !== "teacher") return;
    var parts = (u[4] || "").toString().split("|"); if (!parts[0]) return;
    out.push({username: u[0], label: u[3] || u[0], iyatta: parts[0].trim(), tukdi: (parts[1] || "").trim(), mobile: ucols >= 6 ? phoneDigits_(u[5]) : ""});
  });
  return out;
}
function dailySummaryCompute_(date) {
  var today = todayStr(), dm = ISO_DATE_RE.exec(date), dow = new Date(+dm[1], +dm[2] - 1, +dm[3]).getDay();
  var res = {date: date, weekday: dow, isSunday: dow === 0, today: date === today, future: date > today};
  if (res.future) { res.dayType = "future"; res.message = "भविष्यातील तारीख — माहिती उपलब्ध नाही."; return res; }
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  // १ उपस्थिती
  var marks = attMarksRowsForDate_(date), byKey = {};
  (marks || []).forEach(function(m) { byKey[(m[1] || "").toString().trim() + "-" + (m[2] || "").toString().trim()] = {iyatta: (m[1] || "").toString().trim(), tukdi: (m[2] || "").toString().trim(), total: parseInt(m[3], 10) || 0, absent: parseInt(m[4], 10) || 0, present: parseInt(m[5], 10) || 0, by: m[6] || "", time: (m[7] || "").toString().split(",").pop().trim()}; });
  var classes = Object.keys(byKey).map(function(k) { var c = byKey[k]; c.pct = c.total ? Math.round(c.present * 1000 / c.total) / 10 : null; return c; })
    .sort(function(a, b) { return classSortKey_(a.iyatta) - classSortKey_(b.iyatta) || (a.tukdi < b.tukdi ? -1 : (a.tukdi > b.tukdi ? 1 : 0)); });
  var tot = {total: 0, absent: 0, present: 0}; classes.forEach(function(c) { tot.total += c.total; tot.absent += c.absent; tot.present += c.present; });
  tot.pct = tot.total ? Math.round(tot.present * 1000 / tot.total) / 10 : null;
  var pending = [], covered = {};
  dsTeachers_().forEach(function(t) { var k = t.iyatta + "-" + t.tukdi; covered[k] = true; if (!byKey[k]) pending.push({iyatta: t.iyatta, tukdi: t.tukdi, teacher: t.label, mobile: t.mobile}); });
  pending.sort(function(a, b) { return classSortKey_(a.iyatta) - classSortKey_(b.iyatta) || (a.tukdi < b.tukdi ? -1 : 1); });
  var noTeacher = {}; getRosterCached_("", "", false).data.forEach(function(st) { var ci = (st.iyatta || "").toString().trim(), ct = (st.tukdi || "").toString().trim(), k = ci + "-" + ct; if (ci && !covered[k] && !byKey[k]) noTeacher[k] = {iyatta: ci, tukdi: ct}; });
  res.attendance = {hasMarks: marks !== null, filled: classes.length, classes: classes, totals: tot, pending: pending, noTeacher: Object.keys(noTeacher).map(function(k) { return noTeacher[k]; }).sort(function(a, b) { return classSortKey_(a.iyatta) - classSortKey_(b.iyatta); })};
  if (res.isSunday) { res.dayType = "sunday"; res.message = "रविवार — सुट्टी"; }
  else if (!classes.length) { res.dayType = res.today ? "nodata_today" : "nodata_past"; res.message = res.today ? "आज अजून कोणत्याही वर्गाची हजेरी भरलेली नाही." : "या दिवशी कोणत्याही वर्गाची हजेरी नोंदलेली नाही — सुट्टी असावी."; }
  else res.dayType = "normal";
  // २ घरी जाणारे (EL_<आठवडा>)
  var el = {permitted: 0, gone: 0, notGone: 0, other: 0, total: 0};
  try {
    var esh = getELWeekSheet_(date, false);
    if (esh) elReadAll_(esh).forEach(function(r) {
      if (fmt(r[1]) !== date) return; el.total++;
      var type = (r[7] || "").toString(), stt = (r[11] || "").toString();
      if (type === "permitted") { el.permitted++; if (stt === "gone") el.gone++; else if (stt === "notgone") el.notGone++; } else el.other++;
    });
  } catch (eE) {}
  res.earlyLeave = el;
  // ३ फी जमा (त्या दिवसाची) — Fees_<वर्ष> मध्ये FeePaid cumulative असतो; जमा = त्या विद्यार्थ्याच्या मागील नोंदीतील फरक. एकाच वाचनात.
  var fees = {total: 0, count: 0, byClass: [], year: acYearOfDate_(date)}, fcls = {};
  try {
    var ev = findYearSheet_("Fees", fees.year);
    if (ev && ev.getLastRow() > 1) {
      var prev = {};
      ev.getRange(2, 1, ev.getLastRow() - 1, 11).getValues().forEach(function(r) {
        var rg = (r[1] || "").toString().trim().toLowerCase(); if (!rg || (r[10] || "").toString() === "OPENING") return;
        var paid = parseFloat(r[8]) || 0, delta = paid - (prev[rg] || 0); prev[rg] = paid;
        if (delta > 0 && dsParseDay_(r[0]) === date) { fees.total += delta; fees.count++; var c = (r[4] || "").toString().trim() || "—"; fcls[c] = (fcls[c] || 0) + delta; }
      });
    }
  } catch (eF) {}
  fees.total = Math.round(fees.total * 100) / 100;
  fees.byClass = Object.keys(fcls).sort(function(a, b) { return classSortKey_(a) - classSortKey_(b); }).map(function(c) { return {cls: c, amount: Math.round(fcls[c] * 100) / 100}; });
  res.fees = fees;
  // ४ नोटीस
  var notices = [], nSh = ss.getSheetByName("Notices");
  if (nSh && nSh.getLastRow() > 1) nSh.getRange(2, 1, nSh.getLastRow() - 1, 6).getValues().forEach(function(r) { if (fmt(r[1]) === date) notices.push({title: (r[2] || "").toString().slice(0, 120), postedBy: (r[4] || "").toString(), targetClass: (r[5] || "").toString()}); });
  res.notices = notices;
  // ५ विद्यार्थी-बदल (Student_Audit — फक्त संख्या; फोन/माहिती नाही)
  var ch = {total: 0, students: 0, byAction: []}, aSh = ss.getSheetByName("Student_Audit");
  if (aSh && aSh.getLastRow() > 1) {
    var take = Math.min(aSh.getLastRow() - 1, 4000), seen = {}, acts = {};
    aSh.getRange(aSh.getLastRow() - take + 1, 1, take, 5).getValues().forEach(function(r) {
      if (dsParseDay_(r[0]) !== date) return; ch.total++;
      var rg = (r[3] || "").toString().trim().toLowerCase(); if (rg && rg !== "—") seen[rg] = 1;
      var a = (r[4] || "").toString(); acts[a] = (acts[a] || 0) + 1;
    });
    ch.students = Object.keys(seen).length;
    ch.byAction = Object.keys(acts).sort(function(a, b) { return acts[b] - acts[a]; }).slice(0, 8).map(function(a) { return {action: a, count: acts[a]}; });
  }
  res.changes = ch;
  return res;
}
function doGetDailySummary(p, cb) {
  try {
    var e = authSuperMaster_(p, "रोजचा सारांश"); if (e) return wrap(cb, {status: "error", code: "forbidden", message: e});
    var date = ISO_DATE_RE.test((p.date || "").toString().trim()) ? p.date.toString().trim() : todayStr();
    var ckey = "dsum_" + date + "_" + attVer_() + "_" + rosterVer_(), hit = (p.nocache === "1") ? null : cacheGetBig_(ckey);
    if (hit) { hit.cached = true; hit.status = "ok"; return wrap(cb, hit); }
    var res = dailySummaryCompute_(date);
    try { cachePutBig_(ckey, res, date === todayStr() ? 120 : 600); } catch (eC) {}
    res.status = "ok";
    return wrap(cb, res);
  } catch (err) { return wrap(cb, {status: "error", message: err.toString()}); }
}


// =====================================================================
// ===== V19.64 — ब-११ डेटा-धारण: जतन-अहवाल (केवळ वाचन) =====
// =====================================================================
// कालावधी = मालकाने निवडलेला "पर्याय ब (मध्यम)". हे फंक्शन काहीही पुसत नाही, काहीही लिहित नाही (Sheet तयार करणेही नाही) — फक्त "काय पुसले जाईल" याची यादी देते.
// पुसणे: स्वयंचलित नाही; मंजुरीनंतर हाताने, आणि पुसण्यापूर्वी backupDeleted_ किंवा Archive. अपवाद: purgeClientErrors() (९० दिवस; V19.61) — ते Trigger ने स्वतः चालते.
var RET_POLICY = {logMonths: 24, auditYears: 3, errDays: 90, usageMonths: 12, deletedYears: 3, perfDays: 90};
function retCutoffDay_(days) { return Utilities.formatDate(new Date(Date.now() - days * 86400000), "Asia/Kolkata", "yyyy-MM-dd"); }
function retCountOlder_(sh, col, cutoffDay) {   // col = १-आधारित; Timestamp स्तंभ dsParseDay_ ने (Date / en-IN / ISO)
  if (!sh || sh.getLastRow() < 2) return {rows: 0, old: 0, oldest: ""};
  var vals = sh.getRange(2, col, sh.getLastRow() - 1, 1).getValues(), old = 0, oldest = "";
  vals.forEach(function(r) { var d = dsParseDay_(r[0]); if (!d) return; if (!oldest || d < oldest) oldest = d; if (d < cutoffDay) old++; });
  return {rows: vals.length, old: old, oldest: oldest};
}
function retentionReport() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), P = RET_POLICY, items = [];
  function add(name, policy, found, detail) { items.push({data: name, policy: policy, found: found, detail: detail || ""}); }
  // १ Activity Log — Log_YYYY_MM मासिक Sheets (२४ महिन्यांपेक्षा जुन्या)
  var cutMonth = Utilities.formatDate(new Date(Date.now() - P.logMonths * 30.44 * 86400000), "Asia/Kolkata", "yyyy_MM"), oldLogs = [];
  ss.getSheets().forEach(function(sh) { var m = /^Log_(\d{4}_\d{2})$/.exec(sh.getName()); if (m && m[1] < cutMonth) oldLogs.push(sh.getName() + " (" + Math.max(0, sh.getLastRow() - 1) + " ओळी)"); });
  add("Activity Log (Log_YYYY_MM)", P.logMonths + " महिने", oldLogs.length, oldLogs.join(", "));
  // २ Student_Audit / User_Audit (३ वर्षांपेक्षा जुन्या ओळी)
  var cutA = retCutoffDay_(P.auditYears * 365);
  var a1 = retCountOlder_(ss.getSheetByName("Student_Audit"), 1, cutA), a2 = retCountOlder_(ss.getSheetByName("User_Audit"), 1, cutA);
  add("Student_Audit", P.auditYears + " वर्षे", a1.old, "एकूण " + a1.rows + " ओळी; सर्वात जुनी: " + (a1.oldest || "—"));
  add("User_Audit", P.auditYears + " वर्षे", a2.old, "एकूण " + a2.rows + " ओळी; सर्वात जुनी: " + (a2.oldest || "—"));
  // ३ ClientErrors (९० दिवस) — purgeClientErrors() आधीच चालते
  var c1 = retCountOlder_(ss.getSheetByName("ClientErrors"), 1, retCutoffDay_(P.errDays));
  add("ClientErrors", P.errDays + " दिवस", c1.old, "एकूण " + c1.rows + " ओळी (purgeClientErrors() साप्ताहिक Trigger ने पुसते)");
  // ४ Perf_Log (धीम्या विनंत्यांची नोंद) — ९० दिवस (प्रस्ताव)
  var p1 = retCountOlder_(ss.getSheetByName("Perf_Log"), 1, retCutoffDay_(P.perfDays));
  add("Perf_Log", P.perfDays + " दिवस (प्रस्ताव)", p1.old, "एकूण " + p1.rows + " ओळी");
  // ५ Usage_YYYY_MM (१२ महिने)
  var cutU = Utilities.formatDate(new Date(Date.now() - P.usageMonths * 30.44 * 86400000), "Asia/Kolkata", "yyyy_MM"), oldU = [];
  ss.getSheets().forEach(function(sh) { var m = /^Usage_(\d{4}_\d{2})$/.exec(sh.getName()); if (m && m[1] < cutU) oldU.push(sh.getName() + " (" + Math.max(0, sh.getLastRow() - 1) + " ओळी)"); });
  add("Usage_YYYY_MM", P.usageMonths + " महिने", oldU.length, oldU.join(", "));
  // ६ हटवलेल्या नोंदींचा Backup (Deleted_*) — फक्त DELETED_BACKUP_ID असल्यास उघडतो; नवीन फाइल कधीही बनवत नाही
  var delId = PropertiesService.getScriptProperties().getProperty("DELETED_BACKUP_ID"), delOld = 0, delTotal = 0, delNote = "DELETED_BACKUP_ID नाही — तपासले नाही";
  if (delId) {
    try {
      var dss = SpreadsheetApp.openById(delId), cutD = retCutoffDay_(P.deletedYears * 365);
      dss.getSheets().forEach(function(sh) { if (/^Deleted_/.test(sh.getName())) { var r = retCountOlder_(sh, 1, cutD); delOld += r.old; delTotal += r.rows; } });
      delNote = "एकूण " + delTotal + " ओळी (Deleted_* Sheets)";
    } catch (e) { delNote = "Deleted Backup फाइल उघडली नाही: " + String(e).slice(0, 80); }
  }
  add("हटवलेल्या नोंदींचा Backup (Deleted_*)", P.deletedYears + " वर्षे", delOld, delNote);
  // ७ Backup प्रती (Drive) — संख्या (विद्यमान pruning: keep)
  add("Backup प्रती (Drive)", "प्रत्येक फाइलच्या शेवटच्या " + BACKUP_KEEP_COPIES + " प्रती (विद्यमान pruning)", 0, "जुन्या प्रती आपोआप कचऱ्यात जातात (setTrashed; नावात _BACKUP_)");
  // ८ फक्त माहितीसाठी (कायम): Archive फाइल्स
  var po = ss.getSheets().filter(function(sh) { return sh.getName().indexOf(ARCHIVE_PREFIX) === 0; }).map(function(sh) { return sh.getName() + " (" + Math.max(0, sh.getLastRow() - 1) + ")"; });
  add("PassedOut_* (Archive) व वर्षनिहाय Archive फाइल्स", "कायम", 0, po.join(", ") || "PassedOut_ Sheet नाही");
  var total = items.reduce(function(a, x) { return a + (x.found || 0); }, 0);
  var out = {generated: new Date().toISOString(), policy: "पर्याय ब (मध्यम)", totalOld: total, items: items, note: "फक्त यादी — काहीही पुसले नाही. पुसण्यापूर्वी backupDeleted_ किंवा Archive; मंजुरीशिवाय स्वयंचलित पुसणे नाही."};
  Logger.log(JSON.stringify(out, null, 1)); return out;
}


// =====================================================================
// ===== V19.65 — शैक्षणिक वर्ष: डॅशबोर्ड बॅज, Students column B चालू वर्षाशी जुळवणी =====
// =====================================================================
// नियम: Students चा column B (शैक्षणिक वर्ष) = चालू शैक्षणिक वर्ष (CURRENT_AC_YEAR; नसल्यास तारखेवरून). नवी/दुरुस्त नोंद Save करताना सर्व्हर तो आपोआप ठेवतो (handleAction).
// बढतीने (doPromoteStudents) बढती मिळालेल्यांचा column B पुढचे वर्ष होतो; उर्वरित (बढती न मिळालेले इ.) "नवे वर्ष सुरू करा" नंतर syncStudentsAcYear ने जुळवता येतात.
function acYearInfo_() {
  var cur = currentAcYear_(), dateYear = acYearOfDate_(todayStr()), fromProp = false;
  try { fromProp = !!PropertiesService.getScriptProperties().getProperty("CURRENT_AC_YEAR"); } catch (e) {}
  var roster = getRosterCached_("", "", false).data, counts = {}, mismatch = 0, future = 0, sample = [];
  roster.forEach(function(st) {
    var y = (st.acYear || "").toString().trim() || "—"; counts[y] = (counts[y] || 0) + 1;
    if (y !== cur) {
      mismatch++;
      if (/^\d{4}-\d{2}$/.test(y) && acYearStart_(y) > acYearStart_(cur)) future++;
      if (sample.length < 8) sample.push({regNo: st.regNo, name: st.fullName, year: y});
    }
  });
  var promoPending = 0, pl = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("PromotionLog");
  if (pl && pl.getLastRow() > 1) pl.getRange(2, 9, pl.getLastRow() - 1, 3).getValues().forEach(function(r) {   // [NewAcYear, By, Undone]
    var ny = (r[0] || "").toString().trim();
    if (/^\d{4}-\d{2}$/.test(ny) && acYearStart_(ny) > acYearStart_(cur) && (r[2] || "").toString() !== "Y") promoPending++;
  });
  var diff = acYearStart_(cur) - acYearStart_(dateYear);
  return {current: cur, dateYear: dateYear, fromProperty: fromProp, aheadOfDate: diff > 0, behindDate: diff < 0, total: roster.length, counts: counts, mismatch: mismatch, future: future, promoPending: promoPending, sample: sample};
}
function doGetAcYearInfo(p, cb) {
  try {
    var e = authSuperMaster_(p, "शैक्षणिक वर्ष माहिती"); if (e) return wrap(cb, {status: "error", code: "forbidden", message: e});
    var acKey = "acyear_info_" + rosterVer_();
    var info = (p.nocache !== "1") ? cacheGetBig_(acKey) : null;
    if (!info) {
      info = acYearInfo_();
      cachePutBig_(acKey, info, 600);
    }
    info.status = "ok";
    info.canSync = (p.requesterRole === "super") && info.mismatch > 0 && info.future === 0 && info.promoPending === 0;
    return wrap(cb, info);
  } catch (err) { return wrap(cb, {status: "error", message: err.toString()}); }
}
// फक्त Super: Students च्या column B मध्ये चालू वर्षापेक्षा वेगळे असलेले सर्व चालू वर्षाशी जुळवा. आधी Students चा Backup (पडताळणीसह); नंतर फक्त column B बदलतो.
// नकार: चालू वर्षापेक्षा पुढचे वर्ष असलेले विद्यार्थी असल्यास, किंवा बढती झाली पण नवे वर्ष सुरू न झाल्यास (ती वर्ष-अखेरची मधली स्थिती आहे — आधी "नवे वर्ष सुरू करा").
function doSyncStudentsAcYear(p, cb) {
  var lock = LockService.getScriptLock(), locked = false;
  try {
    var e = authSuperOnly_(p, "Students शैक्षणिक वर्ष जुळवणी"); if (e) return wrap(cb, {status: "error", code: "forbidden", message: e});
    if ((p.confirm || "") !== "SYNC") return wrap(cb, {status: "error", message: "खात्रीसाठी SYNC टाइप करणे आवश्यक आहे."});
    lockWaitTimed_(lock, 30000); locked = true;
    var info = acYearInfo_(), cur = info.current;
    if (info.future > 0) return wrap(cb, {status: "error", message: "काही विद्यार्थ्यांचे वर्ष चालू वर्षापेक्षा (" + cur + ") पुढचे आहे (" + info.future + ") — बढती झाली असून नवे वर्ष सुरू झालेले नाही, किंवा चालू वर्ष (CURRENT_AC_YEAR) चुकीचे आहे. आधी ते तपासा; जुळवणी केलेली नाही."});
    if (info.promoPending > 0) return wrap(cb, {status: "error", message: "बढती झाली आहे पण नवे वर्ष सुरू झालेले नाही — आधी 'नवे वर्ष सुरू करा'. जुळवणी केलेली नाही."});
    if (info.mismatch === 0) return wrap(cb, {status: "ok", count: 0, current: cur, message: "सर्व विद्यार्थ्यांचे वर्ष आधीच " + cur + " आहे."});
    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Students"); if (!sh || sh.getLastRow() < 2) return wrap(cb, {status: "error", message: "Students sheet रिकामी आहे."});
    var n = sh.getLastRow() - 1;
    var stamp = Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyyMMdd_HHmm"), bkName = "Students_BeforeAcYearSync_" + stamp;
    var bk = makeStudentsBackup_(sh, bkName, "Students_BeforeAcYearSync_"), bkOk = false;
    try {
      var lastR = sh.getLastRow(), bsh = bk && bk.sheet;
      bkOk = !!bsh && bsh.getLastRow() === lastR && bsh.getLastColumn() === sh.getLastColumn() && String(bsh.getRange(2, 3).getValue()) === String(sh.getRange(2, 3).getValue()) && String(bsh.getRange(lastR, 3).getValue()) === String(sh.getRange(lastR, 3).getValue());
    } catch (eB) { bkOk = false; }
    if (!bkOk) { try { dropBackup_(bk); } catch (eD) {} return wrap(cb, {status: "error", message: "Students चा Backup पडताळणीत अयशस्वी — जुळवणी केलेली नाही."}); }
    var base = sh.getRange(2, 1, n, 11).getValues(), col = [], changes = [];
    for (var i = 0; i < n; i++) {
      var r = base[i], y = (r[1] || "").toString().trim();
      if ((r[10] || r[2]) && y !== cur) { changes.push({reg: r[2], field: MAIN_HEADERS[1], old: y, nw: cur}); /* Field = Students च्या column B चे शीर्षक (बदलांचा इतिहास एकसमान) */ col.push([cur]); } else col.push([r[1]]);
    }
    sh.getRange(2, 2, n, 1).setValues(col);   // फक्त column B
    markStudentsBulkChange_();
    invalidateRosterCache_();
    auditApply_(p, "syncAcYear", changes);
    logAudit(p.requesterUser, p.requesterRole, "syncAcYear", changes.length + " → " + cur);
    return wrap(cb, {status: "ok", count: changes.length, current: cur, backupSheet: bkName, backupExternal: !!bk.external, backupRows: n});
  } catch (err) { return wrap(cb, {status: "error", message: err.toString()}); }
  finally { if (locked) lock.releaseLock(); }
}
// ============================================================================
// SALARY CERTIFICATE & ANNUAL STATEMENT (SHALARTH - MARCH TO FEBRUARY)
// + SELF-SERVICE LOCK FOR ALL 84 STAFF + PROVISIONING HELPERS
// ============================================================================
var SALARY_SHEET_ID = "1l1cWZhH8o2iuZnh9UAGbSJI0uU093x_hdVm4yYcCOsE";
var SALARY_ADMIN_ROLES = ["super", "master", "cert"];
var SALARY_SELF_ROLES = ["teacher", "deo", "peon", "staff"];

function isSalaryAdminRole_(role) {
  return SALARY_ADMIN_ROLES.indexOf(normRole_(role)) !== -1;
}

function isSalarySelfServiceRole_(role) {
  return SALARY_SELF_ROLES.indexOf(normRole_(role)) !== -1;
}

function salNum_(v) {
  if (v === null || v === undefined || v === "") return 0;
  if (typeof v === "number") return isNaN(v) ? 0 : v;
  var n = parseFloat(v.toString().replace(/,/g, "").trim());
  return isNaN(n) ? 0 : n;
}

function salStr_(v) {
  if (v === null || v === undefined) return "";
  return v.toString().trim();
}

function last10Digits_(v) {
  if (v === null || v === undefined) return "";
  var s = (typeof v === "number")
    ? String(Math.round(v))
    : v.toString().replace(/\.0+$/, "");
  var d = s.replace(/[^0-9]/g, "");
  return d.length >= 10 ? d.slice(-10) : "";
}

function findSalarySheet_(salSs, candidateNames) {
  for (var i = 0; i < candidateNames.length; i++) {
    var exact = salSs.getSheetByName(candidateNames[i]);
    if (exact) return exact;
  }
  var normTargets = candidateNames.map(function(n) {
    return n.toLowerCase().replace(/[\s_]+/g, "");
  });
  var sheets = salSs.getSheets();
  for (var s = 0; s < sheets.length; s++) {
    var nm = sheets[s].getName().toLowerCase().replace(/[\s_]+/g, "");
    if (normTargets.indexOf(nm) !== -1) return sheets[s];
  }
  return null;
}

function findSalaryHeaderRow_(values) {
  var maxScan = Math.min(values.length, 6);
  for (var r = 0; r < maxScan; r++) {
    var row = values[r];
    var hasSid = false;
    var hasName = false;
    for (var c = 0; c < row.length; c++) {
      var h = salStr_(row[c]).toUpperCase();
      if (h === "SHALARTH ID") hasSid = true;
      if (h === "EMPLOYEE NAME") hasName = true;
    }
    if (hasSid && hasName) return r;
  }
  return -1;
}

function buildHeaderIndexMap_(headerRow) {
  var map = {};
  for (var c = 0; c < headerRow.length; c++) {
    var key = salStr_(headerRow[c]).toUpperCase();
    if (key && map[key] === undefined) {
      map[key] = c;
    }
  }
  return map;
}

function parseMonthTabInfo_(tabName) {
  var mMap = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
    apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
    aug: 8, august: 8, sep: 9, sept: 9, september: 9,
    oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12
  };
  var mNames = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var m = /^([A-Za-z]+)[_\-\s]+(\d{2,4})$/.exec(salStr_(tabName));
  if (!m) return null;
  var mo = mMap[m[1].toLowerCase()];
  var yr = parseInt(m[2], 10);
  if (!mo || isNaN(yr)) return null;
  if (yr < 100) yr += 2000;
  var yy = ("0" + (yr % 100)).slice(-2);

  // आर्थिक वर्ष: मार्च ते फेब्रुवारी (March to February)
  var fyStart = mo >= 3 ? yr : (yr - 1);
  var fyEnd = ("0" + ((fyStart + 1) % 100)).slice(-2);

  return {
    tabName: tabName,
    year: yr,
    month: mo,
    sortKey: yr * 100 + mo,
    label: mNames[mo] + "-" + yy,
    fy: fyStart + "-" + fyEnd
  };
}

function readSalaryMonths_(salSs) {
  var months = [];
  var seen = {};
  var monthSh = findSalarySheet_(salSs, ["Month"]);
  if (monthSh && monthSh.getLastRow() >= 1) {
    var vals = monthSh.getRange(1, 1, Math.min(monthSh.getLastRow(), 150), 4).getValues();
    for (var i = 0; i < vals.length; i++) {
      var tab = salStr_(vals[i][1]);
      if (!tab || seen[tab]) continue;
      if (!salSs.getSheetByName(tab)) continue;
      var info = parseMonthTabInfo_(tab);
      seen[tab] = true;
      months.push({
        tabName: tab,
        label: info ? info.label : (salStr_(vals[i][2]) || tab),
        date: vals[i][0] instanceof Date
          ? Utilities.formatDate(vals[i][0], Session.getScriptTimeZone(), "dd/MM/yyyy")
          : salStr_(vals[i][0])
      });
    }
  }
  // Month शीटमध्ये नसलेले पण अस्तित्वात असलेले नवीन महिन्यांचे टॅब देखील जोडा
  var sheets = salSs.getSheets();
  for (var s = 0; s < sheets.length; s++) {
    var name = sheets[s].getName();
    var parsed = parseMonthTabInfo_(name);
    if (parsed && !seen[name]) {
      seen[name] = true;
      months.push({ tabName: name, label: parsed.label, date: "" });
    }
  }
  months.sort(function(a, b) {
    var ka = (parseMonthTabInfo_(a.tabName) || { sortKey: 0 }).sortKey;
    var kb = (parseMonthTabInfo_(b.tabName) || { sortKey: 0 }).sortKey;
    return kb - ka;
  });
  return months;
}

function readEmpStaticMap_(salSs) {
  var out = {};
  var sh = findSalarySheet_(salSs, ["Emp_Static", "Emp Static"]);
  if (!sh || sh.getLastRow() < 2) return out;
  var vals = sh.getDataRange().getValues();
  var hRow = findSalaryHeaderRow_(vals);
  if (hRow === -1) hRow = 0;
  var hMap = buildHeaderIndexMap_(vals[hRow]);
  var sidIdx = hMap["SHALARTH ID"] !== undefined ? hMap["SHALARTH ID"] : 1;
  var nameIdx = hMap["EMPLOYEE NAME"] !== undefined ? hMap["EMPLOYEE NAME"] : 2;
  var mobIdx = hMap["MOB NO"] !== undefined ? hMap["MOB NO"]
    : (hMap["MOBILE NO"] !== undefined ? hMap["MOBILE NO"]
    : (hMap["MOBILE"] !== undefined ? hMap["MOBILE"] : 3));
  for (var r = hRow + 1; r < vals.length; r++) {
    var row = vals[r];
    var sid = salStr_(row[sidIdx]).toUpperCase();
    if (!sid) continue;
    var postRaw = hMap["POST NAME"] !== undefined ? salStr_(row[hMap["POST NAME"]]) : "";
    var cleanPost = postRaw.replace(/\d{6,}$/, "").trim();
    var pfSeries = hMap["PF SERIES"] !== undefined ? salStr_(row[hMap["PF SERIES"]]) : "";
    var pfAcc = hMap["GPF/DCPS ACCOUNT NO."] !== undefined ? salStr_(row[hMap["GPF/DCPS ACCOUNT NO."]]) : "";
    var pfDisplay = (pfSeries && pfSeries !== "DCPS" && pfSeries !== "-" && pfAcc && pfAcc.indexOf(pfSeries) === -1)
      ? (pfSeries + "-" + pfAcc)
      : pfAcc;
    out[sid] = {
      name: salStr_(row[nameIdx]),
      mobile: salStr_(row[mobIdx]),
      adharNo: hMap["EID/UID NO"] !== undefined ? salStr_(row[hMap["EID/UID NO"]]) : "",
      designation: cleanPost,
      payMatrix: hMap["PAY MATRIX"] !== undefined ? salStr_(row[hMap["PAY MATRIX"]]) : "",
      pfAcNo: pfDisplay,
      bankName: hMap["BANK NAME"] !== undefined ? salStr_(row[hMap["BANK NAME"]]) : "",
      bankAccountNo: hMap["ACCOUNT NUMBER"] !== undefined ? salStr_(row[hMap["ACCOUNT NUMBER"]]) : "",
      pranNo: (hMap["PRAN NO"] !== undefined && salStr_(row[hMap["PRAN NO"]]) !== "-") ? salStr_(row[hMap["PRAN NO"]]) : "",
      panNo: hMap["PAN NO"] !== undefined ? salStr_(row[hMap["PAN NO"]]) : (hMap["PAN"] !== undefined ? salStr_(row[hMap["PAN"]]) : "")
    };
  }
  return out;
}

function readLatestMonthMap_(salSs, months) {
  var latestMap = {};
  for (var m = 0; m < months.length; m++) {
    var sh = salSs.getSheetByName(months[m].tabName);
    if (!sh || sh.getLastRow() < 2) continue;
    var lVals = sh.getDataRange().getValues();
    var hRow = findSalaryHeaderRow_(lVals);
    if (hRow === -1) continue;
    var hMap = buildHeaderIndexMap_(lVals[hRow]);
    var sIdx = hMap["SHALARTH ID"] !== undefined ? hMap["SHALARTH ID"] : 0;
    var foundCount = 0;
    for (var r = hRow + 1; r < lVals.length; r++) {
      var lr = lVals[r];
      var lSid = salStr_(lr[sIdx]).toUpperCase();
      if (!lSid) continue;
      foundCount++;
      var gpf = hMap["GPF NO"] !== undefined ? salStr_(lr[hMap["GPF NO"]]) : "";
      var dcps = hMap["DCPS NO"] !== undefined ? salStr_(lr[hMap["DCPS NO"]]) : "";
      latestMap[lSid] = {
        name: hMap["EMPLOYEE NAME"] !== undefined ? salStr_(lr[hMap["EMPLOYEE NAME"]]) : "",
        designation: hMap["DESIGNATION"] !== undefined ? salStr_(lr[hMap["DESIGNATION"]]) : "",
        mobile: hMap["MOB NO"] !== undefined ? salStr_(lr[hMap["MOB NO"]]) : "",
        panNo: hMap["PAN NO"] !== undefined ? salStr_(lr[hMap["PAN NO"]]) : "",
        adharNo: hMap["ADHAR NO"] !== undefined ? salStr_(lr[hMap["ADHAR NO"]]) : "",
        pfAcNo: (gpf && gpf.toUpperCase() !== "NA-" && gpf.toUpperCase() !== "NA") ? gpf : dcps,
        pranNo: hMap["PRAN NO"] !== undefined ? salStr_(lr[hMap["PRAN NO"]]) : "",
        payMatrix: hMap["PAY MATRIX"] !== undefined ? salStr_(lr[hMap["PAY MATRIX"]]) : "",
        bankName: hMap["BANK NAME"] !== undefined ? salStr_(lr[hMap["BANK NAME"]]) : "",
        bankAccountNo: hMap["BANK ACCOUNT NUMBER"] !== undefined ? salStr_(lr[hMap["BANK ACCOUNT NUMBER"]]) : ""
      };
    }
    if (foundCount > 0) break;
  }
  return latestMap;
}

function buildSalaryEmployeesInternal_(salSs, months, staticMap) {
  var latestMap = readLatestMonthMap_(salSs, months);
  var employees = [];
  var seenSid = {};

  var sidSh = findSalarySheet_(salSs, ["Shalarth ID", "Shalarth_ID", "ShalarthID"]);
  if (sidSh && sidSh.getLastRow() >= 2) {
    var sVals = sidSh.getDataRange().getValues();
    var shRow = findSalaryHeaderRow_(sVals);
    if (shRow === -1) shRow = 0;
    var sMap = buildHeaderIndexMap_(sVals[shRow]);
    var snIdx = sMap["SN"] !== undefined ? sMap["SN"] : 0;
    var nameIdx = sMap["EMPLOYEE NAME"] !== undefined ? sMap["EMPLOYEE NAME"] : 1;
    var sidIdx = sMap["SHALARTH ID"] !== undefined ? sMap["SHALARTH ID"] : 2;
    for (var i = shRow + 1; i < sVals.length; i++) {
      var empName = salStr_(sVals[i][nameIdx]);
      var empSid = salStr_(sVals[i][sidIdx]);
      if (!empName && !empSid) continue;
      var key = empSid.toUpperCase();
      if (key) seenSid[key] = true;
      var st = staticMap[key] || {};
      var lt = latestMap[key] || {};
      employees.push({
        sn: parseInt(sVals[i][snIdx], 10) || i,
        shalarthId: empSid,
        name: empName || lt.name || st.name || "",
        designation: lt.designation || st.designation || "",
        mobile: lt.mobile || st.mobile || "",
        _altMobile: st.mobile || "",
        panNo: lt.panNo || st.panNo || "",
        adharNo: lt.adharNo || st.adharNo || "",
        pfAcNo: lt.pfAcNo || st.pfAcNo || "",
        pranNo: lt.pranNo || st.pranNo || "",
        payMatrix: lt.payMatrix || st.payMatrix || "",
        bankName: lt.bankName || st.bankName || "",
        bankAccountNo: lt.bankAccountNo || st.bankAccountNo || ""
      });
    }
  }

  // Fallback: जर Shalarth ID शीट रिकामी असेल किंवा नाव जुळले नसेल तर Emp_Static / ताज्या महिन्यावरून यादी तयार करा
  if (employees.length === 0) {
    var allKeys = {};
    Object.keys(staticMap).forEach(function(k) { allKeys[k] = true; });
    Object.keys(latestMap).forEach(function(k) { allKeys[k] = true; });
    var idx = 1;
    Object.keys(allKeys).forEach(function(k) {
      var st = staticMap[k] || {};
      var lt = latestMap[k] || {};
      employees.push({
        sn: idx++,
        shalarthId: k,
        name: lt.name || st.name || k,
        designation: lt.designation || st.designation || "",
        mobile: lt.mobile || st.mobile || "",
        _altMobile: st.mobile || "",
        panNo: lt.panNo || "",
        adharNo: lt.adharNo || st.adharNo || "",
        pfAcNo: lt.pfAcNo || st.pfAcNo || "",
        pranNo: lt.pranNo || st.pranNo || "",
        payMatrix: lt.payMatrix || st.payMatrix || "",
        bankName: lt.bankName || st.bankName || "",
        bankAccountNo: lt.bankAccountNo || st.bankAccountNo || ""
      });
    });
    employees.sort(function(a, b) {
      return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : (a.name.toLowerCase() > b.name.toLowerCase() ? 1 : 0);
    });
  }

  return employees;
}

function toPublicSalaryEmp_(e) {
  return {
    sn: e.sn,
    shalarthId: e.shalarthId,
    name: e.name,
    designation: e.designation,
    mobile: e.mobile,
    panNo: e.panNo,
    adharNo: e.adharNo,
    pfAcNo: e.pfAcNo,
    pranNo: e.pranNo,
    payMatrix: e.payMatrix,
    bankName: e.bankName,
    bankAccountNo: e.bankAccountNo
  };
}

function resolveRequesterMobile10_(p) {
  var reqUser = salStr_(p.requesterUser);
  if (!reqUser) return "";
  var reqMob = last10Digits_(reqUser);
  try {
    var uSh = getUsersSheet();
    ensureCols_(uSh, 6);
    if (uSh.getLastRow() > 1) {
      var rows = uSh.getRange(2, 1, uSh.getLastRow() - 1, 6).getValues();
      for (var i = 0; i < rows.length; i++) {
        var uName = salStr_(rows[i][0]);
        if (uName === reqUser || (reqMob && last10Digits_(uName) === reqMob)) {
          var col6Mob = last10Digits_(rows[i][5]);
          if (col6Mob) return col6Mob;
          break;
        }
      }
    }
  } catch (e) {}
  return reqMob;
}

function empMatchesMobile10_(emp, mob10) {
  if (!mob10 || mob10.length < 10) return false;
  return last10Digits_(emp.mobile) === mob10 || last10Digits_(emp._altMobile) === mob10;
}

function resolveSalaryAccess_(p, cb) {
  p = p || {};
  var rRole = normRole_(p.requesterRole);
  if (isSalaryAdminRole_(rRole)) {
    return { access: { selfService: false, role: rRole, mobile10: "" } };
  }
  if (isSalarySelfServiceRole_(rRole)) {
    return { access: { selfService: true, role: rRole, mobile10: resolveRequesterMobile10_(p) } };
  }
  return {
    denied: wrap(cb, {
      status: "error",
      code: "forbidden",
      message: "पगार दाखला पाहण्याचा अधिकार नाही."
    })
  };
}

function readMonthSlipForEmployee_(sh, tabName, shalarthId, staticMap) {
  if (!sh || sh.getLastRow() < 2) return null;
  var vals = sh.getDataRange().getValues();
  var hRow = findSalaryHeaderRow_(vals);
  if (hRow === -1) return null;
  var hMap = buildHeaderIndexMap_(vals[hRow]);
  var sidIdx = hMap["SHALARTH ID"] !== undefined ? hMap["SHALARTH ID"] : 0;
  var target = salStr_(shalarthId).toUpperCase();

  var row = null;
  for (var r = hRow + 1; r < vals.length; r++) {
    if (salStr_(vals[r][sidIdx]).toUpperCase() === target) {
      row = vals[r];
      break;
    }
  }
  if (!row) return null;

  function gNum(key) {
    var idx = hMap[key];
    return idx === undefined ? 0 : salNum_(row[idx]);
  }
  function gStr(key) {
    var idx = hMap[key];
    return idx === undefined ? "" : salStr_(row[idx]);
  }

  var info = parseMonthTabInfo_(tabName);
  var basicPay = gNum("BASIC PAY");
  var da = gNum("D.A");
  var hra = gNum("HRA");
  var ta = gNum("T.A");
  var taArrears = gNum("T.A ARREARS");
  var daArrears = gNum("DA ARREARS");
  var hraArrears = gNum("HRA ARREARS");
  var npsEmprAllow = gNum("NPS EMPR ALLOW");
  var seventhPayDiff = 0; // BASIC ARREARS ignored per sheet mapping
  var otherEarnings = 0;  // TRIBAL ALLOWANCE, WASHING ALLOWANCE, CLA ignored per sheet mapping
  var totalPaySheet = gNum("TOTAL PAY");
  var grossCalc = basicPay + da + hra + ta + taArrears + daArrears + hraArrears + npsEmprAllow;
  var grossTotal = totalPaySheet > 0 ? totalPaySheet : grossCalc;

  var provFund = gNum("GPF"); // GPF ADV, DCPS REGULAR/DELAYED/RECOVERIES ignored per sheet mapping
  var profTax = gNum("PT");
  var revStamp = gNum("REVENUE STAMP");
  var npsEmprDed = gNum("NPS EMPR CONTRI"); // NPS EMPR CONTRI ARR ignored
  var npsEmpContri = gNum("NPS EMP CONTRI"); // NPS EMP CONTRI ARR ignored
  var society1 = gNum("CO-OP BANK");         // SOCIETY -I
  var lic = gNum("NGR(LIC)");
  var society2 = gNum("NGR(SOCIETY LOAN)");  // SOCIETY -II
  var society3 = gNum("NGR(RD)");            // SOCIETY -III
  var incomeTax = gNum("NGR(OTHER DEDUCTION)"); // INCOME TAX (sheet col), NGR(MISC), NGR(OTHER RECOVERY) ignored
  var otherDeductions = 0;
  var totalDeductions = provFund + profTax + revStamp + npsEmprDed + npsEmpContri +
    society1 + lic + society2 + society3 + incomeTax;

  var netSheet = gNum("EMPLOYEE NET SALARY");
  var netSalary = netSheet > 0 ? netSheet : (grossTotal - totalDeductions);

  var gpfNo = gStr("GPF NO");
  var dcpsNo = gStr("DCPS NO");
  var pfAcNo = (gpfNo && gpfNo.toUpperCase() !== "NA-" && gpfNo.toUpperCase() !== "NA") ? gpfNo : dcpsNo;
  var st = (staticMap && staticMap[target]) ? staticMap[target] : {};

  return {
    shalarthId: gStr("SHALARTH ID"),
    employeeName: gStr("EMPLOYEE NAME") || st.name || "",
    designation: gStr("DESIGNATION") || st.designation || "",
    schoolName: gStr("NAME OF SCHOOL") || "S.G.S. HIGH SCH., PACHORA",
    udiseCode: gStr("SCHOOL UDISE CODE") || "27031201718",
    ddoCode: gStr("SCHOOL SHALARTH DDO CODE"),
    monthTab: tabName,
    monthLabel: info ? info.label : tabName,
    payMatrix: gStr("PAY MATRIX") || st.payMatrix || "",
    panNo: gStr("PAN NO"),
    adharNo: gStr("ADHAR NO") || st.adharNo || "",
    pfAcNo: pfAcNo || st.pfAcNo || "",
    pranNo: gStr("PRAN NO") || st.pranNo || "",
    mobile: gStr("MOB NO") || st.mobile || "",
    bankName: gStr("BANK NAME") || st.bankName || "",
    branchName: gStr("BRANCH NAME"),
    bankAccountNo: gStr("BANK ACCOUNT NUMBER") || st.bankAccountNo || "",
    bankIfsc: gStr("BANK IFSC CODE"),
    basicPay: basicPay,
    da: da,
    daArrears: daArrears,
    seventhPayDiff: seventhPayDiff,
    hra: hra,
    ta: ta,
    npsEmprAllow: npsEmprAllow,
    taArrears: taArrears,
    hraArrears: hraArrears,
    otherEarnings: otherEarnings,
    grossTotal: grossTotal,
    provFund: provFund,
    npsEmprDed: npsEmprDed,
    npsEmpContri: npsEmpContri,
    incomeTax: incomeTax,
    profTax: profTax,
    society1: society1,
    society2: society2,
    society3: society3,
    lic: lic,
    revStamp: revStamp,
    otherDeductions: otherDeductions,
    totalDeductions: totalDeductions,
    netSalary: netSalary
  };
}

function doGetSalaryMeta(p, cb) {
  var gate = resolveSalaryAccess_(p, cb);
  if (gate.denied) return gate.denied;
  var access = gate.access;
  try {
    var salKey = "sal_meta_v1";
    var cachedMeta = (p.nocache !== "1") ? cacheGetBig_(salKey) : null;
    var months, rawEmployees;
    if (cachedMeta && cachedMeta.months && cachedMeta.rawEmployees) {
      months = cachedMeta.months;
      rawEmployees = cachedMeta.rawEmployees;
    } else {
      var salSs = SpreadsheetApp.openById(SALARY_SHEET_ID);
      months = readSalaryMonths_(salSs);
      var staticMap = readEmpStaticMap_(salSs);
      rawEmployees = buildSalaryEmployeesInternal_(salSs, months, staticMap);
      cachePutBig_(salKey, { months: months, rawEmployees: rawEmployees }, 600);
    }

    var outEmployees;
    if (access.selfService) {
      outEmployees = access.mobile10
        ? rawEmployees.filter(function(e) { return empMatchesMobile10_(e, access.mobile10); }).map(toPublicSalaryEmp_)
        : [];
    } else {
      outEmployees = rawEmployees.map(toPublicSalaryEmp_);
    }

    return wrap(cb, {
      status: "ok",
      selfService: access.selfService,
      months: months,
      employees: outEmployees
    });
  } catch (err) {
    return wrap(cb, { status: "error", message: "शालार्थ शीट त्रुटी: " + err.message });
  }
}

function authorizeSelfServiceShalarthId_(salSs, staticMap, access, requestedSid, cb) {
  if (!access.mobile10) {
    return {
      denied: wrap(cb, {
        status: "error",
        code: "forbidden",
        message: "तुमच्या Login खात्यात १० अंकी मोबाईल क्रमांक नोंदवलेला नाही. कृपया Super Master शी संपर्क साधा."
      })
    };
  }
  var months = readSalaryMonths_(salSs);
  var rawEmployees = buildSalaryEmployeesInternal_(salSs, months, staticMap);
  var matched = rawEmployees.filter(function(e) { return empMatchesMobile10_(e, access.mobile10); });
  if (matched.length === 0) {
    return {
      denied: wrap(cb, {
        status: "error",
        code: "forbidden",
        message: "तुमचा मोबाईल क्रमांक (" + access.mobile10 + ") शालार्थ पगार शीटमधील नोंदीशी जुळला नाही."
      })
    };
  }
  var reqUpper = salStr_(requestedSid).toUpperCase();
  if (reqUpper) {
    for (var i = 0; i < matched.length; i++) {
      if (salStr_(matched[i].shalarthId).toUpperCase() === reqUpper) {
        return { shalarthId: matched[i].shalarthId, months: months };
      }
    }
    return {
      denied: wrap(cb, {
        status: "error",
        code: "forbidden",
        message: "फक्त स्वतःचाच पगार दाखला पाहण्याचा अधिकार आहे."
      })
    };
  }
  return { shalarthId: matched[0].shalarthId, months: months };
}

function doGetSalaryRecord(p, cb) {
  var gate = resolveSalaryAccess_(p, cb);
  if (gate.denied) return gate.denied;
  var access = gate.access;
  try {
    var sid = salStr_(p.shalarthId);
    var monthTab = salStr_(p.monthTab);
    if (!monthTab || (!access.selfService && !sid)) {
      return wrap(cb, { status: "error", message: "Shalarth ID आणि महिना आवश्यक आहे." });
    }
    var salSs = SpreadsheetApp.openById(SALARY_SHEET_ID);
    var staticMap = readEmpStaticMap_(salSs);
    if (access.selfService) {
      var authSid = authorizeSelfServiceShalarthId_(salSs, staticMap, access, sid, cb);
      if (authSid.denied) return authSid.denied;
      sid = authSid.shalarthId;
    }
    var sh = salSs.getSheetByName(monthTab);
    if (!sh) {
      return wrap(cb, { status: "error", message: "शीट सापडली नाही: " + monthTab });
    }
    var slip = readMonthSlipForEmployee_(sh, monthTab, sid, staticMap);
    if (!slip) {
      return wrap(cb, { status: "error", message: monthTab + " मध्ये Shalarth ID '" + sid + "' ची नोंद सापडली नाही." });
    }
    return wrap(cb, { status: "ok", slip: slip });
  } catch (err) {
    return wrap(cb, { status: "error", message: "पगार नोंद त्रुटी: " + err.message });
  }
}

function doGetAnnualSalary(p, cb) {
  var gate = resolveSalaryAccess_(p, cb);
  if (gate.denied) return gate.denied;
  var access = gate.access;
  try {
    var sid = salStr_(p.shalarthId);
    var fy = salStr_(p.fy);
    if (!fy || (!access.selfService && !sid)) {
      return wrap(cb, { status: "error", message: "Shalarth ID आणि आर्थिक वर्ष (FY) आवश्यक आहे." });
    }
    var salSs = SpreadsheetApp.openById(SALARY_SHEET_ID);
    var staticMap = readEmpStaticMap_(salSs);
    var allMonths;
    if (access.selfService) {
      var authSid = authorizeSelfServiceShalarthId_(salSs, staticMap, access, sid, cb);
      if (authSid.denied) return authSid.denied;
      sid = authSid.shalarthId;
      allMonths = authSid.months;
    } else {
      allMonths = readSalaryMonths_(salSs);
    }

    var fyMonths = [];
    for (var i = 0; i < allMonths.length; i++) {
      var info = parseMonthTabInfo_(allMonths[i].tabName);
      if (info && info.fy === fy) {
        fyMonths.push({ tabName: allMonths[i].tabName, sortKey: info.sortKey });
      }
    }
    fyMonths.sort(function(a, b) { return a.sortKey - b.sortKey; });

    var slips = [];
    for (var j = 0; j < fyMonths.length; j++) {
      var sh = salSs.getSheetByName(fyMonths[j].tabName);
      var slip = readMonthSlipForEmployee_(sh, fyMonths[j].tabName, sid, staticMap);
      if (slip) slips.push(slip);
    }

    var st = staticMap[sid.toUpperCase()] || {};
    var lastSlip = slips.length > 0 ? slips[slips.length - 1] : null;
    var emp = {
      shalarthId: sid,
      name: (lastSlip && lastSlip.employeeName) || st.name || "",
      designation: (lastSlip && lastSlip.designation) || st.designation || "",
      mobile: (lastSlip && lastSlip.mobile) || st.mobile || "",
      panNo: (lastSlip && lastSlip.panNo) || "",
      adharNo: (lastSlip && lastSlip.adharNo) || st.adharNo || "",
      pfAcNo: (lastSlip && lastSlip.pfAcNo) || st.pfAcNo || "",
      pranNo: (lastSlip && lastSlip.pranNo) || st.pranNo || "",
      payMatrix: (lastSlip && lastSlip.payMatrix) || st.payMatrix || "",
      bankName: (lastSlip && lastSlip.bankName) || st.bankName || "",
      bankAccountNo: (lastSlip && lastSlip.bankAccountNo) || st.bankAccountNo || ""
    };

    return wrap(cb, { status: "ok", fy: fy, employee: emp, months: slips });
  } catch (err) {
    return wrap(cb, { status: "error", message: "वार्षिक पगार विवरणपत्र त्रुटी: " + err.message });
  }
}

// ============================================================================
// ADMIN HELPERS (Apps Script Editor मधून Run करा)
// 1) auditStaffMobileMatches()   -> 84 कर्मचारी vs Users sheet पडताळणी
// 2) provisionMissingStaffUsers() -> शिल्लक कर्मचाऱ्यांची 'staff' खाती (Pass@1234) तयार करा
// ============================================================================
function auditStaffMobileMatches() {
  var salSs = SpreadsheetApp.openById(SALARY_SHEET_ID);
  var months = readSalaryMonths_(salSs);
  var staticMap = readEmpStaticMap_(salSs);
  var emps = buildSalaryEmployeesInternal_(salSs, months, staticMap);

  var uSh = getUsersSheet();
  ensureCols_(uSh, 6);
  var uRows = uSh.getLastRow() > 1 ? uSh.getRange(2, 1, uSh.getLastRow() - 1, 6).getValues() : [];

  var userByMob = {};
  var userMobsList = [];
  for (var i = 0; i < uRows.length; i++) {
    var uname = salStr_(uRows[i][0]);
    if (!uname) continue;
    var role = normRole_(uRows[i][2]);
    var label = salStr_(uRows[i][3]);
    var mUser = last10Digits_(uname);
    var mCol6 = last10Digits_(uRows[i][5]);
    var entry = { row: i + 2, username: uname, role: role, label: label, mUser: mUser, mCol6: mCol6 };
    if (mUser) userByMob[mUser] = entry;
    if (mCol6) userByMob[mCol6] = entry;
    if (role === "teacher" || role === "peon" || role === "staff") {
      userMobsList.push(entry);
    }
  }

  var matched = [];
  var missingUser = [];
  var noMobile = [];
  var empMobSet = {};
  var roleCounts = {};

  for (var e = 0; e < emps.length; e++) {
    var emp = emps[e];
    var m1 = last10Digits_(emp.mobile);
    var m2 = last10Digits_(emp._altMobile);
    if (m1) empMobSet[m1] = true;
    if (m2) empMobSet[m2] = true;

    if (!m1 && !m2) {
      noMobile.push(emp.name + " (" + emp.shalarthId + ")");
      continue;
    }
    var hit = (m1 && userByMob[m1]) || (m2 && userByMob[m2]);
    if (hit) {
      matched.push(emp.name + " -> " + hit.username + " [" + hit.role + "]");
      roleCounts[hit.role] = (roleCounts[hit.role] || 0) + 1;
    } else {
      missingUser.push(emp.name + " (" + emp.shalarthId + ") | Mob: " + (m1 || m2));
    }
  }

  var unmatchedUsers = [];
  for (var u = 0; u < userMobsList.length; u++) {
    var ue = userMobsList[u];
    var mEff = ue.mCol6 || ue.mUser;
    if (!mEff || !empMobSet[mEff]) {
      unmatchedUsers.push("Row " + ue.row + ": " + ue.username + " [" + ue.role + "] (" + ue.label + ")");
    }
  }

  Logger.log("=== SHALARTH vs USERS AUDIT ===");
  Logger.log("एकूण Shalarth कर्मचारी: " + emps.length);
  Logger.log("आधीच Users मध्ये जुळलेले: " + matched.length + " -> " + JSON.stringify(roleCounts));
  Logger.log("Users मध्ये नसलेले (नवीन 'staff' बनवण्यासाठी तयार): " + missingUser.length);
  Logger.log("Shalarth मध्ये मोबाईल क्रमांक नसलेले: " + noMobile.length);
  if (missingUser.length) Logger.log("--- Missing Users List ---\n" + missingUser.join("\n"));
  if (noMobile.length) Logger.log("--- No Mobile in Shalarth ---\n" + noMobile.join("\n"));
  if (unmatchedUsers.length) Logger.log("--- Users (teacher/peon/staff) न जुळलेले मोबाईल ---\n" + unmatchedUsers.join("\n"));

  return {
    totalShalarth: emps.length,
    matchedCount: matched.length,
    roleCounts: roleCounts,
    missingUserCount: missingUser.length,
    noMobileCount: noMobile.length,
    unmatchedUsersCount: unmatchedUsers.length
  };
}

function provisionMissingStaffUsers() {
  var lock = LockService.getScriptLock();
  lockWaitTimed_(lock, 30000);
  try {
    var salSs = SpreadsheetApp.openById(SALARY_SHEET_ID);
    var months = readSalaryMonths_(salSs);
    var staticMap = readEmpStaticMap_(salSs);
    var emps = buildSalaryEmployeesInternal_(salSs, months, staticMap);

    var uSh = getUsersSheet();
    ensureCols_(uSh, 6);
    var uRows = uSh.getLastRow() > 1 ? uSh.getRange(2, 1, uSh.getLastRow() - 1, 6).getValues() : [];

    var existingMob10 = {};
    for (var i = 0; i < uRows.length; i++) {
      var m1 = last10Digits_(uRows[i][0]);
      var m2 = last10Digits_(uRows[i][5]);
      if (m1) existingMob10[m1] = true;
      if (m2) existingMob10[m2] = true;
    }

    var hashedMode = pwHashed_();
    var toAppend = [];
    var alreadyExists = 0;
    var noMobileList = [];

    for (var e = 0; e < emps.length; e++) {
      var emp = emps[e];
      var mMain = last10Digits_(emp.mobile);
      var mAlt = last10Digits_(emp._altMobile);
      if ((mMain && existingMob10[mMain]) || (mAlt && existingMob10[mAlt])) {
        alreadyExists++;
        continue;
      }
      var m10 = mMain || mAlt;
      if (!m10) {
        noMobileList.push(emp.name + " (" + emp.shalarthId + ")");
        continue;
      }
      existingMob10[m10] = true;
      var pwVal = hashedMode ? hashPassword_("Pass@1234") : "Pass@1234";
      toAppend.push([String(m10), pwVal, "staff", emp.name || String(m10), "", String(m10)]);
    }

    if (toAppend.length > 0) {
      var startRow = uSh.getLastRow() + 1;
      ensureRows_(uSh, startRow + toAppend.length - 1);
      uSh.getRange(startRow, 1, toAppend.length, 6).setValues(toAppend);
    }

    Logger.log("=== PROVISION STAFF USERS SUMMARY ===");
    Logger.log("एकूण Shalarth कर्मचारी: " + emps.length);
    Logger.log("आधीच Users मध्ये असलेले (बदल केला नाही): " + alreadyExists);
    Logger.log("नवीन 'staff' खाती तयार (Password: Pass@1234): " + toAppend.length);
    Logger.log("मोबाईल नसल्यामुळे वगळलेले: " + noMobileList.length);
    if (noMobileList.length) Logger.log("मोबाईल नसलेले:\n" + noMobileList.join("\n"));

    return {
      totalShalarth: emps.length,
      alreadyInUsers: alreadyExists,
      createdStaff: toAppend.length,
      skippedNoMobile: noMobileList.length
    };
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

// ही function Apps Script Editor मध्ये एकदा Run करून Google Sheet ला परवानगी (Allow) द्या
function testSalarySheetAccess() {
  var ss = SpreadsheetApp.openById(SALARY_SHEET_ID);
  var months = readSalaryMonths_(ss);
  var staticMap = readEmpStaticMap_(ss);
  var emps = buildSalaryEmployeesInternal_(ss, months, staticMap);
  Logger.log("Connected Salary Sheet: " + ss.getName() + " | Months: " + months.length + " | Employees: " + emps.length);
}

// ============================================================================
// OPTION 1C & 6A — SUPER ADMIN SECURITY & STAFF SYNC API ENDPOINTS
// ============================================================================
function requireSuperAuthed_(p) {
  if (normRole_(p.requesterRole) !== "super") {
    return {status:"error", code:"forbidden", message:"हा अधिकार फक्त Super Master ला आहे."};
  }
  if (!p._authed) {
    return {status:"error", code:"auth", message:"Token आधारित Login आवश्यक आहे — कृपया पुन्हा Login करा."};
  }
  return null;
}

function doEnableAuthEnforcementApi(d) {
  var err = requireSuperAuthed_(d);
  if (err) return err;
  try {
    if (String(d.force || "") === "1") {
      enableAuthEnforcementForce();
      return {status:"ok", mode:"updated", ref:"AUTH_ENFORCE=1(force)", message:"✅ Token सक्ती (Force) चालू केली!"};
    }
    enableAuthEnforcement();
    return {status:"ok", mode:"updated", ref:"AUTH_ENFORCE=1", message:"✅ Token सक्ती चालू केली!"};
  } catch (ex) {
    return {status:"error", message: ex.message || ex.toString()};
  }
}

function doDisableAuthEnforcementApi(d) {
  var err = requireSuperAuthed_(d);
  if (err) return err;
  try {
    disableAuthEnforcement();
    return {status:"ok", mode:"updated", ref:"AUTH_ENFORCE=0", message:"⚠️ Token सक्ती तात्पुरती बंद केली."};
  } catch (ex) {
    return {status:"error", message: ex.message || ex.toString()};
  }
}

function doHashAllPasswordsApi(d) {
  var err = requireSuperAuthed_(d);
  if (err) return err;
  try {
    var res = hashAllPasswords();
    return {
      status:"ok",
      mode:"updated",
      count: res.hashed || 0,
      ref: res.backup || "",
      extra: res,
      message: "✅ " + (res.hashed || 0) + " Password hash झाले (Backup: " + (res.backup || "—") + ")."
    };
  } catch (ex) {
    return {status:"error", message: ex.message || ex.toString()};
  }
}

function doRevokeAllSessionsApi(d) {
  var err = requireSuperAuthed_(d);
  if (err) return err;
  try {
    revokeAllSessions();
    return {status:"ok", mode:"updated", ref:"revokeAllSessions", message:"🔒 सर्व सक्रिय Session रद्द केले! आता सर्वांना पुन्हा Login करावे लागेल."};
  } catch (ex) {
    return {status:"error", message: ex.message || ex.toString()};
  }
}

function doAuditStaffUsers(p, cb) {
  try {
    if (normRole_(p.requesterRole) !== "super") {
      return wrap(cb, {status:"error", code:"forbidden", message:"अधिकार फक्त Super Master ला आहे."});
    }
    var salSs = SpreadsheetApp.openById(SALARY_SHEET_ID);
    var months = readSalaryMonths_(salSs);
    var staticMap = readEmpStaticMap_(salSs);
    var emps = buildSalaryEmployeesInternal_(salSs, months, staticMap);

    var uSh = getUsersSheet();
    ensureCols_(uSh, 6);
    var uRows = uSh.getLastRow() > 1 ? uSh.getRange(2, 1, uSh.getLastRow() - 1, 6).getValues() : [];

    var userByMob = {};
    var userMobsList = [];
    for (var i = 0; i < uRows.length; i++) {
      var uname = salStr_(uRows[i][0]);
      if (!uname) continue;
      var role = normRole_(uRows[i][2]);
      var label = salStr_(uRows[i][3]);
      var mUser = last10Digits_(uname);
      var mCol6 = last10Digits_(uRows[i][5]);
      var entry = { row: i + 2, username: uname, role: role, label: label, mUser: mUser, mCol6: mCol6 };
      if (mUser) userByMob[mUser] = entry;
      if (mCol6) userByMob[mCol6] = entry;
      if (role === "teacher" || role === "peon" || role === "staff") {
        userMobsList.push(entry);
      }
    }

    var matched = [];
    var missingUser = [];
    var noMobile = [];
    var empMobSet = {};
    var roleCounts = {};

    for (var e = 0; e < emps.length; e++) {
      var emp = emps[e];
      var m1 = last10Digits_(emp.mobile);
      var m2 = last10Digits_(emp._altMobile);
      if (m1) empMobSet[m1] = true;
      if (m2) empMobSet[m2] = true;
      if (!m1 && !m2) {
        noMobile.push((emp.name || "—") + " (" + emp.shalarthId + ")");
        continue;
      }
      var hit = (m1 && userByMob[m1]) || (m2 && userByMob[m2]);
      if (hit) {
        matched.push((emp.name || "") + " -> " + hit.username + " [" + hit.role + "]");
        roleCounts[hit.role] = (roleCounts[hit.role] || 0) + 1;
      } else {
        missingUser.push((emp.name || "") + " (" + emp.shalarthId + ") | Mob: " + (m1 || m2));
      }
    }

    var unmatchedUsers = [];
    for (var u = 0; u < userMobsList.length; u++) {
      var ue = userMobsList[u];
      var mEff = ue.mCol6 || ue.mUser;
      if (!mEff || !empMobSet[mEff]) {
        unmatchedUsers.push(ue.username + " [" + ue.role + "] — " + (ue.label || ""));
      }
    }

    return wrap(cb, {
      status: "ok",
      totalShalarth: emps.length,
      matchedCount: matched.length,
      roleCounts: roleCounts,
      missingUserCount: missingUser.length,
      noMobileCount: noMobile.length,
      unmatchedUsersCount: unmatchedUsers.length,
      missingUsers: missingUser,
      noMobileList: noMobile,
      unmatchedUsers: unmatchedUsers
    });
  } catch (err) {
    return wrap(cb, {status:"error", message:"कर्मचारी पडताळणी त्रुटी: " + (err.message || err.toString())});
  }
}

function doProvisionStaffUsersApi(d) {
  if (normRole_(d.requesterRole) !== "super") {
    return {status:"error", code:"forbidden", message:"अधिकार फक्त Super Master ला आहे."};
  }
  if (authEnforced_() && !d._authed) {
    return {status:"error", code:"auth", message:"Token आवश्यक आहे."};
  }
  try {
    var rep = provisionMissingStaffUsers();
    return {
      status: "ok",
      mode: "created",
      count: rep.createdStaff || 0,
      ref: "created:" + (rep.createdStaff || 0),
      extra: rep,
      message: "✅ नवीन 'staff' खाती तयार: " + (rep.createdStaff || 0) + " | आधीचे: " + (rep.alreadyInUsers || 0) + " | मोबाईल नसलेले: " + (rep.skippedNoMobile || 0)
    };
  } catch (err) {
    return {status:"error", message: err.message || err.toString()};
  }
}

// ============================================================================
// OPTION 1B — STAFF LEAVE REGISTER (रजा नोंदवही) — StaffLeave Sheet
// ============================================================================
var STAFF_LEAVE_HEADERS = [
  "LeaveId","Timestamp","ShalarthId","EmpName","Designation","Mobile",
  "LeaveType","FromDate","ToDate","Days","Reason","Status","ApprovedBy","Remarks"
];
var VALID_LEAVE_TYPES_ = {CL:1, EL:1, ML:1, HPL:1, DUTY:1, LWP:1};

function getStaffLeaveSheet_(create) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName("StaffLeave");
  if (!sh && create) {
    sh = getOrCreateSheet("StaffLeave", STAFF_LEAVE_HEADERS);
    try { sh.setFrozenRows(1); } catch (eF) {}
  }
  return sh;
}

function leaveDateValid_(s) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(s || "").trim());
}

function leaveUserLookup_(username) {
  var u = salStr_(username);
  if (!u) return { label: "", mobile: "" };
  try {
    var uSh = getUsersSheet();
    ensureCols_(uSh, 6);
    if (uSh.getLastRow() > 1) {
      var rows = uSh.getRange(2, 1, uSh.getLastRow() - 1, 6).getValues();
      for (var i = 0; i < rows.length; i++) {
        if (salStr_(rows[i][0]) === u) {
          return { label: salStr_(rows[i][3]) || u, mobile: last10Digits_(rows[i][5]) || last10Digits_(u) };
        }
      }
    }
  } catch (e) {}
  return { label: u, mobile: last10Digits_(u) };
}

function resolveLeaveSelfIdentity_(p) {
  var mob10 = resolveRequesterMobile10_(p);
  var reqUser = salStr_(p.requesterUser);
  var uInfo = leaveUserLookup_(reqUser);
  if (!mob10) mob10 = uInfo.mobile;

  try {
    if (mob10 && mob10.length >= 10) {
      var salSs = SpreadsheetApp.openById(SALARY_SHEET_ID);
      var months = readSalaryMonths_(salSs);
      var staticMap = readEmpStaticMap_(salSs);
      var emps = buildSalaryEmployeesInternal_(salSs, months, staticMap);
      for (var i = 0; i < emps.length; i++) {
        if (empMatchesMobile10_(emps[i], mob10)) {
          return {
            shalarthId: emps[i].shalarthId,
            name: emps[i].name || uInfo.label || reqUser,
            designation: emps[i].designation || "",
            mobile: last10Digits_(emps[i].mobile) || mob10
          };
        }
      }
    }
  } catch (e) {}

  return {
    shalarthId: "USER:" + (reqUser || mob10 || "staff"),
    name: uInfo.label || reqUser || mob10 || "Employee",
    designation: normRole_(p.requesterRole).toUpperCase(),
    mobile: mob10
  };
}

function leaveRowToObj_(r, rowNum) {
  return {
    leaveId: salStr_(r[0]),
    timestamp: salStr_(r[1]),
    shalarthId: salStr_(r[2]),
    empName: salStr_(r[3]),
    designation: salStr_(r[4]),
    mobile: salStr_(r[5]),
    leaveType: salStr_(r[6]),
    fromDate: fmt(r[7]),
    toDate: fmt(r[8]),
    days: parseFloat(r[9]) || 0,
    reason: salStr_(r[10]),
    status: salStr_(r[11]) || "Pending",
    approvedBy: salStr_(r[12]),
    remarks: salStr_(r[13]),
    rowIndex: rowNum || 0
  };
}

function computeLeaveSummary_(records) {
  var used = { CL: 0, EL: 0, ML: 0, HPL: 0, DUTY: 0, LWP: 0 };
  var pendingDays = 0;
  var pendingCount = 0;
  var approvedCount = 0;
  var rejectedCount = 0;
  (records || []).forEach(function(rec) {
    var st = (rec.status || "").toLowerCase();
    var tp = (rec.leaveType || "CL").toUpperCase();
    var d = parseFloat(rec.days) || 0;
    if (st === "approved") {
      approvedCount++;
      used[tp] = (used[tp] || 0) + d;
    } else if (st === "rejected") {
      rejectedCount++;
    } else {
      pendingCount++;
      pendingDays += d;
    }
  });
  return {
    clUsed: used.CL || 0,
    clQuota: 12,
    elUsed: used.EL || 0,
    mlUsed: used.ML || 0,
    hplUsed: used.HPL || 0,
    dutyUsed: used.DUTY || 0,
    lwpUsed: used.LWP || 0,
    pendingCount: pendingCount,
    pendingDays: pendingDays,
    approvedCount: approvedCount,
    rejectedCount: rejectedCount
  };
}

function doGetStaffLeaves(p, cb) {
  try {
    var role = normRole_(p.requesterRole);
    if (VALID_ROLES.indexOf(role) === -1) {
      return wrap(cb, {status:"error", code:"forbidden", message:"अवैध भूमिका."});
    }
    var isAdmin = isMasterOrClerk_(role);
    var selfIdentity = resolveLeaveSelfIdentity_(p);
    var sh = getStaffLeaveSheet_(false);
    var all = [];
    if (sh && sh.getLastRow() > 1) {
      var rows = sh.getRange(2, 1, sh.getLastRow() - 1, STAFF_LEAVE_HEADERS.length).getValues();
      for (var i = 0; i < rows.length; i++) {
        if (!salStr_(rows[i][0])) continue;
        all.push(leaveRowToObj_(rows[i], i + 2));
      }
    }

    var filterSid = salStr_(p.shalarthId).toUpperCase();
    var filterStatus = salStr_(p.status).toLowerCase();
    var reqMob10 = last10Digits_(selfIdentity.mobile);
    var selfSidU = salStr_(selfIdentity.shalarthId).toUpperCase();

    var filtered = all.filter(function(rec) {
      if (!isAdmin) {
        var rSidU = salStr_(rec.shalarthId).toUpperCase();
        var rMob10 = last10Digits_(rec.mobile);
        var matchSid = selfSidU && rSidU === selfSidU;
        var matchMob = reqMob10 && rMob10 && rMob10 === reqMob10;
        if (!matchSid && !matchMob) return false;
      } else if (filterSid && filterSid !== "ALL") {
        if (salStr_(rec.shalarthId).toUpperCase() !== filterSid) return false;
      }
      if (filterStatus && filterStatus !== "all") {
        if (salStr_(rec.status).toLowerCase() !== filterStatus) return false;
      }
      return true;
    });

    filtered.sort(function(a, b) {
      if (a.fromDate !== b.fromDate) return a.fromDate > b.fromDate ? -1 : 1;
      return a.leaveId > b.leaveId ? -1 : 1;
    });

    // Summary is computed for the active employee (self for non-admin; selected employee or all for admin)
    var sumBase = (!isAdmin || (filterSid && filterSid !== "ALL"))
      ? filtered
      : all.filter(function(rec) {
          var rSidU = salStr_(rec.shalarthId).toUpperCase();
          var rMob10 = last10Digits_(rec.mobile);
          return (selfSidU && rSidU === selfSidU) || (reqMob10 && rMob10 && rMob10 === reqMob10);
        });

    return wrap(cb, {
      status: "ok",
      isAdmin: isAdmin,
      selfEmployee: selfIdentity,
      records: filtered,
      summary: computeLeaveSummary_(sumBase),
      schoolPendingCount: isAdmin ? all.filter(function(x) { return (x.status || "Pending").toLowerCase() === "pending"; }).length : undefined
    });
  } catch (err) {
    return wrap(cb, {status:"error", message:"रजा नोंदवही त्रुटी: " + (err.message || err.toString())});
  }
}

function doApplyStaffLeave(d) {
  var role = normRole_(d.requesterRole);
  if (VALID_ROLES.indexOf(role) === -1) {
    return {status:"error", code:"forbidden", message:"अधिकार नाही."};
  }
  var isAdmin = isMasterOrClerk_(role);
  var leaveType = salStr_(d.leaveType || "CL").toUpperCase();
  if (!VALID_LEAVE_TYPES_[leaveType]) {
    return {status:"error", message:"रजेचा प्रकार अमान्य आहे (CL / EL / ML / HPL / DUTY / LWP)."};
  }
  var fromDate = salStr_(d.fromDate);
  var toDate = salStr_(d.toDate);
  if (!leaveDateValid_(fromDate) || !leaveDateValid_(toDate)) {
    return {status:"error", message:"तारीख YYYY-MM-DD स्वरूपात हवी."};
  }
  if (toDate < fromDate) {
    return {status:"error", message:"'पर्यंत तारीख' ही 'पासून तारीख' पेक्षा लहान असू शकत नाही."};
  }
  var days = parseFloat(d.days);
  if (isNaN(days) || days <= 0 || days > 365) {
    return {status:"error", message:"रजेचे दिवस ०.५ ते ३६५ दरम्यान असावेत."};
  }
  var reason = salStr_(d.reason);
  if (!reason) {
    return {status:"error", message:"रजेचे कारण लिहिणे आवश्यक आहे."};
  }

  var targetSid = salStr_(d.shalarthId);
  var targetName = salStr_(d.empName);
  var targetDesig = salStr_(d.designation);
  var targetMob = last10Digits_(d.mobile);

  if (!isAdmin || !targetSid) {
    var selfId = resolveLeaveSelfIdentity_(d);
    targetSid = selfId.shalarthId;
    targetName = selfId.name;
    targetDesig = selfId.designation;
    targetMob = selfId.mobile;
  } else if (!targetName) {
    try {
      var salSs = SpreadsheetApp.openById(SALARY_SHEET_ID);
      var staticMap = readEmpStaticMap_(salSs);
      var st = staticMap[targetSid.toUpperCase()];
      if (st) {
        targetName = st.name || targetSid;
        targetDesig = targetDesig || st.designation || "";
        targetMob = targetMob || last10Digits_(st.mobile);
      }
    } catch (e) {}
  }

  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    lockWaitTimed_(lock, 20000); locked = true;
    var sh = getStaffLeaveSheet_(true);
    var leaveId = "LV" + Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyyMMddHHmmss") + Math.floor(100 + Math.random() * 900);
    var ts = Utilities.formatDate(new Date(), "Asia/Kolkata", "dd/MM/yyyy HH:mm");
    var row = [
      leaveId, ts, targetSid, targetName || targetSid, targetDesig, targetMob,
      leaveType, fromDate, toDate, days, reason, "Pending", "", ""
    ];
    ensureRows_(sh, sh.getLastRow() + 1);
    sh.appendRow(row);
    return {
      status: "ok",
      mode: "created",
      serial: leaveId,
      rowIndex: sh.getLastRow(),
      ref: targetSid + " (" + leaveType + " " + days + "d)",
      extra: { record: leaveRowToObj_(row, sh.getLastRow()) },
      message: "✅ रजा अर्ज नोंदवला (" + leaveId + ")"
    };
  } catch (err) {
    return {status:"error", message: err.message || err.toString()};
  } finally {
    if (locked) try { lock.releaseLock(); } catch (e) {}
  }
}

function doReviewStaffLeave(d) {
  var role = normRole_(d.requesterRole);
  if (!isMasterOrClerk_(role)) {
    return {status:"error", code:"forbidden", message:"रजा मंजूर/नामंजूर करण्याचा अधिकार फक्त Super Master, Master व लिपिक यांना आहे."};
  }
  var leaveId = salStr_(d.leaveId);
  var decision = salStr_(d.status);
  if (!leaveId || (decision !== "Approved" && decision !== "Rejected" && decision !== "Pending")) {
    return {status:"error", message:"LeaveId व वैध स्थिती (Approved / Rejected) आवश्यक आहे."};
  }
  var remarks = salStr_(d.remarks);
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    lockWaitTimed_(lock, 20000); locked = true;
    var sh = getStaffLeaveSheet_(false);
    if (!sh || sh.getLastRow() < 2) return {status:"error", message:"StaffLeave शीट रिकामी आहे."};
    var rowNum = findRowByKey(sh, 1, leaveId);
    if (!rowNum) return {status:"error", message:"रजा नोंद सापडली नाही (" + leaveId + ")."};
    var row = sh.getRange(rowNum, 1, 1, STAFF_LEAVE_HEADERS.length).getValues()[0];
    row[11] = decision;
    row[12] = (decision === "Pending") ? "" : (salStr_(d.requesterUser) || role);
    row[13] = remarks;
    sh.getRange(rowNum, 1, 1, STAFF_LEAVE_HEADERS.length).setValues([row]);
    var lbl = decision === "Approved" ? "मंजूर" : (decision === "Rejected" ? "नामंजूर" : "प्रलंबित");
    return {
      status: "ok",
      mode: "updated",
      serial: leaveId,
      rowIndex: rowNum,
      ref: leaveId + ":" + decision,
      extra: { record: leaveRowToObj_(row, rowNum) },
      message: "✅ रजा स्थिती अद्ययावत: " + lbl
    };
  } catch (err) {
    return {status:"error", message: err.message || err.toString()};
  } finally {
    if (locked) try { lock.releaseLock(); } catch (e) {}
  }
}

function doDeleteStaffLeave(d) {
  var role = normRole_(d.requesterRole);
  if (!isMasterOrClerk_(role)) {
    return {status:"error", code:"forbidden", message:"रजा नोंद हटवण्याचा अधिकार फक्त Super Master, Master व लिपिक यांना आहे."};
  }
  var leaveId = salStr_(d.leaveId);
  if (!leaveId) return {status:"error", message:"LeaveId आवश्यक आहे."};
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    lockWaitTimed_(lock, 20000); locked = true;
    var sh = getStaffLeaveSheet_(false);
    if (!sh || sh.getLastRow() < 2) return {status:"error", message:"StaffLeave शीट रिकामी आहे."};
    var rowNum = findRowByKey(sh, 1, leaveId);
    if (!rowNum) return {status:"error", message:"रजा नोंद सापडली नाही."};
    var row = sh.getRange(rowNum, 1, 1, STAFF_LEAVE_HEADERS.length).getValues()[0];
    backupDeleted_("StaffLeave", STAFF_LEAVE_HEADERS, [row], d.requesterUser || role, "प्रशासकाने रजा नोंद हटवली");
    sh.deleteRow(rowNum);
    return {
      status: "ok",
      mode: "deleted",
      serial: leaveId,
      ref: leaveId,
      message: "🗑️ रजा नोंद हटवली व Backup घेतली."
    };
  } catch (err) {
    return {status:"error", message: err.message || err.toString()};
  } finally {
    if (locked) try { lock.releaseLock(); } catch (e) {}
  }
}

// ============================================================================
// FORM 16 GOOGLE DRIVE ARCHIVE (2018-19 .. 2025-26+) — PAN BASED LOOKUP
// ============================================================================
var FORM16_DRIVE_FOLDER_ID_DEFAULT = "1T8G9LAv5zZbb1NfXq-robEmpNUmBqzZx";

function getForm16DriveFolderId_() {
  try {
    var prop = PropertiesService.getScriptProperties().getProperty("FORM16_DRIVE_FOLDER_ID");
    if (prop && salStr_(prop)) return salStr_(prop);
  } catch (e) {}
  return FORM16_DRIVE_FOLDER_ID_DEFAULT;
}

function normalizePan_(v) {
  return String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function resolveEmployeeForForm16Archive_(salSs, access, requestedSid, cb) {
  var months = readSalaryMonths_(salSs);
  var staticMap = readEmpStaticMap_(salSs);
  var employees = buildSalaryEmployeesInternal_(salSs, months, staticMap);

  var sid = salStr_(requestedSid);
  if (access.selfService) {
    var authRes = authorizeSelfServiceShalarthId_(salSs, staticMap, access, sid, cb);
    if (authRes.denied) return { denied: authRes.denied };
    sid = authRes.shalarthId;
  }
  if (!sid) {
    return { denied: wrap(cb, { status: "error", message: "कर्मचारी Shalarth ID आवश्यक आहे." }) };
  }

  var sidUpper = sid.toUpperCase();
  var emp = null;
  for (var i = 0; i < employees.length; i++) {
    if (salStr_(employees[i].shalarthId).toUpperCase() === sidUpper) {
      emp = employees[i];
      break;
    }
  }
  var pan = emp ? normalizePan_(emp.panNo) : "";
  if (!pan && staticMap[sidUpper] && staticMap[sidUpper].panNo) {
    pan = normalizePan_(staticMap[sidUpper].panNo);
  }
  if (!pan) {
    for (var m = 0; m < months.length && m < 6; m++) {
      var mSh = salSs.getSheetByName(months[m].tabName);
      var slip = readMonthSlipForEmployee_(mSh, months[m].tabName, sid, staticMap);
      if (slip && normalizePan_(slip.panNo)) {
        pan = normalizePan_(slip.panNo);
        break;
      }
    }
  }
  return {
    shalarthId: sid,
    name: (emp && emp.name) || (staticMap[sidUpper] && staticMap[sidUpper].name) || sid,
    panNo: pan
  };
}

function searchDriveFolderByPan_(folder, panUpper, fyLabel, out, seenFileIds, depth) {
  if (!folder || depth > 2) return;
  try {
    var q = "title contains '" + panUpper + "' and trashed = false";
    var it = folder.searchFiles(q);
    while (it.hasNext()) {
      var f = it.next();
      var fid = f.getId();
      if (seenFileIds[fid]) continue;
      var mime = String(f.getMimeType() || "");
      var fname = String(f.getName() || "");
      if (fname.toUpperCase().indexOf(panUpper) === -1) continue;
      if (mime.indexOf("pdf") === -1 && !/\.pdf$/i.test(fname)) continue;
      seenFileIds[fid] = true;
      var part = /PART[_\s\-]*A/i.test(fname) ? "Part A"
        : (/PART[_\s\-]*B/i.test(fname) ? "Part B" : "Form 16");
      var ayMatch = fname.match(/(20\d{2}[\-_]\d{2,4})/);
      var modDate = "";
      try { modDate = Utilities.formatDate(f.getLastUpdated(), "Asia/Kolkata", "dd/MM/yyyy"); } catch (eD) {}
      out.push({
        fileId: fid,
        fileName: fname,
        fyFolder: fyLabel || "Archive",
        part: part,
        assessmentYear: ayMatch ? ayMatch[1] : "",
        sizeBytes: f.getSize() || 0,
        updatedAt: modDate
      });
    }
  } catch (eSearch) {
    var itAll = folder.getFiles();
    while (itAll.hasNext()) {
      var f2 = itAll.next();
      var fid2 = f2.getId();
      if (seenFileIds[fid2]) continue;
      var fn2 = String(f2.getName() || "");
      if (fn2.toUpperCase().indexOf(panUpper) === -1) continue;
      if (String(f2.getMimeType() || "").indexOf("pdf") === -1 && !/\.pdf$/i.test(fn2)) continue;
      seenFileIds[fid2] = true;
      var part2 = /PART[_\s\-]*A/i.test(fn2) ? "Part A"
        : (/PART[_\s\-]*B/i.test(fn2) ? "Part B" : "Form 16");
      var ayM2 = fn2.match(/(20\d{2}[\-_]\d{2,4})/);
      var mod2 = "";
      try { mod2 = Utilities.formatDate(f2.getLastUpdated(), "Asia/Kolkata", "dd/MM/yyyy"); } catch (eD2) {}
      out.push({
        fileId: fid2,
        fileName: fn2,
        fyFolder: fyLabel || "Archive",
        part: part2,
        assessmentYear: ayM2 ? ayM2[1] : "",
        sizeBytes: f2.getSize() || 0,
        updatedAt: mod2
      });
    }
  }
}

function folderTreeContainsFileId_(folder, fileId, panUpper, depth) {
  if (!folder || depth > 3) return false;
  try {
    var q = "title contains '" + panUpper + "' and trashed = false";
    var it = folder.searchFiles(q);
    while (it.hasNext()) {
      if (it.next().getId() === fileId) return true;
    }
  } catch (eSearch) {
    try {
      var itAll = folder.getFiles();
      while (itAll.hasNext()) {
        if (itAll.next().getId() === fileId) return true;
      }
    } catch (eFiles) {}
  }
  if (depth < 3) {
    try {
      var subs = folder.getFolders();
      while (subs.hasNext()) {
        if (folderTreeContainsFileId_(subs.next(), fileId, panUpper, depth + 1)) return true;
      }
    } catch (eSubs) {}
  }
  return false;
}

function isFileInsideForm16Folder_(file, targetFolderId, panUpper) {
  var fileId = "";
  try { fileId = file.getId(); } catch (eId) {}
  try {
    var queue = [];
    var seenParents = {};
    var parents = file.getParents();
    while (parents.hasNext()) {
      var p0 = parents.next();
      if (p0.getId() === targetFolderId) return true;
      queue.push({ folder: p0, depth: 1 });
    }
    while (queue.length > 0) {
      var cur = queue.shift();
      var cid = cur.folder.getId();
      if (cid === targetFolderId) return true;
      if (seenParents[cid] || cur.depth >= 5) continue;
      seenParents[cid] = true;
      try {
        var gp = cur.folder.getParents();
        while (gp.hasNext()) {
          var nextP = gp.next();
          if (nextP.getId() === targetFolderId) return true;
          queue.push({ folder: nextP, depth: cur.depth + 1 });
        }
      } catch (eGp) {}
    }
  } catch (e) {}

  // Fallback for Shared/Shortcut/cross-owner subfolders: verify directly downward from rootId
  if (fileId && panUpper) {
    try {
      var rootFolder = DriveApp.getFolderById(targetFolderId);
      if (folderTreeContainsFileId_(rootFolder, fileId, panUpper, 0)) return true;
    } catch (eDown) {}
  }
  return false;
}

function testForm16DriveAccess() {
  var rootId = getForm16DriveFolderId_();
  var rootFolder = DriveApp.getFolderById(rootId);
  var subNames = [];
  var totalPdfs = 0;
  var subFolders = rootFolder.getFolders();
  while (subFolders.hasNext()) {
    var sub = subFolders.next();
    var c = 0;
    var fIt = sub.getFiles();
    while (fIt.hasNext()) { fIt.next(); c++; }
    totalPdfs += c;
    subNames.push(sub.getName() + " (" + c + " files)");
  }
  Logger.log("Folder: " + rootFolder.getName() + " [" + rootId + "]");
  Logger.log("Subfolders (" + subNames.length + "): " + subNames.join(", "));
  Logger.log("Total files across subfolders: " + totalPdfs);
  return {
    status: "ok",
    folderName: rootFolder.getName(),
    folderId: rootId,
    subfolders: subNames,
    totalFiles: totalPdfs
  };
}

function doGetForm16ArchiveList(p, cb) {
  if (!p || (typeof p === "object" && !p.action && !p.shalarthId && !p.requesterRole && !p.requesterUser)) {
    return testForm16DriveAccess();
  }
  p = p || {};
  var gate = resolveSalaryAccess_(p, cb);
  if (gate.denied) return gate.denied;
  var access = gate.access;
  try {
    var salSs = SpreadsheetApp.openById(SALARY_SHEET_ID);
    var target = resolveEmployeeForForm16Archive_(salSs, access, p.shalarthId, cb);
    if (target.denied) return target.denied;

    if (!target.panNo || !/^[A-Z]{5}\d{4}[A-Z]$/.test(target.panNo)) {
      return wrap(cb, {
        status: "error",
        message: "शालार्थ नोंदीमध्ये '" + target.name + "' यांचा वैध PAN क्रमांक सापडला नाही (पगार शीटमध्ये PAN NO तपासा)."
      });
    }

    var rootId = getForm16DriveFolderId_();
    var rootFolder = DriveApp.getFolderById(rootId);
    var files = [];
    var seenIds = {};

    var subFolders = rootFolder.getFolders();
    while (subFolders.hasNext()) {
      var sub = subFolders.next();
      var fyName = salStr_(sub.getName());
      searchDriveFolderByPan_(sub, target.panNo, fyName, files, seenIds, 1);
      try {
        var nested = sub.getFolders();
        while (nested.hasNext()) {
          searchDriveFolderByPan_(nested.next(), target.panNo, fyName, files, seenIds, 2);
        }
      } catch (eN) {}
    }
    searchDriveFolderByPan_(rootFolder, target.panNo, "Archive", files, seenIds, 0);

    files.sort(function(a, b) {
      if (a.fyFolder !== b.fyFolder) return a.fyFolder > b.fyFolder ? -1 : 1;
      return a.fileName < b.fileName ? -1 : (a.fileName > b.fileName ? 1 : 0);
    });

    return wrap(cb, {
      status: "ok",
      shalarthId: target.shalarthId,
      employeeName: target.name,
      panNo: target.panNo,
      folderId: rootId,
      files: files
    });
  } catch (err) {
    return wrap(cb, { status: "error", message: "Google Drive Form 16 यादी त्रुटी: " + (err.message || err.toString()) });
  }
}

function doGetForm16ArchivePdf(p, cb) {
  p = p || {};
  var gate = resolveSalaryAccess_(p, cb);
  if (gate.denied) return gate.denied;
  var access = gate.access;
  try {
    var fileId = salStr_(p.fileId);
    if (!fileId) return wrap(cb, { status: "error", message: "File ID आवश्यक आहे." });

    var salSs = SpreadsheetApp.openById(SALARY_SHEET_ID);
    var target = resolveEmployeeForForm16Archive_(salSs, access, p.shalarthId, cb);
    if (target.denied) return target.denied;
    if (!target.panNo) {
      return wrap(cb, { status: "error", message: "वैध PAN क्रमांक सापडला नाही." });
    }

    var file = DriveApp.getFileById(fileId);
    var fname = String(file.getName() || "");
    if (fname.toUpperCase().indexOf(target.panNo) === -1) {
      return wrap(cb, { status: "error", code: "forbidden", message: "ही Form 16 PDF तुमच्या PAN क्रमांकाशी जुळत नाही." });
    }
    var rootId = getForm16DriveFolderId_();
    if (!isFileInsideForm16Folder_(file, rootId, target.panNo)) {
      return wrap(cb, { status: "error", code: "forbidden", message: "फक्त अधिकृत Form No. 16 फोल्डरमधील PDF डाउनलोड करता येतात." });
    }

    var blob = file.getBlob();
    var bytes = blob.getBytes();
    if (bytes.length > 6 * 1024 * 1024) {
      return wrap(cb, { status: "error", message: "PDF आकार खूप मोठा आहे (6 MB मर्यादा)." });
    }
    var b64 = Utilities.base64Encode(bytes);
    return wrap(cb, {
      status: "ok",
      fileId: fileId,
      fileName: fname,
      mimeType: "application/pdf",
      sizeBytes: bytes.length,
      base64: b64
    });
  } catch (err) {
    return wrap(cb, { status: "error", message: "Form 16 PDF डाउनलोड त्रुटी: " + (err.message || err.toString()) });
  }
}