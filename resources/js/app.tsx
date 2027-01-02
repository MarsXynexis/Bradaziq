import { createInertiaApp } from '@inertiajs/react';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { initializeTheme } from '@/hooks/use-appearance';
import AppLayout from '@/layouts/app-layout';
import AuthLayout from '@/layouts/auth-layout';
import SettingsLayout from '@/layouts/settings/layout';
import { configureEcho } from '@laravel/echo-react';

const isHttps =
    typeof window !== 'undefined' && window.location.protocol === 'https:';
const metaReverbKey =
    typeof document !== 'undefined'
        ? document
              .querySelector('meta[name="reverb-key"]')
              ?.getAttribute('content')
        : null;
const reverbScheme = import.meta.env.VITE_REVERB_SCHEME;
const reverbPort = Number(
    import.meta.env.VITE_REVERB_PORT || (isHttps ? 443 : 8080),
);

configureEcho({
    broadcaster: 'reverb',
    key: metaReverbKey || import.meta.env.VITE_REVERB_APP_KEY || '',
    wsHost:
        import.meta.env.VITE_REVERB_HOST ||
        (typeof window !== 'undefined'
            ? window.location.hostname
            : '127.0.0.1'),
    wsPort: reverbPort,
    wssPort: reverbPort,
    forceTLS: reverbScheme ? reverbScheme === 'https' : isHttps,
    enabledTransports: ['ws', 'wss'],
});

const appName = import.meta.env.VITE_APP_NAME || 'PasokIN ERP';

void createInertiaApp({
    title: (title) =>
        title && title !== appName ? `${title} - ${appName}` : appName,
    layout: (name) => {
        switch (true) {
            case name === 'welcome' || name.startsWith('payment/'):
                return null;
            case name.startsWith('auth/'):
                return AuthLayout;
            case name === 'settings/profile':
                return AppLayout;
            case name.startsWith('settings/'):
                return [AppLayout, SettingsLayout];
            default:
                return AppLayout;
        }
    },
    strictMode: true,
    withApp(app) {
        return (
            <TooltipProvider delayDuration={0}>
                {app}
                <Toaster />
            </TooltipProvider>
        );
    },
    progress: {
        color: '#4B5563',
    },
});

// This will set light / dark mode on load...
initializeTheme();
