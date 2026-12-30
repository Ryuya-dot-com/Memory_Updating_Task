'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {plan, timeline, scoreTrial, summarize, csv} = require('./docs/task.js');
const {csvArchive} = require('./docs/archive.js');

const expected = {
  demo: ['545'],
  practice: ['943', '438'],
  test: ['539', '556', '372', '376', '168', '818', '649', '253', '154', '588', '493', '195']
};

test('fixed problems, two updates per column, and independent answer key', () => {
  const seen = new Set();
  for (const [phase, key] of Object.entries(expected)) {
    const items = plan(phase);
    assert.equal(items.length, key.length);
    for (const item of items) {
      assert.ok(!seen.has(item.id));
      seen.add(item.id);
      assert.equal(item.operations.length, 6);
      assert.equal(item.operations.filter(x => x.change > 0).length, 3);
      const values = item.initial.slice();
      const counts = [0, 0, 0];
      for (const {column, change} of item.operations) {
        assert.ok(change && Number.isInteger(change));
        values[column] += change;
        counts[column]++;
        assert.ok(values.every(d => d >= 1 && d <= 9));
      }
      assert.deepEqual(counts, [2,2,2]);
      assert.deepEqual(values, item.targets);
      assert.equal(values.join(''), key[Number(item.id.slice(1)) - 1]);
    }
  }
});

test('presentation includes the final empty grid and no visible answers', () => {
  const item = plan('demo')[0];
  const frames = timeline(item);
  assert.deepEqual(frames.slice(0,4).map(f => f.name), ['fixation','grid','digits','gap0']);
  assert.deepEqual(frames.filter(f => f.digits).map(f => f.digits), [[3,5,2]]);
  assert.deepEqual(frames.filter(f => f.change).map(f => [f.column,f.change]),
    [[1,2],[0,-1],[2,4],[1,-3],[0,3],[2,-1]]);
  assert.deepEqual(frames.map(f => f.ms), [495,495,...Array(7).fill([1995,495]).flat()]);
  assert.equal(frames.at(-1).name, 'gap6');
});

test('credit by position, separate phases, interruptions retained in scores', () => {
  const demo = plan('demo')[0];
  assert.equal(scoreTrial(demo, [4,5,5]).correct_count, 1);
  assert.equal(scoreTrial(demo, [5,0,5]).correct_count, 2);
  const rows = ['practice','test'].flatMap(phase => plan(phase).map((item,i) => ({
    phase, response_ms:1000 + 100*i, interrupted:Number(i === 0),
    ...scoreTrial(item, phase === 'practice' || i % 2 ? item.targets : [0,0,0])
  })));
  assert.equal(summarize(rows,'practice').correct_count, 6);
  assert.deepEqual(summarize(rows,'test'), {phase:'test', correct_count:18, total_digits:36,
    accuracy:0.5, perfect_trials:6, trial_count:12, interrupted_trials:1, mean_response_ms:1550});
});

test('CSV quotes and ZIP directory for two files', async () => {
  const content = csv([{id:'P,"1"',score:0}]);
  assert.equal(content, '\ufeffid,score\r\n"P,""1""","0"\r\n');
  const files = ['summary.csv','trials.csv'].map(name => ({name,content}));
  const buf = Buffer.from(await csvArchive(files, new Date()).arrayBuffer());
  assert.equal(buf.readUInt32LE(0), 0x04034b50);
  assert.equal(buf.readUInt32LE(buf.length - 22), 0x06054b50);
  assert.equal(buf.readUInt16LE(buf.length - 12), 2);
});
