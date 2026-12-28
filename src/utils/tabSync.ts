const CHANNEL_NAME = 'recurring-scheduler-sync';
const STORAGE_FALLBACK_KEY = 'rs_tab_sync_ping';

export interface TabSyncMessage {
  tabId: string;
  reason: string;
  timestamp: number;
}

const currentTabId =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `tab-${Date.now()}-${Math.random().toString(36).slice(2)}`;

let sharedChannel: BroadcastChannel | null = null;

function getChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!sharedChannel) {
    try {
      sharedChannel = new BroadcastChannel(CHANNEL_NAME);
    } catch {
      return null;
    }
  }
  return sharedChannel;
}

/**
 * Broadcasts a state mutation notification to other open tabs on the same origin
 * via BroadcastChannel, falling back to localStorage storage events.
 */
export function notifyOtherTabs(reason: string): void {
  if (typeof window === 'undefined') return;
  const payload: TabSyncMessage = {
    tabId: currentTabId,
    reason,
    timestamp: Date.now(),
  };

  const channel = getChannel();
  if (channel) {
    try {
      channel.postMessage(payload);
      return;
    } catch {
      // Fall through to storage event fallback
    }
  }

  try {
    window.localStorage.setItem(STORAGE_FALLBACK_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / private mode restrictions
  }
}

/**
 * Subscribes to state change broadcasts from other open browser tabs.
 * Ignores messages sent by the current tab.
 */
export function subscribeToTabSync(onRemoteChange: (msg: TabSyncMessage) => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const channel = getChannel();
  const handleChannelMessage = (event: MessageEvent<TabSyncMessage>) => {
    const msg = event.data;
    if (!msg || msg.tabId === currentTabId) return;
    onRemoteChange(msg);
  };

  if (channel) {
    channel.addEventListener('message', handleChannelMessage);
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_FALLBACK_KEY || !event.newValue) return;
    try {
      const msg = JSON.parse(event.newValue) as TabSyncMessage;
      if (msg && msg.tabId !== currentTabId) {
        onRemoteChange(msg);
      }
    } catch {
      // Ignore malformed storage payload
    }
  };

  window.addEventListener('storage', handleStorage);

  return () => {
    if (channel) {
      channel.removeEventListener('message', handleChannelMessage);
    }
    window.removeEventListener('storage', handleStorage);
  };
}
