import { Activity, useState } from 'react';

// Tabs that were opened once stay on the page, hidden, instead of being built again on every switch, so going back
// to a tab is instant (React <Activity>). A hidden tab keeps its fields and what was typed; its effects (timers,
// reads done when it is shown) stop while it is hidden and run again when it is shown, and its updates wait until the
// screen is idle. A tab not opened yet is not built at all. A new `key` on a tab builds it fresh (a new job opened).
//   tabs: [{ id, key?, render: () => element }]
export default function KeptTabs({ activeTab, tabs }) {
  const [opened, setOpened] = useState(() => new Set([activeTab]));
  if (!opened.has(activeTab)) setOpened(new Set(opened).add(activeTab));

  return tabs
    .filter((tab) => tab.id === activeTab || opened.has(tab.id))
    .map((tab) => (
      <Activity key={tab.key ?? tab.id} mode={tab.id === activeTab ? 'visible' : 'hidden'}>
        {tab.render()}
      </Activity>
    ));
}
