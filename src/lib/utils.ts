import { type ClassValue, clsx } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"
import { DESIGN_TOKENS } from "@/design/tokens"

const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)

/**
 * Custom utilities declared in src/index.css (`@theme` and `@utility`). tailwind-merge does not
 * know them: left alone it files `text-kicker` under text colours and `shadow-panel` under shadow
 * colours, then drops one of two classes that do not conflict. Font sizes and layers derive from
 * DESIGN_TOKENS so they cannot drift from the CSS.
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: Object.keys(DESIGN_TOKENS.type).map(kebab),
      shadow: Object.keys(DESIGN_TOKENS.elevation)
        .filter((name) => name !== "grain")
        .map(kebab),
      animate: ["light-breathe", "light-blink"],
      spacing: Object.keys(DESIGN_TOKENS.panelWidth).map(kebab),
    },
    classGroups: {
      z: [{ z: Object.keys(DESIGN_TOKENS.layer) }],
      "bg-image": ["bg-grain"],
      "text-shadow": ["text-glow"],
    },
    conflictingClassGroups: {
      "text-shadow": [],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
