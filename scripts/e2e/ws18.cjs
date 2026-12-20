// Phase 18 check (spec v1 §4): the Writing Workshop. Dashboard "Next workshop step", the Workshop page (old ladders hidden),
// the question page's "My work" panel (versions, status, Claude's note, best version), Body 1 showing the passed
// introduction above the answer box, the verdict on a results page, and the phone layout.
const ids = require('../../.data/e2e/ids.json');
const PASSWORD = process.env.E2E_PASSWORD || 'ielts-dev';
const wait = ms => `await new Promise(r => setTimeout(r, ${ms}));`;
const flat = x => `(${x} || '').replace(/\\s+/g, ' ').trim()`;
const panel = `(() => { const p = document.querySelector('.ws-panel'); if (!p) return 'NO PANEL';
  return 'status: ' + ${flat("p.querySelector('.ws-status')?.textContent")}
    + '\\n  steps: ' + [...p.querySelectorAll('.ws-step')].map(r => ${flat("r.querySelector('th').firstChild.textContent")} + ' [' + [...r.querySelectorAll('.v-chip')].map(c => c.textContent).join(' ') + '] ' + ${flat("r.querySelector('.ws-action').textContent")} + (r.classList.contains('is-current') ? ' ←' : '')).join(' || ')
    + '\\n  note: ' + ${flat("p.querySelector('.ws-note-head')?.textContent")} + ' | ' + ${flat("p.querySelector('.ws-note-text')?.textContent")}
    + '\\n  best: ' + [...p.querySelectorAll('.ws-best-part')].map(b => ${flat("b.querySelector('.ws-part-label').textContent")} + ': ' + b.querySelector('.ws-text').textContent.slice(0, 50) + '…').join(' | '); })()`;

module.exports = [
  { name: 'log in', viewport: [1400, 900], eval: `document.getElementById('password').value = ${JSON.stringify(PASSWORD)}; document.getElementById('login-form').requestSubmit();`, wait: 2500 },
  { name: 'dashboard: next workshop step', eval: `${wait(800)} const n = document.querySelector('.next-ws'); return ${flat('n?.innerText')} + ' | open → ' + n?.querySelector('.btn-primary')?.getAttribute('href') + ' | nav: ' + [...document.querySelectorAll('.tabs a')].map(a => a.textContent).join(',');`, shot: 'ws18-1-dashboard' },
  {
    name: 'Workshop page: two chains, the old ladders hidden', eval: `document.querySelector('.tabs a[href="#/workshop"]').click(); ${wait(1200)}
      return location.hash + ' | active tab: ' + document.querySelector('.tabs a.active')?.textContent + '\\n  ' + [...document.querySelectorAll('.ws-card')].map(c => c.dataset.chain + ': ' + ${flat("c.querySelector('.card-head').innerText")} + ' / ' + [...c.querySelectorAll('.ws-strip li')].map(li => ${flat('li.textContent')}).join(' · ')).join('\\n  ');`, shot: 'ws18-2-workshop'
  },
  { name: 'old #/mastery link lands on the Workshop', eval: `location.hash = '#/mastery'; ${wait(1000)} return document.querySelector('.app-header small')?.textContent + ' | cards ' + document.querySelectorAll('.ws-card').length;` },
  { name: 'question page: My work', eval: `location.hash = '#/lesson/ws-t2-q1-opinion'; ${wait(1300)} return ${panel};`, shot: 'ws18-3-question-page' },
  {
    name: 'Start Body 1: the passed introduction is above the answer box', eval: `
      [...document.querySelectorAll('.ws-step')].find(r => r.dataset.step === 'ws-q1-body1').querySelector('.ws-action a').click(); ${wait(1200)}
      const startBtn = [...document.querySelectorAll('button')].find(b => /Start/.test(b.textContent)); if (!startBtn) return 'NO START on ' + location.hash; startBtn.click(); ${wait(2500)}
      const box = document.querySelector('.ws-context'); if (!box) return 'NO CONTEXT on ' + location.hash;
      return location.hash.slice(0, 10) + ' | open ' + box.open + ' | ' + ${flat("box.querySelector('summary').textContent")} + ' | ' + [...box.querySelectorAll('.ws-part')].map(p => ${flat("p.querySelector('.ws-part-label').textContent")} + ' / plan: ' + ${flat("p.querySelector('.ws-plan')?.textContent")} + ' / ' + p.querySelector('.ws-text').textContent.slice(0, 60)).join(' | ')
        + ' | box is above the textarea: ' + !!(box.compareDocumentPosition(document.querySelector('textarea.w-text')) & Node.DOCUMENT_POSITION_FOLLOWING);`, shot: 'ws18-4-body1-runner'
  },
  { name: 'question page now says Continue for Body 1', eval: `location.hash = '#/lesson/ws-t2-q1-opinion'; ${wait(1300)} return ${panel};` },
  { name: 'v1 results: not passed yet', eval: `location.hash = '#/result/${ids.wsV1}'; ${wait(1500)} return ${flat("document.querySelector('.feedback-card .card-head')?.innerText")};` },
  { name: 'v2 results: passed', eval: `location.hash = '#/result/${ids.wsV2}'; ${wait(1500)} return ${flat("document.querySelector('.feedback-card .card-head')?.innerText")};` },
  { name: 'phone: question page', viewport: [390, 844], eval: `location.hash = '#/lesson/ws-t2-q1-opinion'; ${wait(1500)} return ${panel} + '\\n  width ' + document.documentElement.scrollWidth + '/' + innerWidth;`, shot: 'ws18-5-phone-question' },
  { name: 'phone: dashboard first screen', eval: `location.hash = '#/'; ${wait(1500)} return ['.countdown-card', '.today-card', '.next-ws', '.level-card'].map(s => s + ' ' + Math.round(document.querySelector(s)?.getBoundingClientRect().bottom ?? -1)).join(', ') + ' (screen ' + innerHeight + ')';`, shot: 'ws18-6-phone-dashboard' }
];
