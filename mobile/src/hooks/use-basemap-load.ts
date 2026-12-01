import * as Network from 'expo-network';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { checkBasemap, type BasemapView } from '@/data/basemap-health';
import { unavailableBasemap, type Basemap } from '@/data/basemaps';

type Status = 'loading' | 'ready' | 'unavailable';
/** Why the basemap is unavailable: no usable connection, or the provider failed while online. */
export type UnavailableReason = 'offline' | 'provider';
type LoadState = { request: unknown; status: Status; reason?: UnavailableReason };

export function useBasemapLoad(basemap: Basemap, view: React.RefObject<BasemapView>) {
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  const request = useMemo(() => ({ basemap, attempt }), [basemap, attempt]);
  const [state, setState] = useState<LoadState>({ request, status: 'loading' });
  const status = state.request === request ? state.status : 'loading';
  const reason = status === 'unavailable' ? (state.reason ?? 'offline') : undefined;
  const callbacks = useRef<
    | {
        request: typeof request;
        rendered: () => void;
        failed: () => void;
      }
    | undefined
  >(undefined);
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const fail = () => {
      if (!active) return;
      clearTimeout(timeout);
      controller.abort();
      setState((previous) =>
        previous.request === request && previous.status === 'unavailable'
          ? previous
          : { request, status: 'unavailable', reason: 'offline' },
      );
      // Blame the connection unless the device reports a reachable network.
      void Network.getNetworkStateAsync()
        .then((network) => {
          if (network.isConnected !== true || network.isInternetReachable !== true) return;
          setState((previous) =>
            previous.request === request && previous.status === 'unavailable'
              ? { request, status: 'unavailable', reason: 'provider' }
              : previous,
          );
        })
        .catch(() => {
          // Unknown network state keeps the connection message.
        });
    };
    const timeout = setTimeout(fail, 20000);
    void checkBasemap(basemap, view.current, controller.signal)
      .then(() => {
        // Resource health complements native rendering; neither alone is enough.
        // Readiness below is tracked separately so event order does not matter.
        if (active) checked = true;
        finish();
      })
      .catch(fail);
    let checked = false;
    let rendered = false;
    const finish = () => {
      if (active && checked && rendered) {
        clearTimeout(timeout);
        setState((previous) =>
          previous.request === request && previous.status === 'unavailable'
            ? previous
            : { request, status: 'ready' },
        );
      }
    };
    callbacks.current = {
      request,
      rendered: () => {
        rendered = true;
        finish();
      },
      failed: fail,
    };
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [basemap, request, view]);
  return {
    status,
    reason,
    style: status === 'unavailable' ? unavailableBasemap : basemap.style,
    rendered: () => {
      if (callbacks.current?.request === request) callbacks.current.rendered();
    },
    failed: () => {
      if (callbacks.current?.request === request) callbacks.current.failed();
    },
    retry,
  };
}
