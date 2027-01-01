import { useForm, usePage } from '@inertiajs/react';
import { FileText, Info, Sparkles, Upload, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { QuickBuyer } from '@/types';

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    initialMode?: 'upload' | 'paste';
};

function formatFileSize(bytes: number): string {
    if (bytes < 1024) {
        return `${bytes} B`;
    }
    if (bytes < 1024 * 1024) {
        return `${Math.round(bytes / 1024)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function InputPoModal({
    open,
    onOpenChange,
    initialMode = 'upload',
}: Props) {
    const { buyersQuickList = [] } = usePage<{
        buyersQuickList?: QuickBuyer[];
    }>().props;

    const [mode, setMode] = useState<'upload' | 'paste'>(initialMode);
    const [dragActive, setDragActive] = useState(false);

    useEffect(() => {
        if (open) {
            setMode(initialMode);
        }
    }, [open, initialMode]);

    useEffect(() => {
        if (!open) {
            return;
        }
        const handleKeyDown = (event: KeyboardEvent) => {
            if (
                event.key === 'Escape' &&
                !document.querySelector(
                    '[data-slot="select-content"][data-state="open"]',
                )
            ) {
                onOpenChange(false);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [open, onOpenChange]);

    const uploadForm = useForm<{
        file: File | null;
        buyer_id: string;
        notes: string;
    }>({
        file: null,
        buyer_id: '',
        notes: '',
    });

    const pasteForm = useForm<{
        raw_text: string;
        buyer_id: string;
    }>({
        raw_text: '',
        buyer_id: '',
    });

    const handleUploadSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        uploadForm.post('/orders/upload', {
            forceFormData: true,
            onSuccess: () => {
                uploadForm.reset();
                onOpenChange(false);
            },
        });
    };

    const handlePasteSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        pasteForm.post('/orders/paste', {
            onSuccess: () => {
                pasteForm.reset();
                onOpenChange(false);
            },
        });
    };

    const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setDragActive(false);
        const file = e.dataTransfer.files?.[0];
        if (file) {
            uploadForm.setData('file', file);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                onEscapeKeyDown={() => onOpenChange(false)}
                className="gap-0 overflow-hidden rounded-[14px] border-border p-0 sm:max-w-[580px]"
            >
                <DialogHeader className="border-b border-border px-6 py-4 text-left">
                    <DialogTitle className="text-base font-bold text-foreground">
                        Input Pesanan Manual
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground">
                        Unggah foto/PDF nota pesanan atau tempel teks pesanan
                        untuk dibuatkan draf pesanan.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 px-6 py-5">
                    <div
                        role="tablist"
                        aria-label="Metode input pesanan"
                        className="grid grid-cols-2 gap-1 rounded-[10px] bg-[#EEF2FF] p-1 dark:bg-indigo-950/50"
                    >
                        <button
                            type="button"
                            role="tab"
                            aria-selected={mode === 'upload'}
                            onClick={() => setMode('upload')}
                            className={cn(
                                'inline-flex h-9 items-center justify-center gap-2 rounded-[7px] px-3 text-xs font-medium transition-colors',
                                mode === 'upload'
                                    ? 'bg-[#312E81] text-white shadow-xs dark:bg-primary dark:text-primary-foreground'
                                    : 'text-[#334155] hover:text-foreground dark:text-slate-300',
                            )}
                        >
                            <Upload className="size-3.5" aria-hidden="true" />
                            Unggah Nota (PDF/Foto)
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={mode === 'paste'}
                            onClick={() => setMode('paste')}
                            className={cn(
                                'inline-flex h-9 items-center justify-center gap-2 rounded-[7px] px-3 text-xs font-medium transition-colors',
                                mode === 'paste'
                                    ? 'bg-[#312E81] text-white shadow-xs dark:bg-primary dark:text-primary-foreground'
                                    : 'text-[#334155] hover:text-foreground dark:text-slate-300',
                            )}
                        >
                            <FileText className="size-3.5" aria-hidden="true" />
                            Tempel Teks
                        </button>
                    </div>

                    {mode === 'upload' ? (
                        <form
                            id="input-po-upload-form"
                            onSubmit={handleUploadSubmit}
                            className="space-y-4"
                        >
                            <div className="space-y-1.5">
                                <Label
                                    htmlFor="upload-buyer"
                                    className="text-xs font-semibold text-foreground"
                                >
                                    Pilih Mitra Pembeli
                                </Label>
                                <Select
                                    value={
                                        uploadForm.data.buyer_id || '__auto__'
                                    }
                                    onValueChange={(value) =>
                                        uploadForm.setData(
                                            'buyer_id',
                                            value === '__auto__' ? '' : value,
                                        )
                                    }
                                >
                                    <SelectTrigger
                                        id="upload-buyer"
                                        className="h-10 w-full rounded-[8px]"
                                    >
                                        <SelectValue placeholder="Biarkan AI mengidentifikasi pembeli" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="__auto__">
                                            Biarkan AI mengidentifikasi pembeli
                                        </SelectItem>
                                        {buyersQuickList.map((buyer) => (
                                            <SelectItem
                                                key={buyer.id}
                                                value={String(buyer.id)}
                                            >
                                                {buyer.store_name} ·{' '}
                                                {buyer.phone}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <InputError
                                    message={uploadForm.errors.buyer_id}
                                />
                            </div>

                            <div className="space-y-2">
                                <label
                                    htmlFor="upload-file"
                                    onDragEnter={(e) => {
                                        e.preventDefault();
                                        setDragActive(true);
                                    }}
                                    onDragOver={(e) => {
                                        e.preventDefault();
                                        setDragActive(true);
                                    }}
                                    onDragLeave={() => setDragActive(false)}
                                    onDrop={handleDrop}
                                    className={cn(
                                        'flex flex-col items-center justify-center gap-2 rounded-[10px] border border-dashed px-4 py-7 text-center transition-colors',
                                        dragActive
                                            ? 'border-[#312E81] bg-[#EEF2FF]/60 dark:border-indigo-400 dark:bg-indigo-950/40'
                                            : 'border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#818CF8] hover:bg-[#EEF2FF]/40 dark:border-border dark:bg-muted/30',
                                    )}
                                >
                                    <span className="flex size-10 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-2xs">
                                        <Upload
                                            className="size-4"
                                            aria-hidden="true"
                                        />
                                    </span>
                                    <span className="text-sm font-semibold text-foreground">
                                        Tarik file PDF atau foto nota pesanan ke
                                        sini (maks. 5 MB)
                                    </span>
                                    <span className="text-xs text-muted-foreground">
                                        atau klik untuk memilih file dari
                                        komputer Anda (PDF, JPG, PNG)
                                    </span>
                                    <input
                                        id="upload-file"
                                        type="file"
                                        accept=".pdf,.jpg,.jpeg,.png"
                                        className="sr-only"
                                        onChange={(e) =>
                                            uploadForm.setData(
                                                'file',
                                                e.target.files?.[0] ?? null,
                                            )
                                        }
                                    />
                                </label>

                                {uploadForm.data.file && (
                                    <div className="flex items-center justify-between gap-2 rounded-[8px] border border-border bg-card px-3 py-2 text-xs">
                                        <div className="flex min-w-0 items-center gap-2.5">
                                            <span className="flex size-7 shrink-0 items-center justify-center rounded-[6px] border border-border bg-muted/50 text-muted-foreground">
                                                <FileText
                                                    className="size-3.5"
                                                    aria-hidden="true"
                                                />
                                            </span>
                                            <span className="truncate font-medium text-foreground">
                                                {uploadForm.data.file.name} (
                                                {formatFileSize(
                                                    uploadForm.data.file.size,
                                                )}
                                                )
                                            </span>
                                        </div>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            onClick={() =>
                                                uploadForm.setData('file', null)
                                            }
                                            aria-label="Hapus file terpilih"
                                            className="size-6 shrink-0 text-muted-foreground hover:text-foreground"
                                        >
                                            <X
                                                className="size-3.5"
                                                aria-hidden="true"
                                            />
                                        </Button>
                                    </div>
                                )}
                                <InputError message={uploadForm.errors.file} />
                            </div>

                            <div className="space-y-1.5">
                                <Label
                                    htmlFor="upload-notes"
                                    className="text-xs font-semibold text-foreground"
                                >
                                    Catatan Admin{' '}
                                    <span className="font-normal text-muted-foreground">
                                        (Opsional)
                                    </span>
                                </Label>
                                <Textarea
                                    id="upload-notes"
                                    rows={2}
                                    value={uploadForm.data.notes}
                                    onChange={(e) =>
                                        uploadForm.setData(
                                            'notes',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="Tambahkan catatan pengiriman atau arahan khusus..."
                                    className="rounded-[8px]"
                                />
                                <InputError message={uploadForm.errors.notes} />
                            </div>

                            <div className="flex items-start gap-2.5 rounded-[8px] border border-border bg-[#F8FAFC] px-3.5 py-3 text-xs text-foreground dark:bg-muted/40">
                                <Info
                                    className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                                    aria-hidden="true"
                                />
                                <span>
                                    Sistem membuat draf pesanan untuk diperiksa
                                    sebelum dikirim atau disetujui.
                                </span>
                            </div>
                        </form>
                    ) : (
                        <form
                            id="input-po-paste-form"
                            onSubmit={handlePasteSubmit}
                            className="space-y-4"
                        >
                            <div className="space-y-1.5">
                                <Label
                                    htmlFor="paste-buyer"
                                    className="text-xs font-semibold text-foreground"
                                >
                                    Pilih Mitra Pembeli
                                </Label>
                                <Select
                                    value={
                                        pasteForm.data.buyer_id || '__auto__'
                                    }
                                    onValueChange={(value) =>
                                        pasteForm.setData(
                                            'buyer_id',
                                            value === '__auto__' ? '' : value,
                                        )
                                    }
                                >
                                    <SelectTrigger
                                        id="paste-buyer"
                                        className="h-10 w-full rounded-[8px]"
                                    >
                                        <SelectValue placeholder="Biarkan AI mengidentifikasi pembeli" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="__auto__">
                                            Biarkan AI mengidentifikasi pembeli
                                        </SelectItem>
                                        {buyersQuickList.map((buyer) => (
                                            <SelectItem
                                                key={buyer.id}
                                                value={String(buyer.id)}
                                            >
                                                {buyer.store_name} ·{' '}
                                                {buyer.phone}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <InputError
                                    message={pasteForm.errors.buyer_id}
                                />
                            </div>

                            <div className="space-y-1.5">
                                <Label
                                    htmlFor="paste-text"
                                    className="text-xs font-semibold text-foreground"
                                >
                                    Teks Pesanan
                                </Label>
                                <Textarea
                                    id="paste-text"
                                    rows={6}
                                    required
                                    value={pasteForm.data.raw_text}
                                    onChange={(e) =>
                                        pasteForm.setData(
                                            'raw_text',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="Tempel salinan pesan WhatsApp atau daftar pesanan pembeli di sini..."
                                    className="rounded-[8px]"
                                />
                                <InputError
                                    message={pasteForm.errors.raw_text}
                                />
                            </div>

                            <div className="flex items-start gap-2.5 rounded-[8px] border border-border bg-[#F8FAFC] px-3.5 py-3 text-xs text-foreground dark:bg-muted/40">
                                <Info
                                    className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                                    aria-hidden="true"
                                />
                                <span>
                                    Sistem membuat draf pesanan untuk diperiksa
                                    sebelum dikirim atau disetujui.
                                </span>
                            </div>
                        </form>
                    )}
                </div>

                <div className="flex items-center justify-end gap-2.5 border-t border-border bg-card px-6 py-3.5">
                    <Button
                        type="button"
                        variant="outline"
                        className="h-9 rounded-[8px] px-4 text-xs font-medium"
                        onClick={() => onOpenChange(false)}
                    >
                        Batal
                    </Button>
                    {mode === 'upload' ? (
                        <Button
                            type="submit"
                            form="input-po-upload-form"
                            disabled={
                                uploadForm.processing || !uploadForm.data.file
                            }
                            className="h-9 rounded-[8px] bg-[#312E81] px-4 text-xs font-medium text-white hover:bg-[#1E1B4B] dark:bg-primary dark:text-primary-foreground"
                        >
                            {uploadForm.processing ? (
                                <Spinner />
                            ) : (
                                <Sparkles
                                    className="size-3.5"
                                    aria-hidden="true"
                                />
                            )}
                            Buat Draf Pesanan
                        </Button>
                    ) : (
                        <Button
                            type="submit"
                            form="input-po-paste-form"
                            disabled={pasteForm.processing}
                            className="h-9 rounded-[8px] bg-[#312E81] px-4 text-xs font-medium text-white hover:bg-[#1E1B4B] dark:bg-primary dark:text-primary-foreground"
                        >
                            {pasteForm.processing ? (
                                <Spinner />
                            ) : (
                                <Sparkles
                                    className="size-3.5"
                                    aria-hidden="true"
                                />
                            )}
                            Buat Draf Pesanan
                        </Button>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
