export type Technique = { id: string; name: string; aliases: string[]; how: string; ready: string; safety: string };
export const TECHNIQUES: Technique[];
export function findTechnique(name: string): Technique | null;
export function techniquesInStep(text: string): Technique[];
export function techniqueSentence(technique: Technique, detail?: 'short' | 'full'): string;
