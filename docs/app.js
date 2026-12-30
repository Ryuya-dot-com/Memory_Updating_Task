'use strict';

const $ = selector => document.querySelector(selector);
const stage = $('#stage');
const participant = $('#participant');
const icon = name => `<svg aria-hidden="true"><use href="#${name}"/></svg>`;
const token = () => crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, '0').toUpperCase();
const newId = () => { participant.value = 'P-' + token(); };
let t, session, phase, items, index, active, results, rows = [];

function language(lang) {
  t = translations[lang];
  document.documentElement.lang = lang;
  for (const el of document.querySelectorAll('[data-text]')) el.textContent = t[el.dataset.text];
  for (const button of document.querySelectorAll('#language button')) {
    button.setAttribute('aria-pressed', button.lang === lang);
  }
  participant.title = t.idRule;
  $('#generate').title = t.generate;
  $('#generate').setAttribute('aria-label', t.generate);
}
for (const button of document.querySelectorAll('#language button')) {
  button.onclick = () => language(button.lang);
}
$('#generate').onclick = newId;
newId();
language('en');

function screen(html, label = t[phase]) {
  $('#phase').textContent = label;
  stage.innerHTML = html;
  stage.focus({preventScroll:true});
  window.scrollTo(0, 0);
}

function back() {
  if (results && !confirm(t.leave)) return;
  if (results && session.mode === 'standard') {
    newId();
    language('en');
  }
  session = results = null;
  rows = [];
  stage.replaceChildren();
  stage.hidden = $('#phase').hidden = true;
  $('#home').hidden = $('#language').hidden = false;
  $('#start').focus({preventScroll:true});
  window.scrollTo(0, 0);
}

$('#setup').onsubmit = event => {
  event.preventDefault();
  const demo = event.submitter?.id === 'demo';
  const now = new Date();
  session = {version:'1.0', mode:demo ? 'demo' : 'standard', participant_id:participant.value,
    session_id:now.getTime().toString(36) + '-' + token(), started_utc:now.toISOString(),
    language:document.documentElement.lang, viewport_width:innerWidth, viewport_height:innerHeight};
  $('#home').hidden = $('#language').hidden = true;
  stage.hidden = $('#phase').hidden = false;
  phase = demo ? 'demo' : 'practice';
  screen(`<div class="panel instructions">
    <h2>${t.how}</h2><p>${demo ? t.demoInfo : t.practiceInfo}</p>
    <ol>${t.steps.map(step => `<li>${step}</li>`).join('')}</ol>
    <p>${t.focus}</p>
    <div class="actions">
      <button id="begin" class="primary">${demo ? t.demoBegin : t.begin} ${icon('arrow')}</button>
      <button class="quiet" id="cancel">${t.cancel}</button>
    </div></div>`);
  $('#cancel').onclick = back;
  $('#begin').onclick = () => beginBlock(phase);
};

function beginBlock(name) {
  phase = name;
  items = plan(phase);
  index = 0;
  present();
}

function present() {
  const frames = timeline(items[index]);
  const label = t[phase] + ' · ' + t.trial(index + 1, items.length);
  active = {phase, trial:index + 1, interrupted:Number(document.hidden || !document.hasFocus())};
  document.body.classList.add('presenting');
  screen(`<div id="fixation"></div><div id="board" hidden>${'<div class="cell"></div>'.repeat(6)}</div>`, label);
  const board = $('#board');
  const fixation = $('#fixation');
  const cells = board.children;
  let current = 0, onset;
  // Advance one screen at a time, even after a delayed frame. Keep the observed durations.
  function tick(now) {
    if (onset === undefined) onset = now;
    if (now - onset >= frames[current].ms) {
      active[frames[current].name + '_ms'] = Math.round((now - onset) * 10) / 10;
      current++;
      if (current === frames.length) {
        document.body.classList.remove('presenting');
        recall(label);
        return;
      }
      const frame = frames[current];
      fixation.hidden = true;
      board.hidden = false;
      for (let i = 0; i < 6; i++) cells[i].textContent = frame.digits?.[i] ?? '';
      if (frame.change) {
        cells[3 + frame.column].textContent = (frame.change > 0 ? '+' : '−') + Math.abs(frame.change);
      }
      onset = now;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

function recall(label) {
  screen(`<form id="answer" class="panel" autocomplete="off">
    <h2>${t.recall}</h2><p>${t.answerHelp}</p>
    <div class="digits">${t.positions.map(name => `<label>${name}
      <input inputmode="numeric" pattern="[0-9]" required aria-label="${name}" autocomplete="off">
      </label>`).join('')}</div>
    <button type="submit" class="primary" disabled>${t.submit} ${icon('arrow')}</button></form>`, label);
  const form = $('#answer');
  const fields = [...form.querySelectorAll('input')];
  const submit = form.querySelector('button');
  fields.forEach((field, i) => {
    field.onfocus = field.onclick = () => field.select();
    field.onkeydown = event => {
      if (event.key === 'Backspace' && !field.value && i > 0) {
        event.preventDefault();
        fields[i - 1].focus();
      }
    };
    field.oninput = event => {
      if (event.isComposing) return;
      const inserted = event.data ?? field.value;
      field.value = inserted.normalize('NFKC').replace(/[^0-9]/g, '').slice(-1);
      if (field.value && i < 2) fields[i + 1].focus();
      submit.disabled = fields.some(input => !input.value);
    };
    field.oncompositionend = event => field.oninput(event);
  });
  fields[0].focus();
  const shown = performance.now();
  form.onsubmit = event => {
    event.preventDefault();
    if (submit.disabled || !active) return;
    const responses = fields.map(field => Number(field.value));
    const row = {...active, response_ms:Math.round(performance.now() - shown),
      ...scoreTrial(items[index], responses)};
    active = null;
    rows.push(row);
    const last = index === items.length - 1;
    if (last && phase !== 'practice') results = exportResults();
    feedback(row, responses, last, label);
  };
}

function feedback(row, responses, last, label) {
  const targets = items[index].targets;
  const button = last ? (phase === 'practice' ? t.practiceResults : t.results) : t.next;
  screen(`<div id="feedback" class="panel">
    <progress value="${index+1}" max="${items.length}" aria-label="${label}"></progress>
    <h2>${t.correct(row.correct_count)}</h2>
    <p>${t.correctLabel}</p>
    <div class="digits">${targets.map(d => `<b class="correct">${d}</b>`).join('')}</div>
    <p>${t.yourLabel}</p>
    <div class="digits given">${responses.map((d,i) => `<span class="${d === targets[i] ? 'hit' : 'miss'}">${d} ${d === targets[i] ? '✓' : '×'}</span>`).join('')}</div>
    ${results ? `<small role="status">${results.notice}</small>` : ''}
    <button class="primary" id="next">${button} ${icon('arrow')}</button></div>`, label);
  $('#next').onclick = () => {
    if (!last) {
      index++;
      present();
    } else if (phase === 'practice') {
      const summary = summarize(rows, phase);
      screen(`<div class="panel"><h2>${t.practiceEnd}</h2>
        <p class="score">${t.scored(summary.correct_count, summary.total_digits)}</p>
        <p>${t.ready}</p>
        <button class="primary" id="begin">${t.testBegin} ${icon('arrow')}</button></div>`);
      $('#begin').onclick = () => beginBlock('test');
    } else {
      showResults();
    }
  };
}

function download(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  try {
    a.click();
  } finally {
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}

function exportResults() {
  const end = new Date();
  const summary = {...session, ended_utc:end.toISOString(), ...summarize(rows, phase)};
  const base = `memory_updating_${session.mode}_${session.participant_id}_${session.session_id}`;
  const tables = {summary:[summary], trials:rows.map(row => ({...session, ...row}))};
  const files = Object.entries(tables).map(([key, data]) =>
    ({key, name:base + '_' + key + '.csv', content:csv(data)}));
  function saveZip() {
    try {
      download(base + '.zip', csvArchive(files, end));
      return t.saved;
    } catch {
      return t.failed;
    }
  }
  return {summary, files, saveZip, notice:saveZip()};
}

function showResults() {
  const {summary:s, files, saveZip, notice} = results;
  const metrics = [
    [t.accuracy, (s.accuracy * 100).toFixed(1) + '%'],
    [t.perfect, s.perfect_trials + ' / ' + s.trial_count],
    [t.rt, s.mean_response_ms + ' ms']
  ];
  screen(`<div class="panel" id="results">
    <h2>${phase === 'demo' ? t.demoEnd : t.end}</h2>
    <p class="score">${t.scored(s.correct_count, s.total_digits)}</p>
    <dl>${metrics.map(([title, value]) => `<div><dt>${title}</dt><dd>${value}</dd></div>`).join('')}</dl>
    ${rows.some(row => row.interrupted) ? `<p class="warning">${t.warning}</p>` : ''}
    <small id="status" role="status">${notice}</small>
    <div class="actions">
      <button id="zip" class="primary">${icon('save')} ${t.zip}</button>
      <button id="summary">${t.summary}</button><button id="trials">${t.trials}</button>
    </div>
    <button class="quiet" id="back">${t.cancel}</button></div>`, t[phase] + ' · ' + s.participant_id);
  $('#zip').onclick = () => $('#status').textContent = saveZip();
  for (const file of files) {
    $('#' + file.key).onclick = () => {
      try {
        download(file.name, new Blob([file.content], {type:'text/csv;charset=utf-8'}));
        $('#status').textContent = t.check;
      } catch {
        $('#status').textContent = t.failed;
      }
    };
  }
  $('#back').onclick = back;
}

document.addEventListener('keydown', event => {
  if (event.repeat || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.target === stage && (event.key === 'Enter' || event.key === ' ')) {
    const next = $('#next, #begin');
    if (next) {
      event.preventDefault();
      next.click();
    }
  }
});

function flagInterruption() {
  if (active) active.interrupted = 1;
}
window.addEventListener('blur', flagInterruption);
document.addEventListener('visibilitychange', flagInterruption);
window.addEventListener('beforeunload', event => {
  if (active || rows.length) {
    event.preventDefault();
    event.returnValue = true;
  }
});
