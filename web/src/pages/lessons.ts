/* Lessons (Phase 8, ielts-site-spec.md item 1): reference pages first, then lessons grouped by week and day.
 * Phase 14: search + filters (show, skill, when, study week, day range, sort), kept in the address.
 * Phase 15: ★ favourites (stored on the server, so every device sees them): a star on each card and on the lesson page,
 * a Favourites filter, and a ★ Favourites section at the top while no filter is on.
 * Phase 16: the owner's folders (a lesson can be in several): a folder bar, 📁 on each card and on the lesson page,
 * a coloured stripe and chips on the cards. */
import { FOLDER_COLORS, LESSON_SKILLS, type LessonFolder, type LessonSection, type LessonSummary, type LessonView } from '@ielts/shared';
import { api } from '../lib/api';
import { confirmDialog, toast } from '../lib/ui';
import { el } from '../lib/dom';
import { fmtDate } from '../lib/format';
import { inlineMd, mdRich } from '../lib/markup';
import { appHeader, SKILL_ICON } from './common';
import { chooseFoldersDialog, editFolderDialog, folderChip } from './folders';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const skillTag = (s: string | null) => (s ? el('span', { class: `badge badge-${s}` }, `${(SKILL_ICON as Record<string, string>)[s] ?? ''} ${cap(s)}`.trim()) : null);

/* ---------- the list: filters live in the address (#/lessons?show=lesson&skill=reading&when=7&sort=old) ---------- */

type Show = 'all' | 'lesson' | 'reference';
type Sort = 'new' | 'old' | 'az';
interface LessonFilter { folder: string | null; show: Show; fav: boolean; skill: string | null; week: string | null; when: number; from: number | null; to: number | null; sort: Sort }

const WHEN: Array<[number, string]> = [[0, 'Any time'], [1, 'Today'], [7, 'Last 7 days'], [30, 'Last 30 days']];
const SORTS: Array<[Sort, string]> = [['new', 'Newest first'], ['old', 'Oldest first'], ['az', 'A–Z']];
const DAY_MS = 86400_000;

const localIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** the date that counts for "when": the plan date of a lesson's day, else the day it was added; a reference page: its last update */
const whenOf = (l: LessonSummary) => (l.kind === 'reference' ? localIso(new Date(l.updatedAt)) : l.date ?? localIso(new Date(l.createdAt)));
const shortDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const ageDays = (iso: string) => (Date.now() - new Date(iso).getTime()) / DAY_MS;

function readLessonFilter(): LessonFilter {
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const num = (k: string) => { const v = q.get(k); return v && /^\d{1,3}$/.test(v) ? Number(v) : null; };
  const show = q.get('show'), sort = q.get('sort'), when = Number(q.get('when'));
  return {
    folder: q.get('folder'),
    show: show === 'lesson' || show === 'reference' ? show : 'all',
    fav: q.get('fav') === '1',
    skill: q.get('skill'), week: q.get('week'),
    when: WHEN.some(([d]) => d === when) ? when : 0,
    from: num('from'), to: num('to'),
    sort: sort === 'old' || sort === 'az' ? sort : 'new'
  };
}

function writeLessonFilter(f: LessonFilter): void {
  const q = new URLSearchParams();
  if (f.folder) q.set('folder', f.folder);
  if (f.show !== 'all') q.set('show', f.show);
  if (f.fav) q.set('fav', '1');
  if (f.skill) q.set('skill', f.skill);
  if (f.week) q.set('week', f.week);
  if (f.when) q.set('when', String(f.when));
  if (f.from !== null) q.set('from', String(f.from));
  if (f.to !== null) q.set('to', String(f.to));
  if (f.sort !== 'new') q.set('sort', f.sort);
  const s = q.toString();
  history.replaceState(null, '', `#/lessons${s ? `?${s}` : ''}`);
}

/** ☆ / ★: saves at once (the star changes first, and goes back if the server refuses) */
function favButton(id: string, on: boolean, changed: (on: boolean) => void): HTMLButtonElement {
  const label = (v: boolean) => (v ? 'Remove from favourites' : 'Add to favourites');
  const b = el('button', { type: 'button', class: `fav-btn${on ? ' on' : ''}`, 'aria-pressed': String(on), 'aria-label': label(on), title: label(on) }, on ? '★' : '☆');
  b.addEventListener('click', async e => {
    e.preventDefault();
    e.stopPropagation();
    const next = b.getAttribute('aria-pressed') !== 'true';
    const show = (v: boolean) => { b.textContent = v ? '★' : '☆'; b.classList.toggle('on', v); b.setAttribute('aria-pressed', String(v)); b.setAttribute('aria-label', label(v)); b.title = label(v); };
    show(next);
    b.disabled = true;
    try {
      await api(`/lessons/${encodeURIComponent(id)}/favorite`, { method: 'PUT', body: { favorite: next } });
      changed(next);
    } catch {
      show(!next);
      toast('Could not save the star. Check your connection.', 'err');
    } finally {
      b.disabled = false;
    }
  });
  return b;
}

export async function mountLessons(root: HTMLElement): Promise<void> {
  const [list, folders] = await Promise.all([api<LessonSummary[]>('/lessons'), api<LessonFolder[]>('/lesson-folders')]);
  const page = el('div', { class: 'page' });
  root.append(appHeader('Lessons'), page);
  if (!list.length) {
    page.appendChild(el('div', { class: 'empty' }, el('h3', null, 'No lessons yet'),
      el('p', null, 'Ask Claude in claude.ai to put a lesson or a reference page on your site (for example the Day 23 lesson, or the Task 2 method).')));
    return;
  }
  const f = readLessonFilter();
  const skills = LESSON_SKILLS.filter(s => list.some(l => l.skill === s));
  const weeks = [...new Set(list.filter(l => l.kind === 'lesson' && l.week).map(l => l.week!))]
    .sort((a, b) => Math.min(...list.filter(l => l.week === a && l.day !== null).map(l => l.day!)) - Math.min(...list.filter(l => l.week === b && l.day !== null).map(l => l.day!)));
  if (f.skill && !skills.includes(f.skill as (typeof LESSON_SKILLS)[number])) f.skill = null;
  if (f.week && !weeks.includes(f.week)) f.week = null;
  if (f.folder && !folders.some(x => x.id === f.folder)) f.folder = null;

  const search = el('input', { class: 'input lesson-search', type: 'search', placeholder: 'Search lessons…', 'aria-label': 'Search lessons' });
  const dayInput = (v: number | null, label: string) => el('input', { class: 'input day-input', type: 'text', inputmode: 'numeric', maxlength: '3', placeholder: label === 'From day' ? 'from' : 'to', 'aria-label': label, value: v === null ? '' : String(v) });
  const fromIn = dayInput(f.from, 'From day'), toIn = dayInput(f.to, 'To day');
  const filters = el('div', { class: 'filter-row lesson-filters', id: 'lesson-filters' });
  // on a phone the filters fold away behind this button (CSS shows it below 560px)
  const toggle = el('button', { type: 'button', class: 'btn btn-sm filters-toggle', 'aria-expanded': 'false', 'aria-controls': 'lesson-filters', onclick: () => {
    const open = filters.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(open));
  } });
  const status = el('p', { class: 'lesson-count muted', role: 'status' });
  const body = el('div');
  const folderBar = el('div', { class: 'folder-bar', role: 'group', 'aria-label': 'Folders' });
  page.append(el('div', { class: 'toolbar' }, search, toggle), folderBar, filters, status, body);

  /* ---------- folders ---------- */
  const inFolder = (id: string) => list.filter(l => l.folders.includes(id)).length;
  const folderOf = (id: string) => folders.find(x => x.id === id);
  function drawFolders() {
    const chip = (id: string | null, label: HTMLElement | string, extraClass = '') => el('button', {
      type: 'button', class: `folder-tab${extraClass}${f.folder === id ? ' on' : ''}`, 'aria-pressed': String(f.folder === id),
      onclick: () => { f.folder = f.folder === id ? null : id; changed(); }
    }, label);
    const current = f.folder ? folderOf(f.folder) : undefined;
    folderBar.replaceChildren(
      el('div', { class: 'folder-tabs' },
        chip(null, `📚 All lessons`),
        folders.map(x => chip(x.id, folderChip(x, ` ${inFolder(x.id)}`), ` fc-${x.color}`)),
        el('button', { type: 'button', class: 'folder-tab folder-add', onclick: async () => {
          const made = await editFolderDialog(undefined, nextColor());
          if (made) { folders.push(made); f.folder = made.id; changed(); toast(`Folder "${made.name}" made. Use 📁 on a lesson to put it in.`, 'ok', 3600); }
        } }, '+ New folder')),
      current ? el('div', { class: 'folder-head' },
        el('span', { class: 'muted' }, inFolder(current.id) ? `${inFolder(current.id)} in this folder` : 'Empty: use 📁 on a lesson to add it here.'),
        el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: async () => {
          const saved = await editFolderDialog(current);
          if (saved) { Object.assign(current, saved); changed(); }
        } }, '✎ Rename / colour'),
        el('button', { type: 'button', class: 'btn btn-ghost btn-sm btn-discard', onclick: async () => {
          const ok = await confirmDialog(el('p', null, `Delete the folder "${current.name}"? The ${inFolder(current.id)} lesson(s) in it stay on the Lessons page.`), { title: 'Delete folder', ok: 'Delete folder', danger: true });
          if (!ok) return;
          try {
            await api(`/lesson-folders/${current.id}`, { method: 'DELETE' });
          } catch { toast('Could not delete the folder. Check your connection.', 'err'); return; }
          folders.splice(folders.indexOf(current), 1);
          for (const l of list) l.folders = l.folders.filter(x => x !== current.id);
          f.folder = null;
          changed();
        } }, '🗑 Delete folder')) : '');
  }
  const nextColor = () => { const used = new Set(folders.map(x => x.color)); return FOLDER_COLORS.find(c => !used.has(c)); };
  async function pickFolders(l: LessonSummary) {
    const ids = await chooseFoldersDialog(l, l.folders, folders);
    if (ids) { l.folders = ids; toast('Folders saved.', 'ok'); }
    changed(); // a folder may have been made in the dialog
  }

  const counts = (show: Show) => list.filter(l => show === 'all' || l.kind === show).length;
  const seg = <T>(label: string, items: Array<[T, string]>, cur: T, set: (v: T) => void) => el('div', { class: 'filter' },
    el('span', { class: 'filter-label' }, label),
    el('div', { class: 'seg', role: 'group', 'aria-label': label }, items.map(([v, text]) => el('button', {
      type: 'button', class: `seg-btn${cur === v ? ' on' : ''}`, 'aria-pressed': String(cur === v), onclick: () => { set(v); changed(); }
    }, text))));

  function drawFilters() {
    filters.replaceChildren(
      seg<Show>('Show', [['all', `All (${counts('all')})`], ['lesson', `Lessons (${counts('lesson')})`], ['reference', `Reference (${counts('reference')})`]], f.show, v => { f.show = v; }),
      seg<boolean>('Favourites', [[false, 'All'], [true, `★ Favourites (${list.filter(l => l.favorite).length})`]], f.fav, v => { f.fav = v; }),
      seg<string | null>('Skill', [[null, 'All'], ...skills.map(s => [s, cap(s)] as [string, string])], f.skill, v => { f.skill = v; }),
      seg<number>('When', WHEN, f.when, v => { f.when = v; }),
      f.show !== 'reference' && weeks.length > 1 ? seg<string | null>('Study week', [[null, 'All'], ...weeks.map(w => [w, cap(w)] as [string, string])], f.week, v => { f.week = v; }) : '',
      f.show !== 'reference' ? el('div', { class: 'filter' }, el('span', { class: 'filter-label' }, 'Days'), el('div', { class: 'day-range' }, fromIn, el('span', { class: 'muted' }, '–'), toIn)) : '',
      seg<Sort>('Sort', SORTS, f.sort, v => { f.sort = v; }));
  }

  const item = (l: LessonSummary) => {
    const fresh = ageDays(l.createdAt) <= 3 ? el('span', { class: 'pill-new' }, 'New')
      : ageDays(l.updatedAt) <= 3 ? el('span', { class: 'pill-new updated' }, 'Updated') : null;
    const when = l.kind === 'reference' ? `Updated ${shortDate(localIso(new Date(l.updatedAt)))}` : l.date ? shortDate(l.date) : null;
    // the title link covers the whole card (CSS), so the star can be a real button on top of it
    const mine = l.folders.map(folderOf).filter((x): x is LessonFolder => !!x);
    return el('div', { class: `lesson-item${l.favorite ? ' is-fav' : ''}${mine.length ? ` has-folder fc-${mine[0]!.color}` : ''}`, 'data-lesson-id': l.id },
      favButton(l.id, l.favorite, on => { l.favorite = on; drawFilters(); draw(); }),
      el('button', { type: 'button', class: 'folder-btn', title: 'Put in a folder', 'aria-label': `Folders for ${l.title}`, onclick: (e: Event) => { e.stopPropagation(); void pickFolders(l); } }, '📁'),
      el('div', { class: 'lesson-item-top' }, l.day !== null ? el('span', { class: 'day-pill' }, `Day ${l.day}`) : null,
        el('a', { class: 'lesson-link', href: `#/lesson/${encodeURIComponent(l.id)}` }, el('b', null, l.title)), skillTag(l.skill), fresh),
      l.summary ? el('div', { class: 'muted lesson-item-sum' }, l.summary) : null,
      when ? el('div', { class: 'lesson-item-date' }, when) : null,
      mine.length ? el('div', { class: 'lesson-item-folders' }, mine.map(x => folderChip(x))) : null);
  };

  function matches(l: LessonSummary): boolean {
    const q = search.value.trim().toLowerCase();
    if (q && !`${l.title} ${l.summary ?? ''} ${l.week ?? ''} ${l.skill ?? ''} day ${l.day ?? ''}`.toLowerCase().includes(q)) return false;
    if (f.show !== 'all' && l.kind !== f.show) return false;
    if (f.fav && !l.favorite) return false;
    if (f.folder && !l.folders.includes(f.folder)) return false;
    if (f.skill && l.skill !== f.skill) return false;
    if (f.when) {
      const since = localIso(new Date(Date.now() - (f.when - 1) * DAY_MS));
      if (whenOf(l) < since) return false;
    }
    // a study week and a day range pick lessons; reference pages have neither
    if ((f.week || f.from !== null || f.to !== null) && l.kind === 'reference') return false;
    if (f.week && l.week !== f.week) return false;
    if (f.from !== null && (l.day === null || l.day < f.from)) return false;
    if (f.to !== null && (l.day === null || l.day > f.to)) return false;
    return true;
  }

  function draw() {
    const shown = list.filter(matches);
    const dir = f.sort === 'old' ? 1 : -1;
    const byWhen = (a: LessonSummary, b: LessonSummary) => dir * (whenOf(a).localeCompare(whenOf(b)) || ((a.day ?? 0) - (b.day ?? 0)) || a.title.localeCompare(b.title));
    const byTitle = (a: LessonSummary, b: LessonSummary) => a.title.localeCompare(b.title, 'en', { numeric: true });
    const refs = shown.filter(l => l.kind === 'reference').sort(f.sort === 'az' ? byTitle : byWhen);
    const lessons = shown.filter(l => l.kind === 'lesson');
    const active = f.folder || f.show !== 'all' || f.fav || f.skill || f.week || f.when || f.from !== null || f.to !== null || search.value.trim();
    const n = [f.show !== 'all', f.fav, f.skill, f.week, f.when, f.from !== null || f.to !== null, f.sort !== 'new'].filter(Boolean).length;
    toggle.textContent = n ? `⚙ Filters (${n})` : '⚙ Filters';
    status.replaceChildren(active ? `Showing ${shown.length} of ${list.length}` : `${list.length} pages`,
      active ? el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => {
        Object.assign(f, { folder: null, show: 'all', fav: false, skill: null, week: null, when: 0, from: null, to: null });
        search.value = ''; fromIn.value = ''; toIn.value = '';
        changed();
      } }, '✕ Clear filters') : '');

    const sections: HTMLElement[] = [];
    // quick access: the starred pages first, while nothing is filtered (they also stay in their own place below)
    const favs = list.filter(l => l.favorite).sort(f.sort === 'az' ? byTitle : byWhen);
    if (!active && favs.length) sections.push(el('section', { class: 'dash-section fav-section' }, el('h2', { class: 'section-title' }, '★ Favourites'), el('div', { class: 'lesson-grid' }, favs.map(item))));
    if (refs.length) sections.push(el('section', { class: 'dash-section' }, el('h2', { class: 'section-title' }, '📌 Reference'), el('div', { class: 'lesson-grid' }, refs.map(item))));
    if (f.sort === 'az') {
      if (lessons.length) sections.push(el('section', { class: 'dash-section' }, el('h2', { class: 'section-title' }, 'Lessons'), el('div', { class: 'lesson-grid' }, [...lessons].sort(byTitle).map(item))));
    } else {
      // weeks in time order (newest or oldest first), days inside them the same way
      const weeksOf = new Map<string, LessonSummary[]>();
      for (const l of [...lessons].sort(byWhen)) { const w = l.week ? `${cap(l.week)} week` : 'Other lessons'; weeksOf.set(w, [...(weeksOf.get(w) ?? []), l]); }
      for (const [w, ls] of weeksOf) {
        const days = new Map<string, LessonSummary[]>();
        for (const l of ls) { const d = l.day !== null ? `Day ${l.day}${l.date ? ` · ${shortDate(l.date)}` : ''}` : 'No day'; days.set(d, [...(days.get(d) ?? []), l]); }
        sections.push(el('section', { class: 'dash-section' }, el('h2', { class: 'section-title' }, w),
          [...days.entries()].map(([d, dl]) => el('div', { class: 'lesson-day' }, el('h3', { class: 'lesson-day-title' }, d), el('div', { class: 'lesson-grid' }, dl.map(item))))));
      }
    }
    body.replaceChildren(...(sections.length ? sections : [f.folder && !inFolder(f.folder)
      ? el('div', { class: 'empty' }, el('h3', null, 'This folder is empty'), el('p', null, 'Open 📚 All lessons and tap 📁 on a lesson to put it here.'))
      : el('div', { class: 'empty' }, el('h3', null, 'Nothing matches'), el('p', null, 'Try another filter, or clear them.'))]));
  }

  function changed() { writeLessonFilter(f); drawFolders(); drawFilters(); draw(); }
  const readDays = () => {
    const n = (i: HTMLInputElement) => { const v = i.value.replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 0x660)).replace(/\D/g, ''); return v ? Number(v) : null; };
    f.from = n(fromIn); f.to = n(toIn);
    writeLessonFilter(f); draw();
  };
  fromIn.addEventListener('input', readDays);
  toIn.addEventListener('input', readDays);
  search.addEventListener('input', draw);
  drawFolders();
  drawFilters();
  draw();
}

function section(s: LessonSection): HTMLElement {
  return el('section', { class: 'lesson-section' },
    s.heading ? el('h2', null, s.heading) : null,
    s.markdown ? el('div', { class: 'lesson-md', html: mdRich(s.markdown) }) : null,
    s.table ? el('div', { class: 'table-wrap lesson-table' }, el('table', { class: 'table' },
      el('thead', null, el('tr', null, s.table.header.map(h => el('th', { html: inlineMd(h) })))),
      el('tbody', null, s.table.rows.map(r => el('tr', null, s.table!.header.map((_, i) => el('td', { html: inlineMd(r[i] ?? '') }))))))) : null,
    s.examples ? el('div', { class: 'lesson-examples' }, s.examples.map(x => el('div', { class: 'lesson-example' },
      x.label ? el('div', { class: 'lesson-example-label' }, x.label) : null,
      el('div', { class: 'essay', html: mdRich(x.text) }),
      x.notes?.length ? el('ul', { class: 'lesson-notes' }, x.notes.map(n => el('li', { html: inlineMd(n) }))) : null))) : null,
    s.tip ? el('div', { class: 'lesson-tip', html: mdRich(s.tip) }) : null);
}

export async function mountLesson(root: HTMLElement, id: string): Promise<void> {
  const [v, folders] = await Promise.all([api<LessonView>(`/lessons/${encodeURIComponent(id)}`), api<LessonFolder[]>('/lesson-folders')]);
  const l = v.lesson;
  const chips = el('div', { class: 'lesson-item-folders' });
  let mine = [...v.folders];
  const drawChips = () => chips.replaceChildren(...folders.filter(x => mine.includes(x.id)).map(x => el('a', { href: `#/lessons?folder=${x.id}`, class: 'folder-link' }, folderChip(x))));
  drawChips();
  const folderButton = el('button', { type: 'button', class: 'btn btn-sm lesson-folder-btn', onclick: async () => {
    const ids = await chooseFoldersDialog({ id: l.id, title: l.title }, mine, folders);
    if (ids) { mine = ids; drawChips(); toast('Folders saved.', 'ok'); }
  } }, '📁 Folders');
  root.append(appHeader('Lesson', true), el('div', { class: 'page lesson-page' },
    el('a', { class: 'back-link', href: '#/lessons' }, '← All lessons'),
    el('header', { class: 'lesson-head' },
      el('div', { class: 'badges' }, l.day !== undefined ? el('span', { class: 'day-pill' }, `Day ${l.day}`) : null, l.kind === 'reference' ? el('span', { class: 'badge' }, '📌 Reference') : null, skillTag(l.skill ?? null), l.week ? el('span', { class: 'badge' }, `${cap(l.week)} week`) : null),
      el('div', { class: 'lesson-title-row' }, el('h1', null, l.title), favButton(l.id, v.favorite, () => {})),
      el('div', { class: 'lesson-folder-row' }, folderButton, chips),
      l.summary ? el('p', { class: 'lesson-summary' }, l.summary) : null,
      el('small', { class: 'muted' }, `Updated ${fmtDate(v.updatedAt)}`)),
    l.sections.map(section),
    v.tests.length || v.vocabularySets.length ? el('section', { class: 'card lesson-links' },
      el('h3', { class: 'card-title' }, 'Practise this'),
      v.tests.map(t => el('a', { class: 'btn', href: `#/test/${t.id}` }, `▶ ${t.title}${t.status === 'archived' ? ' (archived)' : ''}`)),
      v.vocabularySets.map(s => el('a', { class: 'btn', href: `#/vocab/${encodeURIComponent(s.id)}` }, `🔤 ${s.number !== null ? `Set ${s.number}: ` : ''}${s.theme}`))) : null));
}
