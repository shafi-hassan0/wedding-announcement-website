// Admin page: Shafi's and Phoenix's replies to a guestbook note. Each note card gets
// its existing replies (with a Delete button) and a small form to add one.
// Replies show under the note on the guestbook once the note is approved.

import { api } from '../shared/api.js';
import { el, when } from './dom.js';

const AUTHORS = ['Shafi', 'Phoenix'];
const AUTHOR_KEY = 'admin-reply-author';

/** The last author picked, so whoever is signed in does not have to choose every time. */
function savedAuthor() {
  try {
    const value = localStorage.getItem(AUTHOR_KEY);
    return AUTHORS.includes(value) ? value : AUTHORS[0];
  } catch {
    return AUTHORS[0];
  }
}

function saveAuthor(value) {
  try {
    localStorage.setItem(AUTHOR_KEY, value);
  } catch {
    // Private window or blocked storage: the choice just is not remembered.
  }
}

function replyItem(reply, reload) {
  const item = el('div', 'admin-reply');
  item.append(el('p', 'admin-reply-message', reply.message));
  const meta = el('p', 'note-meta');
  meta.append(el('span', 'note-name', reply.author), ` · ${when(reply.created_at)}`);

  const remove = el('button', 'link-button admin-reply-delete', 'Delete');
  remove.type = 'button';
  remove.setAttribute('aria-label', `Delete ${reply.author}'s reply`);
  remove.addEventListener('click', async () => {
    if (!confirm(`Delete ${reply.author}'s reply for good?`)) return;
    remove.disabled = true;
    try {
      await api(`/api/admin/replies/${reply.id}`, { action: 'delete' });
    } catch (err) {
      alert(err.message);
    }
    reload();
  });
  meta.append(remove);
  item.append(meta);
  return item;
}

function replyForm(note, reload) {
  const form = el('form', 'field admin-reply-form');
  form.noValidate = true;

  const author = el('select');
  author.name = 'author';
  author.setAttribute('aria-label', 'Reply as');
  for (const name of AUTHORS) author.append(new Option(name, name));
  author.value = savedAuthor();
  author.addEventListener('change', () => saveAuthor(author.value));

  const authorLabel = el('label', 'admin-reply-as', 'Reply as ');
  authorLabel.append(author);

  const message = el('textarea');
  message.name = 'message';
  message.rows = 2;
  message.maxLength = 1000;
  message.placeholder = `Reply to ${note.name}…`;
  message.setAttribute('aria-label', `Reply to ${note.name}`);

  const status = el('p', 'form-status');
  status.setAttribute('role', 'alert');
  status.hidden = true;

  const submit = el('button', 'btn', 'Post reply');
  submit.type = 'submit';

  const row = el('div', 'admin-reply-row');
  row.append(authorLabel, submit);
  form.append(message, status, row);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    status.hidden = true;
    if (!message.value.trim()) {
      status.textContent = 'Please write a reply first.';
      status.hidden = false;
      message.focus();
      return;
    }
    submit.disabled = true;
    try {
      await api(`/api/admin/notes/${note.id}`, { action: 'reply', author: author.value, message: message.value });
      reload();
    } catch (err) {
      status.textContent = err.message;
      status.hidden = false;
      submit.disabled = false;
    }
  });
  return form;
}

/** Everything about replies for one note's admin card. */
export function repliesBlock(note, reload) {
  const block = el('div', 'admin-replies');
  for (const reply of note.replies || []) block.append(replyItem(reply, reload));
  if (note.status !== 'approved') {
    block.append(el('p', 'help admin-reply-hint', 'Replies appear on the guestbook once this note is approved.'));
  }
  block.append(replyForm(note, reload));
  return block;
}
