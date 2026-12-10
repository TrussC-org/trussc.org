// TrussC Addons - Registry browser
// Fetches registry.json from trussc-addons (gh-pages) and renders the parts list.
(() => {
'use strict';

const REGISTRY_URLS = [
    'https://raw.githubusercontent.com/TrussC-org/trussc-addons/gh-pages/registry.json',
    'https://trussc-org.github.io/trussc-addons/registry.json'
];

const GITHUB_ICON = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z"/></svg>';

const DEFAULT_I18N = {
    loading: 'Loading addons...',
    errorTitle: 'Could not load addon registry',
    errorBody: 'Please check your network connection and try again.',
    emptyResult: 'No addons match your filters.',
    countLabel: (n, total) => `${n} / ${total} addons`,
    lastUpdated: 'Last updated',
    searchPlaceholder: 'Search by name, description, keyword...',
    filterAll: 'All',
    filterBundled: 'Bundled',
    filterCommunity: 'Community',
    licenseUnknown: 'Unknown',
    platformsNotDeclared: 'No platforms declared',
    author: 'Author',
    version: 'Version',
    license: 'License',
    trusscVersion: 'TrussC version',
    category: 'Category',
    dependencies: 'Dependencies',
    keywords: 'Keywords',
    sourceLink: 'Source',
    demoLink: 'Demo',
    detailsToggleOpen: 'More',
    detailsToggleClose: 'Less',
    descMissing: '',
    platformLabels: {
        macos: 'macOS',
        win: 'Windows',
        linux: 'Linux',
        web: 'Web',
        android: 'Android',
        ios: 'iOS'
    },
    categoryLabels: {
        '3d': '3D',
        'ai': 'AI',
        'algorithms': 'Algorithms',
        'animation': 'Animation',
        'bridges': 'Bridges',
        'computer-vision': 'Computer Vision',
        'game': 'Game',
        'graphics': 'Graphics',
        'gui': 'GUI',
        'hardware': 'Hardware',
        'machine-learning': 'ML',
        'network': 'Network',
        'physics': 'Physics',
        'sound': 'Sound',
        'typography': 'Typography',
        'utilities': 'Utilities',
        'video': 'Video',
        'web': 'Web',
        'misc': 'Misc'
    }
};

const I18N = Object.assign({}, DEFAULT_I18N, window.ADDONS_I18N || {});
const PLATFORM_LABELS = I18N.platformLabels || DEFAULT_I18N.platformLabels;
const CATEGORY_LABELS = I18N.categoryLabels || DEFAULT_I18N.categoryLabels;
const CATEGORY_ORDER = Object.keys(DEFAULT_I18N.categoryLabels);

let allAddons = [];
let ready = false;
const filters = { query: '', bundle: 'all', category: 'all', platform: 'all' };
const byId = id => document.getElementById(id);
const list = value => Array.isArray(value) ? value : [];
const nonempty = value => typeof value === 'string' && value.trim();
const platformKey = value => {
    const key = String(value).trim().toLowerCase();
    return key === 'windows' ? 'win' : key;
};
const platformLabel = value => PLATFORM_LABELS[platformKey(value)] || String(value);

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
}

// Registry links must not introduce executable URL schemes.
function safeUrl(value) {
    if (!nonempty(value)) return '';
    try {
        const url = new URL(value);
        return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
    } catch {
        return '';
    }
}

function label(text, className = '') {
    return `<span class="label ${className}">${escapeHtml(text)}</span>`;
}

function filterOption(value, text) {
    const selected = value === 'all';
    return `<button type="button" data-value="${escapeHtml(value)}" class="${selected ? 'on' : ''}" aria-pressed="${selected}"><span>${escapeHtml(text)}</span></button>`;
}

function populateFilters() {
    const categories = new Set(allAddons.map(a => a.category || 'misc'));
    const orderedCategories = [
        ...CATEGORY_ORDER.filter(c => categories.has(c)),
        ...[...categories].filter(c => !CATEGORY_ORDER.includes(c))
    ];
    byId('addons-category-filter').innerHTML = filterOption('all', I18N.filterAll)
        + orderedCategories.map(c => filterOption(c, CATEGORY_LABELS[c] || c)).join('');

    const platforms = new Map();
    allAddons.forEach(a => list(a.platforms).forEach(p => {
        if (!platforms.has(platformKey(p))) platforms.set(platformKey(p), platformLabel(p));
    }));
    const orderedPlatforms = [
        ...Object.keys(PLATFORM_LABELS).filter(p => platforms.has(p)),
        ...[...platforms.keys()].filter(p => !Object.hasOwn(PLATFORM_LABELS, p))
    ];
    byId('addons-platform-filter').innerHTML = filterOption('all', I18N.filterAll)
        + orderedPlatforms.map(p => filterOption(p, platforms.get(p))).join('');
    syncFilters();
}

function syncFilters() {
    ['bundle', 'category', 'platform'].forEach(key => {
        byId(`addons-${key}-filter`).querySelectorAll('button').forEach(button => {
            const selected = button.dataset.value === filters[key];
            button.classList.toggle('on', selected);
            button.setAttribute('aria-pressed', String(selected));
        });
    });
}

async function loadRegistry() {
    ready = false;
    byId('addons-grid').hidden = true;
    byId('addons-empty').hidden = true;
    byId('addons-meta').hidden = true;
    byId('addons-status').hidden = false;
    byId('addons-status').textContent = I18N.loading;
    byId('addons-count').textContent = 'LOADING ADDONS';
    byId('addons-results').setAttribute('aria-busy', 'true');
    let data;
    let lastError;
    for (const url of REGISTRY_URLS) {
        try {
            const response = await fetch(url, { cache: 'no-cache' });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const candidate = await response.json();
            if (!candidate || !Array.isArray(candidate.addons)) throw new Error('Invalid addon registry');
            data = candidate;
            break;
        } catch (error) {
            lastError = error;
        }
    }
    byId('addons-results').setAttribute('aria-busy', 'false');
    if (!data) {
        byId('addons-count').textContent = 'REGISTRY UNAVAILABLE';
        byId('addons-status').innerHTML = `<p><strong>${escapeHtml(I18N.errorTitle)}</strong></p>
            <p>${escapeHtml(I18N.errorBody)}</p>
            <p class="addons-error-detail">${escapeHtml(String(lastError))}</p>
            <button class="btn btn-ghost btn-sm" type="button" id="addons-retry">Try again</button>`;
        byId('addons-retry').addEventListener('click', loadRegistry);
        return;
    }
    allAddons = data.addons.filter(a => a && typeof a === 'object');
    // Part numbers, as in a parts list: B for bundled, C for community, in registry order
    const counts = { B: 0, C: 0 };
    allAddons.forEach(a => { const k = a.bundled ? 'B' : 'C'; a.partNo = k + '-' + String(++counts[k]).padStart(2, '0'); });
    populateFilters();
    const updated = data.last_updated ? new Date(data.last_updated) : null;
    if (updated && !Number.isNaN(updated.getTime())) {
        byId('addons-meta').textContent = `${I18N.lastUpdated} ${updated.toLocaleString()}`;
        byId('addons-meta').hidden = false;
    }
    ready = true;
    byId('addons-status').hidden = true;
    render();
}

function matchesFilter(addon) {
    if (filters.bundle === 'bundled' && !addon.bundled) return false;
    if (filters.bundle === 'community' && addon.bundled) return false;
    if (filters.category !== 'all' && (addon.category || 'misc') !== filters.category) return false;
    if (filters.platform !== 'all' && !list(addon.platforms).some(p => platformKey(p) === filters.platform)) return false;
    const haystack = [addon.name, addon.owner, addon.description, addon.author, addon.category, ...list(addon.keywords)]
        .filter(Boolean).join(' ').toLowerCase();
    return !filters.query || haystack.includes(filters.query);
}

function render() {
    if (!ready) return;
    const filtered = allAddons.filter(matchesFilter);
    byId('addons-count').textContent = I18N.countLabel(filtered.length, allAddons.length).toUpperCase();
    byId('addons-empty').hidden = filtered.length !== 0;
    byId('addons-grid').hidden = filtered.length === 0;
    byId('addons-grid').innerHTML = filtered.map(renderCard).join('');
    byId('addons-grid').querySelectorAll('.addon-thumb img').forEach(img => {
        img.addEventListener('error', () => img.parentElement.remove(), { once: true });
    });
}

function formatStars(n) {
    if (n < 1000) return String(n);
    const k = n / 1000;
    return (k >= 10 ? Math.round(k) : k.toFixed(1).replace(/\.0$/, '')) + 'k';
}

function iconLink(url, title, icon) {
    const href = safeUrl(url);
    if (!href) return '';
    return `<a class="btn-icon" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer"
        title="${escapeHtml(title)}" aria-label="${escapeHtml(title)}">${icon}</a>`;
}

function renderCard(addon, index) {
    const name = escapeHtml(addon.name);
    const owner = !addon.bundled && addon.owner ? `<span class="addon-owner">${escapeHtml(addon.owner)}/</span>` : '';
    const category = CATEGORY_LABELS[addon.category] || addon.category || CATEGORY_LABELS.misc;
    const screenshot = safeUrl(addon.screenshot);
    const thumb = screenshot ? `<div class="addon-thumb"><img src="${escapeHtml(screenshot)}" alt="${name} screenshot" loading="lazy"></div>` : '';
    const description = nonempty(addon.description) ? `<p class="addon-description">${escapeHtml(addon.description)}</p>` : '';
    const stars = Number(addon.stars) || 0;
    const starLabel = stars > 0 ? `<span class="addon-stars" title="${escapeHtml(stars)} GitHub stars"><span aria-hidden="true">★</span> ${escapeHtml(formatStars(stars))}</span>` : '';
    const githubIcon = GITHUB_ICON;
    const source = iconLink(addon.url, `${I18N.sourceLink}: ${addon.name} on GitHub`, githubIcon);
    const demo = iconLink(addon.demo_url, `${I18N.demoLink}: ${addon.name}`,
        '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>');
    const details = renderDetails(addon);
    const toggle = details ? `<button class="btn-icon addon-toggle-details" type="button" aria-controls="addon-details-${index}"
        aria-expanded="false" aria-label="${escapeHtml(I18N.detailsToggleOpen + ': ' + addon.name)}"
        data-name="${name}" title="${escapeHtml(I18N.detailsToggleOpen)}">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg></button>` : '';
    return `<article class="addon-card${thumb ? ' has-shot' : ''}" aria-labelledby="addon-name-${index}">
        ${thumb}<div class="addon-body">
            <div class="addon-top"><span class="addon-partno">${escapeHtml(addon.partNo || '')}</span>${starLabel}</div>
            <h2 class="addon-name" id="addon-name-${index}">${owner}${name}</h2>
            <div class="addon-labels">${label(category, 'addon-category')}${addon.bundled ? label('BUNDLED', 'addon-bundled') : ''}</div>
            ${description}
            <div class="addon-footer"><div class="addon-meta">${label(nonempty(addon.license) ? addon.license : I18N.licenseUnknown)}</div>
                <div class="addon-actions">${demo}${source}${toggle}</div></div>
        </div>
        ${details ? `<dl id="addon-details-${index}" class="addon-details" hidden>${details}</dl>` : ''}
    </article>`;
}

function renderDetails(addon) {
    const parts = [];
    const row = (key, value) => parts.push(`<div class="addon-detail-row"><dt class="addon-detail-key">${escapeHtml(key)}</dt><dd class="addon-detail-val">${value}</dd></div>`);
    if (nonempty(addon.author)) row(I18N.author, escapeHtml(addon.author));
    const version = nonempty(addon.version) && addon.version !== 'unknown' ? addon.version : addon.latest_tag;
    if (nonempty(version)) row(I18N.version, escapeHtml(version));
    if (nonempty(addon.trussc_version)) row(I18N.trusscVersion, escapeHtml(addon.trussc_version));
    if (list(addon.platforms).length) {
        const platforms = [...new Set(addon.platforms.map(platformKey))];
        row('Platforms', `<div class="addon-pills">${platforms.map(p => label(platformLabel(p))).join('')}</div>`);
    }
    if (list(addon.keywords).length) row(I18N.keywords, `<div class="addon-pills">${addon.keywords.map(k => label(k)).join('')}</div>`);
    if (list(addon.dependencies).length) {
        const items = addon.dependencies.map(dependency => {
            if (typeof dependency === 'string') return `<li>${escapeHtml(dependency)}</li>`;
            if (!dependency || typeof dependency !== 'object') return '';
            const ref = dependency.tag || dependency.branch || dependency.commit || '';
            const text = (dependency.name || dependency.url || '') + (ref ? ` @ ${ref}` : '');
            const url = safeUrl(dependency.url);
            return url ? `<li><a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(text)}</a></li>` : `<li>${escapeHtml(text)}</li>`;
        }).join('');
        row(I18N.dependencies, `<ul class="addon-deplist">${items}</ul>`);
    }
    return parts.join('');
}

function init() {
    const search = byId('addons-search');
    search.placeholder = I18N.searchPlaceholder;
    search.addEventListener('input', () => {
        filters.query = search.value.trim().toLowerCase();
        render();
    });
    ['bundle', 'category', 'platform'].forEach(key => {
        const group = byId(`addons-${key}-filter`);
        group.addEventListener('click', event => {
            const button = event.target.closest('button[data-value]');
            if (!button || !group.contains(button)) return;
            filters[key] = button.dataset.value;
            syncFilters();
            render();
        });
    });
    byId('addons-empty').querySelector('p').textContent = I18N.emptyResult;
    byId('addons-clear').addEventListener('click', () => {
        Object.assign(filters, { query: '', bundle: 'all', category: 'all', platform: 'all' });
        search.value = '';
        syncFilters();
        render();
        search.focus();
    });
    byId('addons-grid').addEventListener('click', event => {
        const button = event.target.closest('.addon-toggle-details');
        if (!button) return;
        const expanded = button.getAttribute('aria-expanded') !== 'true';
        const text = expanded ? I18N.detailsToggleClose : I18N.detailsToggleOpen;
        byId(button.getAttribute('aria-controls')).hidden = !expanded;
        button.closest('.addon-card').classList.toggle('expanded', expanded);
        button.setAttribute('aria-expanded', String(expanded));
        button.setAttribute('aria-label', `${text}: ${button.dataset.name}`);
        button.title = text;
    });
    document.addEventListener('keydown', event => {
        const target = event.target;
        if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.isComposing
            || target.isContentEditable || target.closest('input, textarea, select, [role="textbox"]')) return;
        event.preventDefault();
        search.focus();
    });
    loadRegistry();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
})();

