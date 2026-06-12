// ═══════════════════════════════════════════════════════════════════════
// Unified DEM Viewer – app.js
// Reads a folder of client JSON files, builds navigation, renders all
// sections from the Unified DEM Superprompt JSON schema.
// ═══════════════════════════════════════════════════════════════════════

/* ── State ────────────────────────────────────────────────────────── */
const state = {
  clients: [],
  temporaryClients: [], // Temporary clients for this session
  currentClientId: null,
  numberFmt: new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }),
  currencyFmt: new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }),
};

/* ── Cached DOM refs ─────────────────────────────────────────────── */
const el = {
  clientList: document.getElementById('clientList'),
  detail: document.getElementById('detail'),
  welcome: document.getElementById('welcome'),
  toast: document.getElementById('toast'),
  dirInput: document.getElementById('dirInput'),
  btnPickFolder: document.getElementById('btnPickFolder'),
  btnLoadBundled: document.getElementById('btnLoadBundled'),
  superpromptText: document.getElementById('superpromptText'),
  btnCopySuperprompt: document.getElementById('btnCopySuperprompt'),
  pasteJsonInput: document.getElementById('pasteJsonInput'),
  btnVisualizeJson: document.getElementById('btnVisualizeJson'),
  // Modal elements
  myClientsModal: document.getElementById('myClientsModal'),
  btnViewMyClients: document.getElementById('btnViewMyClients'),
  btnCloseModal: document.getElementById('btnCloseModal'),
  btnPickFolderModal: document.getElementById('btnPickFolderModal'),
  dirInputModal: document.getElementById('dirInputModal'),
  pasteJsonInputModal: document.getElementById('pasteJsonInputModal'),
  btnVisualizeJsonModal: document.getElementById('btnVisualizeJsonModal'),
};

const BUNDLED_JSON_DIR = 'Client JSONs';
const BUNDLED_MANIFEST_PATH = `${BUNDLED_JSON_DIR}/client-manifest.json`;

// ═══════════════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════════════

function toast(msg, ms = 2400) {
  el.toast.textContent = msg;
  el.toast.classList.add('show');
  setTimeout(() => el.toast.classList.remove('show'), ms);
}

async function loadSuperpromptIntoTextarea() {
  if (!el.superpromptText) return;

  // Prefer bundled text for local file usage where fetch may be blocked.
  if (typeof window.DEM_SUPERPROMPT === 'string' && window.DEM_SUPERPROMPT.trim()) {
    el.superpromptText.value = window.DEM_SUPERPROMPT.trim();
    return;
  }

  try {
    const res = await fetch('DEM Superprompt.txt', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    el.superpromptText.value = text.trim();
  } catch (e) {
    console.warn('Could not load DEM Superprompt.txt automatically:', e);
    el.superpromptText.value =
      'Could not auto-load DEM Superprompt.txt in this browser context. '
      + 'Copy the prompt directly from DEM Superprompt.txt and paste it into your AI.';
  }
}

function escapeHtml(s) {
  return String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function capitalize(s) {
  return String(s).charAt(0).toUpperCase() + String(s).slice(1);
}

function titleCase(s) {
  return String(s)
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function n(val) {
  if (typeof val === 'number') return state.numberFmt.format(val);
  if (typeof val === 'string' && val.trim() !== '' && !Number.isNaN(Number(val)))
    return state.numberFmt.format(Number(val));
  return String(val ?? '');
}

function money(val) {
  if (typeof val === 'number') return state.currencyFmt.format(val);
  if (typeof val === 'string' && val.trim() !== '' && !Number.isNaN(Number(val)))
    return state.currencyFmt.format(Number(val));
  return String(val ?? '');
}

function pill(text, kind) {
  return `<span class="pill pill--${kind}">${escapeHtml(String(text))}</span>`;
}

function badge(text, cls) {
  return `<span class="badge ${cls}">${escapeHtml(String(text))}</span>`;
}

// ── Signal Type Color Badges (muted palette) ─────────────────────
const SIGNAL_TYPE_COLORS = {
  executive_quote:      '#4a72a8',
  press_release:        '#3d8aa0',
  earnings_call:        '#6060a0',
  keynote:              '#7858a0',
  investor_letter:      '#7d55a0',
  outage_report:        '#a04848',
  user_review:          '#a86838',
  social_sentiment:     '#a07830',
  award:                '#3a7a50',
  analyst_report:       '#2a7888',
  benchmark:            '#2a6e65',
  job_posting:          '#3a6e48',
  tech_blog:            '#5a7e30',
  tech_talk:            '#2a6e65',
  vendor_announcement:  '#2a6280',
  cloud_migration:      '#2a6e98',
  product_launch:       '#8858b0',
  partnership:          '#4a72a8',
  acquisition:          '#a04060',
  org_change:           '#a88028',
  competitor_move:      '#a86830',
  regulatory:           '#a84848',
  market_trend:         '#5a6270',
  sec_filing:           '#4a5568',
};

function normalizeTypeKey(type) {
  return String(type || '')
    .trim()
    .toLowerCase()
    .replace(/[\s\-]+/g, '_');
}

function typeBadge(type) {
  if (!type) return '';
  const key = normalizeTypeKey(type);
  const color = SIGNAL_TYPE_COLORS[key] || '#4a5568';
  const label = titleCase(type);
  return `<span class="badge badge--type" style="background:${color}">${escapeHtml(label)}</span>`;
}

function sentimentBadge(sentiment) {
  if (!sentiment) return '';
  const s = String(sentiment).toLowerCase();
  const cls =
    s === 'positive' ? 'badge--positive' :
    s === 'negative' ? 'badge--negative' :
    s === 'mixed'    ? 'badge--mixed'    :
                       'badge--neutral';
  return badge(capitalize(s), cls);
}

function priorityBadge(priority) {
  if (!priority) return '';
  const p = String(priority).toLowerCase();
  const cls =
    p === 'high'   ? 'badge--negative' :
    p === 'medium' ? 'badge--mixed'    :
                     'badge--neutral';
  return badge(capitalize(p), cls);
}

function sourceLink(url, label) {
  if (!url || url === 'N/A') return label ? escapeHtml(label) : '';
  return `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(url)}" style="color:inherit; font-weight:bold; text-decoration:underline;">${escapeHtml(label || url)}</a>`;
}

function getClientName(data, fileName) {
  return (
    data?.report_metadata?.client_name ||
    data?.client ||
    fileName.replace(/\.json$/i, '')
  );
}

function headingHint(hint, sectionTitle) {
  if (!hint) return '';
  const label = `${sectionTitle} tip: ${hint}`;
  return `<span class="heading-hint" tabindex="0" role="note" title="${escapeHtml(hint)}" aria-label="${escapeHtml(label)}">?</span>`;
}

function renderSectionHeading(title, options = {}) {
  const { count, hint } = options;
  const badge = Number.isFinite(count) ? ` <span class="badge">${count}</span>` : '';
  return `<h2 class="section-heading">${escapeHtml(title)}${badge}${headingHint(hint, title)}</h2>`;
}

function renderSubheading(title, options = {}) {
  const { count, hint } = options;
  const badge = Number.isFinite(count) ? ` <span class="badge">${count}</span>` : '';
  return `<h3 class="section-subheading">${escapeHtml(title)}${badge}${headingHint(hint, title)}</h3>`;
}

// ═══════════════════════════════════════════════════════════════════════
// MODAL MANAGEMENT
// ═══════════════════════════════════════════════════════════════════════

function openModal() {
  if (el.myClientsModal) {
    el.myClientsModal.classList.remove('hidden');
    el.myClientsModal.setAttribute('aria-hidden', 'false');
    // Focus the close button for accessibility
    setTimeout(() => el.btnCloseModal?.focus(), 100);
  }
}

function closeModal() {
  if (el.myClientsModal) {
    el.myClientsModal.classList.add('hidden');
    el.myClientsModal.setAttribute('aria-hidden', 'true');
    // Clear inputs
    if (el.pasteJsonInputModal) el.pasteJsonInputModal.value = '';
    if (el.dirInputModal) el.dirInputModal.value = '';
  }
}

// Modal button event listeners
if (el.btnViewMyClients) {
  el.btnViewMyClients.addEventListener('click', openModal);
}

if (el.btnCloseModal) {
  el.btnCloseModal.addEventListener('click', closeModal);
}

// Close modal on overlay click
if (el.myClientsModal) {
  el.myClientsModal.addEventListener('click', (ev) => {
    if (ev.target === el.myClientsModal || ev.target.classList.contains('modal-overlay')) {
      closeModal();
    }
  });
  // Close modal on Escape key
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && !el.myClientsModal.classList.contains('hidden')) {
      closeModal();
    }
  });
}

// ═══════════════════════════════════════════════════════════════════════

// ── Finding Index Builder ────────────────────────────────────────
function buildFindingIndex(d) {
  const index = {};
  if (!d.pillars) return index;
  for (const pillarArr of Object.values(d.pillars)) {
    if (!Array.isArray(pillarArr)) continue;
    for (const finding of pillarArr) {
      if (finding.id) {
        index[finding.id] = finding;
      }
    }
  }
  return index;
}

// ═══════════════════════════════════════════════════════════════════════
// FOLDER LOADING (Modal Version)
// ═══════════════════════════════════════════════════════════════════════

if (el.btnPickFolderModal) {
  el.btnPickFolderModal.addEventListener('click', async () => {
    if ('showDirectoryPicker' in window) {
      try {
        const dirHandle = await window.showDirectoryPicker();
        const jsonFiles = [];
        for await (const entry of dirHandle.values()) {
          if (entry.kind === 'file' && entry.name.toLowerCase().endsWith('.json')) {
            jsonFiles.push(entry);
          }
        }
        if (!jsonFiles.length) {
          toast('No .json files found in the selected folder.');
          return;
        }
        const filePairs = await Promise.all(
          jsonFiles.map(async (fh) => ({ name: fh.name, file: await fh.getFile() }))
        );
        await loadFiles(filePairs.map((p) => p.file), true);
        closeModal();
      } catch (e) {
        if (e?.name !== 'AbortError') {
          console.error(e);
          toast('Could not access folder. Try the file-input fallback.');
        }
      }
    } else if (el.dirInputModal) {
      el.dirInputModal.click();
    }
  });
}

if (el.dirInputModal) {
  el.dirInputModal.addEventListener('change', async (ev) => {
    const files = Array.from(ev.target.files || []).filter((f) =>
      f.name.toLowerCase().endsWith('.json')
    );
    if (!files.length) {
      toast('No .json files selected.');
      return;
    }
    await loadFiles(files, true);
    closeModal();
  });
}

if (el.btnVisualizeJsonModal && el.pasteJsonInputModal) {
  el.btnVisualizeJsonModal.addEventListener('click', () => {
    const raw = el.pasteJsonInputModal.value.trim();
    if (!raw) {
      toast('Paste a client JSON first.');
      return;
    }

    const cleaned = raw
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch (e) {
      console.error('Invalid pasted JSON:', e);
      toast('Invalid JSON. Check for missing commas or quotes.');
      return;
    }

    const entries = Array.isArray(parsed) ? parsed : [parsed];
    const validEntries = entries.filter((x) => x && typeof x === 'object');

    if (!validEntries.length) {
      toast('No valid client object found in pasted JSON.');
      return;
    }

    const clients = validEntries.map((data, idx) => ({
      id: crypto.randomUUID(),
      name: getClientName(data, `Pasted Client ${idx + 1}.json`),
      sourceFile: 'Pasted JSON',
      data,
      isTemporary: true,
    }));

    setClients(clients, {
      sourceLabel: 'pasted client JSON object',
      messagePrefix: 'Visualized',
      isTemporary: true,
    });
    closeModal();
  });
}

// ═══════════════════════════════════════════════════════════════════════
// ORIGINAL FOLDER LOADING (for backward compatibility)
// ═══════════════════════════════════════════════════════════════════════

if (el.btnPickFolder) {
  el.btnPickFolder.addEventListener('click', async () => {
    if ('showDirectoryPicker' in window) {
      try {
        const dirHandle = await window.showDirectoryPicker();
        const jsonFiles = [];
        for await (const entry of dirHandle.values()) {
          if (entry.kind === 'file' && entry.name.toLowerCase().endsWith('.json')) {
            jsonFiles.push(entry);
          }
        }
        if (!jsonFiles.length) {
          toast('No .json files found in the selected folder.');
          return;
        }
        const filePairs = await Promise.all(
          jsonFiles.map(async (fh) => ({ name: fh.name, file: await fh.getFile() }))
        );
        await loadFiles(filePairs.map((p) => p.file));
      } catch (e) {
        if (e?.name !== 'AbortError') {
          console.error(e);
          toast('Could not access folder. Try the file-input fallback.');
        }
      }
    } else if (el.dirInput) {
      el.dirInput.click();
    }
  });
}

if (el.dirInput) {
  el.dirInput.addEventListener('change', async (ev) => {
    const files = Array.from(ev.target.files || []).filter((f) =>
      f.name.toLowerCase().endsWith('.json')
    );
    if (!files.length) {
      toast('No .json files selected.');
      return;
    }
    await loadFiles(files);
  });
}

if (el.btnCopySuperprompt && el.superpromptText) {
  el.btnCopySuperprompt.addEventListener('click', async () => {
    const text = el.superpromptText.value;
    if (!text.trim()) {
      toast('Superprompt text is empty.');
      return;
    }

    try {
      await navigator.clipboard.writeText(text);
      toast('Superprompt copied. Paste it into your AI chat.');
    } catch {
      el.superpromptText.focus();
      el.superpromptText.select();
      const copied = document.execCommand('copy');
      toast(copied ? 'Superprompt copied.' : 'Could not copy automatically.');
      el.superpromptText.setSelectionRange(0, 0);
    }
  });
}

if (el.btnVisualizeJson && el.pasteJsonInput) {
  el.btnVisualizeJson.addEventListener('click', () => {
    const raw = el.pasteJsonInput.value.trim();
    if (!raw) {
      toast('Paste a client JSON first.');
      return;
    }

    const cleaned = raw
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch (e) {
      console.error('Invalid pasted JSON:', e);
      toast('Invalid JSON. Check for missing commas or quotes.');
      return;
    }

    const entries = Array.isArray(parsed) ? parsed : [parsed];
    const validEntries = entries.filter((x) => x && typeof x === 'object');

    if (!validEntries.length) {
      toast('No valid client object found in pasted JSON.');
      return;
    }

    const clients = validEntries.map((data, idx) => ({
      id: crypto.randomUUID(),
      name: getClientName(data, `Pasted Client ${idx + 1}.json`),
      sourceFile: 'Pasted JSON',
      data,
    }));

    setClients(clients, {
      sourceLabel: 'pasted client JSON object',
      messagePrefix: 'Visualized',
    });
  });
}

if (el.btnLoadBundled) {
  el.btnLoadBundled.addEventListener('click', async () => {
    await loadBundledClients();
  });
}

loadSuperpromptIntoTextarea();
tryAutoLoadBundledClients();

function setClients(clients, options = {}) {
  const { sourceLabel = 'client file', messagePrefix = 'Loaded', isTemporary = false } = options;
  const results = [...clients];

  if (!results.length) {
    return;
  }

  results.sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
  );

  if (isTemporary) {
    state.temporaryClients = results;
  } else {
    state.clients = results;
  }

  buildClientList();
  const allClients = [...state.temporaryClients, ...state.clients];
  const firstClient = allClients[0];
  if (firstClient) {
    selectClient(firstClient.id);
  }
  toast(
    `${messagePrefix} ${results.length} ${sourceLabel}${
      results.length > 1 ? 's' : ''
    }.`
  );
}

async function loadFiles(files, isTemporary = false) {
  const results = (
    await Promise.all(
      files.map(async (f) => {
        try {
          const text = await f.text();
          const data = JSON.parse(text);
          return {
            id: crypto.randomUUID(),
            name: getClientName(data, f.name),
            sourceFile: f.name,
            data,
            isTemporary,
          };
        } catch (e) {
          console.warn('Skipping invalid JSON:', f.name, e);
          return null;
        }
      })
    )
  ).filter(Boolean);

  if (!results.length) {
    toast('No valid client JSON files found.');
    return;
  }

  setClients(results, {
    sourceLabel: 'client file',
    messagePrefix: 'Loaded',
    isTemporary,
  });
}

async function loadBundledClients() {
  let manifest;
  try {
    const manifestRes = await fetch(BUNDLED_MANIFEST_PATH, { cache: 'no-store' });
    if (!manifestRes.ok) {
      throw new Error(`Manifest HTTP ${manifestRes.status}`);
    }
    manifest = await manifestRes.json();
  } catch (e) {
    console.warn('Bundled manifest not available:', e);
    toast('Could not load bundled clients. Build client-manifest.json first.');
    return false;
  }

  const names = Array.isArray(manifest?.files)
    ? manifest.files.filter((x) => typeof x === 'string' && x.toLowerCase().endsWith('.json'))
    : [];

  if (!names.length) {
    toast('Bundled client manifest is empty.');
    return false;
  }

  const loaded = (
    await Promise.all(
      names.map(async (name) => {
        const safeName = encodeURIComponent(name).replaceAll('%2F', '/');
        const url = `${BUNDLED_JSON_DIR}/${safeName}`;
        try {
          const res = await fetch(url, { cache: 'no-store' });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = await res.json();
          return {
            id: crypto.randomUUID(),
            name: getClientName(data, name),
            sourceFile: name,
            data,
          };
        } catch (e) {
          console.warn('Skipping bundled JSON:', name, e);
          return null;
        }
      })
    )
  ).filter(Boolean);

  if (!loaded.length) {
    toast('No valid bundled client JSON files found.');
    return false;
  }

  setClients(loaded, {
    sourceLabel: 'bundled client file',
    messagePrefix: 'Loaded',
  });
  return true;
}

async function tryAutoLoadBundledClients() {
  try {
    const manifestRes = await fetch(BUNDLED_MANIFEST_PATH, { cache: 'no-store' });
    if (!manifestRes.ok) return;
    const manifest = await manifestRes.json();
    if (!Array.isArray(manifest?.files) || !manifest.files.length) return;
    await loadBundledClients();
  } catch (e) {
    console.warn('Auto-load skipped:', e);
  }
}

// ═══════════════════════════════════════════════════════════════════════
// LEFT-NAV & SECTION NAVIGATION
// ═══════════════════════════════════════════════════════════════════════

const NAV_SECTIONS = [
  { id: 'sec-overview',        label: 'Overview' },
  { id: 'sec-summary',         label: 'Executive Summary' },
  { id: 'sec-applications',    label: 'Applications' },
  { id: 'sec-pillar-ls',       label: 'Leadership Signals' },
  { id: 'sec-pillar-dr',       label: 'Digital Reputation' },
  { id: 'sec-pillar-fe',       label: 'Financial Signals' },
  { id: 'sec-pillar-tt',       label: 'Technology & Talent' },
  { id: 'sec-pillar-ts',       label: 'Transformation' },
  { id: 'sec-pillar-ic',       label: 'Industry & Competitive' },
  { id: 'sec-financial-table', label: 'Financial Signals' },
  { id: 'sec-opportunities',   label: 'DEM Opportunities' },
  { id: 'sec-talk-track',      label: 'Talk Track' },
  { id: 'sec-competitors',     label: 'Competitors' },
  { id: 'sec-benchmarks',      label: 'Industry Benchmarks' },
];

function buildClientList() {
  el.clientList.innerHTML = '';
  
  // Display temporary clients first with special styling
  for (const c of state.temporaryClients) {
    const li = document.createElement('li');
    li.setAttribute('role', 'treeitem');

    const btn = document.createElement('button');
    btn.className = 'client-item temporary';
    btn.textContent = c.name;
    btn.setAttribute('aria-selected', String(c.id === state.currentClientId));
    btn.setAttribute('title', 'This client is temporary for this session only');
    btn.addEventListener('click', () => selectClient(c.id));
    li.appendChild(btn);

    if (c.id === state.currentClientId) {
      const sub = document.createElement('div');
      sub.className = 'subnav';
      for (const s of NAV_SECTIONS) {
        const sb = document.createElement('button');
        sb.textContent = s.label;
        sb.addEventListener('click', () => scrollToSection(s.id));
        sub.appendChild(sb);
      }
      li.appendChild(sub);
    }

    el.clientList.appendChild(li);
  }
  
  // Display regular bundled clients
  for (const c of state.clients) {
    const li = document.createElement('li');
    li.setAttribute('role', 'treeitem');

    const btn = document.createElement('button');
    btn.className = 'client-item';
    btn.textContent = c.name;
    btn.setAttribute('aria-selected', String(c.id === state.currentClientId));
    btn.addEventListener('click', () => selectClient(c.id));
    li.appendChild(btn);

    if (c.id === state.currentClientId) {
      const sub = document.createElement('div');
      sub.className = 'subnav';
      for (const s of NAV_SECTIONS) {
        const sb = document.createElement('button');
        sb.textContent = s.label;
        sb.addEventListener('click', () => scrollToSection(s.id));
        sub.appendChild(sb);
      }
      li.appendChild(sub);
    }

    el.clientList.appendChild(li);
  }
}

function selectClient(clientId) {
  state.currentClientId = clientId;
  buildClientList();
  // Search in both temporary and regular clients
  let client = state.temporaryClients.find((x) => x.id === clientId);
  if (!client) {
    client = state.clients.find((x) => x.id === clientId);
  }
  if (!client) return;
  el.welcome.classList.add('hidden');
  el.detail.classList.remove('hidden');
  el.detail.innerHTML = renderClient(client);
  document.getElementById('main')?.focus();
}

function scrollToSection(anchorId) {
  const node = document.getElementById(anchorId);
  if (node) node.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') document.activeElement?.blur?.();
});

el.detail.addEventListener('click', (e) => {
  const link = e.target.closest('.finding-ref-link');
  if (!link) return;
  e.preventDefault();
  const href = link.getAttribute('href');
  if (!href) return;
  const targetId = href.replace(/^#/, '');
  const targetEl = document.getElementById(targetId);
  if (!targetEl) return;
  if (targetEl.tagName === 'DETAILS') {
    targetEl.setAttribute('open', '');
  }
  let parent = targetEl.parentElement;
  while (parent) {
    if (parent.tagName === 'DETAILS' && !parent.hasAttribute('open')) {
      parent.setAttribute('open', '');
    }
    parent = parent.parentElement;
  }
  targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

// ═══════════════════════════════════════════════════════════════════════
//
//  R E N D E R I N G
//
// ═══════════════════════════════════════════════════════════════════════

function renderClient(client) {
  const d = client.data || {};
  return [
    renderOverview(d, client),
    renderExecutiveSummary(d),
    renderApplications(d),
    renderPillar(
      d, 'leadership_strategic_signals', 'sec-pillar-ls',
      'Leadership & Strategic Signals'
    ),
    renderPillar(
      d, 'digital_reputation_user_sentiment', 'sec-pillar-dr',
      'Digital Reputation & User Sentiment'
    ),
    renderPillar(
      d, 'financial_earnings_signals', 'sec-pillar-fe',
      'Financial & Earnings Signals'
    ),
    renderPillar(
      d, 'technology_talent_investment', 'sec-pillar-tt',
      'Technology & Talent Investment'
    ),
    renderPillar(
      d, 'transformation_strategic_initiatives', 'sec-pillar-ts',
      'Transformation & Strategic Initiatives'
    ),
    renderPillar(
      d, 'industry_competitive_pressure', 'sec-pillar-ic',
      'Industry & Competitive Pressure'
    ),
    renderFinancialTable(d),
    renderOpportunities(d),
    renderTalkTrack(d),
    renderCompetitors(d),
    renderIndustryBenchmarks(d),
  ].join('');
}

// ── Overview ─────────────────────────────────────────────────────── */
function renderOverview(d, client) {
  const m = d.report_metadata || {};
  const clientName = m.client_name || d.client || client.name;

  const accentCycle = ['green', 'blue', 'purple', 'pink'];
  const metaItems = [
    m.industry && { label: 'Industry', value: m.industry },
    m.hq_location && { label: 'Headquarters', value: m.hq_location },
    m.employees != null && { label: 'Employees', value: n(m.employees) },
    m.annual_revenue != null && { label: 'Annual Revenue', value: money(m.annual_revenue) },
    m.ceo && { label: 'CEO', value: m.ceo },
    m.ticker && { label: 'Ticker', value: m.ticker },
    m.market_cap != null && { label: 'Market Cap', value: money(m.market_cap) },
    m.date_generated && { label: 'Report Date', value: m.date_generated },
  ].filter(Boolean);

  return `
  <section id="sec-overview" class="top-section">
    <div class="overview-banner">
      <h1 class="overview-client-name">${escapeHtml(clientName)}</h1>
      ${client.sourceFile ? `<p class="overview-subtitle">Source: ${escapeHtml(client.sourceFile)}</p>` : ''}
    </div>
    <div class="overview-stats-grid">
      ${metaItems
        .map(
          (item, i) => `
        <div class="overview-card overview-card--accent-${accentCycle[i % accentCycle.length]}">
          <div class="overview-card__label">${escapeHtml(item.label)}</div>
          <div class="overview-card__value">${escapeHtml(String(item.value))}</div>
        </div>`
        )
        .join('')}
    </div>
  </section>`;
}

// ── Executive Summary ────────────────────────────────────────────── */
function renderExecutiveSummary(d) {
  if (!d.executive_summary) return '';
  return `
  <section id="sec-summary" class="top-section">
    ${renderSectionHeading('Executive Summary', {
      hint: 'Align discovery to business priorities and current pressure points.'
    })}
    <div class="exec-summary-card">
      <p>${escapeHtml(d.executive_summary)}</p>
    </div>
    ${renderLeadership(d)}
  </section>`;
}

// ── Leadership (under Executive Summary) ───────────────────────────
function renderLeadership(d) {
  const leaders = Array.isArray(d.report_metadata?.leadership)
    ? d.report_metadata.leadership
    : [];
  if (!leaders.length) return '';

  return `
    <div class="leadership-section">
      ${renderSubheading('Leadership', {
        count: leaders.length,
        hint: 'Review LinkedIn and public statements so customer conversations stay leadership-aligned.'
      })}
      <div class="table-wrapper">
        <table class="styled-table leadership-table">
          <thead>
            <tr>
              <th style="width:40px">#</th>
              <th>Name</th>
              <th>Role</th>
              <th style="width:100px">LinkedIn</th>
            </tr>
          </thead>
          <tbody>
            ${leaders
              .map(
                (l, i) => `
              <tr class="${i % 2 === 1 ? 'row-alt' : ''}">
                <td>${i + 1}</td>
                <td><strong>${escapeHtml(l.name)}</strong></td>
                <td>${escapeHtml(l.role || '\u2014')}</td>
                <td>${
                  l.linkedin
                    ? `<a href="${escapeHtml(l.linkedin)}" target="_blank" rel="noopener">View \u2197</a>`
                    : '\u2014'
                }</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>`;
}

// ── Applications ─────────────────────────────────────────────────── */
function renderApplications(d) {
  const apps = Array.isArray(d.applications) ? d.applications : [];
  if (!apps.length) return '';
  return `
  <section id="sec-applications" class="top-section">
    ${renderSectionHeading('Applications', {
      count: apps.length,
      hint: 'Prioritize app conversations by traffic, sentiment, and business impact.'
    })}
    ${apps.map(renderApp).join('')}
  </section>`;
}

function renderApp(app) {
  const voc  = app.voice_of_customer || {};
  const tps  = app.third_party_services || {};
  const tools = Array.isArray(app.competitive_observability_tools) ? app.competitive_observability_tools : [];
  const pos   = Array.isArray(voc.top_positive_themes) ? voc.top_positive_themes : [];
  const neg   = Array.isArray(voc.top_negative_themes) ? voc.top_negative_themes : [];
  const journeys = Array.isArray(app.priority_user_journeys) ? app.priority_user_journeys : [];
  const sessionCount = app.annual_visits;

  const metaRows = [
    app.domain && { label: 'Domain / ID', value: escapeHtml(app.domain) },
    app.monthly_visits != null && { label: 'Monthly Visits', value: n(app.monthly_visits) },
    app.annual_visits != null && { label: 'Annual Visits', value: n(app.annual_visits) },
  ].filter(Boolean);

  return `
  <details class="app-card">
    <summary>
      ${escapeHtml(app.name || '(Unnamed App)')}
      ${app.type ? badge(app.type, '') : ''}
      ${sentimentBadge(voc.overall_sentiment)}
      ${sessionCount != null ? `<span class="sessions-count">${n(sessionCount)} sessions</span>` : ''}
    </summary>

    ${metaRows.length ? `
    <div class="table-wrapper" style="margin:0.75rem 0">
      <table class="styled-table leadership-table no-header">
        <tbody>
          ${metaRows.map((r, i) => `
          <tr class="${i % 2 === 1 ? 'row-alt' : ''}">
            <td class="meta-label">${escapeHtml(r.label)}</td>
            <td><strong>${r.value}</strong></td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>` : ''}

    ${journeys.length ? `
      ${renderSubheading('Priority User Journeys', {
        count: journeys.length,
        hint: 'Use these to validate Business Flows, Synthetics, and prioritized custom views.'
      })}
      <ul class="journey-list">
        ${journeys.map((j) => `<li>${escapeHtml(j)}</li>`).join('')}
      </ul>
    ` : ''}

    ${voc.overall_sentiment || pos.length || neg.length ? `
      <h3 class="section-subheading">Voice of Customer${headingHint('Translate sentiment into measurable experience goals and outcomes.', 'Voice of Customer')} ${sentimentBadge(voc.overall_sentiment)}</h3>
      ${pos.length ? `<div class="theme-group"><strong>Positive Themes</strong><div class="pills">${pos.map((x) => pill(x, 'pos')).join('')}</div></div>` : ''}
      ${neg.length ? `<div class="theme-group"><strong>Negative Themes</strong><div class="pills">${neg.map((x) => pill(x, 'neg')).join('')}</div></div>` : ''}
    ` : ''}

    ${tools.length ? `
      ${renderSubheading('Competitive Observability Tools', {
        count: tools.length,
        hint: 'Understand incumbent tools to position Dynatrace differentiation clearly.'
      })}
      <div class="pills">${tools.map((x) => pill(x, 'tool')).join('')}</div>
    ` : ''}

    ${Object.keys(tps).some((cat) => Array.isArray(tps[cat]) && tps[cat].length) ? `
      ${renderSubheading('Third-Party Services', {
        hint: 'Surface external dependencies that may drive customer experience risk.'
      })}
      ${Object.entries(tps)
        .map(([cat, arr]) =>
          Array.isArray(arr) && arr.length
            ? `<div class="theme-group"><strong>${escapeHtml(titleCase(cat))}</strong><div class="pills">${arr.map((x) => pill(x, 'svc')).join('')}</div></div>`
            : ''
        )
        .join('')}
    ` : ''}
  </details>`;
}

// ── Pillar Renderer (generic for all 6 pillars) ─────────────────── */
function renderPillar(d, key, sectionId, title) {
  const findings = d.pillars?.[key];
  if (!Array.isArray(findings) || !findings.length) return '';
  return `
  <section id="${sectionId}" class="top-section">
    ${renderSectionHeading(title, {
      count: findings.length,
      hint: 'Use these evidence points to tailor your POV and value story.'
    })}
    ${findings.map(renderFinding).join('')}
  </section>`;
}

function renderFinding(f) {
  const tags = Array.isArray(f.tags) ? f.tags : [];

  const metaRows = [
    f.speaker_or_author && { label: 'Speaker', value: `<strong>${escapeHtml(f.speaker_or_author)}</strong>${f.speaker_title ? ` &mdash; ${escapeHtml(f.speaker_title)}` : ''}` },
    f.monetary_impact && { label: 'Monetary Impact', value: escapeHtml(f.monetary_impact) },
    f.app_ref && { label: 'App Ref', value: escapeHtml(f.app_ref) },
    f.source_name && { label: 'Source', value: sourceLink(f.source_url, f.source_name) },
    f.source_date && { label: 'Date', value: escapeHtml(f.source_date) },
  ].filter(Boolean);

  return `
  <details class="finding-card" id="finding-${escapeHtml(f.id || '')}">
    <summary>
      <span class="finding-id mono">${escapeHtml(f.id || '')}</span>
      ${f.type ? typeBadge(f.type) : ''}
      ${escapeHtml(f.headline || '(No headline)')}
    </summary>
    <div class="finding-body">
      ${f.detail ? `<p class="finding-detail">${escapeHtml(f.detail)}</p>` : ''}
      ${metaRows.length ? `
      <div class="table-wrapper">
        <table class="styled-table leadership-table no-header">
          <tbody>
            ${metaRows.map((r, i) => `
            <tr class="${i % 2 === 1 ? 'row-alt' : ''}">
              <td class="meta-label">${r.label}</td>
              <td>${r.value}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>` : ''}
      ${tags.length ? `<div class="pills" style="margin-top:0.5rem">${tags.map((t) => pill(t, 'tag')).join('')}</div>` : ''}
    </div>
  </details>`;
}

// ── Financial Signals Table ──────────────────────────────────────── */
function renderFinancialTable(d) {
  const rows = Array.isArray(d.financial_signals_table) ? d.financial_signals_table : [];
  if (!rows.length) return '';
  return `
  <section id="sec-financial-table" class="top-section">
    ${renderSectionHeading('Financial Signals', {
      count: rows.length,
      hint: 'Connect reliability and performance improvements to financial outcomes.'
    })}
    <div class="table-wrapper">
      <table class="styled-table leadership-table">
        <thead>
          <tr>
            <th style="width:40px">#</th>
            <th>Metric</th>
            <th>Value</th>
            <th style="width:120px">Source</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map((r, i) => `
          <tr class="${i % 2 === 1 ? 'row-alt' : ''}">
            <td>${i + 1}</td>
            <td><strong>${escapeHtml(r.metric || '')}</strong></td>
            <td>${escapeHtml(r.value || '')}</td>
            <td>${sourceLink(r.source_url, r.source_label || 'Link')}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>
  </section>`;
}

// ── DEM Opportunity Map ──────────────────────────────────────────── */
function renderOpportunities(d) {
  const ops = Array.isArray(d.dem_opportunity_map) ? d.dem_opportunity_map : [];
  if (!ops.length) return '';
  const findingIndex = buildFindingIndex(d);

  return `
  <section id="sec-opportunities" class="top-section">
    ${renderSectionHeading('DEM Opportunity Map', {
      count: ops.length,
      hint: 'Turn insights into prioritized, actionable next steps for teams.'
    })}
    <div class="table-wrapper">
      <table class="styled-table leadership-table">
        <thead>
          <tr>
            <th style="width:40px">#</th>
            <th style="width:80px">Priority</th>
            <th>Opportunity</th>
            <th>Finding Refs</th>
          </tr>
        </thead>
        <tbody>
          ${ops.map((o, idx) => {
            const refs = Array.isArray(o.finding_refs) ? o.finding_refs : [];
            const typeGroups = {};
            for (const refId of refs) {
              const refFinding = findingIndex[refId];
              const refType = refFinding?.type || 'unknown';
              const typeKey = normalizeTypeKey(refType);
              if (!typeGroups[typeKey]) { typeGroups[typeKey] = { type: refType, ids: [] }; }
              typeGroups[typeKey].ids.push(refId);
            }
            const groupedRefHtml = Object.values(typeGroups)
              .map((group) => {
                const idsHtml = group.ids
                  .map((id) => `<a href="#finding-${escapeHtml(id)}" class="finding-ref-link"><code>${escapeHtml(id)}</code></a>`)
                  .join(' ');
                return `<span class="ref-type-group">${typeBadge(group.type)} ${idsHtml}</span>`;
              })
              .join(' ');
            return `
          <tr class="${idx % 2 === 1 ? 'row-alt' : ''}">
            <td>${idx + 1}</td>
            <td>${priorityBadge(o.priority)}</td>
            <td>${escapeHtml(o.finding || '')}</td>
            <td>${groupedRefHtml}</td>
          </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>
  </section>`;
}

// ── Recommended Talk Track ───────────────────────────────────────── */
function renderTalkTrack(d) {
  if (!d.recommended_talk_track) return '';
  return `
  <section id="sec-talk-track" class="top-section">
    ${renderSectionHeading('Recommended Talk Track', {
      hint: 'Use this concise storyline for stakeholder readouts and alignment.'
    })}
    <div class="exec-summary-card">
      <p>${escapeHtml(d.recommended_talk_track)}</p>
    </div>
  </section>`;
}

// ── Competitors ──────────────────────────────────────────────────── */
function renderCompetitors(d) {
  const comps = Array.isArray(d.competitors) ? d.competitors : [];
  if (!comps.length) return '';
  return `
  <section id="sec-competitors" class="top-section">
    ${renderSectionHeading('Competitors', {
      count: comps.length,
      hint: 'Benchmark competitor moves to create urgency and context.'
    })}
    <div class="table-wrapper">
      <table class="styled-table leadership-table">
        <thead>
          <tr>
            <th style="width:40px">#</th>
            <th style="width:160px">Competitor</th>
            <th>Key Moves</th>
            <th style="width:80px">Source</th>
          </tr>
        </thead>
        <tbody>
          ${comps.map((c, i) => `
          <tr class="${i % 2 === 1 ? 'row-alt' : ''}">
            <td>${i + 1}</td>
            <td><strong>${escapeHtml(c.name || '')}</strong></td>
            <td>${escapeHtml(c.key_moves || '')}</td>
            <td>${c.source_url ? sourceLink(c.source_url, c.source_label || 'Link') : '\u2014'}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>
  </section>`;
}

// ── Industry Benchmarks ──────────────────────────────────────────── */
function renderIndustryBenchmarks(d) {
  const benchmarks = Array.isArray(d.industry_benchmarks) ? d.industry_benchmarks : [];
  if (!benchmarks.length) return '';
  return `
  <section id="sec-benchmarks" class="top-section">
    ${renderSectionHeading('Industry Benchmarks', {
      count: benchmarks.length,
      hint: 'Set realistic targets and maturity goals using external baselines.'
    })}
    <div class="table-wrapper">
      <table class="styled-table leadership-table">
        <thead>
          <tr>
            <th style="width:40px">#</th>
            <th>Benchmark</th>
            <th>Value</th>
            <th style="width:100px">Source</th>
          </tr>
        </thead>
        <tbody>
          ${benchmarks.map((b, i) => `
          <tr class="${i % 2 === 1 ? 'row-alt' : ''}">
            <td>${i + 1}</td>
            <td><strong>${escapeHtml(b.benchmark || '')}</strong></td>
            <td>${escapeHtml(b.value || '')}</td>
            <td>${sourceLink(b.source_url, b.source_label || 'Link')}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>
  </section>`;
}

// ── Observability Footprint & Third-Party Risk (rendered after overview)
// These are text blocks rendered inline at the top if present ──────
// NOTE: These are included in the executive-summary section flow.
// If you want them as standalone sections, uncomment and add
// them to the renderClient() array.
//
// function renderObservabilityFootprint(d) {
//   if (!d.observability_footprint_summary) return '';
//   return `
//   <section class="group">
//     <h2 class="group__title">Observability Footprint</h2>
//     <p class="summary-text">${escapeHtml(d.observability_footprint_summary)}</p>
//   </section>`;
// }
//
// function renderThirdPartyRisk(d) {
//   const tpr = d.third_party_risk_summary;
//   if (!tpr) return '';
//   return `
//   <section class="group">
//     <h2 class="group__title">Third-Party Risk Summary</h2>
//     <dl class="meta-grid">
//       <dt>Total Scripts</dt><dd>${n(tpr.total_scripts_detected)}</dd>
//       <dt>High-Risk Categories</dt><dd>${(tpr.high_risk_categories||[]).join(', ')}</dd>
//       <dt>DEM Implication</dt><dd>${escapeHtml(tpr.dem_implication||'')}</dd>
//     </dl>
//   </section>`;
// }
