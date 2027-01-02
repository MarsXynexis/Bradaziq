import { Check, ChevronDown, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

export type SearchableComboboxOption = {
    value: string;
    label: string;
    sublabel?: string;
    badge?: string;
    searchText?: string;
};

type SearchableComboboxProps = {
    id: string;
    options: SearchableComboboxOption[];
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    emptyText?: string;
    className?: string;
    disabled?: boolean;
};

export function SearchableCombobox({
    id,
    options,
    value,
    onChange,
    placeholder = 'Cari atau pilih...',
    emptyText = 'Tidak ada pilihan yang cocok.',
    className,
    disabled = false,
}: SearchableComboboxProps) {
    const reactId = useId();
    const listboxId = `${id || reactId}-listbox`;
    const containerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const optionRefs = useRef<Array<HTMLLIElement | null>>([]);

    const selectedOption = useMemo(
        () => options.find((opt) => opt.value === value) ?? null,
        [options, value],
    );

    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState(selectedOption?.label ?? '');
    const [activeIndex, setActiveIndex] = useState(-1);

    useEffect(() => {
        if (!open) {
            setQuery(selectedOption?.label ?? '');
        }
    }, [selectedOption?.label, open]);

    const filtered = useMemo(() => {
        const needle = query.trim().toLowerCase();
        if (
            !needle ||
            (selectedOption && query === selectedOption.label && open)
        ) {
            return options;
        }

        return options.filter((opt) => {
            const haystack = [
                opt.label,
                opt.sublabel ?? '',
                opt.badge ?? '',
                opt.searchText ?? '',
            ]
                .join(' ')
                .toLowerCase();

            return haystack.includes(needle);
        });
    }, [options, query, selectedOption, open]);

    useEffect(() => {
        if (!open) {
            setActiveIndex(-1);
            return;
        }

        const selectedIdx = filtered.findIndex((opt) => opt.value === value);
        setActiveIndex(
            selectedIdx >= 0 ? selectedIdx : filtered.length > 0 ? 0 : -1,
        );
    }, [open, filtered, value]);

    useEffect(() => {
        if (open && activeIndex >= 0) {
            optionRefs.current[activeIndex]?.scrollIntoView({
                block: 'nearest',
            });
        }
    }, [open, activeIndex]);

    useEffect(() => {
        const handlePointerDown = (event: MouseEvent) => {
            if (
                containerRef.current &&
                !containerRef.current.contains(event.target as Node)
            ) {
                setOpen(false);
                setQuery(selectedOption?.label ?? '');
            }
        };

        document.addEventListener('mousedown', handlePointerDown);
        return () =>
            document.removeEventListener('mousedown', handlePointerDown);
    }, [selectedOption?.label]);

    const selectOption = (option: SearchableComboboxOption) => {
        onChange(option.value);
        setQuery(option.label);
        setOpen(false);
        setActiveIndex(-1);
    };

    const handleClear = () => {
        onChange('');
        setQuery('');
        setOpen(true);
        setActiveIndex(options.length > 0 ? 0 : -1);
        inputRef.current?.focus();
    };

    const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
        if (disabled) {
            return;
        }

        if (event.key === 'ArrowDown') {
            event.preventDefault();
            if (!open) {
                setOpen(true);
                return;
            }
            if (filtered.length === 0) {
                return;
            }
            setActiveIndex((prev) => (prev + 1) % filtered.length);
            return;
        }

        if (event.key === 'ArrowUp') {
            event.preventDefault();
            if (!open) {
                setOpen(true);
                return;
            }
            if (filtered.length === 0) {
                return;
            }
            setActiveIndex((prev) =>
                prev <= 0 ? filtered.length - 1 : prev - 1,
            );
            return;
        }

        if (event.key === 'Enter') {
            event.preventDefault();
            if (open && activeIndex >= 0 && filtered[activeIndex]) {
                selectOption(filtered[activeIndex]);
            } else if (!open) {
                setOpen(true);
            }
            return;
        }

        if (event.key === 'Escape') {
            if (open) {
                event.preventDefault();
                setOpen(false);
                setQuery(selectedOption?.label ?? '');
            }
            return;
        }

        if (event.key === 'Tab') {
            setOpen(false);
            setQuery(selectedOption?.label ?? '');
        }
    };

    const getOptionId = (index: number) => `${id || reactId}-option-${index}`;
    const showClear = !disabled && (query.length > 0 || value.length > 0);

    return (
        <div ref={containerRef} className={cn('relative w-full', className)}>
            <div className="relative flex items-center">
                <input
                    ref={inputRef}
                    id={id}
                    type="text"
                    role="combobox"
                    autoComplete="off"
                    disabled={disabled}
                    aria-expanded={open}
                    aria-controls={listboxId}
                    aria-autocomplete="list"
                    aria-activedescendant={
                        open && activeIndex >= 0 && filtered[activeIndex]
                            ? getOptionId(activeIndex)
                            : undefined
                    }
                    value={query}
                    placeholder={placeholder}
                    onFocus={() => {
                        if (!disabled) {
                            setOpen(true);
                        }
                    }}
                    onChange={(event) => {
                        const next = event.target.value;
                        setQuery(next);
                        if (!open) {
                            setOpen(true);
                        }
                        if (next.trim() === '') {
                            onChange('');
                        }
                    }}
                    onKeyDown={handleKeyDown}
                    className={cn(
                        'flex h-11 w-full rounded-[8px] border border-input bg-card px-3 py-2 text-sm text-foreground transition-colors outline-none placeholder:text-muted-foreground',
                        showClear ? 'pr-16' : 'pr-9',
                        'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50',
                        'disabled:cursor-not-allowed disabled:opacity-50',
                    )}
                />
                <div className="absolute right-2 flex items-center gap-0.5">
                    {showClear && (
                        <button
                            type="button"
                            onClick={handleClear}
                            aria-label="Hapus pencarian"
                            className="flex size-7 cursor-pointer items-center justify-center rounded-[6px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        >
                            <X className="size-3.5" aria-hidden="true" />
                        </button>
                    )}
                    <button
                        type="button"
                        tabIndex={-1}
                        disabled={disabled}
                        onClick={() => {
                            if (disabled) {
                                return;
                            }
                            if (open) {
                                setOpen(false);
                                setQuery(selectedOption?.label ?? '');
                            } else {
                                setOpen(true);
                                inputRef.current?.focus();
                            }
                        }}
                        aria-label="Tampilkan daftar pilihan"
                        className="flex size-7 cursor-pointer items-center justify-center rounded-[6px] text-muted-foreground transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <ChevronDown
                            className={cn(
                                'size-4 transition-transform',
                                open && 'rotate-180',
                            )}
                            aria-hidden="true"
                        />
                    </button>
                </div>
            </div>

            {open && !disabled && (
                <ul
                    id={listboxId}
                    role="listbox"
                    className="absolute z-50 mt-1.5 max-h-72 w-full overflow-y-auto rounded-[10px] border border-border bg-popover p-1 text-popover-foreground shadow-md"
                >
                    {filtered.length === 0 ? (
                        <li className="px-3 py-4 text-center text-sm text-muted-foreground">
                            {emptyText}
                        </li>
                    ) : (
                        filtered.map((option, index) => {
                            const isSelected = option.value === value;
                            const isActive = index === activeIndex;

                            return (
                                <li
                                    key={option.value}
                                    ref={(el) => {
                                        optionRefs.current[index] = el;
                                    }}
                                    id={getOptionId(index)}
                                    role="option"
                                    aria-selected={isSelected}
                                    onMouseDown={(event) => {
                                        event.preventDefault();
                                        selectOption(option);
                                    }}
                                    onMouseEnter={() => setActiveIndex(index)}
                                    className={cn(
                                        'flex min-h-10 cursor-pointer items-center justify-between gap-2 rounded-[6px] px-3 py-2 text-sm transition-colors',
                                        isActive
                                            ? 'bg-[#EEF2FF] text-[#1E1B4B] dark:bg-indigo-950/70 dark:text-indigo-100'
                                            : 'hover:bg-muted/60',
                                    )}
                                >
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate font-medium">
                                            {option.label}
                                        </p>
                                        {option.sublabel && (
                                            <p
                                                className={cn(
                                                    'truncate font-mono text-xs',
                                                    isActive
                                                        ? 'text-[#312E81]/80 dark:text-indigo-200/80'
                                                        : 'text-muted-foreground',
                                                )}
                                            >
                                                {option.sublabel}
                                            </p>
                                        )}
                                    </div>
                                    <div className="flex shrink-0 items-center gap-2">
                                        {option.badge && (
                                            <span className="tabular-data inline-flex items-center rounded-full border border-[#C7D2FE] bg-[#EEF2FF] px-2 py-0.5 text-xs font-semibold text-[#1E1B4B] dark:border-indigo-700 dark:bg-indigo-950 dark:text-indigo-200">
                                                {option.badge}
                                            </span>
                                        )}
                                        {isSelected && (
                                            <Check
                                                className="size-4 text-[#059669] dark:text-emerald-400"
                                                aria-hidden="true"
                                            />
                                        )}
                                    </div>
                                </li>
                            );
                        })
                    )}
                </ul>
            )}
        </div>
    );
}
