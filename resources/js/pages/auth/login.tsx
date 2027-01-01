import { Form, Head } from '@inertiajs/react';
import { Check, Lock, Mail } from 'lucide-react';
import { useState } from 'react';
import InputError from '@/components/input-error';
import PasswordInput from '@/components/password-input';
import TextLink from '@/components/text-link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';
import { store } from '@/routes/login';
import { request } from '@/routes/password';

type Props = {
    status?: string;
    canResetPassword: boolean;
};

const DEMO_ACCOUNTS = [
    {
        initials: 'BS',
        name: 'Budi Santoso',
        role: 'Manajer',
        description: 'Akses penuh persetujuan pesanan',
        email: 'manager@bradaziq.test',
        password: 'password',
    },
    {
        initials: 'SR',
        name: 'Siti Rahmawati',
        role: 'Admin',
        description: 'Input pesanan & pemilihan produk',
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
                                <Label
                                    htmlFor="email"
                                    className="text-xs font-medium"
                                >
                                    Email
                                </Label>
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
                                        className="h-10 pl-9 font-mono text-sm focus-visible:border-[#312E81] focus-visible:ring-[#312E81]/20"
                                    />
                                </div>
                                <InputError message={errors.email} />
                            </div>

                            <div className="grid gap-1.5">
                                <div className="flex items-center justify-between gap-2">
                                    <Label
                                        htmlFor="password"
                                        className="text-xs font-medium"
                                    >
                                        Kata Sandi
                                    </Label>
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
                                        className="h-10 pl-9 focus-visible:border-[#312E81] focus-visible:ring-[#312E81]/20"
                                    />
                                </div>
                                <InputError message={errors.password} />
                            </div>

                            <Button
                                type="submit"
                                className="mt-1 h-10 w-full rounded-[8px] bg-[#312E81] text-sm font-medium text-white hover:bg-[#1E1B4B] dark:bg-primary dark:text-primary-foreground"
                                tabIndex={4}
                                disabled={processing}
                                data-test="login-button"
                            >
                                {processing && <Spinner />}
                                Masuk ke Sistem
                            </Button>
                        </div>

                        <div className="flex items-center gap-3">
                            <Separator className="flex-1" />
                            <span className="shrink-0 text-xs font-medium text-muted-foreground">
                                Akun Demo
                            </span>
                            <Separator className="flex-1" />
                        </div>

                        <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-semibold text-foreground">
                                    Pilih Peran Demo
                                </span>
                                <span className="text-muted-foreground">
                                    Klik untuk isi otomatis
                                </span>
                            </div>
                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                {DEMO_ACCOUNTS.map((account) => {
                                    const selected = email === account.email;

                                    return (
                                        <button
                                            key={account.email}
                                            type="button"
                                            onClick={() => {
                                                setEmail(account.email);
                                                setPassword(account.password);
                                            }}
                                            className={cn(
                                                'flex flex-col items-start rounded-[10px] border p-3 text-left transition-colors',
                                                selected
                                                    ? 'border-[#818CF8] bg-[#EEF2FF]/50 dark:border-indigo-500 dark:bg-indigo-950/40'
                                                    : 'border-border bg-card hover:border-[#C7D2FE] hover:bg-muted/40',
                                            )}
                                        >
                                            <div className="mb-2 flex w-full items-center justify-between gap-2">
                                                <span className="flex size-7 items-center justify-center rounded-full bg-[#EEF2FF] text-xs font-semibold text-[#312E81] dark:bg-indigo-950 dark:text-indigo-200">
                                                    {account.initials}
                                                </span>
                                                <Badge
                                                    variant={
                                                        selected
                                                            ? 'indigo'
                                                            : 'slate'
                                                    }
                                                    className="px-2 py-0.5 text-xs"
                                                >
                                                    {selected && (
                                                        <Check
                                                            className="size-2.5"
                                                            aria-hidden="true"
                                                        />
                                                    )}
                                                    {account.role}
                                                </Badge>
                                            </div>
                                            <span className="text-xs font-semibold text-foreground">
                                                {account.name}
                                            </span>
                                            <span className="mt-0.5 w-full truncate font-mono text-xs text-muted-foreground">
                                                {account.email}
                                            </span>
                                            <span className="mt-1 text-xs text-muted-foreground">
                                                {account.description}
                                            </span>
                                            <span className="mt-2 rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                                                sandi: {account.password}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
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
    description: 'Masuk dengan akun Anda atau pilih akun demo di bawah.',
};
