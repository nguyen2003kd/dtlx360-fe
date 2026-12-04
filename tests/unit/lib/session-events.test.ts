import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publishSessionEvent, subscribeSessionEvents } from '@/lib/session-events';
import { useAuthStore } from '@/stores/auth';

class TestChannel {
  static channels = new Set<TestChannel>();
  onmessage: ((event: MessageEvent<unknown>) => void) | null = null;

  constructor(readonly name: string) {
    TestChannel.channels.add(this);
  }

  postMessage(data: unknown) {
    for (const peer of TestChannel.channels) {
      if (peer !== this && peer.name === this.name) {
        peer.onmessage?.({ data } as MessageEvent<unknown>);
      }
    }
  }

  close() {
    TestChannel.channels.delete(this);
  }
}

describe('cross-tab session events', () => {
  const cleanups: Array<() => void> = [];

  beforeEach(() => {
    vi.stubGlobal('BroadcastChannel', TestChannel);
    useAuthStore.getState().setSession({
      accessToken: 'fixture-token',
      user: { id: 'fixture-user', name: 'Admin', role: 'SYSTEM_ADMIN' },
      mustChangePassword: true,
    });
  });

  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
    for (const channel of TestChannel.channels) channel.close();
    useAuthStore.getState().resetStore();
    vi.unstubAllGlobals();
  });

  it('does not invalidate the newly logged-in session in the publishing tab', () => {
    const local = vi.fn(() => useAuthStore.getState().resetStore());
    cleanups.push(subscribeSessionEvents(local));
    const peer = new TestChannel('dtlx360-auth-events');
    const remote = vi.fn();
    peer.onmessage = remote;
    publishSessionEvent('login', 'fixture-user');

    expect(local).not.toHaveBeenCalled();
    expect(useAuthStore.getState().session?.mustChangePassword).toBe(true);
    expect(remote).toHaveBeenCalledWith({
      data: { type: 'login', userId: 'fixture-user' },
    });
  });

  it('still delivers remote logout notifications to local subscribers', () => {
    const local = vi.fn();
    cleanups.push(subscribeSessionEvents(local));
    const peer = new TestChannel('dtlx360-auth-events');
    peer.postMessage({ type: 'logout', userId: 'fixture-user' });
    expect(local).toHaveBeenCalledWith({ type: 'logout', userId: 'fixture-user' });
    peer.postMessage({ type: 'invalid', userId: 'fixture-user' });
    expect(local).toHaveBeenCalledTimes(1);
  });

  it('reuses one channel for multiple listeners and closes it on final cleanup', () => {
    const first = subscribeSessionEvents(vi.fn());
    const second = subscribeSessionEvents(vi.fn());
    cleanups.push(first, second);
    expect(TestChannel.channels.size).toBe(1);
    first();
    expect(TestChannel.channels.size).toBe(1);
    second();
    expect(TestChannel.channels.size).toBe(0);
  });

  it('keeps authentication working without BroadcastChannel support', () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    const local = vi.fn();
    cleanups.push(subscribeSessionEvents(local));
    expect(() => publishSessionEvent('login', 'fixture-user')).not.toThrow();
    expect(local).not.toHaveBeenCalled();
  });
});
