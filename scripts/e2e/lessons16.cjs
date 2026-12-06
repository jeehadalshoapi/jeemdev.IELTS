// Phase 16 check: lesson folders — make a folder from the folder bar, put lessons in folders from the card (📁) and
// from the lesson page, a lesson in two folders, open a folder, rename + recolour, duplicate name refused, delete
// (lessons stay), kept after a reload, phone. Uses the lessons from prepare-db.ts (fresh DB: no folders yet).
const PASSWORD = process.env.E2E_PASSWORD || 'ielts-dev';
const wait = ms => `await new Promise(r => setTimeout(r, ${ms}));`;
const btn = (sel, text) => `{ const b = [...document.querySelectorAll('${sel}')].find(x => x.offsetParent !== null && x.textContent.includes(${JSON.stringify(text)})); if (!b) return 'NOT FOUND: ${sel} ${text}'; b.click(); ${wait(500)} }`;
const type = (sel, v) => `{ const i = document.querySelector('${sel}'); i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event('input', { bubbles: true })); }`;
const tick = name => `{ const c = [...document.querySelectorAll('.folder-choice')].find(x => x.textContent.includes(${JSON.stringify(name)})); if (!c) return 'NOT FOUND: choice ${name}'; c.querySelector('input').click(); }`;
const cardFolders = id => `{ const b = document.querySelector('.dash-section .lesson-item[data-lesson-id="${id}"] .folder-btn'); if (!b) return 'NOT FOUND: 📁 ${id}'; b.click(); ${wait(500)} }`;
const bar = `('folders: ' + [...document.querySelectorAll('.folder-tab')].map(t => (t.classList.contains('on') ? '[' + t.textContent.trim() + ']' : t.textContent.trim())).join(' | ')
  + (document.querySelector('.folder-head') ? '\\n  head: ' + document.querySelector('.folder-head').innerText.replace(/\\s+/g, ' ') : '')
  + '\\n  url ' + location.hash + ' | ' + document.querySelector('.lesson-count').innerText.replace(/\\s+/g, ' ')
  + '\\n  cards: ' + [...document.querySelectorAll('.dash-section:not(.fav-section) .lesson-item')].map(i => i.dataset.lessonId + ([...i.querySelectorAll('.lesson-item-folders .folder-chip')].map(c => ' {' + c.textContent.trim() + '}').join('')) + (i.classList.contains('has-folder') ? ' stripe=' + getComputedStyle(i).borderLeftColor : '')).join(', '))`;

module.exports = [
  { name: 'log in', viewport: [1400, 900], eval: `document.getElementById('password').value = ${JSON.stringify(PASSWORD)}; document.getElementById('login-form').requestSubmit();`, wait: 2500 },
  { name: 'no folders yet', eval: `location.hash = '#/lessons'; ${wait(1200)} return ${bar};` },
  {
    name: 'make "Reading traps" from the folder bar', eval: `
      ${btn('.folder-tab', 'New folder')}
      const title = document.querySelector('.modal h3').textContent;
      ${type('.folder-form input', 'Reading traps')}
      ${btn('.modal-actions .btn', 'Create folder')} ${wait(400)}
      return 'dialog: ' + title + '\\n' + ${bar};`, shot: 'lessons16-1-new-folder'
  },
  {
    name: 'card 📁: tick Reading traps, make "Exam week" in the dialog, save', eval: `
      ${btn('.folder-tab', 'All lessons')}
      ${cardFolders('day3-tfng')}
      const choices = [...document.querySelectorAll('.folder-choice')].map(c => c.textContent.trim()).join(' / ');
      ${tick('Reading traps')}
      ${type('.folder-new input', 'Exam week')} ${btn('.folder-new .btn', 'Add')}
      const after = [...document.querySelectorAll('.folder-choice')].map(c => (c.querySelector('input').checked ? '☑ ' : '☐ ') + c.textContent.trim()).join(' / ');
      ${btn('.modal-actions .btn', 'Save')} ${wait(400)}
      return 'choices: ' + choices + ' -> ' + after + '\\n' + ${bar};`, shot: 'lessons16-2-dialog'
  },
  {
    name: 'a reference page into Exam week', eval: `
      ${cardFolders('tfng-rules')} ${tick('Exam week')} ${btn('.modal-actions .btn', 'Save')} ${wait(400)}
      return ${bar};`
  },
  { name: 'open the Exam week folder', eval: `${btn('.folder-tab', 'Exam week')} return ${bar};`, shot: 'lessons16-3-folder' },
  {
    name: 'rename + recolour; a duplicate name is refused', eval: `
      ${btn('.folder-head .btn', 'Rename')}
      ${type('.folder-form input', 'reading TRAPS')} ${btn('.modal-actions .btn', 'Save')}
      const dup = document.querySelector('.modal .form-error')?.textContent ?? '(no error)';
      ${type('.folder-form input', 'Last week')}
      document.querySelector('.swatch[aria-label="Red"]').click();
      ${btn('.modal-actions .btn', 'Save')} ${wait(400)}
      return 'duplicate: ' + dup + '\\n' + ${bar};`
  },
  { name: 'reload: kept on the server', eval: `location.reload();`, wait: 2500 },
  { name: 'after the reload', eval: `${wait(400)} return ${bar};` },
  {
    name: 'lesson page: chips, take it out of Reading traps', eval: `
      location.hash = '#/lesson/day3-tfng'; ${wait(1200)}
      const before = [...document.querySelectorAll('.lesson-folder-row .folder-chip')].map(c => c.textContent.trim()).join(', ');
      ${btn('.lesson-folder-btn', 'Folders')} ${tick('Reading traps')} ${btn('.modal-actions .btn', 'Save')} ${wait(300)}
      return 'before: ' + before + ' | after: ' + [...document.querySelectorAll('.lesson-folder-row .folder-chip')].map(c => c.textContent.trim()).join(', ')
        + ' | chip link: ' + document.querySelector('.lesson-folder-row a.folder-link')?.getAttribute('href')?.replace(/[0-9a-f-]{36}/, '<id>');`, shot: 'lessons16-4-lesson-page'
  },
  {
    name: 'delete the Last week folder: lessons stay', eval: `
      location.hash = '#/lessons'; ${wait(1200)}
      ${btn('.folder-tab', 'Last week')} ${btn('.folder-head .btn', 'Delete folder')}
      const msg = document.querySelector('.modal-body').innerText;
      ${btn('.modal-actions .btn', 'Delete folder')} ${wait(500)}
      return 'confirm: ' + msg + '\\n' + ${bar} + '\\n  all pages still there: ' + document.querySelectorAll('.dash-section .lesson-item').length;`
  },
  {
    name: 'phone: folder bar and dialog', viewport: [390, 844], eval: `
      location.hash = '#/lessons'; ${wait(1000)} ${cardFolders('day16-reading-baseline')}
      return 'width ' + document.documentElement.scrollWidth + '/' + innerWidth + ' | dialog choices: ' + document.querySelectorAll('.folder-choice').length;`, shot: 'lessons16-5-phone'
  }
];
