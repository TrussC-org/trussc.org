// oF guide: the oF -> TrussC mapping tables (from generated/of-mapping.json), category toggles and search.
// Also loaded by the license page for the section layout and code colouring at the end.
const LANG = document.documentElement.lang || 'en';
document.addEventListener('DOMContentLoaded', async () => {
    initApiCategoryToggle();
    await loadApiMapping();
    initApiSearch();
});

async function loadApiMapping() {
    const container = document.getElementById('api-tables');
    if (!container) return;
    try {
        const response = await fetch('/generated/of-mapping.json');
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        renderApiTables(await response.json(), container);
        initApiCategoryToggle(container);
    } catch (error) {
        console.error('Failed to load of-mapping.json:', error);
        container.innerHTML = '<p role="status">Failed to load API mapping data.</p>';
    }
}

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
    })[char]);
}

function renderCategoryTables(categories) {
    return categories.map(cat => {
        const id = escapeHtml(cat.id);
        const name = escapeHtml(cat['name_' + LANG] || cat.name);
        const notes = { ja: '備考', ko: '비고' }[LANG] || 'Notes';
        const rows = cat.mappings.map(mapping =>
            `<tr><td><code>${escapeHtml(mapping.of)}</code></td><td><code>${escapeHtml(mapping.tc)}</code></td><td>${escapeHtml(mapping['notes_' + LANG] || mapping.notes)}</td></tr>`
        ).join('\n');
        return `<div class="api-category">
            <h3 class="api-category-heading">
                <button type="button" class="api-category-title btn btn-ghost" data-toggle="${id}" aria-controls="${id}" aria-expanded="true">
                    <span>${name}</span>
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>
                </button>
            </h3>
            <div class="api-table-wrapper" id="${id}" tabindex="0" role="region" aria-label="${name}">
                <table class="api-table">
                    <thead><tr><th scope="col">openFrameworks</th><th scope="col">TrussC</th><th scope="col">${notes}</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
        </div>`;
    }).join('\n');
}

function renderApiTables(data, container) {
    const labels = { ja: ['関数', '型'], ko: ['함수', '타입'] }[LANG] || ['Functions', 'Types'];
    let html = '';
    if (data.functions?.length) {
        html += `<h3 class="api-section-heading">${labels[0]}</h3>`;
        html += renderCategoryTables(data.functions);
    }
    if (data.types?.length) {
        html += `<h3 class="api-section-heading">${labels[1]}</h3>`;
        html += renderCategoryTables(data.types);
    }
    container.innerHTML = html;
}

function setCategoryExpanded(category, expanded) {
    category.classList.toggle('collapsed', !expanded);
    category.querySelector('.api-category-title').setAttribute('aria-expanded', String(expanded));
    category.querySelector('.api-table-wrapper').hidden = !expanded;
}

function initApiCategoryToggle(root = document) {
    root.querySelectorAll('button.api-category-title').forEach(button => {
        if (button.dataset.initialized) return;
        button.dataset.initialized = 'true';
        button.addEventListener('click', () => {
            setCategoryExpanded(button.closest('.api-category'), button.getAttribute('aria-expanded') !== 'true');
        });
    });
}

function initApiSearch() {
    const searchInput = document.getElementById('api-search');
    if (!searchInput) return;
    const tables = document.querySelectorAll('#api-tables .api-table');
    const filter = () => {
        const query = searchInput.value.toLowerCase().trim();
        tables.forEach(table => {
            table.querySelectorAll('tbody tr').forEach(row => {
                const matches = query === '' || row.textContent.toLowerCase().includes(query);
                row.classList.toggle('hidden', !matches);
                row.classList.toggle('highlight', query !== '' && matches);
            });
            // Searching expands every category, as on the live guide.
            if (query !== '') setCategoryExpanded(table.closest('.api-category'), true);
        });
    };
    searchInput.addEventListener('input', filter);
    searchInput.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            searchInput.value = '';
            filter();
            searchInput.blur();
        }
    });
    filter();
}

// Same section layout as the top page: number, title and subtitle in a left column that stays put.
document.querySelectorAll('.guide-sheet .section > .container').forEach(box => {
    const rule = box.querySelector(':scope > .section-rule');
    if (!rule) return;
    const left = document.createElement('div'), right = document.createElement('div');
    left.className = 'sec-l'; right.className = 'sec-r';
    const no = document.createElement('div');
    no.className = 'no';
    no.textContent = rule.textContent.trim().slice(0, 2);
    left.append(no, ...box.querySelectorAll(':scope > .section-title, :scope > .section-subtitle'));
    rule.remove();
    right.append(...box.childNodes);
    box.classList.add('sec');
    box.append(left, right);
});

// Light C++ colouring for code samples that the page left plain (text outside existing marks only)
(function () {
    const KW = new Set('void int unsigned float double bool char const auto for while if else return struct class enum public private protected override virtual static constexpr using namespace template typename new delete true false nullptr this break continue'.split(' '));
    const paint = src => escapeHtml(src).replace(/(\/\/[^\n]*)|(&quot;(?:[^&\\\n]|\\.|&(?!quot;))*&quot;)|(&#?\w+;)|(^[ \t]*#\w+)|\b(\d[\d.]*f?)\b|\b([A-Za-z_]\w*)(?=\()|\b([A-Za-z_]\w*)\b/gm,
        (m, com, str, entity, pre, num, fn) => entity ? m :
            com ? `<span class="code-comment">${m}</span>` : str ? `<span class="code-string">${m}</span>` :
            pre ? `<span class="code-preprocessor">${m}</span>` : num ? `<span class="code-number">${m}</span>` :
            KW.has(m) ? `<span class="code-keyword">${m}</span>` : fn ? `<span class="code-function">${m}</span>` : m);
    document.querySelectorAll('.codebox:not(.license-block):not(.directory-tree) pre code').forEach(code => {
        [...code.childNodes].filter(n => n.nodeType === 3).forEach(text => {
            const span = document.createElement('span');
            span.innerHTML = paint(text.textContent);
            text.replaceWith(...span.childNodes);
        });
    });
})();
