export type AccuracyFinding = {
  severity: 'high' | 'medium' | 'low' | string;
  code: string;
  detail: string;
  [key: string]: unknown;
};

export type AccuracyResult = {
  ok: boolean;
  recipeId: string;
  title: string;
  profile: string | null;
  findings: AccuracyFinding[];
  reviewRequired: boolean;
  preparationStyle: string;
};

export declare const LIQUID_KINDS: Record<string, RegExp>;
export declare const DISH_PROFILES: Record<string, unknown>;
export declare function classifyLiquid(name?: string, note?: string): string;
export declare function assessCulinaryAccuracy(recipe?: object): AccuracyResult;
export declare function stageCorrection(recipe: object, proposal: object, reason: string): object;
export declare function auditRecipeCollection(recipes?: object[]): {
  generatedAt: string;
  total: number;
  passing: number;
  reviewRequired: number;
  questionableIngredients: number;
  questionableQuantities: number;
  missingEssential: number;
  suspectedSubstitutions: number;
  rows: AccuracyResult[];
};
export declare function regressionTargets(): { id: string; profile: unknown }[];
