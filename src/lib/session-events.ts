type SessionEvent = { type: 'login' | 'logout'; userId: string };
type SessionListener = (event: SessionEvent) => void;

const CHANNEL = 'dtlx360-auth-events';
const listeners = new Set<SessionListener>();
let sharedChannel: BroadcastChannel | undefined;

function openChannel(): BroadcastChannel | undefined {
  try {
    return typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel(CHANNEL);
  } catch {
    // Cross-tab notifications are optional; they must not interrupt authentication.
    return undefined;
  }
}

function receive({ data }: MessageEvent<unknown>) {
  if (typeof data !== 'object' || data === null) return;
  const event = data as Partial<SessionEvent>;
  if ((event.type === 'login' || event.type === 'logout') && typeof event.userId === 'string') {
    for (const listener of listeners) listener({ type: event.type, userId: event.userId });
  }
}

export function publishSessionEvent(type: SessionEvent['type'], userId?: string) {
  if (!userId) return;
  // BroadcastChannel excludes only the sending object, not every channel in this tab.
  // Reuse the receiver so the publishing tab never invalidates its own session.
  const channel = sharedChannel ?? openChannel();
  if (!channel) return;
  try {
    channel.postMessage({ type, userId } satisfies SessionEvent);
  } catch {
    // An unavailable channel must not turn successful login/logout into a failure.
  } finally {
    if (channel !== sharedChannel) channel.close();
  }
}

export function subscribeSessionEvents(onEvent: SessionListener): () => void {
  if (!sharedChannel) {
    sharedChannel = openChannel();
    if (!sharedChannel) return () => {};
    sharedChannel.onmessage = receive;
  }
  listeners.add(onEvent);
  return () => {
    listeners.delete(onEvent);
    if (!listeners.size) {
      sharedChannel?.close();
      sharedChannel = undefined;
    }
  };
}
