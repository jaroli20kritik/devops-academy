import { create } from "zustand";
import { persist } from "zustand/middleware";

type Theme = "dark" | "light";

type ThemeState = { theme: Theme; toggle: () => void };

const apply = (theme: Theme) => document.documentElement.classList.toggle("dark", theme === "dark");

export const useTheme = create<ThemeState>()(
  persist(
    (set, get) => ({
      theme: "dark",
      toggle: () => {
        const next: Theme = get().theme === "dark" ? "light" : "dark";
        apply(next);
        set({ theme: next });
      },
    }),
    { name: "dla-theme", onRehydrateStorage: () => (s) => s && apply(s.theme) },
  ),
);
