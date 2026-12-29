import { Form, Head } from '@inertiajs/react';
import { Lock, Mail } from 'lucide-react';
import { useState } from 'react';
import InputError from '@/components/input-error';
import PasswordInput from '@/components/password-input';
import TextLink from '@/components/text-link';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { store } from '@/routes/login';
import { request } from '@/routes/password';

type Props = {
    status?: string;
    canResetPassword: boolean;
};

const DEMO_ACCOUNTS = [
    {
        label: 'Akun Demo Manajer',
        email: 'manager@bradaziq.test',
        password: 'password',
    },
    {
        label: 'Akun Demo Admin',
        email: 'admin@bradaziq.test',
        password: 'password',
    },
];

export default function Login({ status, canResetPassword }: Props) {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');

    return (
        <>
            <Head title="Masuk ke Sistem" />

            <Form
                {...store.form()}
                resetOnSuccess={['password']}
                className="flex flex-col gap-5"
            >
                {({ processing, errors }) => (
                    <>
                        <div className="grid gap-4">
                            <div className="grid gap-1.5">
                                <Label htmlFor="email">Alamat Email</Label>
                                <div className="relative">
                                    <Mail
                                        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                                        aria-hidden="true"
                                    />
                                    <Input
                                        id="email"
                                        type="email"
                                        name="email"
                                        required
                                        autoFocus
                                        tabIndex={1}
                                        autoComplete="email"
                                        value={email}
                                        onChange={(e) =>
                                            setEmail(e.target.value)
                                        }
                                        placeholder="nama@domain.com"
                                        className="h-10 pl-9"
                                    />
                                </div>
                                <InputError message={errors.email} />
                            </div>

                            <div className="grid gap-1.5">
                                <div className="flex items-center justify-between gap-2">
                                    <Label htmlFor="password">Kata Sandi</Label>
                                    {canResetPassword && (
                                        <TextLink
                                            href={request()}
                                            className="text-xs text-primary"
                                            tabIndex={5}
                                        >
                                            Lupa kata sandi?
                                        </TextLink>
                                    )}
                                </div>
                                <div className="relative">
                                    <Lock
                                        className="pointer-events-none absolute top-1/2 left-3 z-10 size-4 -translate-y-1/2 text-muted-foreground"
                                        aria-hidden="true"
                                    />
                                    <PasswordInput
                                        id="password"
                                        name="password"
                                        required
                                        tabIndex={2}
                                        autoComplete="current-password"
                                        value={password}
                                        onChange={(e) =>
                                            setPassword(e.target.value)
                                        }
                                        placeholder="Masukkan kata sandi"
                                        className="h-10 pl-9"
                                    />
                                </div>
                                <InputError message={errors.password} />
                            </div>

                            <div className="flex items-center gap-2.5">
                                <Checkbox
                                    id="remember"
                                    name="remember"
                                    tabIndex={3}
                                />
                                <Label
                                    htmlFor="remember"
                                    className="text-sm font-normal text-foreground"
                                >
                                    Ingat sesi saya di perangkat ini
                                </Label>
                            </div>

                            <Button
                                type="submit"
                                className="mt-1 h-11 w-full font-medium"
                                tabIndex={4}
                                disabled={processing}
                                data-test="login-button"
                            >
                                {processing && <Spinner />}
                                Masuk ke Dasbor
                            </Button>
                        </div>

                        <div className="space-y-2 border-t border-border pt-4">
                            <p className="text-xs font-medium text-muted-foreground">
                                Kredensial Demo Pengujian Juri
                            </p>
                            {DEMO_ACCOUNTS.map((account) => (
                                <div
                                    key={account.email}
                                    className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2.5"
                                >
                                    <div className="min-w-0">
                                        <p className="text-xs font-semibold text-foreground">
                                            {account.label}
                                        </p>
                                        <p className="truncate font-mono text-[11px] text-muted-foreground">
                                            {account.email} / {account.password}
                                        </p>
                                    </div>
                                    <Button
                                        type="button"
                                        variant="secondary"
                                        size="sm"
                                        onClick={() => {
                                            setEmail(account.email);
                                            setPassword(account.password);
                                        }}
                                        className="h-8 shrink-0 text-xs"
                                    >
                                        Isi Otomatis
                                    </Button>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </Form>

            {status && (
                <div className="mt-4 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-2 text-center text-xs font-medium text-[#064E3B]">
                    {status}
                </div>
            )}
        </>
    );
}

Login.layout = {
    title: 'Masuk ke Sistem',
    description:
        'Gunakan akun operasional Anda untuk mengelola pesanan, stok gudang, dan mitra pembeli.',
};
