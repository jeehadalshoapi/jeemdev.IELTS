/* Lessons (Phase 8, ielts-site-spec.md item 1).
 * Phase 15: ★ favourites (stored on the server, so every device sees them): a star on each card and on the lesson page,
 * and a ★ Favourites block near the top.
 * Phase 17 (spec v1 §2–3): fixed sections in a fixed order (Start here · Review guides · Writing Workshop · Test reviews ·
 * My progress · Course history), each one folds; Course history is folded at first and has sub-headings (groups).
 * Pinned pages come first. Hidden pages (rules for Claude) are not shown. Archived pages sit behind "Show archive"
 * (#/lessons?archive=1) and open with a "Replaced by" banner and a Restore button. Search looks through every shown page.
 * The Phase 14 filters and the Phase 16 folder bar were removed (the folder data is kept on the server). */
import { LESSON_PLACE_TITLES, LESSON_PLACES, type LessonPlace, type LessonSection, type LessonSummary, type LessonView } from '@ielts/shared';
import { api } from '../lib/api';
import { toast } from '../lib/ui';
import { el } from '../lib/dom';
import { fmtDate } from '../lib/format';
import { inlineMd, mdRich } from '../lib/markup';
import { appHeader, SKILL_ICON } from './common';
import { loadWorkshop, workPanel } from './workshop';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const skillTag = (s: string | null) => (s ? el('span', { class: `badge badge-${s}` }, `${(SKILL_ICON as Record<string, string>)[s] ?? ''} ${cap(s)}`.trim()) : null);

const DAY_MS = 86400_000;
const localIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const shortDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const ageDays = (iso: string) => (Date.now() - new Date(iso).getTime()) / DAY_MS;

/** the sections shown on the page, in order ("unsorted" = pages Claude has not placed yet) */
type Block = Exclude<LessonPlace, 'hidden'> | 'unsorted';
const BLOCKS: Block[] = [...LESSON_PLACES.filter((p): p is Exclude<LessonPlace, 'hidden'> => p !== 'hidden' && p !== 'history'), 'unsorted', 'history'];
const BLOCK_TITLE: Record<Block, string> = { ...(LESSON_PLACE_TITLES as Record<Exclude<LessonPlace, 'hidden'>, string>), unsorted: 'Not sorted yet' };
const BLOCK_ICON: Record<Block, string> = { start: '📌', guides: '📚', workshop: '✍️', reviews: '📝', progress: '📈', history: '🗂', unsorted: '📥' };
/** Course history starts folded (spec §2) */
const FOLDED_AT_FIRST: ReadonlySet<Block> = new Set<Block>(['history']);

const blockOf = (l: LessonSummary): Block | null => (l.section === 'hidden' ? null : l.section ?? 'unsorted');

/**
 * Order inside a section: the manual order first (1, 2, 3 …), then pages without one. Test reviews: newest first;
 * everything else by day, then title.
 */
function compareIn(block: Block) {
  return (a: LessonSummary, b: LessonSummary) => {
    const oa = a.order ?? Infinity, ob = b.order ?? Infinity;
    if (oa !== ob) return oa - ob;
    if (block === 'reviews') return (b.day ?? -1) - (a.day ?? -1) || b.createdAt.localeCompare(a.createdAt);
    return (a.day ?? Infinity) - (b.day ?? Infinity) || a.title.localeCompare(b.title, 'en', { numeric: true });
  };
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
  const all = await api<LessonSummary[]>('/lessons');
  const page = el('div', { class: 'page' });
  root.append(appHeader('Lessons'), page);
  const shown = all.filter(l => !l.archived && blockOf(l) !== null);
  const archived = all.filter(l => l.archived).sort((a, b) => (b.archivedAt ?? '').localeCompare(a.archivedAt ?? ''));
  const titleOf = new Map(all.map(l => [l.id, l.title]));
  if (!shown.length && !archived.length) {
    page.appendChild(el('div', { class: 'empty' }, el('h3', null, 'No lessons yet'),
      el('p', null, 'Ask Claude in claude.ai to put a lesson or a reference page on your site (for example the Day 23 lesson, or the Task 2 method).')));
    return;
  }
  let showArchive = new URLSearchParams(location.hash.split('?')[1] ?? '').get('archive') === '1';
  const search = el('input', { class: 'input lesson-search', type: 'search', placeholder: 'Search lessons…', 'aria-label': 'Search lessons' });
  const status = el('p', { class: 'lesson-count muted', role: 'status' });
  const body = el('div');
  page.append(el('div', { class: 'toolbar' }, search), status, body);
  // a section folded or opened by hand stays that way while the page is open (redraws after a star or a search)
  const folded = new Map<Block, boolean>();

  const item = (l: LessonSummary) => {
    const fresh = ageDays(l.createdAt) <= 3 ? el('span', { class: 'pill-new' }, 'New')
      : ageDays(l.updatedAt) <= 3 ? el('span', { class: 'pill-new updated' }, 'Updated') : null;
    const when = l.archived ? `Archived ${l.archivedAt ? shortDate(localIso(new Date(l.archivedAt))) : ''}`.trim()
      : l.kind === 'reference' ? `Updated ${shortDate(localIso(new Date(l.updatedAt)))}` : l.date ? shortDate(l.date) : null;
    // the title link covers the whole card (CSS), so the star can be a real button on top of it
    return el('div', { class: `lesson-item${l.favorite ? ' is-fav' : ''}${l.pinned ? ' is-pinned' : ''}`, 'data-lesson-id': l.id },
      favButton(l.id, l.favorite, on => { l.favorite = on; draw(); }),
      el('div', { class: 'lesson-item-top' }, l.pinned ? el('span', { class: 'pin', title: 'Pinned' }, '📌') : null, l.day !== null ? el('span', { class: 'day-pill' }, `Day ${l.day}`) : null,
        el('a', { class: 'lesson-link', href: `#/lesson/${encodeURIComponent(l.id)}` }, el('b', null, l.title)), skillTag(l.skill), l.archived ? null : fresh),
      l.summary ? el('div', { class: 'muted lesson-item-sum' }, l.summary) : null,
      l.archived && l.replacedBy ? el('div', { class: 'lesson-item-date' }, `Replaced by → ${titleOf.get(l.replacedBy) ?? l.replacedBy}`) : null,
      when ? el('div', { class: 'lesson-item-date' }, when) : null);
  };

  /** one foldable section; its pages under their group sub-headings (pages without a group first) */
  function sectionBox(block: Block, pages: LessonSummary[]): HTMLElement {
    const groups = new Map<string, LessonSummary[]>();
    for (const l of pages) { const g = l.group ?? ''; groups.set(g, [...(groups.get(g) ?? []), l]); }
    const ungrouped = groups.get('') ?? [];
    groups.delete('');
    const box = el('details', { class: `lesson-block block-${block}`, 'data-block': block },
      el('summary', null, el('h2', { class: 'section-title' }, `${BLOCK_ICON[block]} ${BLOCK_TITLE[block]}`, el('span', { class: 'block-count' }, String(pages.length)))),
      block === 'unsorted' ? el('p', { class: 'muted block-note' }, 'Pages Claude has not put in a section yet.') : null,
      ungrouped.length ? el('div', { class: 'lesson-grid' }, ungrouped.map(item)) : null,
      [...groups.entries()].map(([g, ls]) => el('div', { class: 'lesson-day' }, el('h3', { class: 'lesson-day-title' }, g), el('div', { class: 'lesson-grid' }, ls.map(item)))));
    box.open = !(folded.get(block) ?? FOLDED_AT_FIRST.has(block));
    box.addEventListener('toggle', () => folded.set(block, !box.open));
    return box;
  }

  function matches(l: LessonSummary, q: string): boolean {
    return `${l.title} ${l.summary ?? ''} ${l.week ?? ''} ${l.skill ?? ''} ${l.group ?? ''} day ${l.day ?? ''}`.toLowerCase().includes(q);
  }

  function draw() {
    const q = search.value.trim().toLowerCase();
    if (q) {
      // a search looks through every shown page (folded sections too) and lists the matches in one grid
      const hits = shown.filter(l => matches(l, q)).sort(compareIn('history'));
      status.replaceChildren(`Showing ${hits.length} of ${shown.length}`,
        el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { search.value = ''; draw(); } }, '✕ Clear search'));
      body.replaceChildren(hits.length ? el('div', { class: 'lesson-grid' }, hits.map(item))
        : el('div', { class: 'empty' }, el('h3', null, 'Nothing matches'), el('p', null, 'Try another word.')));
      return;
    }
    status.replaceChildren(`${shown.length} pages`);
    const parts: HTMLElement[] = [];
    // pinned pages (e.g. "Start here") lead the first section, wherever they are filed
    const pinned = shown.filter(l => l.pinned).sort(compareIn('start'));
    for (const block of BLOCKS) {
      const pages = shown.filter(l => !l.pinned && blockOf(l) === block).sort(compareIn(block));
      const list = block === 'start' ? [...pinned, ...pages] : pages;
      if (list.length) parts.push(sectionBox(block, list));
      // quick access to the starred pages, right after Start here
      if (block === 'start') {
        const favs = shown.filter(l => l.favorite).sort((a, b) => a.title.localeCompare(b.title, 'en', { numeric: true }));
        if (favs.length) parts.push(el('section', { class: 'dash-section fav-section' }, el('h2', { class: 'section-title' }, '★ Favourites'), el('div', { class: 'lesson-grid' }, favs.map(item))));
      }
    }
    if (archived.length) {
      const toggle = el('button', { type: 'button', class: 'btn btn-ghost btn-sm archive-toggle', 'aria-expanded': String(showArchive), onclick: () => {
        showArchive = !showArchive;
        history.replaceState(null, '', showArchive ? '#/lessons?archive=1' : '#/lessons');
        draw();
        if (showArchive) document.querySelector('.archive-block')?.scrollIntoView({ block: 'start' });
      } }, showArchive ? `Hide archive (${archived.length})` : `Show archive (${archived.length})`);
      parts.push(el('div', { class: 'archive-row' }, toggle));
      if (showArchive) parts.push(el('section', { class: 'dash-section archive-block' },
        el('h2', { class: 'section-title' }, '🗄 Archive'),
        el('p', { class: 'muted block-note' }, 'Old and duplicate pages. They still open; each one can be restored from its page.'),
        el('div', { class: 'lesson-grid' }, archived.map(item))));
    }
    body.replaceChildren(...parts);
  }

  search.addEventListener('input', draw);
  draw();
  if (showArchive) document.querySelector('.archive-block')?.scrollIntoView({ block: 'start' });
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

/** "This page is archived · Replaced by → …" with a Restore button */
function archivedBanner(v: LessonView, restored: () => void): HTMLElement {
  const p = v.placement;
  const restore = el('button', { type: 'button', class: 'btn btn-sm', onclick: async () => {
    restore.disabled = true;
    try {
      await api(`/lessons/${encodeURIComponent(v.lesson.id)}/archive`, { method: 'PUT', body: { archived: false } });
      toast('Restored: the page is back on the Lessons page.', 'ok');
      restored();
    } catch {
      restore.disabled = false;
      toast('Could not restore the page. Check your connection.', 'err');
    }
  } }, '↺ Restore');
  return el('div', { class: 'archived-banner', role: 'note' },
    el('div', null,
      el('b', null, `🗄 Archived${p.archivedAt ? ` on ${new Date(p.archivedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}.`), ' ',
      p.replacedBy ? el('span', null, 'Replaced by → ', el('a', { href: `#/lesson/${encodeURIComponent(p.replacedBy)}` }, v.replacedByTitle ?? p.replacedBy))
        : el('span', { class: 'muted' }, 'This page is no longer on the Lessons page.')),
    restore);
}

export async function mountLesson(root: HTMLElement, id: string): Promise<void> {
  const v = await api<LessonView>(`/lessons/${encodeURIComponent(id)}`);
  // a Writing Workshop question page (Phase 18): its chain's "My work" panel under the header
  const chains = v.placement.section === 'workshop' ? (await loadWorkshop()).filter(c => c.lessonIds.includes(id)) : [];
  const l = v.lesson;
  const place = v.placement.section && v.placement.section !== 'hidden' ? LESSON_PLACE_TITLES[v.placement.section] : null;
  const banner: HTMLElement | null = v.placement.archived ? archivedBanner(v, () => banner?.remove()) : null;
  const head = el('header', { class: 'lesson-head' },
    el('div', { class: 'badges' }, l.day !== undefined ? el('span', { class: 'day-pill' }, `Day ${l.day}`) : null, place ? el('span', { class: 'badge' }, place) : null,
      v.placement.group ? el('span', { class: 'badge' }, v.placement.group) : null, skillTag(l.skill ?? null)),
    el('div', { class: 'lesson-title-row' }, el('h1', null, l.title), favButton(l.id, v.favorite, () => {})),
    l.summary ? el('p', { class: 'lesson-summary' }, l.summary) : null,
    el('small', { class: 'muted' }, `Updated ${fmtDate(v.updatedAt)}`));
  root.append(appHeader('Lesson', true), el('div', { class: 'page lesson-page' },
    el('a', { class: 'back-link', href: v.placement.archived ? '#/lessons?archive=1' : '#/lessons' }, '← All lessons'),
    banner, head,
    chains.map(workPanel),
    l.sections.map(section),
    v.tests.length || v.vocabularySets.length ? el('section', { class: 'card lesson-links' },
      el('h3', { class: 'card-title' }, 'Practise this'),
      v.tests.map(t => el('a', { class: 'btn', href: `#/test/${t.id}` }, `▶ ${t.title}${t.status === 'archived' ? ' (archived)' : ''}`)),
      v.vocabularySets.map(s => el('a', { class: 'btn', href: `#/vocab/${encodeURIComponent(s.id)}` }, `🔤 ${s.number !== null ? `Set ${s.number}: ` : ''}${s.theme}`))) : null));
}
