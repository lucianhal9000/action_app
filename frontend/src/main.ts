import './style.css';

type ActionType = 'REMINDER' | 'EMAIL' | 'CALENDAR_INVITE' | 'PRIORITIZE';
type ActionStatus = 'PENDING' | 'SCHEDULED' | 'COMPLETED' | 'CANCELLED';
type ActionPriority = 'LOW' | 'MEDIUM' | 'HIGH';

interface ActionItem {
  _id?: string;
  title: string;
  description?: string;
  type: ActionType;
  status: ActionStatus;
  priority: ActionPriority;
  dueAt?: string;
  email?: {
    to?: string;
    subject?: string;
    body?: string;
  };
  createdAt?: string;
  updatedAt?: string;
}

const API_BASE = 'http://localhost:4000/api';

const app = document.querySelector<HTMLDivElement>('#app')!;

function createElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: { className?: string; text?: string } = {}
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (options.className) el.className = options.className;
  if (options.text) el.textContent = options.text;
  return el;
}

function renderLoading(container: HTMLElement) {
  container.innerHTML = '';
  const loading = createElement('div', { className: 'loading', text: 'Loading action items…' });
  container.appendChild(loading);
}

function renderError(container: HTMLElement, message: string) {
  container.innerHTML = '';
  const error = createElement('div', { className: 'error' });
  error.textContent = message;
  container.appendChild(error);
}

async function fetchActionItems(params: {
  status?: string;
  type?: string;
  priority?: string;
  search?: string;
} = {}): Promise<ActionItem[]> {
  const url = new URL(`${API_BASE}/action-items`);
  Object.entries(params).forEach(([key, value]) => {
    if (value) url.searchParams.set(key, value);
  });
  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error('Failed to fetch action items');
  }
  return res.json();
}

async function createOrUpdateActionItem(item: Partial<ActionItem>): Promise<ActionItem> {
  const isUpdate = !!item._id;
  const url = isUpdate
    ? `${API_BASE}/action-items/${item._id}`
    : `${API_BASE}/action-items`;

  const res = await fetch(url, {
    method: isUpdate ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(item),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || 'Failed to save action item');
  }
  return res.json();
}

async function deleteActionItem(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/action-items/${id}`, { method: 'DELETE' });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || 'Failed to delete action item');
  }
}

async function updateStatus(id: string, status: ActionStatus): Promise<ActionItem> {
  const res = await fetch(`${API_BASE}/action-items/${id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || 'Failed to update status');
  }
  return res.json();
}

function renderApp() {
  app.innerHTML = '';

  const container = createElement('div', { className: 'app-container' });
  const header = createElement('header', { className: 'app-header' });
  const title = createElement('h1', { text: 'Action Items Manager' });
  const subtitle = createElement('p', {
    className: 'subtitle',
    text: 'Track reminders, emails, calendar invites, and priorities in one place.',
  });
  header.appendChild(title);
  header.appendChild(subtitle);

  const main = createElement('main', { className: 'app-main' });
  const leftCol = createElement('section', { className: 'left-column' });
  const rightCol = createElement('section', { className: 'right-column' });

  // Filters
  const filters = createElement('div', { className: 'filters' });
  const statusSelect = createElement('select') as HTMLSelectElement;
  statusSelect.innerHTML = `
    <option value="">All statuses</option>
    <option value="PENDING">Pending</option>
    <option value="SCHEDULED">Scheduled</option>
    <option value="COMPLETED">Completed</option>
    <option value="CANCELLED">Cancelled</option>
  `;
  const typeSelect = createElement('select') as HTMLSelectElement;
  typeSelect.innerHTML = `
    <option value="">All types</option>
    <option value="REMINDER">Reminder</option>
    <option value="EMAIL">Email</option>
    <option value="CALENDAR_INVITE">Calendar invite</option>
    <option value="PRIORITIZE">Prioritize</option>
  `;
  const prioritySelect = createElement('select') as HTMLSelectElement;
  prioritySelect.innerHTML = `
    <option value="">All priorities</option>
    <option value="HIGH">High</option>
    <option value="MEDIUM">Medium</option>
    <option value="LOW">Low</option>
  `;
  const searchInput = createElement('input') as HTMLInputElement;
  searchInput.type = 'search';
  searchInput.placeholder = 'Search title or description…';

  filters.appendChild(statusSelect);
  filters.appendChild(typeSelect);
  filters.appendChild(prioritySelect);
  filters.appendChild(searchInput);

  const listContainer = createElement('div', { className: 'list-container' });
  leftCol.appendChild(filters);
  leftCol.appendChild(listContainer);

  // Form
  const formCard = createElement('div', { className: 'form-card' });
  const formTitle = createElement('h2', { text: 'New action item' });
  const form = createElement('form') as HTMLFormElement;

  form.innerHTML = `
    <label>
      Title
      <input name="title" required />
    </label>
    <label>
      Description
      <textarea name="description" rows="3"></textarea>
    </label>
    <label>
      Type
      <select name="type" required>
        <option value="REMINDER">Reminder</option>
        <option value="EMAIL">Email</option>
        <option value="CALENDAR_INVITE">Calendar invite</option>
        <option value="PRIORITIZE">Prioritize</option>
      </select>
    </label>
    <label class="email-only email-to-field">
      Recipient email (for Email actions)
      <input name="emailTo" type="email" placeholder="you@example.com" />
    </label>
    <label>
      Priority
      <select name="priority">
        <option value="HIGH">High</option>
        <option value="MEDIUM" selected>Medium</option>
        <option value="LOW">Low</option>
      </select>
    </label>
    <label>
      Due at (optional)
      <input name="dueAt" type="datetime-local" />
    </label>
    <button type="submit">Save action item</button>
  `;

  const formError = createElement('div', { className: 'form-error' });
  formCard.appendChild(formTitle);
  formCard.appendChild(form);
  formCard.appendChild(formError);
  rightCol.appendChild(formCard);

  main.appendChild(leftCol);
  main.appendChild(rightCol);
  container.appendChild(header);
  container.appendChild(main);
  app.appendChild(container);

  let currentItems: ActionItem[] = [];

  async function loadItems() {
    try {
      renderLoading(listContainer);
      const items = await fetchActionItems({
        status: statusSelect.value || undefined,
        type: typeSelect.value || undefined,
        priority: prioritySelect.value || undefined,
        search: searchInput.value || undefined,
      });
      currentItems = items;
      renderList();
    } catch (err: any) {
      renderError(listContainer, err.message || 'Failed to load action items');
    }
  }

  function renderList() {
    listContainer.innerHTML = '';
    if (!currentItems.length) {
      const empty = createElement('div', {
        className: 'empty',
        text: 'No action items yet. Create one on the right.',
      });
      listContainer.appendChild(empty);
      return;
    }

    const table = createElement('table', { className: 'items-table' });
    table.innerHTML = `
      <thead>
        <tr>
          <th>Title</th>
          <th>Type</th>
          <th>Priority</th>
          <th>Status</th>
          <th>Due</th>
          <th></th>
        </tr>
      </thead>
      <tbody></tbody>
    `;

    const tbody = table.querySelector('tbody')!;

    currentItems.forEach((item) => {
      const tr = document.createElement('tr');
      tr.dataset.id = item._id;
      tr.innerHTML = `
        <td>
          <div class="title-cell">
            <div class="title-text">${item.title}</div>
            ${item.description ? `<div class="description-text">${item.description}</div>` : ''}
          </div>
        </td>
        <td>${item.type.replace('_', ' ')}</td>
        <td><span class="pill pill-${item.priority.toLowerCase()}">${item.priority}</span></td>
        <td><span class="pill pill-status pill-status-${item.status.toLowerCase()}">${item.status}</span></td>
        <td>${item.dueAt ? new Date(item.dueAt).toLocaleString() : '-'}</td>
        <td class="actions-cell">
          <button class="btn-small complete-btn" ${
            item.status === 'COMPLETED' ? 'disabled' : ''
          }>Complete</button>
          <button class="btn-small delete-btn">Delete</button>
        </td>
      `;

      const completeBtn = tr.querySelector<HTMLButtonElement>('.complete-btn')!;
      const deleteBtn = tr.querySelector<HTMLButtonElement>('.delete-btn')!;

      completeBtn.addEventListener('click', async () => {
        if (!item._id) return;
        completeBtn.disabled = true;
        try {
          const updated = await updateStatus(item._id, 'COMPLETED');
          currentItems = currentItems.map((i) => (i._id === updated._id ? updated : i));
          renderList();
        } catch (err: any) {
          alert(err.message || 'Failed to complete item');
          completeBtn.disabled = false;
        }
      });

      deleteBtn.addEventListener('click', async () => {
        if (!item._id) return;
        if (!confirm(`Delete "${item.title}"?`)) return;
        deleteBtn.disabled = true;
        try {
          await deleteActionItem(item._id);
          currentItems = currentItems.filter((i) => i._id !== item._id);
          renderList();
        } catch (err: any) {
          alert(err.message || 'Failed to delete item');
          deleteBtn.disabled = false;
        }
      });

      tbody.appendChild(tr);
    });

    listContainer.appendChild(table);
  }

  // Event handlers
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    formError.textContent = '';

    const formData = new FormData(form);
    const title = String(formData.get('title') || '').trim();
    const description = String(formData.get('description') || '').trim();
    const type = String(formData.get('type') || 'REMINDER') as ActionType;
    const priority = String(formData.get('priority') || 'MEDIUM') as ActionPriority;
    const dueAtRaw = String(formData.get('dueAt') || '').trim();
    const emailTo = String(formData.get('emailTo') || '').trim();

    if (!title) {
      formError.textContent = 'Title is required.';
      return;
    }

    if (type === 'EMAIL' && !emailTo) {
      formError.textContent = 'Recipient email is required for Email actions.';
      return;
    }

    const payload: Partial<ActionItem> = {
      title,
      description: description || undefined,
      type,
      priority,
      status: 'PENDING',
      dueAt: dueAtRaw ? new Date(dueAtRaw).toISOString() : undefined,
      email:
        type === 'EMAIL'
          ? {
              to: emailTo,
              subject: title,
              body: description || undefined,
            }
          : undefined,
    };

    try {
      const saved = await createOrUpdateActionItem(payload);
      currentItems = [saved, ...currentItems];
      renderList();
      form.reset();
      (form.querySelector<HTMLSelectElement>('select[name="priority"]')!).value = 'MEDIUM';
      (form.querySelector<HTMLSelectElement>('select[name="type"]')!).value = 'REMINDER';
      (form.querySelector<HTMLInputElement>('input[name="emailTo"]')!).value = '';
    } catch (err: any) {
      formError.textContent = err.message || 'Failed to save action item.';
    }
  });

  const typeField = form.querySelector<HTMLSelectElement>('select[name="type"]')!;
  const emailFieldWrapper = form.querySelector<HTMLLabelElement>('.email-to-field')!;

  function updateEmailFieldVisibility() {
    if (typeField.value === 'EMAIL') {
      emailFieldWrapper.style.display = 'flex';
    } else {
      emailFieldWrapper.style.display = 'none';
    }
  }

  typeField.addEventListener('change', updateEmailFieldVisibility);
  updateEmailFieldVisibility();

  const withDebounce = (fn: () => void, delay = 300) => {
    let timeout: number | undefined;
    return () => {
      if (timeout) window.clearTimeout(timeout);
      timeout = window.setTimeout(fn, delay);
    };
  };

  const reload = withDebounce(loadItems, 300);
  statusSelect.addEventListener('change', reload);
  typeSelect.addEventListener('change', reload);
  prioritySelect.addEventListener('change', reload);
  searchInput.addEventListener('input', reload);

  loadItems();
}

renderApp();
