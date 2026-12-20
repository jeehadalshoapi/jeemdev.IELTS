// Site links in lesson text ([text](#/route)): rendered as links, and a click opens the page.
const PASSWORD = process.env.E2E_PASSWORD || 'ielts-dev';
const wait = ms => `await new Promise(r => setTimeout(r, ${ms}));`;
module.exports = [
  { name: 'log in', viewport: [1200, 800], eval: `document.getElementById('password').value = ${JSON.stringify(PASSWORD)}; document.getElementById('login-form').requestSubmit();`, wait: 2500 },
  { name: 'the link on Start here', eval: `location.hash = '#/lesson/start-here'; ${wait(1200)} const a = document.querySelector('.lesson-md a'); return a ? a.outerHTML : 'NO LINK';` },
  { name: 'click it', eval: `document.querySelector('.lesson-md a').click(); ${wait(1200)} return location.hash + ' | ' + document.querySelector('.app-header small')?.textContent;` }
];
