import { Form, Head, Link, usePage } from '@inertiajs/react';
import { Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import ProfileController from '@/actions/App/Http/Controllers/Settings/ProfileController';
import SecurityController from '@/actions/App/Http/Controllers/Settings/SecurityController';
import DeleteUser from '@/components/delete-user';
import { PillBadge } from '@/components/erp/status-badge';
import InputError from '@/components/input-error';
import PasswordInput from '@/components/password-input';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { useInitials } from '@/hooks/use-initials';
import { formatShortDate } from '@/lib/format';
import { edit as editAppearance } from '@/routes/appearance';
import { edit as editSecurity } from '@/routes/security';
import { send } from '@/routes/verification';
import type { Auth, BreadcrumbItem } from '@/types';

type PageProps = {
    auth: Auth;
};

type NotifPrefs = {
    pendingApproval: boolean;
    lowStock: boolean;
    dailySummaryWa: boolean;
};

const PREFS_STORAGE_KEY = 'pasokin_profile_prefs_v1';

const DEFAULT_PREFS: NotifPrefs = {
    pendingApproval: true,
    lowStock: true,
    dailySummaryWa: false,
};

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Profil', href: '/settings/profile' },
    { title: 'Akun Saya', href: '/settings/profile' },
];

export default function Profile({
    mustVerifyEmail,
    status,
}: {
    mustVerifyEmail: boolean;
    status?: string;
}) {
    const { auth } = usePage<PageProps>().props;
    const getInitials = useInitials();
    const isManager = auth.user.role === 'MANAGER';

    const [phone, setPhone] = useState('+62 812-3456-7890');
    const [warehouse, setWarehouse] = useState('cakung');
    const [prefs, setPrefs] = useState<NotifPrefs>(DEFAULT_PREFS);

    useEffect(() => {
        if (typeof window === 'undefined') {
            return;
        }
        try {
            const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw) as Partial<NotifPrefs>;
                setPrefs((prev) => ({ ...prev, ...parsed }));
            }
        } catch {
            // Ignore malformed local preference storage.
        }
    }, []);

    const updatePref = (key: keyof NotifPrefs, value: boolean) => {
        setPrefs((prev) => {
            const next = { ...prev, [key]: value };
            try {
                window.localStorage.setItem(
                    PREFS_STORAGE_KEY,
                    JSON.stringify(next),
                );
            } catch {
                // Ignore storage quota errors.
            }
            return next;
        });
    };

    const roleLabel = isManager ? 'Manajer Operasional' : 'Admin Operasional';
    const roleDescription = isManager
        ? 'Manajer Operasional (Persetujuan Pesanan & Kontrol Stok)'
        : 'Admin Operasional (Input Pesanan & Pemilihan Produk)';

    return (
        <>
            <Head title="Akun Saya" />

            <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-5 p-4 md:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight text-foreground">
                            Akun Saya
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Atur profil, kata sandi, notifikasi, dan sesi masuk
                            Anda.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            asChild
                            variant="outline"
                            className="h-9 rounded-[8px] text-xs font-medium"
                        >
                            <Link href="/dashboard">Kembali ke Dasbor</Link>
                        </Button>
                        <Button
                            type="submit"
                            form="profile-info-form"
                            data-test="update-profile-button"
                            className="h-9 rounded-[8px] bg-[#312E81] text-xs font-medium text-white hover:bg-[#1E1B4B] dark:bg-primary dark:text-primary-foreground"
                        >
                            <Save className="size-3.5" aria-hidden="true" />
                            Simpan Perubahan
                        </Button>
                    </div>
                </div>

                <Card className="flex-row flex-wrap items-center justify-between gap-4 rounded-[12px] border-border bg-card p-5 shadow-none">
                    <div className="flex min-w-0 items-center gap-4">
                        <div className="flex size-14 shrink-0 items-center justify-center rounded-full bg-[#312E81] text-base font-bold text-white">
                            {getInitials(auth.user.name)}
                        </div>
                        <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <h2 className="text-base font-bold text-foreground">
                                    {auth.user.name}
                                </h2>
                                <PillBadge tone="slate">{roleLabel}</PillBadge>
                                <PillBadge tone="emerald">Aktif</PillBadge>
                            </div>
                            <p className="text-xs text-muted-foreground">
                                <span className="font-mono">
                                    {auth.user.email}
                                </span>{' '}
                                · Bergabung sejak{' '}
                                {formatShortDate(auth.user.created_at)}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            asChild
                            variant="outline"
                            size="sm"
                            className="h-8 rounded-[8px] text-xs"
                        >
                            <Link href={editSecurity()}>
                                Keamanan (2FA & Passkey)
                            </Link>
                        </Button>
                        <Button
                            asChild
                            variant="outline"
                            size="sm"
                            className="h-8 rounded-[8px] text-xs"
                        >
                            <Link href={editAppearance()}>Tampilan</Link>
                        </Button>
                    </div>
                </Card>

                <Card className="gap-0 overflow-hidden rounded-[12px] border-border bg-card py-0 shadow-none">
                    <CardHeader className="border-b border-border px-5 py-4">
                        <CardTitle className="text-base font-semibold">
                            Informasi Profil
                        </CardTitle>
                        <CardDescription className="text-xs">
                            Nama ini tercatat pada setiap persetujuan pesanan
                            dan catatan aktivitas.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="p-5">
                        <Form
                            id="profile-info-form"
                            {...ProfileController.update.form()}
                            options={{ preserveScroll: true }}
                            className="space-y-4"
                        >
                            {({ processing, errors }) => (
                                <>
                                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                        <div className="space-y-1.5">
                                            <Label
                                                htmlFor="name"
                                                className="text-xs font-medium"
                                            >
                                                Nama Lengkap
                                            </Label>
                                            <Input
                                                id="name"
                                                name="name"
                                                required
                                                autoComplete="name"
                                                defaultValue={auth.user.name}
                                                placeholder="Nama lengkap"
                                                className="h-10 rounded-[8px]"
                                            />
                                            <InputError message={errors.name} />
                                        </div>

                                        <div className="space-y-1.5">
                                            <Label
                                                htmlFor="profile-phone"
                                                className="text-xs font-medium"
                                            >
                                                Nomor WhatsApp
                                            </Label>
                                            <Input
                                                id="profile-phone"
                                                type="tel"
                                                value={phone}
                                                onChange={(e) =>
                                                    setPhone(e.target.value)
                                                }
                                                className="h-10 rounded-[8px] font-mono"
                                            />
                                        </div>

                                        <div className="space-y-1.5">
                                            <Label
                                                htmlFor="email"
                                                className="text-xs font-medium"
                                            >
                                                Alamat Email
                                            </Label>
                                            <Input
                                                id="email"
                                                type="email"
                                                name="email"
                                                required
                                                autoComplete="username"
                                                defaultValue={auth.user.email}
                                                placeholder="nama@domain.com"
                                                className="h-10 rounded-[8px] font-mono"
                                            />
                                            <InputError
                                                message={errors.email}
                                            />
                                        </div>

                                        <div className="space-y-1.5">
                                            <Label
                                                htmlFor="profile-warehouse"
                                                className="text-xs font-medium"
                                            >
                                                Lokasi Gudang Utama
                                            </Label>
                                            <Select
                                                value={warehouse}
                                                onValueChange={setWarehouse}
                                            >
                                                <SelectTrigger
                                                    id="profile-warehouse"
                                                    className="h-10 w-full rounded-[8px]"
                                                >
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="cakung">
                                                        Gudang Pusat Jakarta,
                                                        Cakung
                                                    </SelectItem>
                                                    <SelectItem value="bekasi">
                                                        Gudang Cabang Bekasi
                                                        Timur
                                                    </SelectItem>
                                                    <SelectItem value="tangerang">
                                                        Gudang Cabang Tangerang
                                                    </SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label
                                            htmlFor="profile-role"
                                            className="text-xs font-medium"
                                        >
                                            Peran & Wewenang
                                        </Label>
                                        <Input
                                            id="profile-role"
                                            readOnly
                                            disabled
                                            value={roleDescription}
                                            className="h-10 rounded-[8px] bg-muted/60 text-foreground opacity-100"
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            Peran dan batas wewenang hanya dapat
                                            diubah oleh Administrator Sistem.
                                        </p>
                                    </div>

                                    {mustVerifyEmail &&
                                        auth.user.email_verified_at ===
                                            null && (
                                            <div className="rounded-[8px] border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#78350F] dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                                                Alamat email Anda belum
                                                terverifikasi.{' '}
                                                <Link
                                                    href={send()}
                                                    as="button"
                                                    className="font-semibold underline underline-offset-4"
                                                >
                                                    Klik di sini untuk mengirim
                                                    ulang tautan verifikasi.
                                                </Link>
                                                {status ===
                                                    'verification-link-sent' && (
                                                    <p className="mt-1 font-medium text-[#065F46] dark:text-emerald-300">
                                                        Tautan verifikasi baru
                                                        telah dikirim ke email
                                                        Anda.
                                                    </p>
                                                )}
                                            </div>
                                        )}

                                    {processing && (
                                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                            <Spinner />
                                            <span>Menyimpan perubahan...</span>
                                        </div>
                                    )}
                                </>
                            )}
                        </Form>
                    </CardContent>
                </Card>

                <Card className="gap-0 overflow-hidden rounded-[12px] border-border bg-card py-0 shadow-none">
                    <CardHeader className="border-b border-border px-5 py-4">
                        <CardTitle className="text-base font-semibold">
                            Preferensi Notifikasi
                        </CardTitle>
                        <CardDescription className="text-xs">
                            Atur peringatan operasional yang dikirim ke akun
                            Anda.
                        </CardDescription>
                    </CardHeader>
                    <ul className="divide-y divide-border">
                        <li className="flex items-center justify-between gap-4 px-5 py-4">
                            <label
                                htmlFor="pref-approval"
                                className="min-w-0 flex-1 space-y-0.5"
                            >
                                <span className="block text-sm font-semibold text-foreground">
                                    Antrean Persetujuan Pesanan Baru
                                </span>
                                <span className="block text-xs text-muted-foreground">
                                    Kirim pemberitahuan saat pesanan baru siap
                                    ditinjau Manajer.
                                </span>
                            </label>
                            <Checkbox
                                id="pref-approval"
                                checked={prefs.pendingApproval}
                                onCheckedChange={(checked) =>
                                    updatePref(
                                        'pendingApproval',
                                        checked === true,
                                    )
                                }
                                className="size-4 data-[state=checked]:border-[#312E81] data-[state=checked]:bg-[#312E81]"
                            />
                        </li>
                        <li className="flex items-center justify-between gap-4 px-5 py-4">
                            <label
                                htmlFor="pref-low-stock"
                                className="min-w-0 flex-1 space-y-0.5"
                            >
                                <span className="block text-sm font-semibold text-foreground">
                                    Peringatan Stok Menipis
                                </span>
                                <span className="block text-xs text-muted-foreground">
                                    Kirim peringatan saat stok tersedia turun di
                                    bawah batas minimum.
                                </span>
                            </label>
                            <Checkbox
                                id="pref-low-stock"
                                checked={prefs.lowStock}
                                onCheckedChange={(checked) =>
                                    updatePref('lowStock', checked === true)
                                }
                                className="size-4 data-[state=checked]:border-[#312E81] data-[state=checked]:bg-[#312E81]"
                            />
                        </li>
                        <li className="flex items-center justify-between gap-4 px-5 py-4">
                            <label
                                htmlFor="pref-daily-wa"
                                className="min-w-0 flex-1 space-y-0.5"
                            >
                                <span className="block text-sm font-semibold text-foreground">
                                    Ringkasan Harian via WhatsApp
                                </span>
                                <span className="block text-xs text-muted-foreground">
                                    Kirim rekap pesanan dan pembayaran lunas
                                    setiap pukul 18:00 WIB.
                                </span>
                            </label>
                            <Checkbox
                                id="pref-daily-wa"
                                checked={prefs.dailySummaryWa}
                                onCheckedChange={(checked) =>
                                    updatePref(
                                        'dailySummaryWa',
                                        checked === true,
                                    )
                                }
                                className="size-4 data-[state=checked]:border-[#312E81] data-[state=checked]:bg-[#312E81]"
                            />
                        </li>
                    </ul>
                </Card>

                <Card className="gap-0 overflow-hidden rounded-[12px] border-border bg-card py-0 shadow-none">
                    <CardHeader className="border-b border-border px-5 py-4">
                        <CardTitle className="text-base font-semibold">
                            Keamanan & Kata Sandi
                        </CardTitle>
                        <CardDescription className="text-xs">
                            Ganti kata sandi untuk akun masuk Anda.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="p-5">
                        <Form
                            {...SecurityController.update.form()}
                            options={{ preserveScroll: true }}
                            resetOnSuccess={[
                                'current_password',
                                'password',
                                'password_confirmation',
                            ]}
                            className="space-y-4"
                        >
                            {({ processing, errors }) => (
                                <>
                                    <div className="space-y-1.5">
                                        <Label
                                            htmlFor="current_password"
                                            className="text-xs font-medium"
                                        >
                                            Kata Sandi Saat Ini
                                        </Label>
                                        <PasswordInput
                                            id="current_password"
                                            name="current_password"
                                            required
                                            autoComplete="current-password"
                                            placeholder="Masukkan kata sandi saat ini"
                                            className="h-10 rounded-[8px]"
                                        />
                                        <InputError
                                            message={errors.current_password}
                                        />
                                    </div>

                                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                        <div className="space-y-1.5">
                                            <Label
                                                htmlFor="password"
                                                className="text-xs font-medium"
                                            >
                                                Kata Sandi Baru
                                            </Label>
                                            <PasswordInput
                                                id="password"
                                                name="password"
                                                required
                                                autoComplete="new-password"
                                                placeholder="Minimal 8 karakter"
                                                className="h-10 rounded-[8px]"
                                            />
                                            <InputError
                                                message={errors.password}
                                            />
                                        </div>

                                        <div className="space-y-1.5">
                                            <Label
                                                htmlFor="password_confirmation"
                                                className="text-xs font-medium"
                                            >
                                                Konfirmasi Kata Sandi Baru
                                            </Label>
                                            <PasswordInput
                                                id="password_confirmation"
                                                name="password_confirmation"
                                                required
                                                autoComplete="new-password"
                                                placeholder="Ulangi kata sandi baru"
                                                className="h-10 rounded-[8px]"
                                            />
                                            <InputError
                                                message={
                                                    errors.password_confirmation
                                                }
                                            />
                                        </div>
                                    </div>

                                    <div className="flex justify-end">
                                        <Button
                                            type="submit"
                                            variant="outline"
                                            disabled={processing}
                                            className="h-9 rounded-[8px] text-xs font-medium"
                                        >
                                            {processing && <Spinner />}
                                            Perbarui Kata Sandi
                                        </Button>
                                    </div>
                                </>
                            )}
                        </Form>
                    </CardContent>
                </Card>

                <Card className="gap-0 overflow-hidden rounded-[12px] border-border bg-card py-0 shadow-none">
                    <CardHeader className="border-b border-border px-5 py-4">
                        <CardTitle className="text-base font-semibold">
                            Sesi Aktif & Perangkat
                        </CardTitle>
                        <CardDescription className="text-xs">
                            Daftar perangkat yang sedang masuk menggunakan akun
                            ini.
                        </CardDescription>
                    </CardHeader>
                    <ul className="divide-y divide-border">
                        <li className="flex items-center justify-between gap-3 px-5 py-4">
                            <div>
                                <div className="flex items-center gap-2">
                                    <span className="text-sm font-semibold text-foreground">
                                        Peramban Saat Ini
                                    </span>
                                    <PillBadge tone="slate">Sesi Ini</PillBadge>
                                </div>
                                <p className="mt-0.5 text-xs text-muted-foreground">
                                    Aktif sekarang · Pengelolaan sesi lanjutan
                                    tersedia di menu Keamanan
                                </p>
                            </div>
                            <Button
                                asChild
                                variant="outline"
                                size="sm"
                                className="h-8 rounded-[8px] text-xs"
                            >
                                <Link href={editSecurity()}>Kelola</Link>
                            </Button>
                        </li>
                    </ul>
                </Card>

                <Card className="rounded-[12px] border-border bg-card p-5 shadow-none">
                    <DeleteUser />
                </Card>
            </div>
        </>
    );
}

Profile.layout = {
    breadcrumbs,
};
