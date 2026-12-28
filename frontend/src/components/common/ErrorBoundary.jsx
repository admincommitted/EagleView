import { Component } from 'react';
import { Button } from '@/components/ui';
import { isMissingScreenFile, reloadForNewVersion } from '@/utils/newVersionReload';

export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // a screen whose file is gone from the server: EagleView was updated while this tab was open - get the new version
    if (isMissingScreenFile(error) && reloadForNewVersion()) return;
    console.error('Screen crashed:', error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;
    if (isMissingScreenFile(this.state.error)) {
      return (
        <div className="tw:m-5 tw:flex tw:flex-col tw:items-start tw:gap-3 tw:rounded-lg tw:border tw:border-border tw:bg-card tw:p-5 tw:normal-case">
          <h2 className="tw:m-0 tw:text-base tw:font-bold tw:text-foreground">EagleView has been updated.</h2>
          <p className="tw:m-0 tw:text-sm tw:text-muted-foreground">This screen belongs to the new version. Reload the page to open it. If it still does not open, check the network and try again.</p>
          <Button variant="default" onClick={() => window.location.reload()}>Reload the page</Button>
        </div>
      );
    }
    return (
      <div className="tw:m-5 tw:flex tw:flex-col tw:items-start tw:gap-3 tw:rounded-lg tw:border tw:border-destructive/30 tw:bg-destructive/5 tw:p-5 tw:normal-case">
        <h2 className="tw:m-0 tw:text-base tw:font-bold tw:text-destructive">Something went wrong on this screen.</h2>
        <pre className="tw:m-0 tw:max-w-full tw:overflow-auto tw:text-[11px] tw:whitespace-pre-wrap tw:text-foreground">{String(this.state.error)}</pre>
        <Button variant="default" onClick={() => window.location.reload()}>Reload the page</Button>
      </div>
    );
  }
}
