// Admin page: review RSVPs, approve guestbook notes and comments, publish updates,
// read contact messages.

import { api } from '../shared/api.js';
import { $, el, when } from './dom.js';
import { initPosts, renderPosts } from './posts.js';
import { repliesBlock } from './replies.js';

function show(loggedIn) {
  $('login').hidden = loggedIn;
  $('dashboard').hidden = !loggedIn;
}

function row(cells) {
  const tr = el('tr');
  for (const [text, className] of cells) tr.append(el('td', className, text));
  return tr;
}

function emptyRow(columns, text) {
  const tr = el('tr');
  const td = el('td', 'empty', text);
  td.colSpan = columns;
  tr.append(td);
  return tr;
}

/**
 * A table cell holding a Delete button. Clicking it asks first, then posts the
 * delete to `url` and reloads the page's data.
 */
function deleteCell(label, question, url) {
  const button = el('button', 'btn btn-outline btn-row', 'Delete');
  button.type = 'button';
  button.setAttribute('aria-label', label);
  button.addEventListener('click', async () => {
    if (!confirm(question)) return;
    button.disabled = true;
    try {
      await api(url, { action: 'delete' });
    } catch (err) {
      alert(err.message);
    }
    load();
  });

  const cell = el('td');
  cell.append(button);
  return cell;
}

/** One line of the RSVP table. */
function rsvpRow(rsvp) {
  const count = (n) => (rsvp.attending ? String(n) : '-');
  const tr = row([
    [rsvp.name], [rsvp.attending ? 'Yes' : 'No'],
    [count(rsvp.adults)], [count(rsvp.children)], [count(rsvp.babies)],
    [count(rsvp.adults + rsvp.children + rsvp.babies)],
    [rsvp.contact_raw], [rsvp.dietary || '-', 'wrap'], [rsvp.note || '-', 'wrap'], [when(rsvp.updated_at)],
  ]);
  tr.append(deleteCell(
    `Delete the RSVP from ${rsvp.name}`,
    `Delete the RSVP from ${rsvp.name}?\n\nAny guestbook notes they left are deleted too. This cannot be undone.`,
    `/api/admin/rsvps/${rsvp.id}`
  ));
  return tr;
}

/** One line of the contact messages table. */
function contactRow(message) {
  const tr = row([[message.name], [message.reply_to], [message.message, 'wrap'], [when(message.created_at)]]);
  tr.append(deleteCell(
    `Delete the message from ${message.name}`,
    `Delete the message from ${message.name}?\n\nThis cannot be undone.`,
    `/api/admin/contacts/${message.id}`
  ));
  return tr;
}

/**
 * A guestbook note or a comment, with its approve / take down / delete buttons.
 * `kind` is "notes" or "comments"; a comment also says which update it is on.
 */
function noteCard(note, kind = 'notes') {
  const card = el('div', 'card admin-note');
  if (note.post_title) card.append(el('p', 'admin-note-on', `On “${note.post_title}”`));
  card.append(el('p', 'note-message', note.message));
  const meta = el('p', 'note-meta');
  meta.append(el('span', 'note-name', note.name), ` · ${when(note.created_at)}`);
  meta.append(el('span', note.status === 'approved' ? 'badge badge-ok' : 'badge', note.status === 'approved' ? 'On the site' : 'Waiting'));
  card.append(meta);

  const actions = el('div', 'admin-actions');
  const act = (label, action, className, confirmText) => {
    const button = el('button', className, label);
    button.type = 'button';
    button.addEventListener('click', async () => {
      if (confirmText && !confirm(confirmText)) return;
      button.disabled = true;
      await api(`/api/admin/${kind}/${note.id}`, { action });
      load();
    });
    actions.append(button);
  };
  if (note.status === 'approved') act('Take off the site', 'hide', 'btn btn-outline');
  else act('Approve', 'approve', 'btn');
  act('Delete', 'delete', 'btn btn-outline', kind === 'comments' ? 'Delete this comment for good?' : 'Delete this note for good?');
  card.append(actions);
  if (kind === 'notes') card.append(repliesBlock(note, load));
  return card;
}

async function load() {
  let data;
  try {
    data = await api('/api/admin/data');
  } catch (err) {
    show(false);
    return;
  }
  show(true);

  const stats = [
    [data.totals.headcount, 'People coming'],
    [data.totals.adults, 'Adults'],
    [data.totals.children, 'Children'],
    [data.totals.babies, 'Babies'],
    [data.totals.households, 'Said yes'],
    [data.totals.declined, 'Said no'],
    [data.totals.responses, 'Responses'],
    [data.totals.pendingNotes, 'Notes to review'],
    [data.totals.pendingComments, 'Comments to review'],
  ];
  $('stats').replaceChildren(...stats.map(([value, label]) => {
    const card = el('div', 'card stat');
    card.append(el('span', 'stat-value', String(value)), el('span', 'stat-label', label));
    return card;
  }));

  const pending = data.notes.filter((n) => n.status !== 'approved');
  const approved = data.notes.filter((n) => n.status === 'approved');
  $('pending').replaceChildren(...(pending.length ? pending.map((n) => noteCard(n)) : [el('p', 'empty', 'Nothing waiting. You are all caught up.')]));
  $('approved').replaceChildren(...(approved.length ? approved.map((n) => noteCard(n)) : [el('p', 'empty', 'No approved notes yet.')]));

  renderPosts(data.posts);
  const commentCard = (c) => noteCard(c, 'comments');
  const waiting = data.comments.filter((c) => c.status !== 'approved');
  const shown = data.comments.filter((c) => c.status === 'approved');
  $('comments-pending').replaceChildren(...(waiting.length ? waiting.map(commentCard) : [el('p', 'empty', 'No comments waiting.')]));
  $('comments-approved').replaceChildren(...(shown.length ? shown.map(commentCard) : [el('p', 'empty', 'No approved comments yet.')]));

  $('rsvps').replaceChildren(...(data.rsvps.length ? data.rsvps.map(rsvpRow) : [emptyRow(11, 'No RSVPs yet.')]));

  $('contacts').replaceChildren(...(data.contacts.length ? data.contacts.map(contactRow) : [emptyRow(5, 'No messages yet.')]));
}

$('login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const status = event.target.querySelector('.form-status');
  status.hidden = true;
  try {
    await api('/api/admin/login', { password: $('password').value });
    $('password').value = '';
    load();
  } catch (err) {
    status.textContent = err.message;
    status.hidden = false;
  }
});

initPosts(load);
$('refresh').addEventListener('click', load);
$('logout').addEventListener('click', async () => {
  await api('/api/admin/logout', {});
  show(false);
});

load();
