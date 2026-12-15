'use strict';
const WeatherBoard = (() => {
  const zone = 'Asia/Seoul';
  const source = 'https://api.open-meteo.com/v1/forecast?latitude=35.87&longitude=128.60&current=temperature_2m&timezone=Asia%2FSeoul&timeformat=unixtime';
  const city = 'daegu-temperature';
  function kst(iso) {
    if (iso === null) return '원천 미제공';
    return new Date(Date.parse(iso) + 9 * 3600000).toISOString().slice(0, 19).replace('T', ' ');
  }
  const day = iso => kst(iso).slice(0,10);
  function live(raw, fetched) {
    const current = raw?.current;
    if (raw?.timezone !== zone || raw?.current_units?.temperature_2m !== '°C' ||
        raw?.current_units?.time !== 'unixtime' || !Number.isSafeInteger(current?.time) ||
        !Number.isFinite(current.temperature_2m)) throw Error('schema_error');
    return {
      signal_id: city, normalized_value: current.temperature_2m, unit: '°C',
      source_name: 'Open-Meteo', source_url: source,
      source_time: new Date(current.time * 1000).toISOString(),
      fetched_at: fetched, record_timezone: zone, record_date: day(fetched)
    };
  }
  function validate(r) {
    if (!r || Object.keys(r).sort().join(',') !== 'fetched_at,normalized_value,record_date,record_timezone,signal_id,source_name,source_time,source_url,unit' ||
        !/^[a-z0-9][a-z0-9._-]{0,99}$/.test(r.signal_id) || !Number.isFinite(r.normalized_value) ||
        typeof r.unit !== 'string' || !r.unit.trim() || r.unit.length > 24 ||
        typeof r.source_name !== 'string' || !r.source_name.trim() || r.source_name.length > 120 ||
        new URL(r.source_url).protocol !== 'https:' || r.record_timezone !== zone ||
        (r.source_time !== null && !Number.isFinite(Date.parse(r.source_time))) || r.record_date !== day(r.fetched_at)) throw Error('schema_error');
    return r;
  }
  const empty = () => ({rows:[], status:null, log:[]});
  function errorOf(t) {
    if (t.mode === 'offline') return 'offline';
    if (t.mode === 'timeout' || t.delay_ms > t.deadline_ms) return 'timeout';
    if ([401,403].includes(t.status)) return 'auth';
    if (t.status === 429) return 'rate_limit';
    if (t.status < 200 || t.status >= 300) return 'upstream';
    return 'none';
  }
  function update(before,event) {
    const state = structuredClone(before);
    let error = errorOf(event.transport);
    let reading;
    if (error === 'none') {
      try {
        reading = validate(event.fixture_id ? event.payload : live(event.payload,event.virtual_now));
      } catch {error = 'schema_error'}
    }
    if (error === 'none') {
      const id = reading.signal_id + ':' + reading.record_date;
      const old = state.rows.find(row => row.id === id);
      const row = {id, reading, raw:event.payload, first:old?.first || reading.fetched_at};
      if (old) Object.assign(old,row);
      else state.rows.push(row);
      state.rows.sort((a,b)=>a.reading.record_date.localeCompare(b.reading.record_date));
    }
    state.status = {
      freshness:error === 'none' ? 'fresh' : 'stale', error_code:error,
      retry_after_seconds:event.transport.headers?.['retry-after'] || null,
      at:event.virtual_now
    };
    const last = state.rows.at(-1);
    state.log.push({id:event.fixture_id || 'live', error, count:state.rows.length,
      value:last?.reading.normalized_value, record:last?.id});
    state.log = state.log.slice(-12);
    return state;
  }
  function compare(rows) {
    if (rows.length < 2) return null;
    const [prev,now] = rows.slice(-2).map(r=>r.reading);
    if (prev.unit !== now.unit || prev.signal_id !== now.signal_id) return null;
    return Math.round((now.normalized_value - prev.normalized_value)*100)/100;
  }
  function receipt(r) {
    return {source_url:r.source_url, source_observed_at:r.source_time,
      normalized_value:r.normalized_value, unit:r.unit};
  }
  return {source,zone,day,kst,live,validate,empty,update,compare,receipt};
})();
if (typeof module !== 'undefined') module.exports = WeatherBoard;
