// Phase 17 check (spec v1 §5): the dashboard's first screen = countdown (+ pinned Start here), Today (one line per
// block, 4 then "+N more", day notes and earlier open items folded), Current level + target; the rest folded below.
const PASSWORD = process.env.E2E_PASSWORD || 'ielts-dev';
const wait = ms => `await new Promise(r => setTimeout(r, ${ms}));`;
const state = `('countdown: ' + document.querySelector('.countdown-card')?.innerText.replace(/\\s+/g, ' ')
  + '\\n  today: ' + document.querySelector('.today-card .card-head')?.innerText.replace(/\\s+/g, ' ')
  + '\\n    rows: ' + [...document.querySelectorAll('.today-card > .plan-blocks > .plan-block')].map(r => r.innerText.replace(/\\s+/g, ' ') + (r.querySelector('input').checked ? ' ✔' : '')).join(' || ')
  + '\\n    more: ' + (document.querySelector('.more-blocks')?.textContent ?? '-') + ' | notes: ' + (document.querySelector('.day-notes > summary')?.textContent ?? '-') + ' (open ' + !!document.querySelector('.day-notes')?.open + ')'
  + ' | earlier: ' + (document.querySelector('.today-card .pending > summary')?.textContent ?? '-') + ' (open ' + !!document.querySelector('.today-card .pending')?.open + ')'
  + '\\n  level: ' + [...document.querySelectorAll('.level-cell')].map(c => c.innerText.replace(/\\s+/g, ' ')).join(' | ') + ' || ' + document.querySelector('.level-target')?.textContent
  + '\\n  folds: ' + [...document.querySelectorAll('.dash-fold > summary')].map(s => s.textContent).join(' | ')
  + '\\n  old parts: stats ' + !!document.querySelector('.stats') + ', mastery card ' + !!document.querySelector('.mastery-card') + ', review banner ' + !!document.querySelector('.review-banner'))`;
const firstScreen = `(() => { const els = ['.countdown-card', '.today-card', '.level-card'].map(s => document.querySelector(s)); return 'first screen (' + innerHeight + 'px): ' + els.map(e => e ? Math.round(e.getBoundingClientRect().bottom) : 'missing').join(', '); })()`;

module.exports = [
  { name: 'log in', viewport: [1400, 900], eval: `document.getElementById('password').value = ${JSON.stringify(PASSWORD)}; document.getElementById('login-form').requestSubmit();`, wait: 2500 },
  { name: 'first screen', eval: `${wait(800)} return ${state} + '\\n  ' + ${firstScreen};`, shot: 'dash17-1-first-screen' },
  { name: '+2 more, tick one block (saved), open notes + earlier', eval: `
      document.querySelector('.more-blocks').click(); ${wait(200)}
      document.querySelector('.plan-block[data-block-id="d25b5"] input').click(); ${wait(800)}
      document.querySelector('.day-notes > summary').click(); document.querySelector('.today-card .pending > summary').click(); ${wait(300)}
      return ${state};`, shot: 'dash17-2-expanded' },
  { name: 'reload: the tick was saved', eval: `location.reload();`, wait: 2500 },
  { name: 'after reload', eval: `${wait(800)} return ${state};` },
  { name: 'Start here link opens the pinned page', eval: `document.querySelector('.pinned-links a').click(); ${wait(1000)} return location.hash + ' | ' + document.querySelector('.lesson-head h1')?.textContent;` },
  { name: 'phone', viewport: [390, 844], eval: `location.hash = '#/'; ${wait(1500)} return ${state} + '\\n  ' + ${firstScreen} + '\\n  width ' + document.documentElement.scrollWidth + '/' + innerWidth;`, shot: 'dash17-3-phone' }
];
