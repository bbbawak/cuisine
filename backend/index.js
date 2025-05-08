console.log(">>> ✅ Correct index.js is running");

require('dotenv').config();
const express = require('express');
const app = express();
const cors = require('cors');
const OpenAI = require('openai');
const axios = require('axios');
const FormData = require('form-data');
const { AccessToken } = require('livekit-server-sdk');

app.use(cors());
app.use(express.json());

console.log('OPENAI_API_KEY:', process.env.OPENAI_API_KEY);

// Correct OpenAI SDK v4+ usage
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// Helper: Generate DALL·E image for a recipe
async function generateRecipeImage(title, description) {
  const imageResponse = await openai.images.generate({
    prompt: `A beautiful, appetizing photo of ${title}. ${description}`,
    n: 1,
    size: "512x512"
  });
  return imageResponse.data[0].url;
}

// Helper: Parse LLM JSON safely
function safeJsonParse(str) {
  // Remove code block markers and any text before/after the JSON array
  str = str.replace(/```json|```/g, '').trim();
  // Find the first [ and last ] to extract the array
  const firstBracket = str.indexOf('[');
  const lastBracket = str.lastIndexOf(']');
  if (firstBracket !== -1 && lastBracket !== -1) {
    str = str.substring(firstBracket, lastBracket + 1);
  }
  try {
    return JSON.parse(str);
  } catch (e) {
    // Try to fix common JSON issues
    return JSON.parse(str.replace(/'/g, '"').replace(/,\s*}/g, '}').replace(/,\s*]/g, ']'));
  }
}

// Recipe generation by filters (returns multiple recipes with images)
app.post('/api/recipes/generateByFilters', async (req, res) => {
  const { diet, cuisine, time, difficulty } = req.body;
  try {
    const prompt = `
      Return ONLY a valid JSON array of 8 recipes for a ${diet} ${cuisine} dish that takes ${time} to cook and is ${difficulty} to make.
      Each recipe must have:
      - title (string)
      - description (string, 1-2 sentences about the dish)
      - ingredients (array of objects: { name, amount, unit, optional, substitution })
      - steps (array of strings, each step detailed and beginner-friendly)
      - prep_time (string, e.g. '15 min')
      - cook_time (string, e.g. '30 min')
      - total_time (string, e.g. '45 min')
      - servings (string, e.g. '4 servings')
      - tips (array of strings, e.g. 'Use fresh herbs for best flavor')
      Example:
      [
        {
          "title": "...",
          "description": "...",
          "ingredients": [
            { "name": "...", "amount": "...", "unit": "...", "optional": false, "substitution": "..." }
          ],
          "steps": ["...", "..."],
          "prep_time": "...",
          "cook_time": "...",
          "total_time": "...",
          "servings": "...",
          "tips": ["...", "..."]
        }
      ]
      No explanation, no markdown, no extra text, no code block, no comments, no headings, no preamble, no postscript.
      Make the steps very detailed and easy for a beginner. Include all necessary ingredients and mention substitutions where possible.
    `;
    const response = await openai.chat.completions.create({
      model: 'gpt-3.5-turbo',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 4000,
      temperature: 0.7,
    });
    const recipesRaw = response.choices[0].message.content;
    console.log('LLM raw output:', recipesRaw);
    let recipes;
    try {
      recipes = safeJsonParse(recipesRaw);
      console.log('Parsed recipes:', recipes);
      if (!Array.isArray(recipes) || recipes.length === 0) {
        return res.status(500).json({ error: 'Failed to parse recipes', raw: recipesRaw });
      }
    } catch (e) {
      console.error('Failed to parse recipes:', e);
      recipes = [];
    }
    for (const recipe of recipes) {
      recipe.image = await generateRecipeImage(recipe.title, recipe.description);
    }
    res.json({ recipes });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Recipe generation by ingredients (returns multiple recipes with images)
app.post('/api/recipes/generateByIngredients', async (req, res) => {
  const { ingredients } = req.body;
  try {
    const prompt = `
      Return ONLY a valid JSON array of 8 recipes using ONLY these ingredients: ${ingredients.join(", ")}.
      Each recipe must have:
      - title (string)
      - description (string, 1-2 sentences about the dish)
      - ingredients (array of objects: { name, amount, unit, optional, substitution })
      - steps (array of strings, each step detailed and beginner-friendly)
      - prep_time (string, e.g. '15 min')
      - cook_time (string, e.g. '30 min')
      - total_time (string, e.g. '45 min')
      - servings (string, e.g. '4 servings')
      - tips (array of strings, e.g. 'Use fresh herbs for best flavor')
      Example:
      [
        {
          "title": "...",
          "description": "...",
          "ingredients": [
            { "name": "...", "amount": "...", "unit": "...", "optional": false, "substitution": "..." }
          ],
          "steps": ["...", "..."],
          "prep_time": "...",
          "cook_time": "...",
          "total_time": "...",
          "servings": "...",
          "tips": ["...", "..."]
        }
      ]
      No explanation, no markdown, no extra text, no code block, no comments, no headings, no preamble, no postscript.
      Make the steps very detailed and easy for a beginner. Include all necessary ingredients and mention substitutions where possible.
    `;
    const response = await openai.chat.completions.create({
      model: 'gpt-3.5-turbo',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 4000,
      temperature: 0.7,
    });
    const recipesRaw = response.choices[0].message.content;
    console.log('LLM raw output:', recipesRaw);
    let recipes;
    try {
      recipes = safeJsonParse(recipesRaw);
      console.log('Parsed recipes:', recipes);
      if (!Array.isArray(recipes) || recipes.length === 0) {
        return res.status(500).json({ error: 'Failed to parse recipes', raw: recipesRaw });
      }
    } catch (e) {
      console.error('Failed to parse recipes:', e);
      recipes = [];
    }
    for (const recipe of recipes) {
      recipe.image = await generateRecipeImage(recipe.title, recipe.description);
    }
    res.json({ recipes });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// AI-powered Meal Planning Endpoint
app.post('/api/mealplan/generate', async (req, res) => {
  const { goals, days, preferences } = req.body;
  try {
    const prompt = `Create a meal plan for ${days} days. Goals: ${goals}. Preferences: ${preferences}. Format as a list by day.`;
    const response = await openai.chat.completions.create({
      model: 'gpt-3.5-turbo',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 800,
      temperature: 0.7,
    });
    res.json({ mealPlan: response.choices[0].message.content });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Conversational Assistant Endpoint
app.post('/api/assistant/message', async (req, res) => {
  const { messages } = req.body;
  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-3.5-turbo',
      messages,
      max_tokens: 300,
      temperature: 0.8,
    });
    res.json({ reply: response.choices[0].message.content });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ElevenLabs Text-to-Speech (TTS) Endpoint
app.post('/api/voice/tts', async (req, res) => {
  const { text, voice = 'Rachel', model = 'eleven_monolingual_v1' } = req.body;
  try {
    const response = await axios({
      method: 'POST',
      url: `https://api.elevenlabs.io/v1/text-to-speech/${voice}`,
      headers: {
        'xi-api-key': process.env.ELEVENLABS_API_KEY,
        'Content-Type': 'application/json',
      },
      data: {
        text,
        model_id: model,
      },
      responseType: 'arraybuffer',
    });
    // Return audio as base64 for frontend to play
    const audioBase64 = Buffer.from(response.data, 'binary').toString('base64');
    res.json({ audioBase64 });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ElevenLabs Speech-to-Text (STT) Endpoint
app.post('/api/voice/stt', async (req, res) => {
  // Expects audio file as base64 in req.body.audioBase64
  const { audioBase64, model = 'whisper-1' } = req.body;
  try {
    const audioBuffer = Buffer.from(audioBase64, 'base64');
    const formData = new FormData();
    formData.append('file', audioBuffer, { filename: 'audio.wav', contentType: 'audio/wav' });
    formData.append('model', model);
    const response = await axios.post('https://api.elevenlabs.io/v1/speech-to-text', formData, {
      headers: {
        ...formData.getHeaders(),
        'xi-api-key': process.env.ELEVENLABS_API_KEY,
      },
    });
    res.json({ transcript: response.data.text });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// LiveKit Token Generation Endpoint
app.post('/api/livekit/token', async (req, res) => {
  const { userId, roomName } = req.body;
  try {
    const token = new AccessToken(
      process.env.LIVEKIT_API_KEY,
      process.env.LIVEKIT_API_SECRET,
      {
        identity: userId,
        ttl: 60 * 60, // 1 hour
      }
    );
    token.addGrant({ roomJoin: true, room: roomName });
    res.json({ token: token.toJwt() });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Social Features Endpoints (mock)
app.post('/api/social/like', (req, res) => res.json({ success: true }));
app.post('/api/social/comment', (req, res) => res.json({ success: true, commentId: 'mock-comment-id' }));
app.post('/api/social/follow', (req, res) => res.json({ success: true }));
app.get('/api/social/notifications', (req, res) => res.json({ notifications: [] }));
app.get('/api/social/achievements', (req, res) => res.json({ achievements: [] }));
app.get('/api/social/leaderboard', (req, res) => res.json({ leaderboard: [] }));

// In-memory storage for cookbook
let cookbookFolders = [];
let cookbookRecipes = [];

// Folders API
app.get('/api/cookbook/folders', (req, res) => {
  res.json({ folders: cookbookFolders });
});

app.post('/api/cookbook/folders', (req, res) => {
  const { name, icon, color } = req.body;
  const folder = { id: Date.now().toString(), name, icon, color };
  cookbookFolders.push(folder);
  res.json({ folder });
});

app.put('/api/cookbook/folders/:id', (req, res) => {
  const { id } = req.params;
  const { name, icon, color } = req.body;
  const folder = cookbookFolders.find(f => f.id === id);
  if (!folder) return res.status(404).json({ error: 'Folder not found' });
  folder.name = name ?? folder.name;
  folder.icon = icon ?? folder.icon;
  folder.color = color ?? folder.color;
  res.json({ folder });
});

app.delete('/api/cookbook/folders/:id', (req, res) => {
  const { id } = req.params;
  cookbookFolders = cookbookFolders.filter(f => f.id !== id);
  cookbookRecipes = cookbookRecipes.filter(r => r.folderId !== id);
  res.json({ success: true });
});

// Recipes API
app.get('/api/cookbook/folders/:id/recipes', (req, res) => {
  const { id } = req.params;
  const recipes = cookbookRecipes.filter(r => r.folderId === id);
  res.json({ recipes });
});

app.post('/api/cookbook/folders/:id/recipes', (req, res) => {
  const { id } = req.params;
  const { title, description, ingredients, steps, tags, images } = req.body;
  const recipe = { id: Date.now().toString(), folderId: id, title, description, ingredients, steps, tags, images };
  cookbookRecipes.push(recipe);
  res.json({ recipe });
});

app.put('/api/cookbook/recipes/:id', (req, res) => {
  const { id } = req.params;
  const { title, description, ingredients, steps, tags, images } = req.body;
  const recipe = cookbookRecipes.find(r => r.id === id);
  if (!recipe) return res.status(404).json({ error: 'Recipe not found' });
  recipe.title = title ?? recipe.title;
  recipe.description = description ?? recipe.description;
  recipe.ingredients = ingredients ?? recipe.ingredients;
  recipe.steps = steps ?? recipe.steps;
  recipe.tags = tags ?? recipe.tags;
  recipe.images = images ?? recipe.images;
  res.json({ recipe });
});

app.delete('/api/cookbook/recipes/:id', (req, res) => {
  const { id } = req.params;
  cookbookRecipes = cookbookRecipes.filter(r => r.id !== id);
  res.json({ success: true });
});

const PORT = process.env.PORT || 5555;
app.listen(PORT, () => {
  console.log(`Backend server running on port ${PORT}`);
}); 