import { extendVariants, Checkbox as HeroUiCheckbox } from "@heroui/react";

export const Checkbox = extendVariants(HeroUiCheckbox, {
    variants: {
        color: {
            primary: '#fff',
            default: '#fff'
        }
    },
    defaultVariants: {
        color: "default",
    }
});