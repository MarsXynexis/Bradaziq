import { router } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { Paginated } from '@/types';

type Props<T> = {
    paginator: Paginated<T>;
    label: string;
    pageParam?: string;
    onPageChange?: (page: number) => void;
    className?: string;
};

export function buildClientPaginator<T>(
    items: T[],
    page: number,
    perPage: number,
): Paginated<T> {
    const total = items.length;
    const lastPage = Math.max(1, Math.ceil(total / perPage));
    const currentPage = Math.min(Math.max(1, page), lastPage);
    const start = (currentPage - 1) * perPage;
    const slice = items.slice(start, start + perPage);

    return {
        data: slice,
        current_page: currentPage,
        last_page: lastPage,
        per_page: perPage,
        total,
        from: total === 0 ? null : start + 1,
        to: total === 0 ? null : start + slice.length,
        prev_page_url: null,
        next_page_url: null,
    };
}

function buildPageNumbers(
    current: number,
    last: number,
): Array<number | 'ellipsis'> {
    if (last <= 7) {
        return Array.from({ length: last }, (_, i) => i + 1);
    }

    const pages: Array<number | 'ellipsis'> = [1];

    if (current > 3) {
        pages.push('ellipsis');
    }

    const start = Math.max(2, current - 1);
    const end = Math.min(last - 1, current + 1);

    for (let i = start; i <= end; i += 1) {
        pages.push(i);
    }

    if (current < last - 2) {
        pages.push('ellipsis');
    }

    pages.push(last);

    return pages;
}

export function PaginationBar<T>({
    paginator,
    label,
    pageParam = 'page',
    onPageChange,
    className,
}: Props<T>) {
    const goToPage = (page: number) => {
        if (page < 1 || page > paginator.last_page) {
            return;
        }
        if (onPageChange) {
            onPageChange(page);
            return;
        }
        if (typeof window === 'undefined') {
            return;
        }
        const params = new URLSearchParams(window.location.search);
        params.set(pageParam, String(page));
        const query = params.toString();
        router.get(
            `${window.location.pathname}${query ? `?${query}` : ''}`,
            {},
            { preserveState: true, preserveScroll: true },
        );
    };

    const pages = buildPageNumbers(paginator.current_page, paginator.last_page);

    return (
        <div
            className={cn(
                'flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3 text-xs text-muted-foreground',
                className,
            )}
        >
            <span>
                Menampilkan {paginator.from ?? 0}–{paginator.to ?? 0} dari{' '}
                <strong className="font-semibold text-foreground">
                    {paginator.total}
                </strong>{' '}
                {label}
            </span>

            {paginator.last_page > 1 && (
                <div className="flex items-center gap-1.5">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 rounded-[6px] px-3 text-xs font-medium"
                        disabled={paginator.current_page <= 1}
                        onClick={() => goToPage(paginator.current_page - 1)}
                    >
                        Sebelumnya
                    </Button>

                    {pages.map((entry, idx) =>
                        entry === 'ellipsis' ? (
                            <span
                                key={`ellipsis-${idx}`}
                                className="px-1 text-xs text-muted-foreground"
                            >
                                …
                            </span>
                        ) : (
                            <Button
                                key={entry}
                                type="button"
                                variant={
                                    entry === paginator.current_page
                                        ? 'default'
                                        : 'outline'
                                }
                                size="sm"
                                aria-current={
                                    entry === paginator.current_page
                                        ? 'page'
                                        : undefined
                                }
                                onClick={() => goToPage(entry)}
                                className={cn(
                                    'tabular-data h-8 min-w-8 rounded-[6px] px-2.5 text-xs font-medium',
                                    entry === paginator.current_page
                                        ? 'bg-[#312E81] text-white hover:bg-[#1E1B4B] dark:bg-primary dark:text-primary-foreground'
                                        : 'border-border bg-card text-foreground',
                                )}
                            >
                                {entry}
                            </Button>
                        ),
                    )}

                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 rounded-[6px] px-3 text-xs font-medium"
                        disabled={paginator.current_page >= paginator.last_page}
                        onClick={() => goToPage(paginator.current_page + 1)}
                    >
                        Berikutnya
                    </Button>
                </div>
            )}
        </div>
    );
}
