// Where a catalog miss stops. A title in the URL index is not a recipe.
// A provider that did not finish is not the same as a search that finished with too little evidence.

export function evidenceOutcome({ supported = false, pointers = [], assessment = null, adapters = [] } = {}) {
  const leads = Array.isArray(pointers) ? pointers : [];
  const titleOnly = !supported && leads.length > 0;
  if (supported) return { stage: 'index', webSearch: false, category: '', titleOnly: false, reason: '' };
  const web = (adapters || []).find((adapter) => adapter?.adapter === 'openai-web');
  if (!assessment) return { stage: 'web', webSearch: true, category: '', titleOnly, reason: '' };
  if (assessment.tier !== 'insufficient') {
    return { stage: 'generate', webSearch: true, category: '', titleOnly, tier: assessment.tier, reason: '' };
  }
  const webFailed = Boolean(web && web.ok === false);
  const webMissing = !web;
  const answered = (adapters || []).filter((adapter) => adapter && adapter.ok === true);
  if (webFailed || webMissing || (assessment.inconclusive && answered.length === 0)) {
    return {
      stage: 'provider',
      webSearch: true,
      category: 'provider',
      titleOnly,
      reason: web?.error || (webMissing ? 'Open web search did not run.' : (assessment.reasons || [])[0] || 'The web search did not finish.'),
    };
  }
  return {
    stage: 'evidence',
    webSearch: true,
    category: 'evidence',
    titleOnly,
    reason: 'The search finished and did not find enough to write this recipe.',
  };
}
