import { beforeEach, describe, expect, it } from 'vitest';
import { useExtHostStore } from './extHostStore';

describe('extHostStore (Node Sidecar VS Code Host)', () => {
  beforeEach(() => {
    useExtHostStore.setState({
      status: {
        available: false,
        running: false,
        runtime_name: 'Node.js',
        runtime_path: null,
        activated_ids: [],
        registered_commands: [],
      },
      logs: [],
      activeWebview: null,
      statusBarItems: {},
      docVersions: {},
    });
  });

  it('tracks webview panels, status bar items, and logs cleanly', () => {
    const store = useExtHostStore.getState();
    store.updateStatusBarItem({
      id: 'sb_1',
      text: 'Prettier ✓',
      tooltip: 'Formatting ready',
      command: 'prettier.forceFormatDocument',
      visible: true,
    });
    expect(useExtHostStore.getState().statusBarItems['sb_1']?.text).toBe('Prettier ✓');

    store.updateStatusBarItem({
      id: 'sb_1',
      text: null,
      tooltip: null,
      command: null,
      visible: false,
    });
    expect(useExtHostStore.getState().statusBarItems['sb_1']).toBeUndefined();

    store.setActiveWebview({
      id: 'wv_1',
      viewType: 'ext.preview',
      title: 'VS Code Webview',
      html: '<h1>Hello</h1>',
    });
    expect(useExtHostStore.getState().activeWebview?.title).toBe('VS Code Webview');
  });
});
