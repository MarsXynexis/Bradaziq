import { ExternalLink, FileText } from 'lucide-react';
import type { ReactNode } from 'react';
import type { WaMessageData } from '@/types';

const INLINE_TOKEN_REGEX =
    /(https?:\/\/[^\s]+)|(\*[^*\n]+\*)|((?:^|[\s(])_[^_\n]+_(?=$|[\s).,!?:;]))/g;

function renderFormattedLine(line: string, lineKey: number): ReactNode[] {
    const nodes: ReactNode[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    INLINE_TOKEN_REGEX.lastIndex = 0;

    while ((match = INLINE_TOKEN_REGEX.exec(line)) !== null) {
        const fullMatch = match[0];
        const matchStart = match.index;

        if (matchStart > lastIndex) {
            nodes.push(line.slice(lastIndex, matchStart));
        }

        if (match[1]) {
            const url = match[1];
            nodes.push(
                <a
                    key={`${lineKey}-${matchStart}-url`}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium break-all text-[#312E81] underline underline-offset-2 hover:text-[#1E1B4B] dark:text-indigo-300 dark:hover:text-indigo-200"
                >
                    {url}
                </a>,
            );
        } else if (match[2]) {
            nodes.push(
                <strong
                    key={`${lineKey}-${matchStart}-bold`}
                    className="font-semibold"
                >
                    {match[2].slice(1, -1)}
                </strong>,
            );
        } else if (match[3]) {
            const raw = match[3];
            const firstUnderscore = raw.indexOf('_');
            const prefix =
                firstUnderscore > 0 ? raw.slice(0, firstUnderscore) : '';
            const content = raw.slice(firstUnderscore + 1, -1);

            if (prefix) {
                nodes.push(prefix);
            }
            nodes.push(
                <em
                    key={`${lineKey}-${matchStart}-italic`}
                    className="italic opacity-90"
                >
                    {content}
                </em>,
            );
        } else {
            nodes.push(fullMatch);
        }

        lastIndex = matchStart + fullMatch.length;
    }

    if (lastIndex < line.length) {
        nodes.push(line.slice(lastIndex));
    }

    return nodes;
}

export function WaMessageContent({ message }: { message: WaMessageData }) {
    const isDocument = message.type === 'DOCUMENT';
    const documentUrl =
        typeof message.payload?.document_url === 'string'
            ? message.payload.document_url
            : null;
    const filename =
        typeof message.payload?.filename === 'string'
            ? message.payload.filename
            : 'Dokumen.pdf';

    const body = message.body ?? '';
    const lines = body.split('\n');

    return (
        <div className="min-w-0 space-y-2">
            {isDocument && (
                <div className="flex items-center justify-between gap-3 rounded-[8px] border border-border bg-muted/40 px-3 py-2.5 dark:bg-slate-800/60">
                    <div className="flex min-w-0 items-center gap-2.5">
                        <div className="flex size-8 shrink-0 items-center justify-center rounded-[6px] bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-300">
                            <FileText className="size-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                            <p className="truncate font-mono text-xs font-semibold text-foreground">
                                {filename}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                                Lampiran Dokumen PDF
                            </p>
                        </div>
                    </div>
                    {documentUrl && (
                        <a
                            href={documentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex shrink-0 items-center gap-1 rounded-[6px] border border-border bg-card px-2.5 py-1.5 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
                        >
                            Buka PDF
                            <ExternalLink
                                className="size-3"
                                aria-hidden="true"
                            />
                        </a>
                    )}
                </div>
            )}

            {body !== '' && (
                <div className="min-w-0 [overflow-wrap:anywhere] break-words whitespace-pre-wrap">
                    {lines.map((line, index) => (
                        <div
                            key={index}
                            className={line === '' ? 'h-2' : undefined}
                        >
                            {line === ''
                                ? null
                                : renderFormattedLine(line, index)}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
