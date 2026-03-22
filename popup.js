document.addEventListener('DOMContentLoaded', init);

const $ = (sel) => document.querySelector(sel);

let currentTabData = null;

async function init() {
  await loadCurrentTab();
  renderLinks();
  bindEvents();
}

async function loadCurrentTab() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (tab) {
      currentTabData = {
        title: tab.title || 'Untitled',
        url: tab.url || '',
        favIconUrl: tab.favIconUrl || ''
      };

      $('#tabTitle').textContent = currentTabData.title;
      $('#tabUrl').textContent = cleanUrl(currentTabData.url);

      const faviconEl = $('#tabFavicon');
      if (currentTabData.favIconUrl) {
        faviconEl.innerHTML = '';
        const img = document.createElement('img');
        img.src = currentTabData.favIconUrl;
        img.onerror = () => { faviconEl.innerHTML = '<div class="favicon-placeholder">🌐</div>'; };
        faviconEl.appendChild(img);
      }
    }
  } catch (e) {
    $('#tabTitle').textContent = '[ Cannot access this tab ]';
    $('#tabUrl').textContent = '';
  }
}

function bindEvents() {
  $('#saveBtn').addEventListener('click', saveLink);
  $('#noteInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') saveLink();
  });
  $('#searchInput').addEventListener('input', renderLinks);
}

async function saveLink() {
  if (!currentTabData || !currentTabData.url) return;

  const note = $('#noteInput').value.trim();
  const links = await getLinks();

  const exists = links.find(l => l.url === currentTabData.url);
  if (exists) {
    exists.note = note || exists.note;
    exists.savedAt = Date.now();
  } else {
    links.unshift({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      title: currentTabData.title,
      url: currentTabData.url,
      favIconUrl: currentTabData.favIconUrl,
      note: note,
      savedAt: Date.now()
    });
  }

  await saveLinks(links);
  $('#noteInput').value = '';
  showFeedback();
  renderLinks();

  // Update marquee with fun message
  const msgs = [
    '⚡ Link stashed! Your collection grows ⚡',
    '⚡ Another one for the vault! ⚡',
    '⚡ Saved! The internet will remember ⚡',
    '⚡ Stashed and locked! ⚡',
    '⚡ Bookmark achieved! +10 XP ⚡'
  ];
  $('#marqueeContent').textContent = msgs[Math.floor(Math.random() * msgs.length)];
}

async function deleteLink(id) {
  if (!id) return;
  let links = await getLinks();
  links = links.filter(l => l.id !== id);
  await saveLinks(links);
  renderLinks();
}

async function renderLinks() {
  const links = await getLinks();
  const query = ($('#searchInput')?.value || '').toLowerCase().trim();
  const filtered = query
    ? links.filter(l =>
        l.title.toLowerCase().includes(query) ||
        l.url.toLowerCase().includes(query) ||
        (l.note && l.note.toLowerCase().includes(query))
      )
    : links;

  $('#linkCount').textContent = `[ ${links.length} stashed ]`;

  const list = $('#linksList');
  const empty = $('#emptyState');

  if (filtered.length === 0) {
    list.innerHTML = '';
    empty.classList.add('show');
    return;
  }

  empty.classList.remove('show');
  list.innerHTML = filtered.map(link => `
    <div class="link-card" data-url="${escapeAttr(link.url)}" data-id="${link.id}">
      <div class="link-card-favicon">
        ${link.favIconUrl ? `<img src="${escapeAttr(link.favIconUrl)}" onerror="this.parentElement.innerHTML='🌐'">` : '🌐'}
      </div>
      <div class="link-card-content">
        <div class="link-card-title">${escapeHtml(link.title)}</div>
        ${link.note ? `<div class="link-card-note">${escapeHtml(link.note)}</div>` : ''}
        <div class="link-card-meta">
          <span class="link-card-url">${escapeHtml(cleanUrl(link.url))}</span>
          <span class="link-card-time">${timeAgo(link.savedAt)}</span>
        </div>
      </div>
      <button class="link-card-delete" data-delete="${link.id}" title="Delete">×</button>
    </div>
  `).join('');

  list.querySelectorAll('.link-card').forEach(card => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('.link-card-delete')) return;
      const url = card.dataset.url;
      if (url) chrome.tabs.create({ url });
    });
  });

  list.querySelectorAll('.link-card-delete').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteLink(btn.dataset.delete);
    });
  });
}

async function getLinks() {
  return new Promise(resolve => {
    chrome.storage.local.get(['webstash_links'], (result) => {
      resolve(result.webstash_links || []);
    });
  });
}

async function saveLinks(links) {
  return new Promise(resolve => {
    chrome.storage.local.set({ webstash_links: links }, resolve);
  });
}

function showFeedback() {
  const fb = $('#saveFeedback');
  fb.classList.add('show');
  setTimeout(() => fb.classList.remove('show'), 2000);
}

function cleanUrl(url) {
  try {
    const u = new URL(url);
    return u.hostname + (u.pathname !== '/' ? u.pathname : '');
  } catch {
    return url;
  }
}

function timeAgo(ts) {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks}w ago`;
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function escapeHtml(str) {
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}

function escapeAttr(str) {
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
