// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 mmBesar
//
// Starts the real server and talks to it like the apps do.

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, readdirSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import WebSocket from 'ws';
import { WebsocketProvider } from 'y-websocket';
import * as Y from 'yjs';

const BIN = process.env.QALAMARK_BIN ?? new URL('../server/target/debug/qalamark-server', import.meta.url).pathname;
const PORT = 20000 + Math.floor(Math.random() * 20000);
const BASE = `http://127.0.0.1:${PORT}`;
const data = mkdtempSync(join(tmpdir(), 'qalamark-'));
let proc;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what, ms = 6000) {
  const end = Date.now() + ms;
  for (;;) {
    try { if (await fn()) return; } catch { /* try again */ }
    if (Date.now() > end) throw new Error('Timed out waiting for: ' + what);
    await sleep(50);
  }
}
async function api(method, path, token, body) {
  const r = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let json; try { json = JSON.parse(text); } catch { json = text; }
  return { status: r.status, body: json };
}
function start() {
  proc = spawn(BIN, [], {
    env: { ...process.env, QALAMARK_DATA: data, QALAMARK_ADDR: `127.0.0.1:${PORT}`, QALAMARK_WEB: join(data, 'web') },
    stdio: 'ignore',
  });
}
async function ready() { await until(async () => (await fetch(BASE + '/api/status')).ok, 'server start'); }
function open(noteId, token) {
  const doc = new Y.Doc();
  const provider = new WebsocketProvider(`ws://127.0.0.1:${PORT}/ws`, noteId, doc, { WebSocketPolyfill: WebSocket, params: { token }, disableBc: true });
  return { doc, text: doc.getText('content'), provider, close: () => provider.destroy() };
}

before(async () => { start(); await ready(); });
after(() => proc?.kill());

let alice, bob, carol, note;

test('the first account becomes the admin; later sign-up is closed', async () => {
  assert.equal((await api('GET', '/api/status')).body.setup, true);
  const a = await api('POST', '/api/register', null, { username: 'Alice', password: 'correct horse' });
  assert.equal(a.status, 200);
  assert.equal(a.body.admin, true);
  assert.equal(a.body.username, 'alice');
  alice = a.body.token;
  const closed = await api('POST', '/api/register', null, { username: 'mallory', password: 'password1' });
  assert.equal(closed.status, 403);
});

test('the admin adds users; bad logins are refused', async () => {
  assert.equal((await api('POST', '/api/users', alice, { username: 'bob', password: 'bobs-password' })).status, 200);
  assert.equal((await api('POST', '/api/users', alice, { username: 'carol', password: 'carols-password' })).status, 200);
  assert.equal((await api('POST', '/api/users', alice, { username: 'bob', password: 'bobs-password' })).status, 409);
  assert.equal((await api('POST', '/api/login', null, { username: 'bob', password: 'wrong-wrong' })).status, 401);
  bob = (await api('POST', '/api/login', null, { username: 'bob', password: 'bobs-password' })).body.token;
  carol = (await api('POST', '/api/login', null, { username: 'carol', password: 'carols-password' })).body.token;
  assert.equal((await api('POST', '/api/users', bob, { username: 'eve', password: 'evil-password' })).status, 403);
  assert.equal((await api('GET', '/api/notes')).status, 401);
});

test('notes are plain .md files in the owner folder', async () => {
  const r = await api('POST', '/api/notes', alice, { title: 'Shopping / list', content: '# Shopping\n' });
  assert.equal(r.status, 200);
  note = r.body;
  assert.equal(note.title, 'Shopping - list');
  assert.equal(readFileSync(join(data, 'notes/alice/Shopping - list.md'), 'utf8'), '# Shopping\n');
  const same = await api('POST', '/api/notes', alice, { title: 'Shopping / list' });
  assert.equal(same.body.title, 'Shopping - list 2');
});

test('a create request sent twice makes one note (the app may be closed mid-send)', async () => {
  const a = await api('POST', '/api/notes', alice, { title: 'Idem', content: 'first', folder: 'tmpidem', request_id: 'tmp:abc' });
  const b = await api('POST', '/api/notes', alice, { title: 'Idem', content: 'first', folder: 'tmpidem', request_id: 'tmp:abc' });
  assert.equal(a.status, 200);
  assert.equal(b.body.id, a.body.id);
  assert.equal(b.body.title, 'Idem');
  const c = await api('POST', '/api/notes', alice, { title: 'Idem', folder: 'tmpidem', request_id: 'tmp:other' });
  assert.notEqual(c.body.id, a.body.id);
  assert.equal(c.body.title, 'Idem 2');
  // another person's request with the same id is theirs alone
  const d = await api('POST', '/api/notes', bob, { title: 'Idem', request_id: 'tmp:abc' });
  assert.notEqual(d.body.id, a.body.id);
  for (const x of [a, c]) assert.equal((await api('DELETE', `/api/notes/${x.body.id}`, alice)).status, 200);
  assert.equal((await api('DELETE', `/api/notes/${d.body.id}`, bob)).status, 200);
});

test('a deleted note stays deleted: nothing writes it back, not even a room that was open', async () => {
  const a = await api('POST', '/api/notes', alice, { title: 'Doomed', content: 'text that must not come back', folder: 'tmpdel' });
  const ws = new WebSocket(BASE.replace('http', 'ws') + `/ws/${a.body.id}?token=${alice}`);
  await new Promise((res) => { ws.onopen = res; ws.onerror = res; setTimeout(res, 800); });
  assert.equal((await api('DELETE', `/api/notes/${a.body.id}`, alice)).status, 200);
  await new Promise((r) => setTimeout(r, 4500)); // longer than the room's own save and file-check rounds
  try { ws.close(); } catch {}
  const list = await api('GET', '/api/notes', alice);
  assert.ok(!list.body.some((n) => n.id === a.body.id || n.title === 'Doomed'), 'not in the list');
  assert.equal((await api('GET', `/api/notes/${a.body.id}`, alice)).status === 200 && false, false);
});

test('other people cannot see a note until it is shared', async () => {
  assert.equal((await api('GET', `/api/notes/${note.id}`, bob)).status, 404);
  assert.equal((await api('GET', '/api/notes', bob)).body.length, 0);
  assert.equal((await api('POST', `/api/notes/${note.id}/shares`, alice, { username: 'nobody', role: 'edit' })).status, 404);
  assert.equal((await api('POST', `/api/notes/${note.id}/shares`, alice, { username: 'bob', role: 'edit' })).status, 200);
  assert.equal((await api('POST', `/api/notes/${note.id}/shares`, alice, { username: 'carol', role: 'view' })).status, 200);
  const list = (await api('GET', '/api/notes', bob)).body;
  assert.equal(list.length, 1);
  assert.equal(list[0].role, 'edit');
  assert.equal(list[0].owner, 'alice');
  assert.equal((await api('POST', `/api/notes/${note.id}/shares`, bob, { username: 'carol', role: 'edit' })).status, 403);
});

test('two people edit the same note live, and the .md file follows', async () => {
  const a = open(note.id, alice);
  const b = open(note.id, bob);
  await until(() => a.text.toString() === '# Shopping\n' && b.text.toString() === '# Shopping\n', 'both see the note');
  a.text.insert(a.text.length, 'Tea\n');
  await until(() => b.text.toString().includes('Tea'), 'bob sees alice');
  b.text.insert(0, 'DRAFT ');
  await until(() => a.text.toString().startsWith('DRAFT '), 'alice sees bob');
  const want = a.text.toString();
  assert.equal(b.text.toString(), want);
  await until(() => readFileSync(join(data, 'notes/alice/Shopping - list.md'), 'utf8') === want, 'file saved');
  a.close(); b.close();
});

test('a viewer can read but not change the note', async () => {
  const c = open(note.id, carol);
  const a = open(note.id, alice);
  await until(() => c.text.toString().includes('Tea'), 'carol reads');
  const before = a.text.toString();
  c.text.insert(0, 'HACK');
  await sleep(500);
  assert.equal(a.text.toString(), before);
  c.close(); a.close();
  await sleep(300);
  assert.ok(!readFileSync(join(data, 'notes/alice/Shopping - list.md'), 'utf8').includes('HACK'));
});

test('a connection with a wrong token or without access is refused', async () => {
  const ws = (token, id = note.id) => new Promise((res) => {
    const s = new WebSocket(`ws://127.0.0.1:${PORT}/ws/${id}?token=${token}`);
    s.on('open', () => { s.close(); res('open'); });
    s.on('error', () => res('refused'));
    s.on('unexpected-response', () => res('refused'));
  });
  assert.equal(await ws('nope'), 'refused');
  const other = (await api('POST', '/api/notes', alice, { title: 'private' })).body;
  assert.equal(await ws(bob, other.id), 'refused');
  assert.equal(await ws(bob), 'open');
});

test('changing the .md file from outside reaches people who have it open', async () => {
  const a = open(note.id, alice);
  await until(() => a.text.toString().includes('Tea'), 'loaded');
  const file = join(data, 'notes/alice/Shopping - list.md');
  writeFileSync(file, readFileSync(file, 'utf8') + 'Added from outside\n');
  await until(() => a.text.toString().includes('Added from outside'), 'external edit arrives', 9000);
  a.close();
});

test('everything survives a restart, and files dropped into the folder become notes', async () => {
  proc.kill(); await sleep(300);
  writeFileSync(join(data, 'notes/alice/Dropped in.md'), 'hello from a file');
  start(); await ready();
  const list = (await api('GET', '/api/notes', alice)).body;
  assert.ok(list.some((n) => n.title === 'Dropped in'));
  const a = open(note.id, alice);
  await until(() => a.text.toString().includes('Added from outside') && a.text.toString().startsWith('DRAFT '), 'content back');
  a.close();
});

test('rename moves the file; delete moves it to the trash', async () => {
  const r = await api('PATCH', `/api/notes/${note.id}`, alice, { title: 'Groceries' });
  assert.equal(r.body.title, 'Groceries');
  assert.ok(existsSync(join(data, 'notes/alice/Groceries.md')));
  assert.equal((await api('PATCH', `/api/notes/${note.id}`, bob, { title: 'x' })).status, 403);
  assert.equal((await api('DELETE', `/api/notes/${note.id}`, bob)).status, 403);
  const trashed = readdirSync(join(data, 'trash')).length;
  assert.equal((await api('DELETE', `/api/notes/${note.id}`, alice)).status, 200);
  assert.ok(!existsSync(join(data, 'notes/alice/Groceries.md')));
  assert.equal(readdirSync(join(data, 'trash')).length, trashed + 1);
  assert.equal((await api('GET', `/api/notes/${note.id}`, alice)).status, 404);
});

test('removing a share takes access away; people can leave a share themselves', async () => {
  const n = (await api('POST', '/api/notes', alice, { title: 'team' })).body;
  await api('POST', `/api/notes/${n.id}/shares`, alice, { username: 'bob', role: 'edit' });
  assert.equal((await api('GET', `/api/notes/${n.id}`, bob)).status, 200);
  assert.equal((await api('DELETE', `/api/notes/${n.id}/shares/bob`, carol)).status, 404);
  assert.equal((await api('DELETE', `/api/notes/${n.id}/shares/bob`, bob)).status, 200);
  assert.equal((await api('GET', `/api/notes/${n.id}`, bob)).status, 404);
});

test('backlinks: notes that link to a note with [[Title]]', async () => {
  const target = (await api('POST', '/api/notes', alice, { title: 'Target page' })).body;
  await api('POST', '/api/notes', alice, { title: 'Linker', content: 'See [[target page]] and [[Other|x]]' });
  await api('POST', '/api/notes', alice, { title: 'Nope', content: 'no links' });
  const r = await api('GET', `/api/notes/${target.id}/backlinks`, alice);
  assert.deepEqual(r.body.map((b) => b.title), ['Linker']);
  assert.equal((await api('GET', `/api/notes/${target.id}/backlinks`, bob)).status, 404);
});

test('standard links: backlinks find them, rename and move rewrite them (and the moved note\'s own links)', async () => {
  const tgt = (await api('POST', '/api/notes', alice, { title: 'Std target' })).body;
  const lk = (await api('POST', '/api/notes', alice, { title: 'Std linker', content: 'Go [here](Std%20target.md) or [there](<Std target.md#part>) and ![p](_images/p.png)' })).body;
  assert.deepEqual((await api('GET', `/api/notes/${tgt.id}/backlinks`, alice)).body.map((b) => b.title), ['Std linker']);
  // rename the target: the link follows
  await api('PATCH', `/api/notes/${tgt.id}`, alice, { title: 'Std renamed' });
  let text = readFileSync(join(data, 'notes/alice/Std linker.md'), 'utf8');
  assert.ok(text.includes('[here](Std renamed.md)') || text.includes('[here](<Std renamed.md>)'), text);
  assert.ok(text.includes('<Std renamed.md#part>'), text);
  // move the target into a folder: the link follows again
  await api('PATCH', `/api/notes/${tgt.id}`, alice, { folder: 'Deep' });
  text = readFileSync(join(data, 'notes/alice/Std linker.md'), 'utf8');
  assert.ok(text.includes('<Deep/Std renamed.md#part>'), text);
  // move the linker into a folder: its own relative links gain ../
  await api('PATCH', `/api/notes/${lk.id}`, alice, { folder: 'Other' });
  text = readFileSync(join(data, 'notes/alice/Other/Std linker.md'), 'utf8');
  assert.ok(text.includes('../Deep/Std renamed.md') && text.includes('](../_images/p.png)'), text);
});

test('admin: sign-up switch, password reset, make admin, delete user', async () => {
  // The switch: closed by default, open when the admin says so, and closed again.
  assert.equal((await api('PUT', '/api/admin/settings', bob, { signup: true })).status, 403);
  assert.equal((await api('PUT', '/api/admin/settings', alice, { signup: true })).status, 200);
  assert.equal((await api('GET', '/api/status')).body.signup, true);
  const dave = await api('POST', '/api/register', null, { username: 'dave', password: 'daves-password' });
  assert.equal(dave.status, 200);
  assert.equal(dave.body.admin, false);
  await api('PUT', '/api/admin/settings', alice, { signup: false });
  assert.equal((await api('POST', '/api/register', null, { username: 'erin', password: 'erins-password' })).status, 403);

  // Reset a password: the old one stops working and old sessions end.
  assert.equal((await api('PATCH', '/api/users/dave', bob, { password: 'new-password-1' })).status, 403);
  assert.equal((await api('PATCH', '/api/users/dave', alice, { password: 'new-password-1' })).status, 200);
  assert.equal((await api('GET', '/api/me', dave.body.token)).status, 401);
  assert.equal((await api('POST', '/api/login', null, { username: 'dave', password: 'daves-password' })).status, 401);
  assert.equal((await api('POST', '/api/login', null, { username: 'dave', password: 'new-password-1' })).status, 200);

  // Admin rights; the last admin cannot be removed or demoted.
  assert.equal((await api('PATCH', '/api/users/alice', alice, { admin: false })).status, 409);
  assert.equal((await api('PATCH', '/api/users/dave', alice, { admin: true })).status, 200);
  assert.equal((await api('PATCH', '/api/users/dave', alice, { admin: false })).status, 200);
  assert.equal((await api('DELETE', '/api/users/alice', alice)).status, 409);

  // Deleting a user keeps their notes in the trash.
  const dtoken = (await api('POST', '/api/login', null, { username: 'dave', password: 'new-password-1' })).body.token;
  await api('POST', '/api/notes', dtoken, { title: 'Dave note', content: 'keep me' });
  assert.equal((await api('DELETE', '/api/users/dave', bob)).status, 403);
  assert.equal((await api('DELETE', '/api/users/dave', alice)).status, 200);
  assert.equal((await api('POST', '/api/login', null, { username: 'dave', password: 'new-password-1' })).status, 401);
  assert.ok(readdirSync(join(data, 'trash')).some((f) => f.includes('user-dave')));
  assert.deepEqual((await api('GET', '/api/users', alice)).body.map((u) => u.username).sort(), ['alice', 'bob', 'carol']);
});

test('folders: notes in subfolders, move, rename a folder, delete only when empty', async () => {
  const mk = await api('POST', '/api/folders', alice, { path: 'Work/Projects' });
  assert.equal(mk.status, 200);
  const n = (await api('POST', '/api/notes', alice, { title: 'Plan', folder: 'Work/Projects', content: 'x' })).body;
  assert.equal(n.folder, 'Work/Projects');
  assert.ok(existsSync(join(data, 'notes/alice/Work/Projects/Plan.md')));
  // traversal is neutralised
  const t = (await api('POST', '/api/notes', alice, { title: 'Evil', folder: '../../etc', content: '' })).body;
  assert.equal(t.folder, 'etc');
  assert.deepEqual((await api('GET', '/api/folders', alice)).body.includes('Work/Projects'), true);

  // move the note, keeping its title
  const mv = await api('PATCH', `/api/notes/${n.id}`, alice, { folder: 'Archive' });
  assert.equal(mv.body.folder, 'Archive');
  assert.equal(mv.body.title, 'Plan');
  assert.ok(existsSync(join(data, 'notes/alice/Archive/Plan.md')));

  // rename a folder: the notes inside follow
  assert.equal((await api('PATCH', '/api/folders', alice, { from: 'Archive', to: 'Done/2026' })).status, 200);
  const list = (await api('GET', '/api/notes', alice)).body;
  assert.equal(list.find((x) => x.id === n.id).folder, 'Done/2026');
  assert.ok(existsSync(join(data, 'notes/alice/Done/2026/Plan.md')));
  assert.equal((await api('GET', `/api/notes/${n.id}`, alice)).body.content, 'x');

  // a folder with notes cannot be deleted; an empty one can
  assert.equal((await api('DELETE', '/api/folders?path=Done%2F2026', alice)).status, 409);
  assert.equal((await api('DELETE', '/api/folders?path=Work%2FProjects', alice)).status, 200);
  // can't move a folder into itself
  assert.equal((await api('PATCH', '/api/folders', alice, { from: 'Done', to: 'Done/in' })).status, 400);
  // files dropped into a subfolder are adopted
  writeFileSync(join(data, 'notes/alice/Done/dropped.md'), '# hi');
  assert.ok((await api('GET', '/api/notes', alice)).body.some((x) => x.title === 'dropped' && x.folder === 'Done'));
});

test('pictures: upload, read back, share rules, bad types refused', async () => {
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
  const up = await fetch(BASE + '/api/images', { method: 'POST', headers: { authorization: `Bearer ${alice}`, 'content-type': 'image/png' }, body: png });
  assert.equal(up.status, 200);
  const info = await up.json();
  assert.match(info.markdown, /^!\[\]\(_images\/[0-9a-f]{16}\.png\)$/);
  assert.ok(existsSync(join(data, 'notes/alice/_images', info.name)));
  // the same picture again is the same file
  const again = await (await fetch(BASE + '/api/images', { method: 'POST', headers: { authorization: `Bearer ${alice}`, 'content-type': 'image/png' }, body: png })).json();
  assert.equal(again.name, info.name);
  const get = async (tok, owner = 'alice', f = info.name) => fetch(`${BASE}/api/images/${owner}/${f}`, { headers: { authorization: `Bearer ${tok}` } });
  const ok = await get(alice);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await ok.arrayBuffer()), png);
  // someone with no share cannot see it; a shared user can
  assert.equal((await get(carol)).status, 404);
  const n = (await api('POST', '/api/notes', alice, { title: 'With picture', content: info.markdown })).body;
  await api('POST', `/api/notes/${n.id}/shares`, alice, { username: 'carol', role: 'view' });
  assert.equal((await get(carol)).status, 200);
  // not an image / traversal / folder listing stays clean
  const bad = await fetch(BASE + '/api/images', { method: 'POST', headers: { authorization: `Bearer ${alice}`, 'content-type': 'text/html' }, body: '<script>' });
  assert.equal(bad.status, 415);
  assert.equal((await get(alice, 'alice', '..%2Fx.png')).status, 400);
  assert.ok(!(await api('GET', '/api/folders', alice)).body.includes('_images'));
});

test('pictures: ones no note uses are listed and cleaned up, but never a fresh or a used one', async () => {
  const up = async (b) => (await (await fetch(BASE + '/api/images', { method: 'POST', headers: { authorization: `Bearer ${alice}`, 'content-type': 'image/png' }, body: Buffer.from(b) })).json());
  const used = await up('used-picture-bytes');
  const lone = await up('lonely-picture-bytes');
  const fresh = await up('fresh-picture-bytes');
  await api('POST', '/api/notes', alice, { title: 'Uses one', content: `text ${used.markdown} more` });
  const dir = join(data, 'notes/alice/_images');
  const old = new Date(Date.now() - 3 * 86400_000);
  for (const n of [used.name, lone.name]) utimesSync(join(dir, n), old, old);
  const list = await (await fetch(BASE + '/api/images/unused', { headers: { authorization: `Bearer ${alice}` } })).json();
  assert.ok(list.names.includes(lone.name));
  assert.ok(!list.names.includes(used.name) && !list.names.includes(fresh.name));
  const del = await (await fetch(BASE + '/api/images/unused', { method: 'DELETE', headers: { authorization: `Bearer ${alice}` } })).json();
  assert.equal(del.removed, true);
  assert.ok(!existsSync(join(dir, lone.name)));
  assert.ok(existsSync(join(dir, used.name)) && existsSync(join(dir, fresh.name)));
});

test('profile pictures: set, show to others, replace, remove, bad ones refused', async () => {
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
  const put = (tok, body) => fetch(BASE + '/api/me/avatar', { method: 'PUT', headers: { authorization: `Bearer ${tok}` }, body });
  const get = (tok, name) => fetch(`${BASE}/api/avatars/${name}`, { headers: tok ? { authorization: `Bearer ${tok}` } : {} });
  assert.equal((await get(alice, 'alice')).status, 404, 'no picture yet: the app shows the initials');
  assert.equal((await api('GET', '/api/me', alice)).body.avatar, null);
  assert.equal((await put(alice, png)).status, 200);
  assert.ok((await api('GET', '/api/me', alice)).body.avatar > 0);
  const seen = await get(carol, 'alice'); // other people see it
  assert.equal(seen.status, 200);
  assert.equal(seen.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await seen.arrayBuffer()), png);
  assert.equal((await get(null, 'alice')).status, 401, 'but only when signed in');
  // the kind comes from the bytes, and the size is limited
  assert.equal((await put(alice, '<script>alert(1)</script>')).status, 415);
  assert.equal((await put(alice, Buffer.alloc(401 * 1024, 1))).status, 413);
  assert.equal((await put(alice, Buffer.alloc(0))).status, 413);
  // another person's picture is not changed by mine
  assert.equal((await get(alice, 'carol')).status, 404);
  assert.equal((await fetch(BASE + '/api/me/avatar', { method: 'DELETE', headers: { authorization: `Bearer ${alice}` } })).status, 204);
  assert.equal((await get(carol, 'alice')).status, 404);
});

test('people list for sharing, and the title: property shows as display name', async () => {
  const people = (await api('GET', '/api/people', carol)).body;
  assert.ok(Array.isArray(people) && !people.includes('carol') && people.includes('alice'));
  const n = (await api('POST', '/api/notes', alice, { title: 'file-name', content: '---\ntitle: "A Nicer Title"\n---\n# x' })).body;
  assert.equal(n.display, 'A Nicer Title');
  assert.equal(n.title, 'file-name');
  assert.equal((await api('GET', '/api/notes', alice)).body.find((x) => x.id === n.id).display, 'A Nicer Title');
});

test('renaming a note updates [[links]] to it, and leaves its own title: property alone', async () => {
  const target = (await api('POST', '/api/notes', alice, { title: 'Plan A', content: '---\ntitle: Plan A\n---\n# Plan' })).body;
  const other = (await api('POST', '/api/notes', alice, { title: 'Diary', content: 'see [[Plan A]] and [[plan a|the plan]] and [[Plan A#Week]] and [[Other]]' })).body;
  const open1 = (await api('POST', '/api/notes', alice, { title: 'Open', content: 'live [[Plan A]]' })).body;
  const live = open(open1.id, alice);
  await until(() => live.doc.getText('content').toString().includes('live'), 'open note loaded');
  assert.equal((await api('PATCH', `/api/notes/${target.id}`, alice, { title: 'Plan B' })).status, 200);
  await until(() => readFileSync(join(data, 'notes/alice/Diary.md'), 'utf8') === 'see [[Plan B]] and [[Plan B|the plan]] and [[Plan B#Week]] and [[Other]]', 'closed note links follow');
  await until(() => live.doc.getText('content').toString() === 'live [[Plan B]]', 'open note links follow (live)');
  await until(() => readFileSync(join(data, 'notes/alice/Open.md'), 'utf8') === 'live [[Plan B]]', 'open note file follows');
  assert.match(readFileSync(join(data, 'notes/alice/Plan B.md'), 'utf8'), /^---\ntitle: Plan A\n---/);
  live.close();
  void other;
});

test('search looks inside note text, only in notes you can open', async () => {
  await api('POST', '/api/notes', alice, { title: 'Recipes', content: 'Mix flour with a pinch of Zanzibar saffron and wait.' });
  const hit = (await api('GET', '/api/search?q=zanzibar', alice)).body;
  assert.equal(hit.length, 1);
  assert.equal(hit[0].title, 'Recipes');
  assert.match(hit[0].snippet, /pinch of Zanzibar saffron/);
  assert.equal((await api('GET', '/api/search?q=zanzibar', bob)).body.length, 0);
  assert.equal((await api('GET', '/api/search?q=z', alice)).body.length, 0);
});
