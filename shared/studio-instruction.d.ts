export type StudioEditPlan = {
  target: number | null;
  cut: 'highlights' | 'pauses' | null;
  labels: boolean;
  stepNumbers: boolean;
  captions: boolean;
  voiceover: boolean;
  finalReveal: boolean;
  elegant: boolean;
  manual: string[];
  understood: boolean;
  summary: string;
};
export function planStudioEdit(request: string): StudioEditPlan;
