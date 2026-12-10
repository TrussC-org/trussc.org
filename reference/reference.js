// Shared logic for the TrussC API reference pages (en / ja / ko).
//
// Each page sets these globals BEFORE loading this file:
//   window.REF_LANG : 'en' | 'ja' | 'ko'   (selects which localized strings to show)
//   window.REF_UI   : object of UI label strings (see the en page for the full set)
// and loads the single combined data file (generated/trussc-api.js), which defines
// a global `const TrussCAPI` carrying base + *_ja/*_ko variants inline. One cached
// file serves all locales; localizeData() below collapses desc/category-name to the
// active language so the rest of this file works on base fields (.name, .desc).
// Each symbol may also carry a `keywords: string[]` array (possibly empty/absent).

(function () {
    'use strict';

    if (typeof TrussCAPI === 'undefined') {
        document.getElementById('detail').innerHTML = '<h1 class="detail-title">API data unavailable</h1><p class="detail-desc">The API data could not be loaded. Try reloading this page.</p>';
        document.getElementById('search').disabled = true;
        return;
    }
    const collapsedGroups = new Map();
    let activeItem = null;


    const LANG = window.REF_LANG || 'en';
    // Scope separator for qualified names (enum values etc.): the Lua-flavored
    // dataset (sketch/reference, lang:'lua') accesses them with '.', C++ with '::'.
    const SCOPE_SEP = (typeof TrussCAPI !== 'undefined' && TrussCAPI.lang === 'lua') ? '.' : '::';
    // Collapse localized variants (desc_ja / name_ko / ...) onto the base field for
    // the active language, in place. en (or a missing variant) keeps the base value.
    function localizeData(api) {
        if (LANG === 'en') return;
        const suf = '_' + LANG;
        const pick = (o, base) => { if (o && o[base + suf] != null) o[base] = o[base + suf]; };
        for (const cat of api.categories || []) {
            pick(cat, 'name');
            for (const fn of cat.functions || []) { pick(fn, 'desc'); pick(fn, 'details'); pick(fn, 'sigDesc'); pick(fn, 'platformNote'); }
        }
        for (const t of api.types || []) {
            pick(t, 'desc'); pick(t, 'details'); pick(t, 'platformNote');
            for (const p of t.properties || []) pick(p, 'desc');
            for (const m of (t.methods || []).concat(t.static_methods || [])) { pick(m, 'desc'); pick(m, 'details'); pick(m, 'platformNote'); }
            for (const o of t.operators || []) pick(o, 'desc');
            for (const n of t.nested || []) {
                pick(n, 'desc'); pick(n, 'details'); pick(n, 'platformNote');
                for (const p of n.properties || []) pick(p, 'desc');
                for (const m of (n.methods || []).concat(n.static_methods || [])) { pick(m, 'desc'); pick(m, 'details'); pick(m, 'platformNote'); }
                for (const v of n.values || []) pick(v, 'desc');
            }
        }
        for (const c of api.constants || []) { pick(c, 'desc'); pick(c, 'details'); pick(c, 'platformNote'); }
        for (const e of api.enums || []) { pick(e, 'desc'); for (const v of e.values || []) pick(v, 'desc'); for (const o of e.operators || []) pick(o, 'desc'); }
        for (const m of api.macros || []) pick(m, 'desc');
    }
    localizeData(TrussCAPI);
    // UI labels with English fallbacks (so a page that forgets a key still works).
    const UI = Object.assign({
        subtitle: 'C++ API Reference',
        groupFunctions: 'Functions',
        groupTypes: 'Types',
        groupEnums: 'Enums',
        groupMacros: 'Macros',
        groupConstants: 'Constants',
        searchPlaceholder: 'Search functions, types...',
        backToOverview: '← Back to overview',
        signatures: 'Signatures',
        constructor: 'Constructor',
        properties: 'Properties',
        methods: 'Methods',
        staticMethods: 'Static Methods',
        nestedTypes: 'Nested Types',
        operators: 'Operators',
        deprecated: 'Deprecated',
        deprecatedUse: 'Use',
        colors: 'Colors',
        colorsDesc: 'Named colors in the colors:: namespace. Values are 0–1 float RGBA; hex is the 0–255 form.',
        category: 'Category',
        related: 'Related',
        examples: 'Examples',
        platforms: 'Platforms',
        values: 'Values',
        value: 'Value',
        constantValue: 'Constant value',
        noResults: 'No results',
        title: 'API Reference',
        overviewDesc: 'Functions, types and constants. Select a symbol to explore its signatures and usage.',
        matches: 'matches',
        indexEntries: 'index entries',
        hideIndex: 'Hide index',
        showIndex: 'Show index'
    }, window.REF_UI || {});
    // Show version in subtitle
    const subtitleEl = document.getElementById('subtitle');
    if (subtitleEl) {
        subtitleEl.textContent = TrussCAPI.version
            ? UI.subtitle + ' — ' + TrussCAPI.version
            : UI.subtitle;
    }

    const sidebar = document.getElementById('sidebar-list');
    const detail = document.getElementById('detail');
    const searchInput = document.getElementById('search');
    if (searchInput && UI.searchPlaceholder) {
        searchInput.placeholder = UI.searchPlaceholder;
    }
    // Build flat index of all items for search and detail rendering
    const items = [];
    for (const cat of TrussCAPI.categories) {
        for (const fn of cat.functions) {
            items.push({ kind: 'function', category: cat.name, name: fn.name, data: fn });
        }
    }
    for (const t of TrussCAPI.types) {
        items.push({ kind: 'type', category: UI.groupTypes, name: t.name, data: t });
    }
    // Enums
    for (const e of TrussCAPI.enums || []) {
        items.push({ kind: 'enum', category: UI.groupEnums, name: e.name, data: e });
    }
    // Macros
    for (const m of TrussCAPI.macros || []) {
        items.push({ kind: 'macro', category: UI.groupMacros, name: m.name, data: m });
    }
    for (const c of TrussCAPI.constants) {
        items.push({ kind: 'constant', category: UI.groupConstants, name: c.name, data: c });
    }
    for (const g of TrussCAPI.colors || []) {
        for (const c of g.items || []) {
            items.push({ kind: 'color', category: UI.colors, name: c.name, data: { name: c.name, hex: c.hex, rgba: c.rgba, group: g.group } });
        }
    }
    // A function is deprecated if ANY of its overloads carries a `deprecated`
    // marker; collect those names once so the sidebar/overview can flag them
    // inline (deprecated symbols stay in their normal category — no separate group).
    const deprecatedFns = new Set();
    for (const cat of TrussCAPI.categories) {
        for (const fn of cat.functions) if (fn.deprecated) deprecatedFns.add(fn.name);
    }
    function isDeprecated(item) {
        if (item.kind === 'function') return deprecatedFns.has(item.name);
        return !!(item.data && item.data.deprecated);
    }
    const DEPR_ATTR = ' data-deprecated="true" title="Deprecated"';

    // ---------------------------------------------------------------------
    // Fuzzy matching + relevance ranking (no dependencies).
    //
    // A query token can relate to a string by (strongest first): exact word,
    // substring, dense subsequence ("drwrct" in "drawrect"), or length-scaled
    // Damerau-Levenshtein ("drawRct" -> "drawRect"). Each item is RANKED by its
    // strongest field match (see tokenRank), and the sidebar only shows the
    // strong tiers unless they are too few (see cutoffRank). A multi-token query
    // requires EVERY token to match; the item takes its weakest token's rank.
    // ---------------------------------------------------------------------
    function isSubsequence(needle, haystack) {
        let i = 0;
        for (let j = 0; j < haystack.length && i < needle.length; j++) {
            if (haystack[j] === needle[i]) i++;
        }
        return i === needle.length;
    }
    // Damerau-Levenshtein (optimal string alignment): adjacent transpositions
    // cost 1, so "curev" -> "curve" is distance 1 (a common typo class).
    function editDistance(a, b) {
        const al = a.length, bl = b.length;
        if (al === 0) return bl;
        if (bl === 0) return al;
        // d[i][j] over three rolling rows (need i-2 for transposition).
        let row0 = new Array(bl + 1), row1 = new Array(bl + 1), row2 = new Array(bl + 1);
        for (let j = 0; j <= bl; j++) row1[j] = j;
        for (let i = 1; i <= al; i++) {
            row2[0] = i;
            for (let j = 1; j <= bl; j++) {
                const cost = a[i - 1] === b[j - 1] ? 0 : 1;
                let v = Math.min(row1[j] + 1, row2[j - 1] + 1, row1[j - 1] + cost);
                if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
                    v = Math.min(v, row0[j - 2] + 1); // transposition
                }
                row2[j] = v;
            }
            const tmp = row0; row0 = row1; row1 = row2; row2 = tmp;
        }
        return row1[bl];
    }
    // Split an identifier into lowercase sub-words on non-alphanumeric AND
    // camelCase / letter-digit boundaries: "drawCurve" -> ["draw","curve"].
    function subWords(s) {
        return s
            .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
            .replace(/([A-Za-z])([0-9])/g, '$1 $2')
            .split(/[^A-Za-z0-9]+/)
            .filter(Boolean)
            .map(w => w.toLowerCase());
    }
    // Edit distance allowed for a typo, scaled to token length so short tokens
    // don't match wildly different words. A 4-char query gets 0 edits: at distance 1
    // a real 4-letter symbol flips to common words ("node"→"mode"/"code"/"none"),
    // flooding results — exact/subsequence is enough for tokens that short.
    function maxEditDist(token) {
        if (token.length >= 8) return 2;
        if (token.length >= 5) return 1;
        return 0;
    }
    // Classify HOW a token matches an identifier-like string (name, member name,
    // keyword). The strongest relation wins. Returns one of:
    //   'exact' | 'substring' | 'subseq' | 'editdist' | null
    // 'exact' = token equals the whole identifier OR one of its camelCase sub-words
    // (so "node" is an exact hit on "RectNode" via its "node" sub-word).
    function identMatchKind(token, haystack) {
        if (!haystack) return null;
        const lower = haystack.toLowerCase();
        const words = subWords(haystack);
        if (lower === token || words.includes(token)) return 'exact';
        if (lower.indexOf(token) !== -1) return 'substring';
        // Dense subsequence (sub-word not much longer than the token), whole + sub-words.
        for (const w of [lower, ...words]) {
            if (token.length >= 3 && w.length <= token.length + 3 && isSubsequence(token, w)) return 'subseq';
        }
        // Bounded Levenshtein (length-scaled; 4-char tokens get 0 = off).
        const maxDist = maxEditDist(token);
        if (maxDist > 0) for (const w of [lower, ...words]) {
            if (Math.abs(w.length - token.length) <= maxDist && editDistance(token, w) <= maxDist) return 'editdist';
        }
        return null;
    }
    // Relevance ranking (lower = stronger). A token's rank against an item is the
    // strongest relation across the item's fields:
    //   1 exact word          (name / member name)
    //   2 substring           (name / member name)
    //   3 dense subsequence    (name / member name)
    //   4 keyword / metadata   (category, "deprecated") — any match kind
    //   5 edit-distance (typo) (name / member name)
    //   6 prose (desc) substring — the noisiest, last resort
    // Members = a type's method/property names and an enum's value names, so the
    // owning type/enum surfaces when you search a member. Keyword sits ABOVE
    // name-typos (4 < 5): a curated keyword is a better signal than a fuzzy guess.
    const NAME_RANK = { exact: 1, substring: 2, subseq: 3, editdist: 5 };
    function tokenRank(token, item) {
        const d = item.data || {};
        let best = Infinity;
        // name + members (strongest fields)
        const nameLike = [];
        if (item.name) nameLike.push(item.name);
        if (item.kind === 'type') {
            if (Array.isArray(d.methods)) for (const m of d.methods) if (m.name) nameLike.push(m.name);
            if (Array.isArray(d.properties)) for (const p of d.properties) if (p.name) nameLike.push(p.name);
        }
        if (item.kind === 'enum' && Array.isArray(d.values)) for (const v of d.values) if (v.name) nameLike.push(v.name);
        for (const f of nameLike) {
            const k = identMatchKind(token, f);
            if (k) best = Math.min(best, NAME_RANK[k]);
            if (best === 1) return 1;
        }
        // keyword + metadata → rank 4 (regardless of how it matched). `deprecated`
        // as a query filters to deprecated symbols; category enables group searches.
        if (best > 4) {
            const meta = [];
            if (item.category) meta.push(item.category);
            if (isDeprecated(item)) meta.push('deprecated');
            if (Array.isArray(d.keywords)) for (const kw of d.keywords) if (kw) meta.push(kw);
            if (item.kind === 'type') {
                for (const type of [d, ...(d.nested || [])]) {
                    if (type !== d) for (const kw of type.keywords || []) if (kw) meta.push(kw);
                    for (const m of (type.methods || []).concat(type.static_methods || []))
                        for (const kw of m.keywords || []) if (kw) meta.push(kw);
                }
            }
            for (const f of meta) { if (identMatchKind(token, f)) { best = 4; break; } }
        }
        // prose (desc): substring only — never fuzz a sentence
        if (best > 6 && d.desc && d.desc.toLowerCase().indexOf(token) !== -1) best = 6;
        return best;
    }
    // An item's rank for a multi-token query: every token must match SOME field
    // (else the item is excluded); the item is only as strong as its weakest token.
    function itemRank(item, query) {
        const tokens = query.split(/\s+/).filter(Boolean);
        if (tokens.length === 0) return 0;
        let worst = 0;
        for (const token of tokens) {
            const r = tokenRank(token, item);
            if (r === Infinity) return Infinity;
            if (r > worst) worst = r;
        }
        return worst;
    }
    // Tiered cutoff. Ranks 1–3 (real name/member hits) ALWAYS show — they are
    // trusted. We descend to weaker tiers (4 keyword, 5 typo, 6 prose) ONLY when
    // the strong tiers produced fewer than RANK_TARGET results, and stop as soon as
    // the running total reaches it. So a query with ≥3 solid hits never shows noise.
    const RANK_FLOOR = 3, RANK_TARGET = 3;
    function cutoffRank(matchedRanks) {
        const cnt = {};
        for (const r of matchedRanks) cnt[r] = (cnt[r] || 0) + 1;
        let cum = 0;
        for (let r = 1; r <= RANK_FLOOR; r++) cum += (cnt[r] || 0);
        let cutoff = RANK_FLOOR;
        for (let r = RANK_FLOOR + 1; r <= 6 && cum < RANK_TARGET; r++) {
            cum += (cnt[r] || 0);
            cutoff = r;
        }
        return cutoff;
    }

    // ---------------------------------------------------------------------
    function renderSidebar(query) {
        query = (query || '').toLowerCase().trim();
        let html = '';
        // Rank every item once, derive the visibility cutoff, expose show().
        const rankOf = new Map();
        let show;
        if (!query) {
            show = () => true;
        } else {
            const matched = [];
            for (const item of items) {
                const r = itemRank(item, query);
                rankOf.set(item, r);
                if (r !== Infinity) matched.push(r);
            }
            const cutoff = cutoffRank(matched);
            show = (item) => (rankOf.get(item) ?? Infinity) <= cutoff;
        }
        const funcCats = Object.create(null);
        for (const item of items) {
            if (item.kind !== 'function') continue;
            if (!show(item)) continue;
            if (!funcCats[item.category]) funcCats[item.category] = [];
            funcCats[item.category].push(item);
        }

        const hasFuncs = Object.keys(funcCats).length > 0;
        if (hasFuncs) {
            html += `<div class="sidebar-group" id="group-functions">`;
            html += `<div class="sidebar-group-title" data-toggle="group-functions">`;
            html += `${esc(UI.groupFunctions)} <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg></div>`;
            for (const [catName, catItems] of Object.entries(funcCats)) {
                html += `<div class="sidebar-group-items">`;
                html += `<div class="sidebar-cat-title">${esc(catName)}</div>`;
                const seen = new Set();
                for (const item of catItems) {
                    if (seen.has(item.name)) continue;
                    seen.add(item.name);
                    const _ret = item.data.return_type || 'void';
                    const _params = item.data.params_typed || item.data.params || '';
                    const _desc = item.data.desc || '';
                    const _depr = isDeprecated(item);
                    html += `<div class="sidebar-item" data-kind="${item.kind}" data-name="${esc(item.name)}" data-cat="${esc(item.category)}" data-ret="${esc(_ret)}" data-params="${esc(_params)}" data-desc="${esc(_desc)}" data-select="true"${_depr ? DEPR_ATTR : ''}>${esc(item.name)}()${_depr ? ' ⚠' : ''}</div>`;
                }
                html += `</div>`;
            }
            html += `</div>`;
        }
        // Group: Types
        const typeItems = items.filter(i => i.kind === 'type' && show(i));
        if (typeItems.length > 0) {
            html += `<div class="sidebar-group" id="group-types">`;
            html += `<div class="sidebar-group-title" data-toggle="group-types">`;
            html += `${esc(UI.groupTypes)} <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg></div>`;
            html += `<div class="sidebar-group-items">`;
            for (const item of typeItems) {
                const _depr = isDeprecated(item);
                html += `<div class="sidebar-item type-item" data-kind="${item.kind}" data-name="${esc(item.name)}" data-select="true"${_depr ? DEPR_ATTR : ''}>${esc(item.name)}${_depr ? ' ⚠' : ''}</div>`;
            }
            html += `</div></div>`;
        }
        // Group: Enums
        const enumItems = items.filter(i => i.kind === 'enum' && show(i));
        if (enumItems.length > 0) {
            html += `<div class="sidebar-group" id="group-enums">`;
            html += `<div class="sidebar-group-title" data-toggle="group-enums">`;
            html += `${esc(UI.groupEnums)} <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg></div>`;
            html += `<div class="sidebar-group-items">`;
            for (const item of enumItems) {
                const _depr = isDeprecated(item);
                html += `<div class="sidebar-item type-item" data-kind="${item.kind}" data-name="${esc(item.name)}" data-select="true"${_depr ? DEPR_ATTR : ''}>${esc(item.name)}${_depr ? ' ⚠' : ''}</div>`;
            }
            html += `</div></div>`;
        }
        // Group: Macros
        const macroItems = items.filter(i => i.kind === 'macro' && show(i));
        if (macroItems.length > 0) {
            html += `<div class="sidebar-group" id="group-macros">`;
            html += `<div class="sidebar-group-title" data-toggle="group-macros">`;
            html += `${esc(UI.groupMacros)} <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg></div>`;
            html += `<div class="sidebar-group-items">`;
            for (const item of macroItems) {
                const _depr = isDeprecated(item);
                html += `<div class="sidebar-item const-item" data-kind="${item.kind}" data-name="${esc(item.name)}" data-select="true"${_depr ? DEPR_ATTR : ''}>${esc(item.name)}${_depr ? ' ⚠' : ''}</div>`;
            }
            html += `</div></div>`;
        }
        // Group: Constants
        const constItems = items.filter(i => i.kind === 'constant' && show(i));
        if (constItems.length > 0) {
            html += `<div class="sidebar-group" id="group-constants">`;
            html += `<div class="sidebar-group-title" data-toggle="group-constants">`;
            html += `${esc(UI.groupConstants)} <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg></div>`;
            html += `<div class="sidebar-group-items">`;
            for (const item of constItems) {
                html += `<div class="sidebar-item const-item" data-kind="${item.kind}" data-name="${esc(item.name)}" data-select="true">${esc(item.name)}<span class="item-kind">= ${esc(String(item.data.value))}</span></div>`;
            }
            html += `</div></div>`;
        }
        // Group: Colors (palette). The sidebar only ever drills down to the color
        // sub-groups (categories) — never individual colors. A query narrows the
        // list to groups that contain a matching color. Collapsed by default.
        const colorItems = items.filter(i => i.kind === 'color' && show(i));
        if (colorItems.length > 0) {
            const matchedGroups = query ? new Set(colorItems.map(i => i.data.group)) : null;
            html += `<div class="sidebar-group collapsed" id="group-colors">`;
            html += `<div class="sidebar-group-title" data-toggle="group-colors">`;
            html += `${esc(UI.colors)} <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg></div>`;
            html += `<div class="sidebar-group-items">`;
            for (const g of TrussCAPI.colors || []) {
                if (matchedGroups && !matchedGroups.has(g.group)) continue;
                html += `<div class="sidebar-item" data-kind="colorgroup" data-name="${esc(g.group)}" data-select="true">${esc(g.group)}<span class="item-kind">${g.items.length}</span></div>`;
            }
            html += `</div></div>`;
        }

        sidebar.innerHTML = html || `<div class="empty-message">${esc(UI.noResults)}</div>`;
        finishRender(sidebar);
        sidebar.querySelectorAll('.sidebar-group').forEach(group => {
            const collapsed = query ? false : (collapsedGroups.get(group.id) ?? group.id === 'group-colors');
            group.classList.toggle('collapsed', collapsed);
            group.querySelector('[data-toggle]').setAttribute('aria-expanded', String(!collapsed));
        });
        markActive();
        const count = sidebar.querySelectorAll('.sidebar-item').length;
        document.getElementById('search-status').textContent = count + ' ' + (query ? UI.matches : UI.indexEntries);
    }

    function selectItem(el) {
        const kind = el.dataset.kind;
        const name = el.dataset.name;
        const cat = el.dataset.cat || '';
        if (kind === 'color') openColor(el.dataset.group, name);
        else if (kind === 'colorgroup') showColors(name);
        else navTo(kind, name, cat);
    }
    // "drawRectSquircleExample" -> "Draw Rect Squircle"
    function exampleLabel(name) {
        return name.replace(/Example$/, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2')
            .replace(/^./, c => c.toUpperCase()).trim();
    }
    function renderExamples(list) {
        if (!list || !list.length) return '';
        let h = `<div class="detail-section"><div class="detail-section-title">${esc(UI.examples)}</div>`;
        h += `<div style="font-size:13px;line-height:1.8;">`;
        h += list.map(e => `<a href="/examples/player.html?type=examples&group=${encodeURIComponent(e.group)}&name=${encodeURIComponent(e.name)}" class="ref-link">${esc(exampleLabel(e.name))}</a>`).join(' · ');
        h += `</div></div>`;
        return h;
    }
    // Platform-support badges. Absent `platforms` = universal → render nothing.
    // `platforms: []` (supported nowhere, e.g. a not-yet-implemented stub) renders
    // all-dimmed, which is the honest signal.
    const PLAT_ORDER = ['linux', 'windows', 'macos', 'ios', 'android', 'wasm'];
    const PLAT_LABEL = { linux: 'Linux', windows: 'Windows', macos: 'macOS', ios: 'iOS', android: 'Android', wasm: 'WASM' };
    function platBadges(list) {
        const on = new Set((list || []).map(p => p === 'web' ? 'wasm' : p));  // data emits 'web'; the badge is labelled WASM
        return PLAT_ORDER.map(p =>
            `<span class="label plat-badge ${on.has(p) ? 'plat-on' : 'plat-off'}">${esc(PLAT_LABEL[p])}</span>`
        ).join('');
    }
    function renderPlatforms(d, inline) {
        if (!d) return '';
        const hasPlat = Array.isArray(d.platforms);
        if (!hasPlat && !d.platformNote) return '';   // a platformNote alone should still show
        if (inline) {
            let h = '';
            if (hasPlat) h += `<div class="plat-row plat-inline">${platBadges(d.platforms)}</div>`;
            if (d.platformNote) h += `<div class="plat-note">${esc(d.platformNote)}</div>`;
            return h;
        }
        let h = `<div class="detail-section"><div class="detail-section-title">${esc(UI.platforms)}</div>`;
        if (hasPlat) h += `<div class="plat-row">${platBadges(d.platforms)}</div>`;
        if (d.platformNote) h += `<div class="plat-note">${esc(d.platformNote)}</div>`;
        h += `</div>`;
        return h;
    }
    // Resolve a related symbol name to its kind so links navigate correctly
    // (a related entry may be a function, type, enum, macro or constant). Built once.
    let _kindIndex = null;
    function kindOf(name) {
        if (!_kindIndex) {
            _kindIndex = new Map();
            for (const c of TrussCAPI.categories || []) for (const f of c.functions || []) if (!_kindIndex.has(f.name)) _kindIndex.set(f.name, 'function');
            for (const t of TrussCAPI.types || []) if (!_kindIndex.has(t.name)) _kindIndex.set(t.name, 'type');
            for (const e of TrussCAPI.enums || []) if (!_kindIndex.has(e.name)) _kindIndex.set(e.name, 'enum');
            for (const m of TrussCAPI.macros || []) if (!_kindIndex.has(m.name)) _kindIndex.set(m.name, 'macro');
            for (const c of TrussCAPI.constants || []) if (!_kindIndex.has(c.name)) _kindIndex.set(c.name, 'constant');
        }
        return _kindIndex.get(name) || 'function';
    }
    // Is this name a real top-level reference entry? (builds the index lazily)
    function isKnown(name) { kindOf(name); return _kindIndex.has(name); }
    // A related target becomes a link ONLY when it resolves — a top-level symbol, or
    // a `Type::method` whose owning type exists (routed to that type's page). Anything
    // unresolvable renders as plain text instead of a silently-dead clickable link.
    function relatedLink(r) {
        const A = 'class="ref-link"';
        if (isKnown(r)) return `<a href="#" data-nav="${kindOf(r)}" data-name="${esc(r)}" ${A}>${esc(r)}</a>`;
        // template targets (Tween<T>, Event<T>, ThreadChannel<T>) → resolve to the base type
        const base = r.replace(/<[^>]*>\s*$/, '');
        if (base !== r && isKnown(base)) return `<a href="#" data-nav="${kindOf(base)}" data-name="${esc(base)}" title="${esc(r)}" ${A}>${esc(r)}</a>`;
        const ix = r.indexOf('::');
        if (ix > 0) {
            const owner = r.slice(0, ix);
            if (isKnown(owner) && kindOf(owner) === 'type')
                return `<a href="#" data-nav="type" data-name="${esc(owner)}" title="${esc(r)}" ${A}>${esc(r)}</a>`;
        }
        return `<span class="muted">${esc(r)}</span>`;
    }
    function renderRelated(list) {
        if (!list || !list.length) return '';
        let h = `<div class="detail-section"><div class="detail-section-title">${esc(UI.related)}</div>`;
        h += `<div style="font-size:13px;line-height:1.8;">`;
        h += list.map(relatedLink).join(' · ');
        h += `</div></div>`;
        return h;
    }
    // Deprecation banner: reason + optional clickable replacement + optional url.
    // `dep` is {reason, replacement?, url?} (or a bare string reason).
    function renderDeprecated(dep) {
        if (!dep) return '';
        const reason = typeof dep === 'string' ? dep : (dep.reason || '');
        let body = esc(reason);
        if (dep.replacement) {
            body += ` ${esc(UI.deprecatedUse)} <a href="#" data-nav="${kindOf(dep.replacement)}" data-name="${esc(dep.replacement)}" class="ref-link">${esc(dep.replacement)}</a>`;
        }
        if (dep.url) {
            body += ` <a href="${esc(safeUrl(dep.url))}" target="_blank" rel="noopener" >↗</a>`;
        }
        return `<div class="deprecation">⚠ <b>${esc(UI.deprecated)}</b> — ${body}</div>`;
    }
    // Operators: each carries a human-readable `signature` ("Vec2 + Vec2 → Vec2"),
    // the exact C++ `cpp` decl ("Vec2 operator+(const Vec2&) const"), and a desc.
    function renderOperators(list) {
        if (!list || !list.length) return '';
        let h = `<div class="detail-section"><div class="detail-section-title">${esc(UI.operators)}</div>`;
        for (const o of list) {
            h += `<div class="detail-entry">`;
            h += `<div class="detail-sig"><span class="name" >${esc(o.signature || o.cpp)}</span></div>`;
            if (o.cpp && o.cpp !== o.signature) {
                h += `<div class="detail-entry-desc muted">${esc(o.cpp)}</div>`;
            }
            if (o.desc) h += `<div class="detail-entry-desc">${esc(o.desc)}</div>`;
            h += `</div>`;
        }
        h += `</div>`;
        return h;
    }
    function mdInline(s) {
        return esc(s)
            .replace(/`([^`]+)`/g, (_, c) => `<code class="inline-code">${c}</code>`)
            .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
            .replace(/\*([^*]+)\*/g, '<em>$1</em>');
    }
    function mdToHtml(src) {
        const L = String(src).replace(/\r\n/g, '\n').split('\n');
        const isSep = (s) => /-/.test(s) && /^\s*\|?[\s:|-]+\|?\s*$/.test(s);
        const row = (s) => s.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
        const out = [];
        let i = 0;
        while (i < L.length) {
            const line = L[i];
            let m = /^```(\w*)\s*$/.exec(line);
            if (m) { const buf = []; i++; while (i < L.length && !/^```\s*$/.test(L[i])) { buf.push(L[i]); i++; } i++; out.push(`<pre class="codebox"><code>${paintCode(buf.join('\n'))}</code></pre>`); continue; }
            m = /^(#{1,4})\s+(.*)$/.exec(line);
            if (m) { out.push(`<div class="notes-heading">${mdInline(m[2])}</div>`); i++; continue; }
            if (/\|/.test(line) && i + 1 < L.length && isSep(L[i + 1])) {
                const head = row(line); i += 2; const body = [];
                while (i < L.length && /\|/.test(L[i]) && L[i].trim()) { body.push(row(L[i])); i++; }
                let t = `<table class="notes-table"><thead><tr>` + head.map((h) => `<th>${mdInline(h)}</th>`).join('') + '</tr></thead><tbody>';
                for (const r of body) t += '<tr>' + r.map((c) => `<td>${mdInline(c)}</td>`).join('') + '</tr>';
                out.push(t + '</tbody></table>'); continue;
            }
            if (/^\s*[-*]\s+/.test(line)) { const items = []; while (i < L.length && /^\s*[-*]\s+/.test(L[i])) { items.push(L[i].replace(/^\s*[-*]\s+/, '')); i++; } out.push('<ul style="margin:6px 0;padding-left:20px;">' + items.map((it) => `<li>${mdInline(it)}</li>`).join('') + '</ul>'); continue; }
            if (line.trim() === '') { i++; continue; }
            const para = [line]; i++;
            while (i < L.length && L[i].trim() && !/^```/.test(L[i]) && !/^#{1,4}\s/.test(L[i]) && !/^\s*[-*]\s+/.test(L[i]) && !(/\|/.test(L[i]) && i + 1 < L.length && isSep(L[i + 1]))) { para.push(L[i]); i++; }
            out.push(`<p style="margin:6px 0;">${para.map(mdInline).join('<br>')}</p>`);
        }
        return out.join('');
    }
    // The same Markdown notes and escaped usage example apply to all symbols.
    function renderNotes(d) {
        let html = '';
        if (d.details) html += `<div class="detail-details" >${mdToHtml(d.details)}</div>`;
        const snippet = d.snippet || (d.constructor && d.constructor.snippet);
        if (snippet) html += `<pre class="codebox"><code>${paintCode(snippet)}</code></pre>`;
        return html;
    }

    function renderFunctionDetail(name, category) {
        const overloads = [];
        for (const cat of TrussCAPI.categories) {
            for (const fn of cat.functions) {
                if (fn.name === name) overloads.push({ ...fn, category: cat.name });
            }
        }
        if (overloads.length === 0) {
            detail.innerHTML = backButton() + `<div class="detail-title">${esc(name)}</div><div class="detail-desc muted">${esc(UI.noResults || 'Not found')}</div>`;
            return;
        }
        const first = overloads[0];
        const isStd = overloads.some(o => o.std);

        let html = backButton();
        html += `<div class="detail-title">${esc(name)}${isStd ? ' <span class="label" title="Standard library passthrough — this is std::' + esc(name) + '">std</span>' : ''}</div>`;
        html += `<div class="detail-desc">${esc(first.desc || '')}</div>`;
        html += renderDeprecated((overloads.find(o => o.deprecated) || {}).deprecated);

        html += renderNotes({ ...first, details: (overloads.find(o => o.details) || {}).details, snippet: (overloads.find(o => o.snippet) || {}).snippet });
        // Platform support (only when the symbol is restricted on some platform).
        html += renderPlatforms(overloads.find(o => Array.isArray(o.platforms) || o.platformNote) || {});

        html += `<div class="detail-section">`;
        html += `<div class="detail-section-title">${esc(UI.signatures)}</div>`;

        const seen = new Set();
        for (const fn of overloads) {
            const params = fn.params_typed || fn.params || '';
            const retType = fn.return_type !== undefined && fn.return_type !== null ? fn.return_type : 'void';
            const key = retType + name + '(' + params + ')';
            if (seen.has(key)) continue;
            seen.add(key);

            html += `<div class="detail-entry">`;
            html += `<div class="detail-sig"><span class="ret">${esc(retType)}</span> <span class="name">${esc(name)}</span>(<span class="params">${formatParams(params)}</span>)</div>`;
            if (fn.sigDesc) html += `<div class="detail-entry-desc">${esc(fn.sigDesc)}</div>`;
            html += `</div>`;
        }
        html += `</div>`;
        // Optional related symbols → kind-aware clickable links.
        html += renderRelated((overloads.find(o => Array.isArray(o.related)) || {}).related);
        // Optional example links.
        html += renderExamples((overloads.find(o => Array.isArray(o.examples)) || {}).examples);

        html += `<div class="detail-section">`;
        html += `<div class="detail-section-title">${esc(UI.category)}</div>`;
        html += `<div class="muted">${esc(category || first.category)}</div>`;
        html += `</div>`;

        detail.innerHTML = html;
        finishRender(detail);
    }

    function renderTypeDetail(name) {
        const t = TrussCAPI.types.find(t => t.name === name);
        if (!t) return;

        let html = backButton();
        html += `<div class="detail-title">${esc(t.name)}</div>`;
        html += `<div class="detail-desc">${esc(t.desc || '')}</div>`;
        html += renderNotes(t);
        html += renderPlatforms(t);

        if (t.constructor && t.constructor.signatures) {
            html += `<div class="detail-section">`;
            html += `<div class="detail-section-title">${esc(UI.constructor)}</div>`;
            for (const sig of t.constructor.signatures) {
                html += `<div class="detail-entry">`;
                html += `<div class="detail-sig"><span class="name">${esc(t.name)}</span>(<span class="params">${formatParams(sig)}</span>)</div>`;
                html += `</div>`;
            }
            html += `</div>`;
        }

        if (t.properties && t.properties.length > 0) {
            html += `<div class="detail-section">`;
            html += `<div class="detail-section-title">${esc(UI.properties)}</div>`;
            for (const p of t.properties) {
                html += `<div class="detail-entry">`;
                const ptype = p.type ? `<span class="type">${esc(p.type)}</span> ` : '';
                html += `<div class="detail-sig">${ptype}<span class="prop-name">${esc(p.name)}</span></div>`;
                if (p.desc) html += `<div class="detail-entry-desc">${esc(p.desc)}</div>`;
                html += `</div>`;
            }
            html += `</div>`;
        }
        // Overload rows: {ret, params}. A const/non-const pair differs only in the
        // qualifier, which is not shown, so identical rendered rows collapse.
        const dedupeSigs = (sigs) => {
            const seen = new Set(), out = [];
            for (const s of sigs || []) {
                const key = `${s.ret || ''}|${s.params || ''}`;
                if (!seen.has(key)) { seen.add(key); out.push(s); }
            }
            return out;
        };

        if (t.methods && t.methods.length > 0) {
            html += `<div class="detail-section">`;
            html += `<div class="detail-section-title">${esc(UI.methods)}</div>`;
            for (const m of t.methods) {
                html += `<div class="detail-entry">`;
                for (const sig of dedupeSigs(m.signatures)) {
                    html += `<div class="detail-sig"><span class="ret">${esc(sig.ret || 'void')}</span> <span class="name">${esc(m.name)}</span>(<span class="params">${formatParams(sig.params)}</span>)</div>`;
                }
                if (m.desc) html += `<div class="detail-entry-desc">${esc(m.desc)}</div>`;
                if (m.deprecated) html += renderDeprecated(m.deprecated);
                html += renderNotes(m);
                html += renderRelated(m.related);
                html += renderPlatforms(m, true);
                html += `</div>`;
            }
            html += `</div>`;
        }

        if (t.static_methods && t.static_methods.length > 0) {
            html += `<div class="detail-section">`;
            html += `<div class="detail-section-title">${esc(UI.staticMethods)}</div>`;
            for (const m of t.static_methods) {
                html += `<div class="detail-entry">`;
                for (const sig of dedupeSigs(m.signatures)) {
                    html += `<div class="detail-sig"><span class="ret">${esc(sig.ret || 'void')}</span> <span class="name">${esc(m.name)}</span>(<span class="params">${formatParams(sig.params)}</span>)</div>`;
                }
                if (m.desc) html += `<div class="detail-entry-desc">${esc(m.desc)}</div>`;
                html += renderNotes(m);
                html += renderRelated(m.related);
                html += renderPlatforms(m, true);
                html += `</div>`;
            }
            html += `</div>`;
        }
        // Nested types and enums (Ray::Hit, Node::HitResult, SoundSource::Kind, …).
        // Methods advertise them by their bare name -- `Hit Ray::intersectSphere(float)`
        // -- so without this section the reader has nowhere to find out what Hit is.
        if (t.nested && t.nested.length) {
            html += `<div class="detail-section">`;
            html += `<div class="detail-section-title">${esc(UI.nestedTypes)}</div>`;
            for (const n of t.nested) {
                html += `<div class="detail-entry">`;
                html += `<div class="detail-sig"><span class="ret">${n.kind === 'enum' ? 'enum' : 'struct'}</span> <span class="name">${esc(n.name)}</span></div>`;
                if (n.desc) html += `<div class="detail-entry-desc">${esc(n.desc)}</div>`;
                html += renderNotes(n);
                html += renderRelated(n.related);
                html += renderPlatforms(n);
                const ind = ' style="margin-left:1.5em;"';
                for (const p of n.properties || []) {
                    html += `<div class="detail-sig"${ind}><span class="ret">${esc(p.type || '')}</span> <span class="name">${esc(p.name)}</span></div>`;
                    if (p.desc) html += `<div class="detail-entry-desc"${ind}>${esc(p.desc)}</div>`;
                }
                for (const m of (n.methods || []).concat(n.static_methods || [])) {
                    for (const sig of dedupeSigs(m.signatures))
                        html += `<div class="detail-sig"${ind}><span class="ret">${esc(sig.ret || 'void')}</span> <span class="name">${esc(m.name)}</span>(<span class="params">${formatParams(sig.params)}</span>)</div>`;
                    if (m.desc) html += `<div class="detail-entry-desc"${ind}>${esc(m.desc)}</div>`;
                    html += renderNotes(m);
                    html += renderRelated(m.related);
                    html += renderPlatforms(m, true);
                }
                for (const v of n.values || []) {
                    const val = (v.value !== undefined && v.value !== null) ? ` <span class="ov-val">= ${esc(String(v.value))}</span>` : '';
                    html += `<div class="detail-sig"${ind}><span class="name">${esc(n.short)}${SCOPE_SEP}${esc(v.name)}</span>${val}</div>`;
                    if (v.desc) html += `<div class="detail-entry-desc"${ind}>${esc(v.desc)}</div>`;
                }
                html += `</div>`;
            }
            html += `</div>`;
        }

        html += renderOperators(t.operators);

        html += renderRelated(t.related);
        html += renderExamples(t.examples);

        detail.innerHTML = html;
        finishRender(detail);
    }

    function renderEnumDetail(name) {
        const e = (TrussCAPI.enums || []).find(e => e.name === name);
        if (!e) return;
        let html = backButton();
        html += `<div class="detail-title">${esc(e.name)}</div>`;
        html += `<div class="detail-desc">${esc(e.desc || '')}</div>`;
        html += `<div class="detail-section">`;
        html += `<div class="detail-section-title">${esc(UI.values)}</div>`;
        for (const v of e.values || []) {
            const val = (v.value !== undefined && v.value !== null) ? ` <span class="ov-val">= ${esc(String(v.value))}</span>` : '';
            html += `<div class="detail-entry">`;
            html += `<div class="detail-sig"><span class="name" >${esc(e.name)}${SCOPE_SEP}${esc(v.name)}</span>${val}</div>`;
            if (v.desc) html += `<div class="detail-entry-desc">${esc(v.desc)}</div>`;
            html += `</div>`;
        }
        html += `</div>`;
        html += renderOperators(e.operators);
        html += renderRelated(e.related);
        detail.innerHTML = html;
        finishRender(detail);
    }

    function renderMacroDetail(name) {
        const m = (TrussCAPI.macros || []).find(m => m.name === name);
        if (!m) return;
        let html = backButton();
        html += `<div class="detail-title">${esc(m.name)}</div>`;
        html += `<div class="detail-desc">${esc(m.desc || '')}</div>`;
        html += `<div class="detail-section">`;
        html += `<div class="detail-section-title">${esc(UI.signatures)}</div>`;
        html += `<div class="detail-entry"><div class="detail-sig"><span class="name" >${esc(m.signature || m.name)}</span></div></div>`;
        html += `</div>`;
        detail.innerHTML = html;
        finishRender(detail);
    }

    function renderConstantDetail(name) {
        const c = TrussCAPI.constants.find(c => c.name === name);
        if (!c) return;

        let html = backButton();
        html += `<div class="detail-title">${esc(c.name)}</div>`;
        html += `<div class="detail-desc">${esc(c.desc || UI.constantValue)}</div>`;
        html += renderNotes(c);
        html += renderPlatforms(c);
        if (c.value !== undefined && c.value !== null) {   // don't print the literal word "undefined"
            html += `<div class="detail-section">`;
            html += `<div class="detail-section-title">${esc(UI.value)}</div>`;
            html += `<div class="detail-entry"><div class="detail-sig" >${esc(String(c.value))}</div></div>`;
            html += `</div>`;
        }
        html += renderRelated(c.related);

        detail.innerHTML = html;
        finishRender(detail);
    }
    // Slug a group name into a stable element id ("Basic" -> "colorgrp-Basic").
    function colorGroupId(group) {
        return 'colorgrp-' + String(group).replace(/[^A-Za-z0-9]+/g, '-');
    }
    // Render the whole palette as group sections of swatch cells. All groups are
    // expanded by default (each is still collapsible via its header). `scrollGroup`
    // (optional) scrolls that group's header into view; `highlightName` (optional)
    // rings a swatch and scrolls it into view instead.
    function renderColorsDetail(scrollGroup, highlightName) {
        const groups = TrussCAPI.colors || [];
        if (!groups.length) {
            detail.innerHTML = backButton() + '<h1 class="detail-title">Colors</h1><p class="detail-desc">No palette is included in this API snapshot.</p>';
            finishRender(detail);
            return;
        }
        const group = scrollGroup || colorGroupOf(highlightName);
        activeItem = group ? { kind: 'colorgroup', name: group } : null;
        markActive();

        let html = backButton();
        html += `<div class="detail-title">${esc(UI.colors)}</div>`;
        html += `<div class="detail-desc">${esc(UI.colorsDesc)}</div>`;

        for (const g of groups) {
            const gid = colorGroupId(g.group);
            html += `<div class="color-group" id="${gid}">`;
            html += `<div class="color-group-title" data-toggle="${gid}">${esc(g.group)} <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg><span class="color-group-count">${(g.items || []).length}</span></div>`;
            html += `<div class="color-grid">`;
            for (const c of g.items || []) {
                const rgb = Array.isArray(c.rgba) ? `rgb(${c.rgba.slice(0, 3).join(', ')})` : '';
                const hl = highlightName && c.name === highlightName ? ' color-swatch-hl' : '';
                html += `<div class="color-swatch${hl}" id="swatch-${esc(c.name)}" title="${esc(c.name)} — ${esc(c.hex)} — ${esc(rgb)}">`;
                html += `<span class="color-chip" style="background:${esc(safeColor(c.hex))}"></span>`;
                html += `<span class="color-name">${esc(c.name)}</span>`;
                html += `<span class="color-hex">${esc(c.hex)}</span>`;
                html += `</div>`;
            }
            html += `</div></div>`;
        }
        detail.innerHTML = html;
        finishRender(detail);
        window.scrollTo(0, 0);

        if (highlightName) {
            const sw = document.getElementById('swatch-' + highlightName);
            if (sw) sw.scrollIntoView({ block: 'center' });
        } else if (scrollGroup) {
            const gh = document.getElementById(colorGroupId(scrollGroup));
            if (gh) gh.scrollIntoView({ block: 'start' });
        }
    }

    function renderOverview() {
        let html = `<h1 class="detail-title">${esc(UI.title)}</h1><p class="detail-desc">${esc(UI.overviewDesc)}</p>`;

        html += `<div class="overview-section">`;
        html += `<div class="overview-section-title">${esc(UI.groupFunctions)}</div>`;
        for (const cat of TrussCAPI.categories) {
            html += `<section class="overview-category"><div class="overview-cat-title">${esc(cat.name)}</div>`;
            html += `<div class="overview-grid">`;
            const seen = new Set();
            for (const fn of cat.functions) {
                const key = fn.name;   // one card per function; overloads live on the detail page
                if (seen.has(key)) continue;
                seen.add(key);

                const retType = fn.return_type !== undefined && fn.return_type !== null ? fn.return_type : '';
                const params = fn.params_typed || fn.params || '';

                const depr = deprecatedFns.has(fn.name);
                html += `<div class="overview-item${depr ? ' ov-deprecated' : ''}" data-nav="function" data-name="${esc(fn.name)}" data-cat="${esc(cat.name)}">`;
                if (retType) html += `<span class="ov-ret">${esc(retType)}</span> `;
                html += `<span class="ov-name">${esc(fn.name)}</span>(<span class="ov-params">${formatParams(params)}</span>)`;
                if (depr) html += ` <span class="label ov-depr-tag">⚠ ${esc(UI.deprecated)}</span>`;
                if (fn.std) html += ` <span class="label" title="std:: passthrough">std</span>`;
                if (fn.desc) html += `<span class="ov-desc">${esc(fn.desc)}</span>`;
                html += `</div>`;
            }
            html += `</div></section>`;
        }
        html += `</div>`;

        html += `<div class="overview-section">`;
        html += `<div class="overview-section-title">${esc(UI.groupTypes)}</div>`;
        html += `<div class="overview-grid">`;
        for (const t of TrussCAPI.types) {
            const depr = !!t.deprecated;
            html += `<div class="overview-item ov-type${depr ? ' ov-deprecated' : ''}" data-nav="type" data-name="${esc(t.name)}">`;
            html += `<span class="ov-name">${esc(t.name)}</span>`;
            if (depr) html += ` <span class="label ov-depr-tag">⚠ ${esc(UI.deprecated)}</span>`;
            if (t.desc) html += `<span class="ov-desc">${esc(t.desc)}</span>`;
            html += `</div>`;
        }
        html += `</div></div>`;

        if ((TrussCAPI.enums || []).length) {
            html += `<div class="overview-section">`;
            html += `<div class="overview-section-title">${esc(UI.groupEnums)}</div>`;
            html += `<div class="overview-grid">`;
            for (const e of TrussCAPI.enums) {
                html += `<div class="overview-item ov-type" data-nav="enum" data-name="${esc(e.name)}">`;
                html += `<span class="ov-name">${esc(e.name)}</span>`;
                if (e.desc) html += `<span class="ov-desc">${esc(e.desc)}</span>`;
                html += `</div>`;
            }
            html += `</div></div>`;
        }

        if ((TrussCAPI.macros || []).length) {
            html += `<div class="overview-section">`;
            html += `<div class="overview-section-title">${esc(UI.groupMacros)}</div>`;
            html += `<div class="overview-grid">`;
            for (const m of TrussCAPI.macros) {
                html += `<div class="overview-item ov-const" data-nav="macro" data-name="${esc(m.name)}">`;
                html += `<span class="ov-name">${esc(m.name)}</span>`;
                if (m.desc) html += `<span class="ov-desc">${esc(m.desc)}</span>`;
                html += `</div>`;
            }
            html += `</div></div>`;
        }

        html += `<div class="overview-section">`;
        html += `<div class="overview-section-title">${esc(UI.groupConstants)}</div>`;
        html += `<div class="overview-grid">`;
        for (const c of TrussCAPI.constants) {
            html += `<div class="overview-item ov-const" data-nav="constant" data-name="${esc(c.name)}">`;
            html += `<span class="ov-name">${esc(c.name)}</span>`;
            html += `<span class="ov-val">= ${esc(String(c.value))}</span>`;
            html += `</div>`;
        }
        html += `</div></div>`;

        if ((TrussCAPI.colors || []).length) {
            html += `<div class="overview-section">`;
            html += `<div class="overview-section-title">${esc(UI.colors)}</div>`;
            html += `<div class="overview-grid">`;
            for (const g of TrussCAPI.colors) {
                html += `<div class="overview-item ov-type" data-colors="${esc(g.group)}">`;
                html += `<span class="ov-name">${esc(g.group)}</span>`;
                html += `<span class="color-preview">`;
                for (const c of (g.items || []).slice(0, 8)) {
                    html += `<span class="color-chip" style="background:${esc(safeColor(c.hex))}" title="${esc(c.name)}"></span>`;
                }
                html += `</span>`;
                html += `</div>`;
            }
            html += `</div></div>`;
        }

        detail.innerHTML = html;
        finishRender(detail);
    }
    // --- URL state -------------------------------------------------------
    // Search lives in the query string (?q=...); the open item lives in the hash
    // (#function:drawRect, #type:Color, #colors, #color:cornflowerBlue). The two
    // coexist (e.g. /reference/?q=draw#function:drawRect) and update independently.
    // replaceState keeps the address bar shareable without spamming history.
    // The #kind:name hash is a contract the examples source-viewer links into
    // (examples/code-reference.js) — keep it stable.
    function setUrl(opts) {
        const params = new URLSearchParams(location.search);
        if (opts.q !== undefined) {
            const q = opts.q.trim();
            if (q) params.set('q', q); else params.delete('q');
        }
        const qs = params.toString();
        const frag = opts.frag !== undefined ? opts.frag : location.hash.slice(1);
        history.replaceState(null, '',
            location.pathname + (qs ? '?' + qs : '') + (frag ? '#' + frag : ''));
    }
    // Render an item's detail pane and mark its sidebar entry active. Pure — does
    // NOT touch the URL (used when applying state read FROM the URL).
    function renderDetail(kind, name, cat) {
        activeItem = { kind, name };
        markActive();
        const item = items.find(item => item.kind === kind && item.name === name);
        if (!item) {
            detail.innerHTML = backButton() + `<h1 class="detail-title">${esc(name)}</h1><p class="detail-desc">${esc(UI.noResults)}</p>`;
            finishRender(detail);
            return;
        }
        if (kind === 'function') renderFunctionDetail(name, cat);
        else if (kind === 'type') renderTypeDetail(name);
        else if (kind === 'enum') renderEnumDetail(name);
        else if (kind === 'macro') renderMacroDetail(name);
        else if (kind === 'constant') renderConstantDetail(name);
    }

    // Navigate to an item (user action): render it AND reflect it in the URL hash.
    function navTo(kind, name, cat) {
        renderDetail(kind, name, cat);
        setUrl({ frag: kind + ':' + encodeURIComponent(name) });
    }

    function backButton() {
        return `<button type="button" class="detail-back btn btn-ghost btn-sm" data-overview>${esc(UI.backToOverview)}</button>`;
    }

    function showOverview() {
        activeItem = null;
        markActive();
        renderOverview();
        setUrl({ frag: '' });
    }

    function showColors(group) {
        activeItem = null;
        markActive();
        renderColorsDetail(group);
        setUrl({ frag: group ? 'colors:' + encodeURIComponent(group) : 'colors' });
    }
    // Open the palette at a specific swatch (from a color search result).
    function openColor(group, name) {
        activeItem = null;
        markActive();
        renderColorsDetail(group, name);
        setUrl({ frag: 'color:' + encodeURIComponent(name) });
    }
    // Find which color group a color name belongs to (for #color:<name> links).
    function colorGroupOf(name) {
        for (const g of TrussCAPI.colors || []) {
            if ((g.items || []).some(c => c.name === name)) return g.group;
        }
        return undefined;
    }

    function toggleGroup(id) {
        const group = document.getElementById(id);
        if (!group) return;
        const collapsed = group.classList.toggle('collapsed');
        collapsedGroups.set(id, collapsed);
        group.querySelector('[data-toggle]')?.setAttribute('aria-expanded', String(!collapsed));
    }

    // Light C++ colouring for code samples (same marks as the code panel on the top page)

    const CODE_KW = new Set('void int unsigned float double bool char const auto for while if else return struct class enum public private protected override virtual static constexpr using namespace template typename new delete true false nullptr this break continue switch case default'.split(' '));

    function paintCode(src) {

        return esc(src).replace(/(\/\/[^\n]*)|(&quot;(?:[^&\\\n]|\\.|&(?!quot;))*&quot;)|(&#?\w+;)|(^[ \t]*#\w+)|\b(\d[\d.]*f?)\b|\b([A-Za-z_]\w*)(?=\()|\b([A-Za-z_]\w*)\b/gm,

            (m, com, str, entity, pre, num, fn) => entity ? m :

                com ? `<span class="code-comment">${m}</span>` : str ? `<span class="code-string">${m}</span>` :

                pre ? `<span class="code-preprocessor">${m}</span>` : num ? `<span class="code-number">${m}</span>` :

                CODE_KW.has(m) ? `<span class="code-keyword">${m}</span>` : fn ? `<span class="code-function">${m}</span>` : m);

    }


    function esc(str) {
        if (!str && str !== 0) return '';
        return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    // Blueprint presentation; the source's search and symbol rendering stay shared.
    function safeUrl(value) {
        try {
            const url = new URL(String(value), location.href);
            return ['https:', 'http:'].includes(url.protocol) ? url.href : '#';
        } catch { return '#'; }
    }

    // Palette swatches are API values, not interface theme colors.
    function safeColor(value) {
        return /^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test(String(value)) ? value : 'var(--color-bg)';
    }

    function formatParams(value) {
        const text = String(value ?? '');
        let out = '', start = 0, depth = 0, quote = '', defaultStart = -1;
        for (let i = 0; i <= text.length; i++) {
            const c = text[i];
            if (quote) {
                if (c === '\\') { i++; continue; }
                if (c === quote) quote = '';
            } else if (c === '"' || c === "'") quote = c;
            else if ('([{<'.includes(c || '\0')) depth++;
            else if (')]}>' .includes(c || '\0')) depth = Math.max(0, depth - 1);
            else if (c === '=' && depth === 0 && defaultStart < 0) defaultStart = i;
            if (i === text.length || (c === ',' && depth === 0 && !quote)) {
                out += esc(text.slice(start, defaultStart < 0 ? i : defaultStart));
                if (defaultStart >= 0) out += `<span class="sig-default">${esc(text.slice(defaultStart, i))}</span>`;
                if (c === ',') out += ',';
                start = i + 1;
                defaultStart = -1;
            }
        }
        return out;
    }

    function symbolHref(kind, name) {
        return '#' + kind + ':' + encodeURIComponent(name);
    }

    function markActive() {
        sidebar.querySelectorAll('.sidebar-item').forEach(el => {
            const on = !!activeItem && el.dataset.kind === activeItem.kind && el.dataset.name === activeItem.name;
            el.classList.toggle('active', on);
            el.classList.toggle('on', on);
            if (on) el.setAttribute('aria-current', 'page');
            else el.removeAttribute('aria-current');
        });
    }

    function finishRender(root) {
        root.querySelectorAll('[data-nav], [data-select], [data-colors], [data-toggle]').forEach(el => {
            const toggle = el.hasAttribute('data-toggle');
            const node = document.createElement(toggle ? 'button' : 'a');
            for (const attr of el.attributes) node.setAttribute(attr.name, attr.value);
            node.innerHTML = el.innerHTML;
            if (toggle) {
                node.type = 'button';
                node.classList.add('rule-btn');
                node.setAttribute('aria-expanded', String(!el.parentElement.classList.contains('collapsed')));
            } else {
                const kind = el.dataset.nav || el.dataset.kind;
                node.href = el.hasAttribute('data-colors') ? symbolHref('colors', el.dataset.colors)
                    : symbolHref(kind === 'colorgroup' ? 'colors' : kind, el.dataset.name);
            }
            el.replaceWith(node);
        });
        if (root !== detail) return;
        window.scrollTo(0, 0);
        detail.querySelectorAll('.detail-title, .overview-section-title, .overview-cat-title, .detail-section-title').forEach(el => {
            const title = document.createElement(el.classList.contains('detail-title') ? 'h1'
                : el.classList.contains('overview-cat-title') ? 'h3' : 'h2');
            title.className = el.className;
            const label = document.createElement('span');
            label.innerHTML = el.innerHTML;
            title.appendChild(label);
            let count = 0;
            if (el.classList.contains('overview-cat-title')) count = el.nextElementSibling?.children.length || 0;
            else if (!el.classList.contains('detail-title')) count = el.parentElement.querySelectorAll('.overview-item, .detail-entry').length;
            if (count) {
                const number = document.createElement('span');
                number.className = 'section-count';
                number.textContent = String(count).padStart(2, '0');
                title.appendChild(number);
            }
            el.replaceWith(title);
        });
        detail.querySelectorAll('.color-chip').forEach(el => el.setAttribute('aria-hidden', 'true'));
        const title = detail.querySelector('h1');
        document.title = (title?.textContent || UI.title) + ' — TrussC';
    }

    function focusDetail() {
        detail.focus({ preventScroll: true });
        if (window.matchMedia('(max-width: 760px)').matches) {
            document.querySelector('.sidebar').classList.add('index-hidden');
            syncSidebarToggle();
            detail.scrollIntoView({ block: 'start' });
        }
    }

    function syncSidebarToggle() {
        const open = !document.querySelector('.sidebar').classList.contains('index-hidden');
        const button = document.getElementById('sidebar-toggle');
        button.setAttribute('aria-expanded', String(open));
        button.textContent = open ? UI.hideIndex : UI.showIndex;
    }

    document.querySelector('.reference-sheet').addEventListener('click', event => {
        const el = event.target.closest('[data-nav], [data-select], [data-colors], [data-toggle], [data-overview]');
        if (!el || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button > 0) return;
        event.preventDefault();
        hideTooltip();
        if (el.hasAttribute('data-toggle')) { toggleGroup(el.dataset.toggle); return; }
        if (el.hasAttribute('data-select')) selectItem(el);
        else if (el.hasAttribute('data-nav')) navTo(el.dataset.nav, el.dataset.name, el.dataset.cat);
        else if (el.hasAttribute('data-colors')) showColors(el.dataset.colors);
        else showOverview();
        focusDetail();
    });

    document.getElementById('sidebar-toggle').addEventListener('click', () => {
        document.querySelector('.sidebar').classList.toggle('index-hidden');
        syncSidebarToggle();
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') hideTooltip();
        if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.target.closest('input, textarea, select, [contenteditable="true"]')) return;
        event.preventDefault();
        document.querySelector('.sidebar').classList.remove('index-hidden');
        syncSidebarToggle();
        searchInput.focus();
        searchInput.select();
    });

    // Tooltip
    const tooltip = document.getElementById('tooltip');
    let tooltipTimer;
    function hideTooltip() {
        clearTimeout(tooltipTimer);
        tooltip.hidden = true;
        sidebar.querySelectorAll('[aria-describedby="tooltip"]').forEach(el => el.removeAttribute('aria-describedby'));
    }
    function queueTooltip(event) {
        const item = event.target.closest('.sidebar-item');
        hideTooltip();
        if (!item || item.dataset.kind !== 'function') return;
        tooltipTimer = setTimeout(() => {
            tooltip.innerHTML = `<span>${esc(item.dataset.ret)} ${esc(item.dataset.name)}(${esc(item.dataset.params)})</span><span class="tt-desc">${esc(item.dataset.desc)}</span>`;
            tooltip.hidden = false;
            item.setAttribute('aria-describedby', 'tooltip');
            const rect = item.getBoundingClientRect();
            tooltip.style.left = Math.max(8, Math.min(rect.right + 8, window.innerWidth - tooltip.offsetWidth - 8)) + 'px';
            tooltip.style.top = Math.max(8, Math.min(rect.top, window.innerHeight - tooltip.offsetHeight - 8)) + 'px';
        }, 600);
    }
    sidebar.addEventListener('mouseover', queueTooltip);
    sidebar.addEventListener('focusin', queueTooltip);
    sidebar.addEventListener('mouseout', hideTooltip);
    sidebar.addEventListener('focusout', hideTooltip);
    sidebar.addEventListener('scroll', hideTooltip);
    window.addEventListener('resize', hideTooltip);

    // Search → query string (?q=...), preserving the open item in the hash.
    if (searchInput) {
        searchInput.addEventListener('input', () => {
            hideTooltip();
            document.querySelector('.sidebar').classList.remove('index-hidden');
            syncSidebarToggle();
            renderSidebar(searchInput.value);
            setUrl({ q: searchInput.value });
        });
        searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                searchInput.value = '';
                renderSidebar('');
                setUrl({ q: '' });
                searchInput.blur();
            }
        });
    }
    // Apply state FROM the URL: ?q= drives the sidebar filter, the #hash opens an
    // item. Both are optional and independent, e.g. "?q=draw#function:drawRect".
    //   #function:drawRect #type:Color #enum:… #macro:… #constant:…
    //   #colors  #colors:Blues  #color:cornflowerBlue        (palette)
    //   #drawRect                                             (bare → function)
    //   #search:foo                                           (legacy → ?q=foo)
    function applyState() {
        hideTooltip();
        const params = new URLSearchParams(location.search);
        let q = params.get('q') || '';

        let raw = location.hash.slice(1);
        try { raw = decodeURIComponent(raw); } catch { /* Keep malformed hashes readable. */ }
        activeItem = null;
        const ci = raw.indexOf(':');
        const a = ci === -1 ? raw : raw.slice(0, ci);
        const b = ci === -1 ? '' : raw.slice(ci + 1);
        // Legacy "#search:foo" — fold into ?q= and normalize the URL.
        if (a === 'search') {
            q = b;
            if (searchInput) searchInput.value = q;
            renderSidebar(q);
            renderOverview();
            setUrl({ q: q, frag: '' });
            return;
        }

        if (searchInput) searchInput.value = q;
        renderSidebar(q);

        if (!raw) { renderOverview(); return; }
        if (a === 'colors') { renderColorsDetail(b || undefined); return; }
        if (a === 'color') { renderColorsDetail(colorGroupOf(b), b); return; }
        if (b) renderDetail(a, b);
        else renderDetail('function', a);
    }
    // replaceState (used by our writes) never fires these, so no feedback loop —
    // they fire only for real navigation (manual URL edit, back/forward, deep link).
    // Kept public: other scripts (and the tests) drive the page through these
    window.navTo = navTo;
    window.showOverview = showOverview;
    window.showColors = showColors;

    window.addEventListener('hashchange', applyState);
    window.addEventListener('popstate', applyState);
    // the index pane hangs under the nav; on phones it starts folded
    document.documentElement.style.setProperty('--nav-h', document.querySelector('.nav').offsetHeight + 'px');
    if (window.matchMedia('(max-width: 760px)').matches) {
        document.querySelector('.sidebar').classList.add('index-hidden');
        syncSidebarToggle();
    }
    applyState();
})();
