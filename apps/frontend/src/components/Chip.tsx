import { extendVariants, Chip as HeroUiChip } from "@heroui/react";

export const Chip = extendVariants(HeroUiChip, {
    variants: {
        color: {
            default: {
                base: " bg-foreground text-background",
            },
            normal: {
                base: "bg-gray-200",
            },
            success: {
                base: 'bg-emerald-50 text-emerald-700',
                content: "flex items-center gap-1 text-[11px] font-semibold text-emerald-600",
                dot: "w-1 h-1",
            },
            danger: {
                base: 'text-red-600 bg-red-50 rounded-md',
                content: "flex items-center gap-1 text-[11px] font-semibold text-red-600",
                dot: "w-1 h-1",
            },
            warning: {
                content: "flex items-center gap-1 text-[11px] font-semibold text-orange-600",
                dot: "w-1 h-1",
                base: 'bg-orange-50  ',
            },
            // Call status variants
            pending: {
                base: 'bg-blue-50 text-blue-700 rounded-md',
                content: "flex items-center gap-1 text-[11px] font-semibold text-blue-600",
                dot: "w-1 h-1 bg-blue-500",
            },
            processing: {
                base: 'bg-indigo-50 text-indigo-700 rounded-md',
                content: "flex items-center gap-1 text-[11px] font-semibold text-indigo-600",
                dot: "w-1 h-1 bg-indigo-500",
            },
            retry: {
                base: 'bg-amber-50 text-amber-700 rounded-md',
                content: "flex items-center gap-1 text-[11px] font-semibold text-amber-600",
                dot: "w-1 h-1 bg-amber-500",
            },
            completed: {
                base: 'bg-green-50 text-green-700 rounded-md',
                content: "flex items-center gap-1 text-[11px] font-semibold text-green-600",
                dot: "w-1 h-1 bg-green-500",
            },
            failed: {
                base: 'bg-red-50 text-red-700 rounded-md',
                content: "flex items-center gap-1 text-[11px] font-semibold text-red-600",
                dot: "w-1 h-1 bg-red-500",
            },
            upload_expired: {
                base: 'bg-gray-200 text-black rounded-md',
                content: "flex items-center gap-1 text-[11px] font-semibold text-gray-600",
                dot: "w-1 h-1 bg-gray-500",
            },
        }, 
        variant: {
            dot: {
                base:'border-0 rounded-md'
            },
        }
    },
    defaultVariants: {
        color: "default",
    }
});