/*
 * Lesson folders on the website (Phase 16): colour chips, the "new / edit folder" dialog and the
 * "choose folders" dialog for one lesson. A lesson can be in several folders; deleting a folder keeps its lessons.
 */
import { FOLDER_COLORS, FOLDER_NAME_MAX, type FolderColor, type LessonFolder } from '@ielts/shared';
import { api, ApiError } from '../lib/api';
import { el } from '../lib/dom';
import { modal } from '../lib/ui';

export const COLOR_LABEL: Record<FolderColor, string> = {
  blue: 'Blue', green: 'Green', amber: 'Amber', red: 'Red', purple: 'Purple', teal: 'Teal', pink: 'Pink', slate: 'Grey'
};

const errText = (e: unknown) => e instanceof ApiError ? (e.issues?.length ? e.issues.map(i => i.message).join(' ') : e.message) : 'Cannot reach the server. Check your connection.';

/** a small coloured label: ● Reading traps */
export function folderChip(f: LessonFolder, extra?: string): HTMLElement {
  return el('span', { class: `folder-chip fc-${f.color}`, title: `Folder: ${f.name}` }, el('span', { class: 'folder-dot', 'aria-hidden': 'true' }), f.name, extra ?? '');
}

function colorPicker(current: FolderColor): { node: HTMLElement; value: () => FolderColor } {
  let value = current;
  const node = el('div', { class: 'color-pick', role: 'radiogroup', 'aria-label': 'Colour' });
  const draw = () => node.replaceChildren(...FOLDER_COLORS.map(c => el('button', {
    type: 'button', class: `swatch fc-${c}${c === value ? ' on' : ''}`, role: 'radio', 'aria-checked': String(c === value), 'aria-label': COLOR_LABEL[c], title: COLOR_LABEL[c],
    onclick: () => { value = c; draw(); }
  })));
  draw();
  return { node, value: () => value };
}

/** new folder (no `existing`) or rename / recolour; resolves with the saved folder, or null when cancelled */
export function editFolderDialog(existing?: LessonFolder, suggestedColor?: FolderColor): Promise<LessonFolder | null> {
  return new Promise(resolve => {
    let saved: LessonFolder | null = null;
    const name = el('input', { class: 'input', type: 'text', maxlength: String(FOLDER_NAME_MAX), value: existing?.name ?? '', placeholder: 'e.g. Reading traps', 'aria-label': 'Folder name' });
    const colors = colorPicker(existing?.color ?? suggestedColor ?? 'blue');
    const error = el('p', { class: 'form-error', role: 'alert', hidden: true });
    const save = async (): Promise<boolean> => {
      error.hidden = true;
      try {
        if (existing) {
          await api(`/lesson-folders/${existing.id}`, { method: 'PATCH', body: { name: name.value, color: colors.value() } });
          saved = { ...existing, name: name.value.trim(), color: colors.value() };
        } else {
          saved = await api<LessonFolder>('/lesson-folders', { method: 'POST', body: { name: name.value, color: colors.value() } });
        }
        return true;
      } catch (e) {
        error.textContent = errText(e);
        error.hidden = false;
        return false;
      }
    };
    const m = modal({
      title: existing ? 'Edit folder' : 'New folder',
      body: el('form', { class: 'folder-form', onsubmit: async (e: Event) => { e.preventDefault(); if (await save()) m.close(); } },
        el('label', { class: 'field' }, el('span', { class: 'field-label' }, 'Name'), name),
        el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'Colour'), colors.node),
        error),
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: existing ? 'Save' : 'Create folder', kind: 'primary', onClick: async () => (await save()) ? undefined : false }],
      onClose: () => resolve(saved)
    });
    name.focus();
  });
}

/**
 * Tick the folders one lesson is in (a new folder can be made here too). Resolves with the saved folder ids,
 * or null when cancelled. `folders` is updated in place when a folder is created.
 */
export function chooseFoldersDialog(lesson: { id: string; title: string }, current: string[], folders: LessonFolder[]): Promise<string[] | null> {
  return new Promise(resolve => {
    let result: string[] | null = null;
    const ticked = new Set(current);
    const list = el('div', { class: 'folder-choices' });
    const error = el('p', { class: 'form-error', role: 'alert', hidden: true });
    const draw = () => list.replaceChildren(...(folders.length
      ? folders.map(f => el('label', { class: 'folder-choice' },
          el('input', { type: 'checkbox', checked: ticked.has(f.id), onchange: (e: Event) => { if ((e.target as HTMLInputElement).checked) ticked.add(f.id); else ticked.delete(f.id); } }),
          folderChip(f)))
      : [el('p', { class: 'muted' }, 'No folders yet. Make your first one below.')]));
    draw();
    const newName = el('input', { class: 'input', type: 'text', maxlength: String(FOLDER_NAME_MAX), placeholder: 'New folder name', 'aria-label': 'New folder name' });
    const addNew = async () => {
      if (!newName.value.trim()) { newName.focus(); return; }
      error.hidden = true;
      try {
        const used = new Set(folders.map(f => f.color));
        const color = FOLDER_COLORS.find(c => !used.has(c)) ?? FOLDER_COLORS[folders.length % FOLDER_COLORS.length]!;
        const f = await api<LessonFolder>('/lesson-folders', { method: 'POST', body: { name: newName.value, color } });
        folders.push(f);
        ticked.add(f.id);
        newName.value = '';
        draw();
      } catch (e) {
        error.textContent = errText(e);
        error.hidden = false;
      }
    };
    newName.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); void addNew(); } });
    const save = async (): Promise<boolean> => {
      try {
        const ids = folders.filter(f => ticked.has(f.id)).map(f => f.id);
        await api(`/lessons/${encodeURIComponent(lesson.id)}/folders`, { method: 'PUT', body: { folderIds: ids } });
        result = ids;
        return true;
      } catch (e) {
        error.textContent = errText(e);
        error.hidden = false;
        return false;
      }
    };
    modal({
      title: 'Folders',
      body: el('div', { class: 'folder-dialog' },
        el('p', { class: 'folder-dialog-for' }, el('b', null, lesson.title)),
        list,
        el('div', { class: 'folder-new' }, newName, el('button', { type: 'button', class: 'btn', onclick: addNew }, '+ Add')),
        error),
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Save', kind: 'primary', onClick: async () => (await save()) ? undefined : false }],
      onClose: () => resolve(result)
    });
  });
}
