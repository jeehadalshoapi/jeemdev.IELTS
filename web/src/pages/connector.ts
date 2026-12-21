/*
 * The "Claude connection" card on #/settings (Phase 19; it was on the Tests page before):
 * the address to paste into claude.ai, whether Claude is connected and when it last used the site, and Disconnect.
 */
import type { ConnectorResponse } from '@ielts/shared';
import { api } from '../lib/api';
import { el } from '../lib/dom';
import { fmtDate } from '../lib/format';
import { confirmDialog, toast } from '../lib/ui';

export function connectorCard(first: ConnectorResponse): HTMLElement {
  const box = el('section', { class: 'card connector-card', id: 'connector' });

  function draw(c: ConnectorResponse) {
    const copy = async () => {
      try { await navigator.clipboard.writeText(c.mcpUrl); toast('Address copied', 'ok'); } catch { toast('Copying is blocked in this browser', 'err'); }
    };
    const disconnect = async () => {
      if (!await confirmDialog('Disconnect Claude? It has to sign in again (and you approve it again) before it can use the site.', { ok: 'Disconnect', danger: true })) return;
      try {
        await api('/connector/disconnect', { method: 'POST', body: {} });
        draw(await api<ConnectorResponse>('/connector'));
        toast('Disconnected', 'ok');
      } catch (e) { toast((e as Error).message, 'err'); }
    };
    const lastUsed = c.connections.map(x => x.lastUsedAt).filter((d): d is string => !!d).sort().at(-1);
    const connected = c.connections.length > 0;
    box.replaceChildren(
      el('div', { class: 'card-head' },
        el('h2', { class: 'card-title' }, '🔌 Claude connection'),
        connected ? el('span', { class: 'pill-ok' }, '✓ Connected') : el('span', { class: 'badge' }, 'Not connected')),
      el('p', { class: 'settings-now' }, connected
        ? `Claude is connected${lastUsed ? `. Last used ${fmtDate(lastUsed)}` : ''}.`
        : 'Claude is not connected.'),
      el('p', null, 'Claude can upload tests, read your answers and save its marking here. In claude.ai: ', el('b', null, 'Customize → Connectors → Add custom connector'), ', then paste this address:'),
      el('div', { class: 'connector-url' }, el('code', null, c.mcpUrl), el('button', { class: 'btn btn-sm', type: 'button', onclick: copy }, 'Copy')),
      el('p', { class: 'hint' }, 'Claude then opens this site and asks you to allow the connection. When the site gets new tools, start a new chat in claude.ai (or reconnect) so Claude sees them.'),
      connected
        ? el('div', null,
          el('ul', { class: 'plain-list' }, c.connections.map(x => el('li', null,
            el('b', null, x.clientName || 'An app'), ` — connected ${fmtDate(x.connectedAt)}`, x.lastUsedAt ? `, last used ${fmtDate(x.lastUsedAt)}` : ''))),
          el('button', { class: 'btn btn-sm btn-danger', type: 'button', onclick: disconnect }, 'Disconnect'))
        : '');
  }
  draw(first);
  return box;
}
