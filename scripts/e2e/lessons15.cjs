// Phase 15 check: ★ favourites on the Lessons page (star on a card, Favourites section, Favourites filter, saved on the
// server so a reload keeps it, star on the lesson page) and that a tap anywhere on a card still opens the lesson.
const PASSWORD = process.env.E2E_PASSWORD || 'ielts-dev';
const wait = ms => `await new Promise(r => setTimeout(r, ${ms}));`;
const star = id => `{ const b = document.querySelector('.dash-section:not(.fav-section) .lesson-item[data-lesson-id="${id}"] .fav-btn'); if (!b) return 'NOT FOUND: star ${id}'; b.click(); ${wait(700)} }`;
const pick = (label, text) => `{ const f = [...document.querySelectorAll('.lesson-filters .filter')].find(x => x.querySelector('.filter-label').textContent === ${JSON.stringify(label)});
  const b = f && [...f.querySelectorAll('.seg-btn')].find(x => x.textContent.startsWith(${JSON.stringify(text)})); if (!b) return 'NOT FOUND: ${label} ${text}'; b.click(); ${wait(300)} }`;
const state = `(document.querySelector('.lesson-count').innerText.replace(/\\s+/g, ' ') + ' | url ' + location.hash
  + '\\n  sections: ' + [...document.querySelectorAll('.page .dash-section')].map(s => s.querySelector('.section-title').textContent + ' (' + [...s.querySelectorAll('.lesson-item')].map(i => i.dataset.lessonId + (i.querySelector('.fav-btn.on') ? '★' : '')).join(', ') + ')').join(' | ')
  + '\\n  favourites filter: ' + [...document.querySelectorAll('.lesson-filters .seg-btn')].filter(b => b.textContent.includes('Favourites')).map(b => b.textContent).join(''))`;

module.exports = [
  { name: 'log in', viewport: [1400, 900], eval: `document.getElementById('password').value = ${JSON.stringify(PASSWORD)}; document.getElementById('login-form').requestSubmit();`, wait: 2500 },
  {
    name: 'no favourites yet; a tap on the card body opens the lesson, the star is a separate button', eval: `
      location.hash = '#/lessons'; ${wait(1200)}
      const card = document.querySelector('.lesson-item[data-lesson-id="day3-tfng"]'); card.scrollIntoView({ block: 'center' }); ${wait(200)}
      const r = card.getBoundingClientRect(), s = card.querySelector('.fav-btn').getBoundingClientRect();
      const body = document.elementFromPoint(r.left + r.width / 2, r.bottom - 8);
      const onStar = document.elementFromPoint(s.left + s.width / 2, s.top + s.height / 2);
      return ${state} + '\\n  card body hits: ' + body.tagName + '.' + body.className + ' -> ' + body.getAttribute('href') + ' | star hits: ' + onStar.className + ' "' + onStar.getAttribute('aria-label') + '"';`
  },
  { name: 'star two pages', eval: `${star('day3-tfng')} ${star('tfng-rules')} return ${state};`, shot: 'lessons15-1-starred' },
  { name: 'Favourites filter', eval: `${pick('Favourites', '★')} return ${state};` },
  { name: 'unstar one while the filter is on', eval: `{ const b = document.querySelector('.lesson-item[data-lesson-id="tfng-rules"] .fav-btn'); b.click(); ${wait(700)} } return ${state};` },
  { name: 'reload: kept by the server', eval: `location.reload();`, wait: 2500 },
  { name: 'after the reload', eval: `${wait(400)} return ${state};` },
  {
    name: 'lesson page: star shown, remove it there', eval: `
      ${pick('Favourites', 'All')}
      document.querySelector('.lesson-item[data-lesson-id="day3-tfng"] .lesson-link').click(); ${wait(1200)}
      const b = document.querySelector('.lesson-title-row .fav-btn');
      const before = 'on lesson page ' + location.hash + ': star ' + b.textContent + ' "' + b.getAttribute('aria-label') + '"';
      b.click(); ${wait(700)}
      return before + ' -> after click: ' + b.textContent + ' "' + b.getAttribute('aria-label') + '"';`, shot: 'lessons15-2-lesson-page'
  },
  { name: 'back on the list: no favourites left', eval: `location.hash = '#/lessons'; ${wait(1200)} return ${state};` },
  {
    name: 'phone: star again, the card and the star fit', viewport: [390, 844], eval: `
      ${wait(400)} ${star('day16-reading-baseline')}
      return ${state} + '\\n  width ' + document.documentElement.scrollWidth + '/' + innerWidth;`, shot: 'lessons15-3-phone'
  }
];
