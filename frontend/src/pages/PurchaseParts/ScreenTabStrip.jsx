import { Tabs, TabsList, TabsTrigger } from '@/components/ui';

/**
 * The tab strip of an entry screen, drawn like the Import / Export job screens' strip: the tabs on the primary line
 * under the screen title, `actions` (buttons) at its right end. tabs: [{ key, label }]. The tab panels are rendered
 * by the screen itself under the strip.
 */
export default function ScreenTabStrip({ tabs, activeTab, onTabChange, actions }) {
  return (
    <div className="tw:bg-background tw:px-2 tw:pt-3">
      {/* manual: a tab opens on click / Enter only, not on focus */}
      <Tabs value={activeTab} onValueChange={onTabChange} activationMode="manual">
        <div className="tw:flex tw:min-w-0 tw:items-end tw:gap-2 tw:border-b-2 tw:border-primary">
          <TabsList className="tw:w-auto tw:min-w-0 tw:overflow-x-auto tw:overflow-y-hidden tw:border-b-0">
            {tabs.map((tab) => <TabsTrigger key={tab.key} value={tab.key}>{tab.label}</TabsTrigger>)}
          </TabsList>
          {actions && <div className="tw:mb-1 tw:ml-auto tw:flex tw:shrink-0 tw:items-center tw:gap-2">{actions}</div>}
        </div>
      </Tabs>
    </div>
  );
}
