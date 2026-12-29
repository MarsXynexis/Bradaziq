import { useForm, usePage } from '@inertiajs/react';
import { FileText, Upload, X } from 'lucide-react';
import { useState } from 'react';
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
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';
import type { QuickBuyer } from '@/types';

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
};

export function InputPoModal({ open, onOpenChange }: Props) {
    const { buyersQuickList = [] } = usePage<{
        buyersQuickList?: QuickBuyer[];
    }>().props;

    const [mode, setMode] = useState<'upload' | 'paste'>('upload');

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

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>Input Pesanan Manual (PO)</DialogTitle>
                    <DialogDescription>
                        Unggah file PO (PDF/JPG/PNG, maks. 5 MB) atau tempel
                        teks pesanan untuk diproses Asisten AI.
                    </DialogDescription>
                </DialogHeader>

                <div
                    role="tablist"
                    aria-label="Metode input pesanan"
                    className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1"
                >
                    <button
                        type="button"
                        role="tab"
                        aria-selected={mode === 'upload'}
                        onClick={() => setMode('upload')}
                        className={cn(
                            'inline-flex min-h-[38px] items-center justify-center gap-2 rounded-md text-xs font-medium transition-colors',
                            mode === 'upload'
                                ? 'bg-primary text-primary-foreground'
                                : 'text-muted-foreground hover:text-foreground',
                        )}
                    >
                        <Upload className="size-3.5" aria-hidden="true" />
                        Unggah PO (PDF/Foto)
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={mode === 'paste'}
                        onClick={() => setMode('paste')}
                        className={cn(
                            'inline-flex min-h-[38px] items-center justify-center gap-2 rounded-md text-xs font-medium transition-colors',
                            mode === 'paste'
                                ? 'bg-primary text-primary-foreground'
                                : 'text-muted-foreground hover:text-foreground',
                        )}
                    >
                        <FileText className="size-3.5" aria-hidden="true" />
                        Tempel Teks
                    </button>
                </div>

                {mode === 'upload' ? (
                    <form onSubmit={handleUploadSubmit} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="upload-buyer">
                                Pilih Mitra Pembeli (Opsional)
                            </Label>
                            <select
                                id="upload-buyer"
                                value={uploadForm.data.buyer_id}
                                onChange={(e) =>
                                    uploadForm.setData(
                                        'buyer_id',
                                        e.target.value,
                                    )
                                }
                                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                            >
                                <option value="">
                                    Biarkan AI mengidentifikasi pembeli
                                </option>
                                {buyersQuickList.map((buyer) => (
                                    <option key={buyer.id} value={buyer.id}>
                                        {buyer.store_name} ({buyer.phone})
                                    </option>
                                ))}
                            </select>
                            <InputError message={uploadForm.errors.buyer_id} />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="upload-file">Dokumen PO</Label>
                            <label
                                htmlFor="upload-file"
                                className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-input bg-muted/40 px-4 py-6 text-center transition-colors hover:border-primary/60 hover:bg-secondary/40"
                            >
                                <Upload
                                    className="size-5 text-primary"
                                    aria-hidden="true"
                                />
                                <span className="text-sm font-medium text-foreground">
                                    Pilih file PDF, JPG, atau PNG
                                </span>
                                <span className="text-xs text-muted-foreground">
                                    Maksimal ukuran 5 MB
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
                                <div className="flex items-center justify-between rounded-md border border-border bg-card px-3 py-2 text-xs">
                                    <span className="truncate font-mono text-foreground">
                                        {uploadForm.data.file.name}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            uploadForm.setData('file', null)
                                        }
                                        aria-label="Hapus file terpilih"
                                        className="ml-2 text-muted-foreground hover:text-foreground"
                                    >
                                        <X
                                            className="size-3.5"
                                            aria-hidden="true"
                                        />
                                    </button>
                                </div>
                            )}
                            <InputError message={uploadForm.errors.file} />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="upload-notes">
                                Catatan Admin (Opsional)
                            </Label>
                            <textarea
                                id="upload-notes"
                                rows={2}
                                value={uploadForm.data.notes}
                                onChange={(e) =>
                                    uploadForm.setData('notes', e.target.value)
                                }
                                placeholder="Tambahkan catatan pengiriman atau arahan khusus..."
                                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                            />
                            <InputError message={uploadForm.errors.notes} />
                        </div>

                        <p className="rounded-md border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                            Pesanan akan dibaca oleh Asisten AI dan disimpan
                            sebagai draf sebelum persetujuan Manajer.
                        </p>

                        <div className="flex justify-end gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => onOpenChange(false)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                disabled={
                                    uploadForm.processing ||
                                    !uploadForm.data.file
                                }
                            >
                                {uploadForm.processing && <Spinner />}
                                Proses dengan Agen
                            </Button>
                        </div>
                    </form>
                ) : (
                    <form onSubmit={handlePasteSubmit} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="paste-buyer">
                                Pilih Mitra Pembeli (Opsional)
                            </Label>
                            <select
                                id="paste-buyer"
                                value={pasteForm.data.buyer_id}
                                onChange={(e) =>
                                    pasteForm.setData(
                                        'buyer_id',
                                        e.target.value,
                                    )
                                }
                                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                            >
                                <option value="">
                                    Biarkan AI mengidentifikasi pembeli
                                </option>
                                {buyersQuickList.map((buyer) => (
                                    <option key={buyer.id} value={buyer.id}>
                                        {buyer.store_name} ({buyer.phone})
                                    </option>
                                ))}
                            </select>
                            <InputError message={pasteForm.errors.buyer_id} />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="paste-text">Teks Pesanan</Label>
                            <textarea
                                id="paste-text"
                                rows={5}
                                required
                                value={pasteForm.data.raw_text}
                                onChange={(e) =>
                                    pasteForm.setData(
                                        'raw_text',
                                        e.target.value,
                                    )
                                }
                                placeholder="Tempel salinan pesan WhatsApp atau daftar pesanan pembeli di sini..."
                                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                            />
                            <InputError message={pasteForm.errors.raw_text} />
                        </div>

                        <div className="flex justify-end gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => onOpenChange(false)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                disabled={pasteForm.processing}
                            >
                                {pasteForm.processing && <Spinner />}
                                Proses dengan Agen
                            </Button>
                        </div>
                    </form>
                )}
            </DialogContent>
        </Dialog>
    );
}
