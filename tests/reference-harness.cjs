// Minimal DOM adapter: execute the real page script and its public navigation.
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
// Stands in for any element the script touches: it records innerHTML and handlers, and ignores the rest.
function element() {
    return {
        innerHTML: '', value: '', textContent: '', hidden: false, handlers: {}, style: { setProperty() {} }, dataset: {},
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
        addEventListener(event, fn) { this.handlers[event] = fn; },
        querySelectorAll: () => [], querySelector: () => null,
        setAttribute() {}, removeAttribute() {}, focus() {}, blur() {}, select() {}, scrollIntoView() {},
    };
}
function render(api, { source = fs.readFileSync(path.join(__dirname, '../reference/reference.js'), 'utf8'), lang = 'en' } = {}) {
    const nodes = {};
    const byId = id => nodes[id] || (nodes[id] = element());
    const window = { REF_LANG: lang, addEventListener() {}, scrollTo() {}, matchMedia: () => ({ matches: false }), innerWidth: 1280, innerHeight: 800 };
    vm.runInNewContext(source, {
        TrussCAPI: JSON.parse(JSON.stringify(api)), window, URLSearchParams, URL, setTimeout, clearTimeout,
        location: { search: '', hash: '', pathname: '/reference/', href: 'https://trussc.org/reference/' },
        history: { replaceState() {}, pushState() {} },
        document: { title: '', documentElement: element(), getElementById: byId, querySelectorAll: () => [], querySelector: () => element(),
            createElement: element, addEventListener() {} },
    });
    return {
        view(kind, name) { window.navTo(kind, name); return byId('detail').innerHTML; },
        search(query) { byId('search').value = query; byId('search').handlers.input(); return byId('sidebar-list').innerHTML; },
    };
}
module.exports = { render };
