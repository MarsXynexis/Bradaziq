import { Head } from '@inertiajs/react';
import AppearanceTabs from '@/components/appearance-tabs';
import { edit as editAppearance } from '@/routes/appearance';

export default function Appearance() {
    return (
        <>
            <Head title="Pengaturan Tampilan" />

            <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-6 p-4 md:p-6">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-foreground">
                        Pengaturan Tampilan
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Sesuaikan tema tampilan terang, gelap, atau mengikuti
                        sistem.
                    </p>
                </div>
                <div>
                    <AppearanceTabs />
                </div>
            </div>
        </>
    );
}

Appearance.layout = {
    breadcrumbs: [
        {
            title: 'Tampilan',
            href: editAppearance(),
        },
    ],
};
