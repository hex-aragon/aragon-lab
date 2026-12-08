/**
 * Google Apps Script: 구독자 시트 (무료, 서버·DB 없이 운영)
 * 1) Google 시트를 새로 만들고 첫 시트 이름을 "subscribers" 로 바꿉니다.
 * 2) 확장 프로그램 > Apps Script 에 이 파일을 붙여 넣습니다.
 * 3) 프로젝트 설정 > 스크립트 속성에 SHARED_SECRET 을 추가합니다 (Vercel 의 SUBSCRIBE_SHARED_SECRET 과 같은 값).
 * 4) 배포 > 새 배포 > 웹 앱, 실행: 나, 액세스: 모든 사용자 → 나온 URL 을 Vercel 의 SUBSCRIBE_WEBHOOK_URL 에 넣습니다.
 * 열: email | topics | source | consentAt | createdAt | status
 */
function doPost(e) {
  var data;
  try { data = JSON.parse(e.postData.contents); } catch (err) { return out({ ok: false, error: 'bad_json' }); }
  var secret = PropertiesService.getScriptProperties().getProperty('SHARED_SECRET');
  if (!secret || data.secret !== secret) return out({ ok: false, error: 'forbidden' });

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sh = SpreadsheetApp.getActive().getSheetByName('subscribers');
    if (sh.getLastRow() === 0) sh.appendRow(['email', 'topics', 'source', 'consentAt', 'createdAt', 'status']);
    var emails = sh.getRange(1, 1, sh.getLastRow(), 1).getValues().map(function (r) { return r[0]; });
    var idx = emails.indexOf(data.email);
    var topics = (data.topics || []).join(',');
    if (idx > 0) {
      // 이미 있으면 주제만 합치고 재구독 처리
      var row = idx + 1;
      var old = String(sh.getRange(row, 2).getValue() || '').split(',').filter(String);
      var merged = old.concat(data.topics || []).filter(function (v, i, a) { return a.indexOf(v) === i; });
      sh.getRange(row, 2).setValue(merged.join(','));
      sh.getRange(row, 6).setValue('active');
    } else {
      sh.appendRow([data.email, topics, data.source, data.consentAt, new Date().toISOString(), 'active']);
    }
  } finally { lock.releaseLock(); }
  return out({ ok: true });
}
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/** 주간 리포트용 집계: GET <웹앱URL>?secret=...  → { total, byTopic, last7d } */
function doGet(e) {
  var secret = PropertiesService.getScriptProperties().getProperty('SHARED_SECRET');
  if (!secret || !e.parameter || e.parameter.secret !== secret) return out({ ok: false, error: 'forbidden' });
  var sh = SpreadsheetApp.getActive().getSheetByName('subscribers');
  var rows = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 6).getValues() : [];
  var active = rows.filter(function (r) { return r[5] === 'active'; });
  var weekAgo = Date.now() - 7 * 864e5, byTopic = {}, last7d = 0;
  active.forEach(function (r) {
    String(r[1] || '').split(',').filter(String).forEach(function (t) { byTopic[t] = (byTopic[t] || 0) + 1; });
    if (new Date(r[4]).getTime() > weekAgo) last7d++;
  });
  return out({ ok: true, total: active.length, byTopic: byTopic, last7d: last7d });
}
