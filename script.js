// Shared page behavior: phone menu, language menu, tabs on a code box.
document.addEventListener('DOMContentLoaded', () => {
    const nav = document.querySelector('.nav');
    const menuBtn = document.querySelector('.nav-menu-btn');
    const lang = document.querySelector('.nav-lang');
    const langBtn = lang && lang.querySelector('button');

    function setMenu(open) {
        nav.classList.toggle('open', open);
        menuBtn.setAttribute('aria-expanded', open);
        menuBtn.textContent = open ? menuBtn.dataset.close : menuBtn.dataset.open;
    }
    function setLang(open) {
        if (!lang) return;
        lang.classList.toggle('open', open);
        langBtn.setAttribute('aria-expanded', open);
    }
    if (menuBtn) menuBtn.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
    if (langBtn) langBtn.addEventListener('click', () => setLang(!lang.classList.contains('open')));
    document.addEventListener('click', e => {
        if (lang && !lang.contains(e.target)) setLang(false);
        if (nav && menuBtn && !nav.contains(e.target)) setMenu(false);
    });
    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        setLang(false);
        if (menuBtn) setMenu(false);
    });

    // A code box with several files: the tab picks which <pre data-file> is shown
    document.querySelectorAll('.codebox').forEach(box => {
        const tabs = box.querySelectorAll('.codebox-tab[data-file]');
        tabs.forEach(tab => tab.addEventListener('click', () => {
            tabs.forEach(t => t.classList.toggle('on', t === tab));
            box.querySelectorAll('pre[data-file]').forEach(pre => { pre.hidden = pre.dataset.file !== tab.dataset.file; });
        }));
    });
});
