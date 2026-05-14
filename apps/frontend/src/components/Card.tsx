import { extendVariants, Card as HeroUiCard } from "@heroui/react";

export const Card = extendVariants(HeroUiCard, {
  variants: {
    color: {
      custom: {
        base: "border border-[#e8ecf1] bg-white shadow-none",
      },
      warning: {
        base: "border-2 border-orange-300 bg-orange-50 shadow-none",
      },
      danger: {
        base: "border-2 border-red-300 bg-red-50 shadow-none",
      },
    },
    radius: {
        none: { base: "rounded-none" },
        sm: { base: "rounded-lg" },
        md: { base: "rounded-xl" },
        lg: { base: "rounded-2xl" },
    }
  },
  defaultVariants: {
    color: "custom",
    radius: "md",
  },
});