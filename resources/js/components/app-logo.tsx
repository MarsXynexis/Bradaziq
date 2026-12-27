import { Package } from 'lucide-react';

export default function AppLogo() {
    return (
        <>
            <div className="flex aspect-square size-8 shrink-0 items-center justify-center rounded-md bg-white/15 text-white ring-1 ring-white/25">
                <Package className="size-4" aria-hidden="true" />
            </div>
            <div className="ml-1 grid flex-1 text-left leading-tight">
                <span className="truncate text-sm font-semibold text-white">
                    NusaSupply
                </span>
                <span className="truncate text-[11px] text-[#E0E7FF]">
                    Agentic B2B ERP
                </span>
            </div>
        </>
    );
}
