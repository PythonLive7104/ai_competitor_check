import { create } from "zustand";

export type ReportType = "weekly" | "change" | "strategy";
export type Tone = "formal" | "analytical" | "executive";

type WizardState = {
  competitorId: string;
  snapshotId: string;
  previousSnapshotId: string;
  reportType: ReportType;
  tone: Tone;
  title: string;
  setField: <K extends keyof Omit<WizardState, "reset" | "setField">>(
    key: K,
    value: WizardState[K],
  ) => void;
  reset: () => void;
};

const initial = {
  competitorId: "",
  snapshotId: "",
  previousSnapshotId: "",
  reportType: "weekly" as ReportType,
  tone: "analytical" as Tone,
  title: "",
};

export const useWizardStore = create<WizardState>((set) => ({
  ...initial,
  setField: (key, value) => set(() => ({ [key]: value } as Partial<WizardState>)),
  reset: () => set(initial),
}));
