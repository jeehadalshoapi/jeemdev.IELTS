// Phase 19 check: the Claude connection card on the Settings page (status, last used, address, Disconnect),
// no card left on the Tests page, phone layout. Run `node scripts/e2e/mcp-connect.mjs http://localhost:3000` first
// (and one /mcp call with its token) so the card shows a connection with a "last used" date.
const PASSWORD = process.env.E2E_PASSWORD || 'ielts-dev';
const wait = ms => `await new Promise(r => setTimeout(r, ${ms}));`;
const card = `(document.querySelector('.settings-page .connector-card')?.innerText.replace(/\\n+/g, ' ¶ ') ?? '(no card)')`;

module.exports = [
  { name: 'log in', viewport: [1400, 900], eval: `${wait(500)} document.getElementById('password').value = ${JSON.stringify(PASSWORD)}; document.getElementById('login-form').requestSubmit();`, wait: 2500 },
  { name: 'Settings: connection card', eval: `location.hash = '#/settings'; ${wait(1200)} return ${card};`, shot: 'settings19-1-connected' },
  { name: 'Tests page: no connection card', eval: `location.hash = '#/tests'; ${wait(1000)} return 'cards on Tests: ' + document.querySelectorAll('.connector-card').length;` },
  {
    name: 'Disconnect (confirm)', eval: `
      location.hash = '#/settings'; ${wait(1200)}
      [...document.querySelectorAll('.connector-card button')].find(b => b.textContent === 'Disconnect').click(); ${wait(400)}
      [...document.querySelectorAll('.modal-actions button')].find(b => b.textContent === 'Disconnect').click(); ${wait(1200)}
      return ${card};`, shot: 'settings19-2-disconnected'
  },
  { name: 'phone', viewport: [390, 844], eval: `location.reload();`, wait: 2500 },
  { name: 'phone width', eval: `document.querySelector('.connector-card').scrollIntoView(); return 'width ' + document.documentElement.scrollWidth + '/' + innerWidth;`, shot: 'settings19-3-phone' }
];
