import { create } from "zustand";
import { persist } from "zustand/middleware";

type ThemeState = {
  dark: boolean;
  toggle: () => void;
};

export const useThemeStore = create(
  persist<ThemeState>(
    (set, get) => ({
      dark: false,
      toggle: () => {
        const next = !get().dark;
        set({ dark: next });
        document.documentElement.classList.toggle("dark", next);
      },
    }),
    {
      name: "compintel-theme",
      onRehydrateStorage: () => (state) => {
        if (state?.dark) document.documentElement.classList.add("dark");
        else document.documentElement.classList.remove("dark");
      },
    },
  ),
);
