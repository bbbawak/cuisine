#!/usr/bin/env node
// Collection-wide culinary accuracy audit. Read-only: writes a report, never mutates recipes.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { recipes } from '../backend/data.js';
import { auditRecipeCollection } from '../shared/culinary-accuracy.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, '../benchmark/results');
fs.mkdirSync(outDir, { recursive: true });

const report = auditRecipeCollection(recipes);
const summary = {
  generatedAt: report.generatedAt,
  totalRecipesInspected: report.total,
  recipesPassingAutomatedChecks: report.passing,
  recipesRequiringHumanReview: report.reviewRequired,
  recipesWithQuestionableIngredients: report.questionableIngredients,
  recipesWithQuestionableQuantities: report.questionableQuantities,
  missingEssentialIngredients: report.missingEssential,
  suspectedIncorrectSubstitutions: report.suspectedSubstitutions,
  note: 'Findings are staged for culinary review. This script does not overwrite catalog recipes. ~9000 source_leads remain rights-uncleared and are not used as amount averages.',
};

const flagged = report.rows
  .filter((row) => row.reviewRequired)
  .map((row) => ({
    id: row.recipeId,
    title: row.title,
    profile: row.profile,
    codes: [...new Set(row.findings.map((item) => item.code))],
    findings: row.findings.slice(0, 8),
  }));

fs.writeFileSync(path.join(outDir, 'culinary-accuracy-audit.json'), JSON.stringify({ summary, flagged }, null, 2));
fs.writeFileSync(path.join(outDir, 'culinary-accuracy-audit.md'), [
  '# Culinary accuracy audit',
  '',
  `Generated: ${summary.generatedAt}`,
  '',
  `| Metric | Count |`,
  `| --- | ---: |`,
  `| Recipes inspected | ${summary.totalRecipesInspected} |`,
  `| Passing automated checks | ${summary.recipesPassingAutomatedChecks} |`,
  `| Requiring human review | ${summary.recipesRequiringHumanReview} |`,
  `| Questionable ingredients | ${summary.recipesWithQuestionableIngredients} |`,
  `| Questionable quantities | ${summary.recipesWithQuestionableQuantities} |`,
  `| Missing essential ingredients | ${summary.missingEssentialIngredients} |`,
  `| Suspected substitutions | ${summary.suspectedIncorrectSubstitutions} |`,
  '',
  summary.note,
  '',
  '## Flagged (first 40)',
  '',
  ...flagged.slice(0, 40).flatMap((row) => [
    `### ${row.title || row.id}`,
    `- codes: ${row.codes.join(', ') || '(none)'}`,
    ...row.findings.slice(0, 4).map((item) => `- **${item.code}** (${item.severity}): ${item.detail}`),
    '',
  ]),
].join('\n'));

console.log(JSON.stringify(summary, null, 2));
console.log(`Wrote ${path.join(outDir, 'culinary-accuracy-audit.json')}`);
