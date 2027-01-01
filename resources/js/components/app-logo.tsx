export default function AppLogo() {
    return (
        <>
            <div className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-[6px] bg-white pl-px">
                <img
                    src="/images/pasokin-logo.svg"
                    alt="Logo PasokIN"
                    width={26}
                    height={19}
                    className="h-[19px] w-[26px] shrink-0"
                />
            </div>
            <div className="ml-1 grid flex-1 text-left leading-tight group-data-[collapsible=icon]:hidden">
                <span className="truncate text-base font-bold tracking-[-0.25px] text-white uppercase">
                    PASOKIN
                </span>
                <span className="truncate text-xs font-medium tracking-[0.6px] text-[#c7d2fe]">
                    Pasok Tanpa Ribet
                </span>
            </div>
        </>
    );
}
