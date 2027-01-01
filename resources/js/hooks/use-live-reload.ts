import { router } from '@inertiajs/react';
import { useEffect, useRef } from 'react';

type UseLiveReloadOptions = {
    only: string[];
    channelName?: string;
    eventName?: string;
    intervalMs?: number;
    enabled?: boolean;
};

/**
 * Keeps Inertia page props fresh in place without changing the URL, scroll position,
 * or client-side filter/pagination state. Combines instant Echo/Reverb events with
 * a gentle visibility-aware polling fallback (covers Reverb downtime and external DB writes).
 */
export function useLiveReload({
    only,
    channelName = 'agent-feed',
    eventName = '.agent.step.logged',
    intervalMs = 30000,
    enabled = true,
}: UseLiveReloadOptions): void {
    const onlyRef = useRef(only);
    onlyRef.current = only;

    const reloadingRef = useRef(false);
    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        if (!enabled || typeof window === 'undefined') {
            return;
        }

        const triggerReload = (fromPolling = false) => {
            if (
                reloadingRef.current ||
                document.visibilityState !== 'visible' ||
                (fromPolling &&
                    document.querySelector('[role="dialog"]') !== null)
            ) {
                return;
            }
            reloadingRef.current = true;
            router.reload({
                only: onlyRef.current,
                onFinish: () => {
                    reloadingRef.current = false;
                },
            });
        };

        const scheduleReload = () => {
            if (debounceRef.current) {
                clearTimeout(debounceRef.current);
            }
            debounceRef.current = setTimeout(() => {
                debounceRef.current = null;
                triggerReload();
            }, 500);
        };

        let active = true;
        let cleanupEcho: (() => void) | undefined;

        if (channelName) {
            void import('@laravel/echo-react')
                .then(({ echo, echoIsConfigured }) => {
                    if (!active || !echoIsConfigured()) {
                        return;
                    }
                    const instance = echo();
                    const channel = instance.private(channelName);
                    channel.listen(eventName, scheduleReload);
                    cleanupEcho = () => {
                        channel.stopListening(eventName);
                        instance.leave(channelName);
                    };
                })
                .catch(() => {
                    // Fallback polling handles live updates when Reverb is offline.
                });
        }

        const intervalId =
            intervalMs > 0
                ? setInterval(() => triggerReload(true), intervalMs)
                : null;

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                triggerReload();
            }
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);

        return () => {
            active = false;
            if (debounceRef.current) {
                clearTimeout(debounceRef.current);
                debounceRef.current = null;
            }
            if (intervalId !== null) {
                clearInterval(intervalId);
            }
            document.removeEventListener(
                'visibilitychange',
                handleVisibilityChange,
            );
            cleanupEcho?.();
        };
    }, [channelName, eventName, intervalMs, enabled]);
}
