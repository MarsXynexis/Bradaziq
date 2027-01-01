import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useInitials } from '@/hooks/use-initials';
import type { User } from '@/types';

export function UserInfo({
    user,
    showEmail = false,
}: {
    user: User;
    showEmail?: boolean;
}) {
    const getInitials = useInitials();

    const roleLabel =
        user.role === 'MANAGER'
            ? 'Manajer'
            : user.role === 'ADMIN'
              ? 'Admin'
              : null;

    return (
        <>
            <Avatar className="size-[34px] overflow-hidden rounded-full">
                <AvatarImage src={user.avatar} alt={user.name} />
                <AvatarFallback className="rounded-full bg-[#E0E7FF] text-xs font-semibold text-[#312E81]">
                    {getInitials(user.name)}
                </AvatarFallback>
            </Avatar>
            <div className="grid flex-1 text-left leading-tight">
                <span className="truncate text-xs font-semibold">
                    {user.name}
                </span>
                {showEmail ? (
                    <span className="truncate text-xs text-muted-foreground">
                        {user.email}
                    </span>
                ) : (
                    roleLabel && (
                        <span className="truncate text-xs text-[#C7D2FE]">
                            {roleLabel}
                        </span>
                    )
                )}
            </div>
        </>
    );
}
