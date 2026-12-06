// Phase 14 check: the Lessons page filters (show, skill, when, study week, day range, sort), kept in the address,
// "Clear filters", New / Updated pills, dates on the cards, phone layout. Uses the lessons from prepare-db.ts.
const PASSWORD = process.env.E2E_PASSWORD || 'ielts-dev';
const wait = ms => `await new Promise(r => setTimeout(r, ${ms}));`;
const pick = (label, text) => `{ const f = [...document.querySelectorAll('.lesson-filters .filter')].find(x => x.querySelector('.filter-label').textContent === ${JSON.stringify(label)});
  const b = f && [...f.querySelectorAll('.seg-btn')].find(x => x.textContent.startsWith(${JSON.stringify(text)})); if (!b) return 'NOT FOUND: ${label} ${text}'; b.click(); ${wait(250)} }`;
const typeDay = (sel, v) => `{ const i = document.querySelector('.lesson-filters input[aria-label="${sel}"]'); i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event('input', { bubbles: true })); ${wait(250)} }`;
// what the page shows: the count line, then each section with its cards (day groups in brackets)
const state = `(document.querySelector('.lesson-count').innerText.replace(/\\s+/g, ' ') + ' | url ' + location.hash + '\\n  ' + [...document.querySelectorAll('.page .dash-section')].map(s =>
  s.querySelector('.section-title').textContent + ': ' + [...s.querySelectorAll('.lesson-day, :scope > .lesson-grid')].map(g =>
    (g.querySelector('.lesson-day-title') ? '[' + g.querySelector('.lesson-day-title').textContent + '] ' : '') + [...g.querySelectorAll('.lesson-item')].map(i => i.dataset.lessonId).join(', ')).join(' ')).join('\\n  ')
  + (document.querySelector('.page .empty') ? 'EMPTY: ' + document.querySelector('.page .empty h3').textContent : ''))`;

module.exports = [
  { name: 'log in', viewport: [1400, 900], eval: `document.getElementById('password').value = ${JSON.stringify(PASSWORD)}; document.getElementById('login-form').requestSubmit();`, wait: 2500 },
  {
    name: 'Lessons: everything, newest first', eval: `
      location.hash = '#/lessons'; ${wait(1200)}
      const card = document.querySelector('.lesson-item[data-lesson-id="day16-reading-baseline"]');
      const ref = document.querySelector('.lesson-item[data-lesson-id="tfng-rules"]');
      return ${state} + '\\nfilters: ' + [...document.querySelectorAll('.lesson-filters .filter-label')].map(x => x.textContent).join(', ')
        + '\\nday 16 card date: ' + card.querySelector('.lesson-item-date').textContent + ' | pill: ' + (card.querySelector('.pill-new')?.textContent ?? '-')
        + '\\nreference card: ' + ref.querySelector('.lesson-item-date').textContent + ' | pill: ' + (ref.querySelector('.pill-new')?.textContent ?? '-');`, shot: 'lessons14-1-all'
  },
  { name: 'Show: lessons only', eval: `${pick('Show', 'Lessons')} return ${state};` },
  { name: '+ Skill: reading', eval: `${pick('Skill', 'Reading')} return ${state};` },
  { name: 'Show all + reading: reference pages come back', eval: `${pick('Show', 'All')} return ${state};` },
  { name: 'Skill all, When: last 7 days', eval: `${pick('Skill', 'All')} ${pick('When', 'Last 7 days')} return ${state};` },
  { name: 'When: last 30 days', eval: `${pick('When', 'Last 30 days')} return ${state};` },
  { name: 'Any time, study week: foundation', eval: `${pick('When', 'Any time')} ${pick('Study week', 'Foundation')} return ${state};` },
  { name: 'week all, days 5 to 20', eval: `${pick('Study week', 'All')} ${typeDay('From day', '5')} ${typeDay('To day', '20')} return ${state};` },
  { name: 'Arabic digits in the day boxes', eval: `${typeDay('From day', '١')} ${typeDay('To day', '٩')} return ${state};` },
  { name: 'days cleared, sort oldest first', eval: `${typeDay('From day', '')} ${typeDay('To day', '')} ${pick('Sort', 'Oldest')} return ${state};`, shot: 'lessons14-2-oldest' },
  { name: 'sort A–Z', eval: `${pick('Sort', 'A–Z')} return ${state};` },
  {
    name: 'filters survive a reload (from the address)', eval: `
      location.hash = '#/lessons?show=lesson&skill=reading&sort=old'; location.reload();`, wait: 2500
  },
  {
    name: 'after the reload', eval: `
      ${wait(500)}
      const on = [...document.querySelectorAll('.lesson-filters .seg-btn.on')].map(b => b.textContent).join(' / ');
      return 'buttons on: ' + on + '\\n' + ${state};`
  },
  {
    name: 'search + clear filters', eval: `
      const s = document.querySelector('.lesson-search'); s.value = 'baseline'; s.dispatchEvent(new Event('input')); ${wait(200)}
      const searched = ${state};
      [...document.querySelectorAll('.lesson-count button')].find(b => b.textContent.includes('Clear')).click(); ${wait(300)}
      return 'searched: ' + searched + '\\ncleared: ' + ${state} + ' | search box: "' + s.value + '"';`
  },
  {
    name: 'phone: filters folded behind a button', viewport: [390, 844], eval: `
      location.hash = '#/lessons?skill=reading'; location.reload();`, wait: 2500
  },
  {
    name: 'phone: closed, then opened', eval: `
      ${wait(400)}
      const f = document.querySelector('.lesson-filters'), t = document.querySelector('.filters-toggle');
      const closed = 'button: ' + t.textContent + ' | filters visible: ' + (f.offsetParent !== null) + ' | cards: ' + document.querySelectorAll('.lesson-item').length;
      t.click(); ${wait(300)}
      return closed + '\\nafter tap: filters visible: ' + (f.offsetParent !== null) + ' | expanded: ' + t.getAttribute('aria-expanded') + ' | width ' + document.documentElement.scrollWidth + '/' + innerWidth;`, shot: 'lessons14-3-phone'
  }
];
