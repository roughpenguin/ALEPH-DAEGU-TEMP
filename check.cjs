const {strict: assert} = require('node:assert');
const fs = require('node:fs');
const crypto = require('node:crypto');
const W = require('./engine.js');
const reference = require('./fixtures/adapter-reset.example.js');
const manifest = require('./fixtures/asset-manifest.json');
const records = {};
for (const entry of manifest.files) {
  const data = fs.readFileSync('./fixtures/'+entry.path.split('/').pop());
  assert.equal(crypto.createHash('sha256').update(data).digest('hex'),entry.sha256);
  if (entry.path.startsWith('fixtures/')) {
    const obj = JSON.parse(data);
    records[obj.fixture_id] = obj;
  }
}
const embedded = JSON.parse(fs.readFileSync('samples.js','utf8').split(' = ')[1].trim().slice(0,-1));
assert.deepEqual(embedded,Object.values(records));
const contract = require('./fixtures/public-contract.json').fixture_contract;
const runs = [contract.success_sequence,...contract.failure_fixtures.map(id=>[...contract.failure_baseline_sequence,id,'T04-RECOVER-D2']),contract.recovery_sequence];
for (const run of runs) {
  let ref = reference.resetEvaluationState();
  let state = W.empty();
  for (const id of run) {
    const event = records[id];
    ref = reference.runFixture(ref,event);
    const before = structuredClone(state);
    state = W.update(state,event);
    const expected = event.expected;
    assert.equal(state.rows.length,expected.row_count);
    assert.equal(state.status.freshness,expected.freshness);
    assert.equal(state.status.error_code,expected.error_code);
    assert.equal(state.rows.at(-1).reading.normalized_value,expected.stored_value);
    assert.equal(W.compare(state.rows),expected.delta);
    assert.deepEqual(state.rows.map(r=>r.reading),ref.daily_readings.map(r=>r.reading));
    if (expected.error_code !== 'none') assert.deepEqual(state.rows,before.rows);
    if (id.endsWith('D1-B')) assert.equal(state.rows[0].id,before.rows[0].id);
  }
  assert.equal(W.update(state,records[run.at(-1)]).rows.length,2);
  console.log('PASS',run.join(' > '));
}
assert.equal(W.day('2026-12-14T14:59:59Z'),'2026-12-14');
assert.equal(W.day('2026-12-14T15:00:00Z'),'2026-12-15');
const sample = {current:{time:1797238800,temperature_2m:4.9},current_units:{time:'unixtime',temperature_2m:'°C'},timezone:'Asia/Seoul'};
assert.equal(W.validate(W.live(sample,'2026-12-14T09:04:00Z')).normalized_value,4.9);
console.log('PASS',manifest.files.length,'checksums, KST midnight, live normalization');