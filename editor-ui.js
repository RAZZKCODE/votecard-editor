(() => {
  const tablist = document.querySelector('.editor-tabs');
  const tabs = [...tablist.querySelectorAll('[role="tab"]')];
  const panels = document.querySelector('.editor-panels');

  function activate(tab) {
    if (tab.getAttribute('aria-selected') === 'true') return;
    for (const item of tabs) {
      const selected = item === tab;
      item.tabIndex = selected ? 0 : -1;
      item.setAttribute('aria-selected', String(selected));
      document.getElementById(item.getAttribute('aria-controls')).hidden = !selected;
    }
    panels.scrollTop = 0;
  }

  tablist.addEventListener('click', (event) => {
    const tab = event.target.closest('[role="tab"]');
    if (tab) activate(tab);
  });

  tablist.addEventListener('keydown', (event) => {
    const index = tabs.indexOf(event.target);
    const destinations = {
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    if (index < 0 || !Object.hasOwn(destinations, event.key)) return;
    event.preventDefault();
    const tab = tabs[destinations[event.key]];
    activate(tab);
    tab.focus();
  });
})();
