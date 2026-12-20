// Phase 17 check (spec v1 §2–3): the Lessons page in sections (pinned Start here first, guides in their manual order,
// "Not sorted yet", Course history folded with groups), hidden pages not shown, search across folded sections,
// "Show archive", an archived page with its "Replaced by" banner and Restore, and the phone layout.
const PASSWORD = process.env.E2E_PASSWORD || 'ielts-dev';
const wait = ms => `await new Promise(r => setTimeout(r, ${ms}));`;
const state = `(document.querySelector('.lesson-count').innerText.replace(/\\s+/g, ' ') + ' | url ' + location.hash
  + '\\n  ' + [...document.querySelectorAll('.page > div > details.lesson-block, .page > div > section.dash-section')].map(s =>
      (s.tagName === 'DETAILS' ? (s.open ? '▾ ' : '▸ ') : '  ') + s.querySelector('.section-title').innerText.replace(/\\s+/g, ' ')
      + ' [' + [...s.querySelectorAll('.lesson-day-title, .lesson-item')].map(i => i.classList.contains('lesson-day-title') ? '«' + i.textContent + '»' : i.dataset.lessonId + (i.classList.contains('is-pinned') ? '📌' : '')).join(', ') + ']').join('\\n  ')
  + '\\n  hidden page shown: ' + !!document.querySelector('[data-lesson-id="ref-site-organization"]')
  + ' | folder UI: ' + !!document.querySelector('.folder-bar, .folder-btn, .lesson-filters'))`;

module.exports = [
  { name: 'log in', viewport: [1400, 900], eval: `document.getElementById('password').value = ${JSON.stringify(PASSWORD)}; document.getElementById('login-form').requestSubmit();`, wait: 2500 },
  { name: 'sections in order; Course history folded', eval: `location.hash = '#/lessons'; ${wait(1200)} return ${state};`, shot: 'lessons17-1-sections' },
  {
    name: 'open Course history: groups as sub-headings; fold Review guides', eval: `
      document.querySelector('.block-history > summary').click(); ${wait(300)}
      document.querySelector('.block-guides > summary').click(); ${wait(300)}
      return ${state};`, shot: 'lessons17-2-history-open'
  },
  { name: 'a star keeps the folds as they are', eval: `document.querySelector('.block-history .lesson-item[data-lesson-id="day3-tfng"] .fav-btn').click(); ${wait(800)} return ${state};` },
  { name: 'search finds a page inside a folded section; hidden page never', eval: `const s = document.querySelector('.lesson-search'); s.value = 'speaking'; s.dispatchEvent(new Event('input')); ${wait(300)} const a = ${state}; const hits = [...document.querySelectorAll('.lesson-item')].map(i => i.dataset.lessonId).join(', '); s.value = 'organised'; s.dispatchEvent(new Event('input')); ${wait(300)} return a + ' hits: ' + hits + '\\n  search "organised": ' + document.querySelector('.lesson-count').innerText;` },
  {
    name: 'clear search, Show archive', eval: `
      document.querySelector('.lesson-count button').click(); ${wait(300)}
      document.querySelector('.archive-toggle').click(); ${wait(400)}
      const arch = document.querySelector('.archive-block');
      return location.hash + ' | archive: ' + [...arch.querySelectorAll('.lesson-item')].map(i => i.dataset.lessonId + ' — ' + [...i.querySelectorAll('.lesson-item-date')].map(x => x.textContent).join(' / ')).join(', ');`, shot: 'lessons17-3-archive'
  },
  {
    name: 'open the archived page: banner with Replaced by, Restore', eval: `
      document.querySelector('.archive-block .lesson-link').click(); ${wait(1200)}
      const b = document.querySelector('.archived-banner');
      return location.hash + ' | banner: ' + (b ? b.innerText.replace(/\\s+/g, ' ') : 'NONE') + ' | link → ' + b?.querySelector('a')?.getAttribute('href') + ' | back → ' + document.querySelector('.back-link').getAttribute('href');`, shot: 'lessons17-4-archived-page'
  },
  { name: 'Restore', eval: `document.querySelector('.archived-banner button').click(); ${wait(900)} return 'banner after restore: ' + !!document.querySelector('.archived-banner') + ' | toast: ' + (document.querySelector('.toast')?.textContent ?? '');` },
  { name: 'back on the list: the page is in Course history again, archive empty', eval: `location.hash = '#/lessons'; ${wait(1200)} document.querySelector('.block-history > summary').click(); ${wait(300)} return ${state} + '\\n  archive toggle: ' + !!document.querySelector('.archive-toggle');` },
  { name: 'a normal lesson page: section + group badges, no banner, no folder button', eval: `location.hash = '#/lesson/day23-band-6-7-8'; ${wait(1200)} return [...document.querySelectorAll('.lesson-head .badge, .lesson-head .day-pill')].map(b => b.textContent).join(' | ') + ' | banner ' + !!document.querySelector('.archived-banner') + ' | folders ' + !!document.querySelector('.lesson-folder-btn');` },
  { name: 'phone', viewport: [390, 844], eval: `location.hash = '#/lessons'; ${wait(1200)} return ${state} + '\\n  width ' + document.documentElement.scrollWidth + '/' + innerWidth;`, shot: 'lessons17-5-phone' }
];
