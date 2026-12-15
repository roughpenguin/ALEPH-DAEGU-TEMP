'use strict';
const W = WeatherBoard;
const byId = id => document.getElementById(id);
function put(id, value) { byId(id).textContent = value }
function child(parent, tag, value) {
  const el = document.createElement(tag);
  el.textContent = value;
  parent.append(el);
  return el;
}
const messages = {
  timeout:'응답 지연 · 제한 시간이 지났습니다. 잠시 후 다시 시도하세요.',
  auth:'원천 접근 거부 · 외부 제공처의 접근 권한과 주소를 확인하세요.',
  rate_limit:'호출 제한 · 제공처가 정한 대기 시간 뒤 다시 시도하세요.',
  offline:'연결 실패 · 인터넷 연결을 확인한 뒤 다시 시도하세요.',
  schema_error:'응답 형식 변경 · 기온, 단위와 시각 필드를 확인하세요.',
  upstream:'원천 서비스 오류 · 제공처 상태를 확인한 뒤 다시 시도하세요.'
};
const storage = new Promise((resolve,reject)=>{
  const request = indexedDB.open('daegu-weather-v1',1);
  request.onupgradeneeded = ()=>request.result.createObjectStore('states');
  request.onerror = ()=>reject(request.error);
  request.onsuccess = ()=>resolve(request.result);
});
// A single read-write transaction serializes requests across browser tabs.
async function transaction(mode, change) {
  const db = await storage;
  return new Promise((resolve,reject)=>{
    const tx = db.transaction('states',change ? 'readwrite':'readonly');
    const store = tx.objectStore('states');
    const get = store.get(mode);
    let result;
    get.onsuccess = ()=>{
      const before = get.result || W.empty();
      result = change ? change(before) : before;
      if (change) store.put(result,mode);
    };
    tx.oncomplete = ()=>resolve(result);
    tx.onabort = ()=>reject(tx.error);
  });
}
const archive = reviewRecords.reduce((previous, item)=>W.update(previous,item), W.empty());
let panel = ['demo','archive'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'live';
let demo = W.empty();
let current = W.empty();
let pending = false;
const lookup = Object.fromEntries(samples.map(s=>[s.fixture_id.slice(4),s]));
function replay(before, names) {
  return names.reduce((state,name)=>W.update(state,lookup[name]),before);
}
const baseline = ['NORMAL-D1-A','NORMAL-D1-B'];
function series(name) {
  if (name === 'reset') return W.empty();
  if (name === 'RECOVER-D2') return replay(demo,[name]);
  if (name === 'NORMAL-D1-A') return replay(W.empty(),[name]);
  if (name === 'NORMAL-D1-B' && demo.rows.length === 1) return replay(demo,[name]);
  if (name === 'NORMAL-D1-B') return replay(W.empty(),baseline);
  if (name === 'NORMAL-D2' && demo.rows.length) return replay(demo,[name]);
  return replay(W.empty(),[...baseline,name]);
}
function simulate(name) {
  demo = series(name);
  paint();
}
for (const [key,label] of Object.entries({
  'NORMAL-D1-A':'1일차 첫 조회 · 100','NORMAL-D1-B':'같은 날 갱신 · 105','NORMAL-D2':'다음 날 · 120',
  'TIMEOUT':'응답 지연','AUTH-401':'접근 거부 401','RATE-429':'호출 제한 429','OFFLINE':'오프라인','SCHEMA-BREAK':'형식 변경'
})) {
  const button = child(byId(key.startsWith('NORMAL')?'normal':'failures'),'button',label);
  button.title = 'T04-'+key;
  button.onclick = ()=>simulate(key);
}
byId('reset').onclick = ()=>simulate('reset');
function showRows(state) {
  const rows = byId('rows');
  const details = byId('details');
  rows.replaceChildren();
  details.replaceChildren();
  for (const row of [...state.rows].reverse()) {
    const r = row.reading;
    const line = child(rows,'div','');
    line.className = 'line';
    const data = [['저장일',r.record_date],['저장값',r.normalized_value+' '+r.unit],
      ['출처 시각',W.kst(r.source_time)],['조회 시각',W.kst(r.fetched_at)]];
    for (const [key,value] of data) {
      const box = child(line,'div','');
      child(box,'small',key);
      child(box,key==='저장값'?'b':'span',value);
    }
    child(details,'h3',r.record_date+' · '+r.source_name);
    child(details,'p','기록 ID　'+row.id);
    if (panel!=='demo') {
      child(details,'strong','ALEPH 일별 기록용 항목');
      child(details,'pre',JSON.stringify(W.receipt(r),null,2));
    }
    child(details,'strong','원본 응답');
    child(details,'pre',JSON.stringify(row.raw,null,2));
    child(details,'strong','저장된 일별 값');
    child(details,'pre',JSON.stringify(r,null,2));
  }
}
function paint() {
  const test = panel==='demo', saved = panel==='archive';
  const state = test ? demo : saved ? archive : current;
  const r = state.rows.at(-1)?.reading;
  const status = state.status;
  const code = status?.error_code;
  const failed = status?.freshness==='stale';
  const old = r && W.day(new Date().toISOString())!==r.record_date && !test;
  document.querySelectorAll('[data-panel]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.panel===panel));
  byId('controls').hidden = byId('trace').hidden = !test;
  byId('proof').hidden = !r;
  byId('refresh').hidden = saved || (test && !failed);
  byId('refresh').disabled = pending && !test;
  put('refresh',test?'다시 시도 · T04-RECOVER-D2':pending?'기온 조회 중…':failed?'다시 시도':'지금 조회');
  put('title',test?'장애와 회복':saved?'공개 일별 기록':'대구의 지금');
  put('note',test?'ALEPH 고정 자산 · 합성 시계 2026년 8월':saved?'실제 조회에서 보존한 값 · 새 조회의 영향을 받지 않습니다.':'지상 2m 기온 · Open-Meteo 기상 모델');
  put('label',test?'합성 지수':saved?'보존한 기온':failed||old?'마지막 정상 기온':'대구광역시 기온');
  put('number',r?.normalized_value ?? '—');
  put('unit',r?.unit || '');
  const delta = W.compare(state.rows);
  const previous = state.rows.at(-2)?.reading;
  const consecutive = previous && Date.parse(r.record_date)-Date.parse(previous.record_date)===86400000;
  const prefix = consecutive ? '어제 대비 ' : '직전 기록 대비 ';
  put('delta',delta===null ? '비교할 이전 기록이 없습니다' :
    prefix+(delta>0?'+':'')+delta+' '+r.unit+' · '+r.normalized_value+' − ('+previous.normalized_value+')');
  const source = byId('source');
  source.replaceChildren();
  if (test) source.textContent = r?.source_name || 'ALEPH 합성 시험';
  else {
    const a = child(source,'a','Open-Meteo');
    a.href=W.source; a.target='_blank'; a.rel='noopener';
  }
  put('observed',r?W.kst(r.source_time):'—');
  put('fetched',r?W.kst(r.fetched_at):'—');
  put('badge',saved?'보존본':failed||old?(r?'오래된 값':'조회 실패'):r?'정상':'조회 전');
  byId('badge').classList.toggle('warn',!saved && !!(failed||old));
  put('code',saved?'조회 당시 상태 · '+(status?.freshness||'—'):status?
    'freshness: '+(old?'stale':status.freshness)+'　/　error_code: '+code:'');
  put('error',failed?messages[code]+(status.retry_after_seconds?' 대기 '+status.retry_after_seconds+'초.':'')+' 시도 '+W.kst(status.at):'');
  put('count',state.rows.length+'건');
  put('historyTitle',test?'합성 일별 기록':saved?'공개 보존 기록':'이 브라우저의 일별 기록');
  put('hint',test?'시험 초기화는 합성 기록만 비웁니다.':saved?'공개 원천의 두 번째 조회일이 추가되면 두 날짜의 차이를 계산합니다.':'한국 시간으로 같은 날은 한 건으로 갱신합니다. 등록 당시의 값은 공개 기록에서 확인하세요.');
  put('proofNote',test?'합성 시험 전용입니다.':'원천 시각은 아래에 UTC로도 표시합니다. 원자료의 time은 유닉스 초입니다.');
  put('log',state.log.map(x=>'T04-'+x.id+'  ·  '+x.error+'  ·  '+x.count+'건  ·  '+x.value+' pt  ·  '+x.record).join('\n')||'먼저 정상 조회 또는 장애를 선택하세요.');
  showRows(state);
}
function problem() {put('notice','저장소에 접근할 수 없습니다. 브라우저의 사이트 데이터 설정을 확인해 주세요.')}
async function fetchLive() {
  if (pending) return;
  pending = true;
  put('notice','');
  paint();
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),8500);
  let event;
  try {
    const response = await fetch(W.source,{signal:controller.signal,cache:'no-store',credentials:'omit'});
    const headers = {'retry-after':response.headers.get('retry-after')};
    let payload = null;
    if (response.ok) {
      try { payload = await response.json() } catch(err) { if (controller.signal.aborted) throw err }
    }
    event = {transport:{mode:'http',status:response.status,headers},payload};
  } catch {
    event = {transport:{mode:controller.signal.aborted?'timeout':'offline'}};
  } finally {clearTimeout(timer)}
  event.virtual_now = new Date().toISOString();
  try {
    current = await transaction('live',before=>{
      if (before.status?.at > event.virtual_now) return before;
      return W.update(before.rows.length ? before : archive,event);
    });
  } catch {problem()}
  pending = false;
  paint();
}
byId('refresh').onclick = ()=>panel==='demo'?simulate('RECOVER-D2'):fetchLive();
for (const b of document.querySelectorAll('[data-panel]')) {
  b.onclick = ()=>{
    panel = b.dataset.panel;
    history.replaceState(null,'','#'+panel);
    byId('proof').open = panel==='archive';
    paint();
  };
}
async function start() {
  paint();
  try {
    current = await transaction('live');
    if (!current.rows.length && archive.rows.length) current = archive;
    if (panel==='live') await fetchLive();
    else paint();
  } catch {problem()}
}
start();