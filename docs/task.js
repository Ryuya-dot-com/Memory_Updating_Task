'use strict';

// Independently authored items. Each tuple gives the starting digits, column order and signed changes.
const bank = {
  demo: [
    ['352', 'CLRCLR', [2, -1, 4, -3, 3, -1]]
  ],
  practice: [
    ['891', 'LRCRLC', [-4, 1, -3, 1, 5, -2]],
    ['564', 'CLRLRC', [-1, -4, 2, 3, 2, -2]]
  ],
  test: [
    ['842', 'RLCRLC', [4, -2, 4, 3, -1, -5]],
    ['135', 'CRLRCL', [-2, 3, 8, -2, 4, -4]],
    ['913', 'LRLCRC', [-4, 4, -2, 4, -5, 2]],
    ['462', 'RCLCRL', [5, 2, 5, -1, -1, -6]],
    ['428', 'CLCRLR', [2, -1, 2, -5, -2, 5]],
    ['794', 'LCLRCR', [-3, -1, 4, 3, -7, 1]],
    ['786', 'RCRLCL', [-3, -7, 6, 2, 3, -3]],
    ['831', 'LRCLCR', [-4, 1, 5, -2, -3, 1]],
    ['487', 'CLRCRL', [1, 3, 2, -4, -5, -6]],
    ['475', 'RLRCLC', [4, 3, -1, -3, -2, 4]],
    ['673', 'CRLCLR', [-3, -1, 2, 5, -4, 1]],
    ['458', 'LRCRCL', [2, -5, -1, 2, 5, -5]]
  ]
};

function plan(phase) {
  const items = bank[phase].map(([digits, order, changes], index) => {
    const initial = Array.from(digits, Number);
    const targets = [...initial];
    const operations = changes.map((change, i) => {
      const column = 'LCR'.indexOf(order[i]);
      targets[column] += change;
      return {column, change};
    });
    return {id: phase[0].toUpperCase() + (index + 1), initial, operations, targets};
  });
  for (let i = items.length - 1; i > 0; --i) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function timeline(item) {
  const frames = [{name:'fixation', ms:495}, {name:'grid', ms:495},
    {name:'digits', ms:1995, digits:item.initial}, {name:'gap0', ms:495}];
  item.operations.forEach(({column, change}, i) => {
    frames.push({name:'op' + (i+1), ms:1995, column, change}, {name:'gap' + (i+1), ms:495});
  });
  return frames;
}

function scoreTrial(item, responses) {
  const values = {};
  let correct_count = 0;
  item.initial.forEach((digit, i) => {
    const side = ['left', 'center', 'right'][i];
    values['initial_' + side] = digit;
    values['target_' + side] = item.targets[i];
    values['response_' + side] = responses[i];
    const hit = Number(item.targets[i] === responses[i]);
    values['correct_' + side] = hit;
    correct_count += hit;
  });
  item.operations.forEach(({column, change}, i) => {
    values['op' + (i+1) + '_column'] = 'LCR'[column];
    values['op' + (i+1) + '_change'] = change;
  });
  return {item_id:item.id, correct_count, ...values};
}

function summarize(rows, phase) {
  const block = rows.filter(row => row.phase === phase);
  const correct_count = block.reduce((total, row) => total + row.correct_count, 0);
  const total_digits = block.length * 3;
  return {phase, correct_count, total_digits, accuracy:correct_count / total_digits,
    perfect_trials:block.filter(row => row.correct_count === 3).length,
    trial_count:block.length, interrupted_trials:block.filter(row => row.interrupted).length,
    mean_response_ms:Math.round(block.reduce((sum, row) => sum + row.response_ms, 0) / block.length)};
}

function csv(rows) {
  const keys = Object.keys(rows[0]);
  const quote = value => '"' + String(value ?? '').replaceAll('"', '""') + '"';
  return '\ufeff' + [keys.join(','), ...rows.map(row => keys.map(k => quote(row[k])).join(','))].join('\r\n') + '\r\n';
}

if (typeof module !== 'undefined') module.exports = {plan, timeline, scoreTrial, summarize, csv};
