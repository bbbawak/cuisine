// Dish names the transcriber otherwise hears as ordinary English.
// ChatGPT is intentionally absent: that transcript must not become a recipe.

const DISH_ALIASES = {
  senegalese: ['Thieboudienne', 'Chebujen', 'Thieboujen', 'Tiep bou dien'],
};

function aliasKey(cuisine) {
  const name = String(cuisine || '').trim().toLowerCase();
  if (name === 'senegal' || name === 'senegalese') return 'senegalese';
  return name;
}

export function transcriptionPrompt({ cuisine = '' } = {}) {
  const name = String(cuisine || '').trim();
  const aliases = DISH_ALIASES[aliasKey(name)] || [];
  if (!aliases.length) return '';
  return `The cook may say these ${name} dish names: ${aliases.join(', ')}.`;
}

/** Mid-session hint for the current transcriber. gpt-4o-mini-transcribe accepts a prompt, not a keyword list. */
export function transcriptionUpdate({ cuisine = '', language = 'en', relock = false } = {}) {
  const prompt = transcriptionPrompt({ cuisine });
  const unlocked = language === 'ht' || language === 'fr';
  // Going back to English must say so, or the open session keeps guessing the language.
  if (!prompt && !unlocked && !relock) return null;
  return {
    type: 'session.update',
    session: {
      type: 'realtime',
      audio: {
        input: {
          transcription: {
            model: 'gpt-4o-mini-transcribe',
            ...(unlocked ? {} : { language: 'en' }),
            ...(prompt ? { prompt } : {}),
          },
        },
      },
    },
  };
}
