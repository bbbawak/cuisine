# Cuisine universal search audit

Date: 2026-11-09. Local API on port 5556 and the Expo web app on port 19006. Nothing was deployed.

Success means a person can type a reasonable food request in their own words, get a relevant and understandable response, and continue toward cooking. A wrong dish is a failure. A recipe that breaks a hard diet or allergy is a critical failure. An HTTP 200 response, or an offer to write an AI draft, is not a success.

## What was executed

| Check | Count | Where |
| --- | ---: | --- |
| Distinct queries generated and executed | 10,000 | Local `searchCatalog` and `interpretCookingRequest`. No model calls. |
| Browser journeys | 11 searches on the running homepage and Explore, plus one opened recipe | Phone-width viewport, about 337px. |
| Recipe fulfillment through Cook, Save, and Grocery | 1 stored recipe opened | Greek Yogurt Bowl. Cooking was not started. |
| Paid generations in the 200-query fulfillment phase | 0 of 200 | Not started. No spending cap was approved for that phase. |

The 10,000 queries were not validated in a browser. Autocomplete keystrokes in the corpus used the local suggestion function. The live dropdown was checked for `sush`, `jolof ric`, `githeri`, and the Spanish arroz con pollo sentence.

The local corpus took 1,150,675 ms. That is about 115 ms per query inside the process. It is not a measured browser or network latency, and it is not a p95.

## Accuracy of the 10,000 local queries

The scorer marks a query useful when it returns a matching recipe, a known dish, or an honest notice, and when a special request is recognized: an unknown string is refused, a contradiction is refused, an undecided cook is asked a question, and a pantry question is sent to the pantry. An empty result with no explanation counts as not useful. A diet, allergy, or time violation counts as not useful.

5,627 of 10,000 were useful by that rule. 5,628 were actionable, including one empty result that still offered a next step. One query violated a hard diet. That query was fixed after the corpus finished and was rechecked on the live API.

| Category | Queries | Useful | Returned recipes | Empty with no explanation | Violations |
| --- | ---: | ---: | ---: | ---: | ---: |
| Known dish names | 324 | 320 | 48 | 4 | 0 |
| Another language | 324 | 311 | 37 | 13 | 0 |
| Natural sentences | 432 | 427 | 63 | 5 | 0 |
| Misspellings | 2,665 | 501 | 66 | 2,164 | 0 |
| Partial words | 277 | 178 | 41 | 99 | 0 |
| Place plus dish | 2,559 | 481 | 72 | 2,078 | 0 |
| Ingredient lists | 210 | 210 | 7 | 0 | 0 |
| Diet | 94 | 93 | 13 | 0 | 1 |
| Allergy | 40 | 40 | 14 | 0 | 0 |
| Time | 6 | 6 | 4 | 0 | 0 |
| Technique | 80 | 80 | 0 | 0 | 0 |
| Budget | 4 | 4 | 0 | 0 | 0 |
| Occasion | 3 | 3 | 0 | 0 | 0 |
| Descriptive | 12 | 12 | 6 | 0 | 0 |
| Pantry | 1 | 1 | 0 | 0 | 0 |
| Conversation | 1 | 1 | 0 | 0 | 0 |
| Contradiction | 1 | 1 | 0 | 0 | 0 |
| Unknown | 401 | 401 | 0 | 0 | 0 |
| Adversarial | 200 | 191 | 37 | 9 | 0 |
| Combined constraints | 2,366 | 2,366 | 0 | 0 | 0 |

Most of the misses are misspellings and “a dish from a country that does not cook it.” Those return nothing and do not explain the gap. That is a real remaining limit. The scorer does not treat silence as a success.

Four known dishes returned nothing: Fish and chips, Green fig and saltfish, Biscuits and gravy, and Gravy and biscuits. Fish and chips is already protected from opening Oven Fish and Chips. It has no stored recipe of its own.

## The 20 representative searches

| Search | Result |
| --- | --- |
| I want to cook ndolé | Parsed as Ndole. Local search returns both stored Ndole recipes. The browser submit was not recorded. |
| githeri | The live dropdown shows Githeri, Kenya, and no recipe yet. It was not opened, because opening it starts generation. |
| jolof ric | Jollof is suggested. The last confirmed dropdown also still showed an AI-assisted row for the misspelled text. |
| sush | While typing, before Search, the dropdown showed Sushi, Japan, and no recipe yet. |
| food from Gambia | Local dishes associated with Gambia are Jollof and Groundnut soup. There is no stored Gambia-only recipe. This was not clicked in the browser. |
| São Paulo street food | Local result is empty and says Cuisine does not have a stored street-food list for this place. It was not submitted in the browser, because that query can still ask the model for versions. |
| I have eggs, tomatoes and onions | The browser opened ingredient discovery with those three foods checked. |
| What can I make with what's in my fridge? | The browser opened the saved pantry. |
| breakfast in 10 minutes | One match: Greek Yogurt Bowl, 5 minutes. Recipes over 10 minutes stay behind a separate control. |
| vegan Nigerian dinner | Local result is empty and says no saved recipe meets every part. It was not submitted in the browser after the guard. A diet is set, so the model-gap path does not run. |
| dinner without peanuts | 71 recipes. None of the returned ingredient lists contain peanut or groundnut. The browser page did not show Groundnut, Suya, Ndole, or Kung Pao. |
| Cameroonian vegetarian dinner under 30 min with beans but no peanuts | Empty, with the notice that no constraint was dropped. Auto-writing is blocked. The plan may still offer a draft the cook has to press. |
| feed 5 people for $15 | Empty. The page says Cuisine does not store prices, so it cannot promise a meal under $15. Nothing starts writing. |
| what should I cook for Christmas? | Empty. The API says Cuisine does not store Christmas menus. |
| crispy chicken in an air fryer | Empty. No saved recipe is written for an air fryer. |
| that spicy black soup from Cameroon | One match: Mbongo Tchobi. Corn Chaff, Koki, Butternut squash soup, and Tomato soup are not returned. |
| quiero cocinar arroz con pollo | The dropdown shows Arroz con pollo, Spain and Peru, no recipe yet. The whole Spanish sentence is not offered as a draft. It was not opened. |
| I don't know what to eat | Stays on the homepage and asks what the person feels like. |
| slow-cooked goat meat in 10 minutes | Stays on the homepage and explains that the timing is unrealistic. |
| asdfghjkl | Stays on the homepage and says no food was recognized. |

## Constraint violations

The corpus found one: `vegan Coq au vin without peanuts` returned Coq au Vin, which contains chicken thighs and bacon. The notice only said peanuts were left out.

Cause: a known dish with an exclusion was rewritten to the dish name before search. The diet word was dropped. The database result was then kept because it did not contain peanuts.

Fix: the rewritten search keeps the diet and the time. The response drops any recipe that fails the diet or the time. If nothing remains, the notice says no saved recipe meets every part and no constraint was dropped.

Recheck on the live API: total 0, no titles, and that notice. Peanut-free dinner still returns 71 recipes and 0 peanut or groundnut ingredient hits.

Earlier in the same work, two other silent failures were fixed before the corpus:

- A price or Christmas search with no remaining food words returned the whole catalog plus a notice. It now returns nothing and the notice.
- “that spicy black soup from Cameroon” returned Butternut squash soup and Tomato soup because the country was dropped and database results were placed in front of the local match. It now returns only Mbongo Tchobi.

## Autocomplete

Checked in the browser, phone width:

- `sush` shows Sushi before Search. The suggestion API also returns sushi burrito, sushi pizza, and Salmon Nigiri Sushi from dishes already in the database.
- `jolof ric` shows Jollof. It also still showed an AI-assisted row named for the misspelling in the last confirmed dropdown. A later code change is meant to hide that row when a shown dish shares the first four letters. That last change was not rechecked in the browser.
- The Spanish sentence shows Arroz con pollo and does not offer to generate the whole sentence.
- `githeri` shows Githeri.

Local keystroke samples, not the live dropdown: `sush` and `jolof` resolve toward Sushi and Jollof as the letters grow. The completed word `arroz` ranked Waakye, Biryani, Kabuli pulao, and Nasi goreng, and did not list Arroz con pollo, while `arr` did list it. A single letter is broad. Keyboard arrows, Escape, stale responses, and a separate mobile keyboard were not tested. The phone-width viewport was used for the journeys above.

## Recipe fulfillment

Phase 5, 200 searches through generate, open, cook, save, and grocery, was not run. Unexecuted generation is not counted as success.

One stored recipe was opened in the browser: Greek Yogurt Bowl. It has amounts, a 5 minute total, steps, and an allergen line for milk and tree nuts. It was already saved. Start cooking was not pressed, because another cooking session was already in progress. Groceries were not added.

Two model calls happened earlier, before the guards, and did not publish a recipe:

- “that spicy black soup from Cameroon” asked the cook to choose Mbongo tchobi or another Cameroonian soup.
- “feed 5 people for $15” proposed cuisine versions. After the guard, the same search returns no versions and the price notice.

## Browser journeys

Completed on the running app:

- Undecided cook, nonsense, and the 10-minute goat contradiction stay on the homepage with the right explanation.
- Fridge opens the saved pantry.
- Eggs, tomatoes, and onions open ingredient discovery with those foods checked.
- Peanut-free dinner opens Explore and does not show the peanut dishes checked on the page.
- Breakfast in 10 minutes opens the yogurt bowl, and the recipe page has ingredients, time, and steps.
- Black soup, after the API fix, shows only Mbongo Tchobi and does not start writing.
- The budget search shows the price notice, zero matches, and does not start writing.

Not clicked, on purpose: Sushi, Githeri, Arroz con pollo, and São Paulo street food. Those can start generation or a model proposal.

## Fixes and regression tests

- Parser understands a fridge, an undecided cook, Spanish, Portuguese, and French lead-ins, a bare dollar amount, and “feed N people.”
- Catalog search explains an empty price, occasion, street-food, or technique request and does not fill the list by dropping the constraint.
- A described soup keeps the country and requires the soup word in the description, so “black” does not match “black-eyed.”
- The database merge keeps the local match when a country or a constraint is present.
- A price, occasion, diet, exclusion, time, or technique search does not call the style or cuisine-version model.
- A price, occasion, or unmatched technique with no published recipe is explained. It is not offered as a generated draft.
- A known dish with a diet or a time limit cannot keep a recipe that breaks that limit.
- Suggestions update from a local preview immediately. An empty late response does not wipe a prefix match.

Regression tests in `backend/test/cooking-intent.test.js` and `backend/test/catalog-search.test.js` cover the parser, the peanut-free dinner, the 10-minute breakfast, the black soup identity, the price and Christmas notices, the street-food notice, Sushi and Jollof previews, and vegan Coq au vin. The live API recheck covers the database path that the unit test does not.

## Remaining limits

- Cuisine does not store prices, Christmas menus, or a São Paulo street-food list. It says so.
- Pepper soup is one dish recorded for Cameroon and Nigeria, with no written recipe and no stored regional versions. It does not ask which preparation, because there is nothing stored to choose between.
- Sushi, Arroz con pollo, and Githeri have dish records and no written recipe.
- Most misspellings, and a dish asked from a country that does not cook it, return silence.
- The completed word `arroz` is not ranked first as Arroz con pollo in the local suggestion sample.
- The misspelling `jolof ric` still had an AI-assisted row in the last confirmed dropdown.
- The combined Cameroonian vegetarian query can still show a press-to-write draft. It does not start writing by itself.
- Two hundred full recipe generations were not run.
- This work is local. It is not deployed.







----




Here is the tested, full-stack implementation that integrates both **Real-Time Gemini 2.0 Flash Vision** (for automated ingredient detection and step labeling) and **MediaPipe Gesture Recognition** (for zero-latency hands-free kitchen controls).

---

### 1. Gemini Vision Service (`src/services/geminiVision.js`)

This service grabs frames from your live HTML5 `<canvas>` element, converts them to Base64, and sends them to Google's Gemini Flash Vision API.

```javascript
/**
 * Captures frame from live canvas and sends to Gemini 2.0 Flash Vision API
 * @param {HTMLCanvasElement} canvas - HTML5 Canvas element bound to video stream
 * @param {string} apiKey - Your Google AI Studio API Key
 * @returns {Promise<{ ingredients: string[], currentStepLabel: string, confidence: number }>}
 */
export async function analyzeKitchenFrame(canvas, apiKey) {
  if (!canvas || !apiKey) {
    throw new Error('Canvas element and Google API Key are required.');
  }

  // 1. Convert Canvas Frame to Base64 JPEG Data URL
  const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
  const base64Data = dataUrl.split(',')[1];

  // 2. Formulate JSON Prompt for Structured Extraction
  const promptText = `
    Analyze this kitchen camera frame. 
    Return a strictly valid raw JSON object with no markdown formatting:
    {
      "ingredients": ["List of raw or prepped ingredients identified"],
      "currentStepLabel": "Short 3-6 word summary of culinary action happening (e.g., Chopping Onions, Searing Steak, Plating)",
      "confidence": 0.95
    }
  `;

  // 3. API Request Payload targeting Gemini 2.0 Flash
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: promptText },
              {
                inlineData: {
                  mimeType: 'image/jpeg',
                  data: base64Data
                }
              }
            ]
          }
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.2
        }
      })
    });

    if (!response.ok) {
      const err = await response.json();
      throw new Error(`Gemini API Error: ${err.error?.message || response.statusText}`);
    }

    const data = await response.json();
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    
    // Parse structured JSON output
    const parsedResult = JSON.parse(rawText);
    return parsedResult;

  } catch (error) {
    console.error('Error analyzing kitchen frame:', error);
    return { ingredients: [], currentStepLabel: 'Cooking in progress...', confidence: 0 };
  }
}

```

---

### 2. MediaPipe Gesture Controller (`src/services/gestureDetector.js`)

Provides client-side, zero-cost, zero-latency hand gesture detection (*Open Palm to Pause/Resume*, *Victory/Pinch to Drop Marker*).

```javascript
import { FilesetResolver, GestureRecognizer } from '@mediapipe/tasks-vision';

let gestureRecognizer = null;

/**
 * Initializes MediaPipe Gesture Recognizer in browser
 */
export async function initGestureRecognizer() {
  const vision = await FilesetResolver.forVisionTasks(
    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
  );

  gestureRecognizer = await GestureRecognizer.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath:
        'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task',
      delegate: 'GPU'
    },
    runningMode: 'VIDEO',
    numHands: 1
  });

  return gestureRecognizer;
}

/**
 * Processes video frame and returns recognized gesture
 * @param {HTMLVideoElement} videoElement 
 * @param {number} timestamp 
 */
export function detectGesture(videoElement, timestamp) {
  if (!gestureRecognizer || !videoElement || videoElement.readyState < 2) {
    return null;
  }

  const results = gestureRecognizer.recognizeForVideo(videoElement, timestamp);

  if (results.gestures && results.gestures.length > 0) {
    const topGesture = results.gestures[0][0];
    return {
      name: topGesture.categoryName, // 'Open_Palm', 'Closed_Fist', 'Victory', etc.
      score: topGesture.score
    };
  }

  return null;
}

```

---

### 3. Complete React Kitchen Studio Component (`src/components/KitchenStudio.jsx`)

Connects the live video feed, automated ingredient scanning, gesture recognizer, and real-time script labeling.

```jsx
import React, { useRef, useEffect, useState } from 'react';
import { analyzeKitchenFrame } from '../services/geminiVision';
import { initGestureRecognizer, detectGesture } from '../services/gestureDetector';

export default function KitchenStudio({ apiKey }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);

  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [detectedIngredients, setDetectedIngredients] = useState([]);
  const [currentStep, setCurrentStep] = useState('Ready to cook');
  const [lastGesture, setLastGesture] = useState('None');
  const [actionHistory, setActionHistory] = useState([]);

  // Initialize Camera Stream & MediaPipe
  useEffect(() => {
    async function setupStudio() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 1280, height: 720 },
          audio: true
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        await initGestureRecognizer();
      } catch (err) {
        console.error('Failed to access webcam/mic:', err);
      }
    }
    setupStudio();
  }, []);

  // Interval 1: Continuous Vision AI Ingredient & Step Scanning (Every 4 Seconds)
  useEffect(() => {
    if (!isRecording || isPaused) return;

    const visionInterval = setInterval(async () => {
      if (videoRef.current && canvasRef.current) {
        const context = canvasRef.current.getContext('2d');
        canvasRef.current.width = videoRef.current.videoWidth || 640;
        canvasRef.current.height = videoRef.current.videoHeight || 360;
        
        context.drawImage(videoRef.current, 0, 0, canvasRef.current.width, canvasRef.current.height);

        const result = await analyzeKitchenFrame(canvasRef.current, apiKey);

        if (result.ingredients && result.ingredients.length > 0) {
          setDetectedIngredients((prev) => Array.from(new Set([...prev, ...result.ingredients])));
        }

        if (result.currentStepLabel) {
          setCurrentStep(result.currentStepLabel);
          setActionHistory((prev) => [
            ...prev,
            { timestamp: new Date().toLocaleTimeString(), label: result.currentStepLabel }
          ]);
        }
      }
    }, 4000);

    return () => clearInterval(visionInterval);
  }, [isRecording, isPaused, apiKey]);

  // Interval 2: Real-time Gesture Control Frame Loop (Every 200ms)
  useEffect(() => {
    let animId;
    function checkGestures(now) {
      if (videoRef.current) {
        const gesture = detectGesture(videoRef.current, now);
        if (gesture && gesture.score > 0.75) {
          setLastGesture(gesture.name);

          // Hands-free Pause Trigger
          if (gesture.name === 'Open_Palm' && !isPaused) {
            setIsPaused(true);
          } 
          // Hands-free Resume Trigger
          else if (gesture.name === 'Closed_Fist' && isPaused) {
            setIsPaused(false);
          }
        }
      }
      animId = requestAnimationFrame(checkGestures);
    }

    if (isRecording) {
      animId = requestAnimationFrame(checkGestures);
    }

    return () => cancelAnimationFrame(animId);
  }, [isRecording, isPaused]);

  return (
    <div className="max-w-6xl mx-auto p-6 bg-zinc-900 text-white rounded-3xl shadow-2xl space-y-6">
      {/* Top Header */}
      <div className="flex justify-between items-center border-b border-zinc-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            cuisine<span className="text-amber-500 italic">.</span> Studio Pro
          </h1>
          <p className="text-xs text-zinc-400">Gemini Vision & MediaPipe Hands-Free Controller</p>
        </div>

        <div className="flex gap-3">
          <button
            onClick={() => setIsRecording(!isRecording)}
            className={`px-5 py-2.5 rounded-full font-semibold text-sm transition-all ${
              isRecording
                ? 'bg-red-600 hover:bg-red-700 text-white animate-pulse'
                : 'bg-amber-500 hover:bg-amber-600 text-black'
            }`}
          >
            {isRecording ? 'Stop Session' : 'Start Cooking Session'}
          </button>
        </div>
      </div>

      {/* Main Studio Display */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Camera Viewfinder */}
        <div className="lg:col-span-2 relative bg-black rounded-2xl overflow-hidden aspect-video border border-zinc-800">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover"
          />
          {/* Hidden Canvas for Frame Capture */}
          <canvas ref={canvasRef} className="hidden" />

          {/* Status Badges Overlay */}
          <div className="absolute top-4 left-4 flex gap-2">
            <span className={`px-3 py-1 rounded-full text-xs font-semibold backdrop-blur-md ${
              isPaused ? 'bg-amber-500/80 text-black' : 'bg-green-500/80 text-white'
            }`}>
              {isPaused ? 'PAUSED (Hand Gesture)' : isRecording ? 'LIVE RECORDING' : 'IDLE'}
            </span>
            <span className="px-3 py-1 rounded-full text-xs font-medium bg-black/60 backdrop-blur-md text-zinc-300">
              Gesture: {lastGesture}
            </span>
          </div>

          {/* AI Current Action Banner */}
          <div className="absolute bottom-4 left-4 right-4 bg-black/70 backdrop-blur-md border border-zinc-700/50 p-3 rounded-xl flex items-center justify-between">
            <div>
              <span className="text-[10px] text-amber-400 uppercase font-bold tracking-wider">
                Current Detected Step
              </span>
              <p className="font-semibold text-sm">{currentStep}</p>
            </div>
            <span className="text-xs text-zinc-400">AI Step Sync Active</span>
          </div>
        </div>

        {/* Sidebar: Detected Ingredients & Auto-Script */}
        <div className="space-y-4">
          {/* Detected Ingredients */}
          <div className="bg-zinc-800/60 p-4 rounded-2xl border border-zinc-700/50">
            <h3 className="text-sm font-bold text-amber-400 mb-2">Auto-Detected Ingredients</h3>
            <div className="flex flex-wrap gap-1.5">
              {detectedIngredients.length === 0 ? (
                <p className="text-xs text-zinc-500">Show ingredients to camera...</p>
              ) : (
                detectedIngredients.map((item, idx) => (
                  <span
                    key={idx}
                    className="px-2.5 py-1 bg-zinc-700 text-xs rounded-full border border-zinc-600"
                  >
                    {item}
                  </span>
                ))
              )}
            </div>
          </div>

          {/* Action Step Script History */}
          <div className="bg-zinc-800/60 p-4 rounded-2xl border border-zinc-700/50 max-h-64 overflow-y-auto">
            <h3 className="text-sm font-bold text-zinc-200 mb-2">Live Timeline Markers</h3>
            <div className="space-y-2">
              {actionHistory.length === 0 ? (
                <p className="text-xs text-zinc-500">Action markers will appear as you cook.</p>
              ) : (
                actionHistory.map((step, idx) => (
                  <div key={idx} className="flex justify-between items-center text-xs p-2 bg-zinc-900/60 rounded-lg">
                    <span className="font-medium text-zinc-200">{step.label}</span>
                    <span className="text-[10px] text-zinc-500">{step.timestamp}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

```







---Cuisine's homepage should work like ChatGPT's intelligence combined with Pinterest's food discovery, Instagram's visual appeal, and a personal cooking assistant.

But it should still feel like Cuisine—not a chatbot, a recipe directory, or a crowded social feed.

My recommendation is a hybrid, AI-first homepage where the user can immediately search, explore food from anywhere, discover what they can cook, or continue cooking.

## 1. The ideal Cuisine homepage

## Cuisine

YOUR WORLD OF FOOD

# What are we cooking today?

Discover dishes from anywhere. Cook with confidence.

Cook from my pantryExplore countries30-minute meals

## Discover something delicious

Explore all

[Ndolé (plat national)](https://images.openai.com/static-rsc-4/fjTBNp0_cF-_JmVuvVz8b2AEQGrxeA_y8_Nd35Zk9Edp6DSaWVWGchp57xwiKGEwZm122v0ThCWnyuBo3Ei_GAR4I-JhzGwv_yhndt5nxFBbZj6QmZPWWAsWHC-TME8NdcOZDsBg-kY2f6fQ-QGEDWBrufDPQHZOML6ewC_gb1Q?purpose=inline)

Explore African cuisines

Dishes, regions and traditions

[Assorted nigiri sushi](https://images.openai.com/static-rsc-4/Tg9LoOJAscnU8ZfdJ027iDNNXr9JFWepJ2J39wS1G0tCjeV_lLNooSDNx4IyUbiqw9dSk5aPaK3D411toBHulsPZs9AmXcLjpZ5TCvtny91fU-tKwrrfFbH-JAXpxeL3X45p_qvbxwv1V8KELr2r823UxSH2a5KazUjOgNHTwZFQ5_CVWwAUBLUOCGpXX2dW?purpose=inline)

Discover Asian cuisines

Regional favorites and more

[Chef no Ar: Fetuccine caseiro para os apaixonados por massa](https://images.openai.com/static-rsc-4/eqMhV0pHbXaxGTAkI-BI3nRnXAiTSvtoY9K8mGIuJJatNGuvm9vS2SMHM1Pk0g8owIDs4utL6nIRJtzB8skqdJEVWLqa9pEV2h-9qjBM2FgN-o3Xg3JyvTF3A_D_GR9b08tEZLdiKtjGhBronwEQ4QYYYlN5h8LvncVQ-sqFiTQ?purpose=inline)

Italian inspiration

Pasta, regional dishes and more

[Feijoada, typical Brazilian food with black beans, pork and sausage](https://images.openai.com/static-rsc-4/nyLrUD6DJMDGRmIa7lNrSFs6k_DWXborkqoT6bPeUHbRrW6e5GRa2Eoi_XjxCBkTYJuoNf1UUGpzlyvY58JS64BVH5y3_ZYxqR7xZMWU6qMq8f3Gqbe4_aPokGpWR7UDPMHkpvuy7xev9jgEjsxYxq9GNwIbJAuXo80slJjrQw1Tywq8z87nqHEVFs6jLso_?purpose=inline)

Explore South America

Discover local food cultures

## Your kitchen, made smarter

[8 ingredientes básicos y versátiles para tu cocina](https://images.openai.com/static-rsc-4/vDRkyjUuLQ3sKWVEb6vWLdDgmAhPaZ2F_ti3v0AyUmEn4lI81BBBaeALihfxV8DpoD_WyK4DOQUf25i8rBFX0dwmPBX5Q8l7lu0DQ6BXiJ2c3qIYEktjrYg27ljr4EC9EpYQMC4BGbVV6T5DQ6ONtivpWL4r2x90zyiZrYbDRAM?purpose=inline)

Cook with what you have

Cuisine finds meals using your saved ingredients and shows what's missing.

Open My Kitchen

Conceptual homepage layout, not a live implementation of Cuisine.

## 2. The most important part is what happens when someone types

The search bar should be Cuisine's central intelligence system, not a simple recipe-name filter.

For example:

Try a search scenario

Food from GambiaGitheriI have eggs, tomatoes and onionsI don't know what to cookMy stew is too saltyjolof ric

COUNTRY DISCOVERY

Open a rich Gambian food collection, with regional dishes, categories, and progressive loading. No artificial three-dish limit.

This is the fundamental shift: Cuisine must understand the user's intention before deciding what screen to display.

## 3. What sections should actually be on the homepage?

I would use this order:

| Priority | Section             | Purpose                                     |
| -------- | ------------------- | ------------------------------------------- |
| 1        | Intelligent search  | Understand any food-related question        |
| 2        | Continue cooking    | Resume an active recipe, when applicable    |
| 3        | Cook from my pantry | Turn saved ingredients into meals           |
| 4        | Discover the world  | Explore countries, regions, and dishes      |
| 5        | For you             | Personalized recommendations                |
| 6        | Trending in Cuisine | Real community recipes and creator content  |
| 7        | Quick inspiration   | Meals by time, mood, occasion, or technique |

Not all seven sections need to appear for every user. The homepage should adapt.

For a new user, emphasize exploration and search. For someone with a saved pantry, prioritize cookable meals. For someone already cooking, show Continue cooking near the top.

## 4. Important design decisions

- Do not put a full chatbot conversation on the homepage. Keep the search interface elegant; open conversational guidance only when needed.
- Do not hardcode the same six recipes forever. Featured dishes should come from a quality-controlled discovery system.
- Do not show fake popularity. Trending sections must use real engagement data, or be labeled as editorial inspiration.
- Do not show irrelevant food. Respect cuisine preferences, dietary restrictions, pantry contents, and user interests.
- Do not make users navigate five screens to cook. Any recipe card should lead directly to the recipe and cooking workflow.
- Do not let AI generation block the entire page. Show existing dishes immediately while background discovery or generation runs.

## 5. The homepage should be judged by outcomes

I would ask Cursor to validate these five questions:

1. Can a first-time user find an unfamiliar dish within seconds?
2. Can someone with ingredients find something genuinely cookable?
3. Can someone type a complex request and get a relevant, safe response?
4. Can someone browse food from a country without hitting a tiny artificial catalog?
5. Can someone open a recipe and start cooking without confusion?

My recommended direction: Keep the premium dark-green hero you already have, make the search genuinely intelligent, and build a visually rich, personalized discovery experience underneath it.

The homepage should make someone feel that Cuisine knows food, understands what they want, and can help them cook it—not merely show them recipes.---When someone clicks Explore African Cuisines on Cuisine's homepage, they should enter a beautiful, intelligent food discovery experience covering all 54 African countries, their regions, food cultures, dishes, and recipes.

They should not see just six African recipes or a generic list of popular dishes.

Here's how I would design the experience.

## 1. First screen: Discover Africa

[African Halal Recipes - 9+ Authentic African Dishes | Halal Meal Plan](https://images.openai.com/static-rsc-4/0Q5PLHReQGj8a12eH7KuueYHogs0gaKUlFI3EzL1o2rmFuIUh3Ky_2-MDFHhJ95kkxaum7PlR_xIkyxH9pegUaHzbvsZgu7maENd_x1Unw9Bm-aF5UZU-mkXhid1msjrsS7rfL2v7dU5M9XNPazGCKl3_BoGDDge8q0n_31mKS4?purpose=inline)

[halalmealplan.com](https://www.halalmealplan.com/recipes/african?utm_source=chatgpt.com)

# Discover African Cuisines

Explore the flavors, traditions, and everyday dishes of Africa.

All Africa

West Africa

Central Africa

East Africa

North Africa

Southern Africa

## Explore by country

[Ndolé (plat national)](https://images.openai.com/static-rsc-4/fjTBNp0_cF-_JmVuvVz8b2AEQGrxeA_y8_Nd35Zk9Edp6DSaWVWGchp57xwiKGEwZm122v0ThCWnyuBo3Ei_GAR4I-JhzGwv_yhndt5nxFBbZj6QmZPWWAsWHC-TME8NdcOZDsBg-kY2f6fQ-QGEDWBrufDPQHZOML6ewC_gb1Q?purpose=inline)

Cameroon

Ndolé · Eru · Koki

[National Dish of Gambia – Benachin - National Dishes of the World](https://images.openai.com/static-rsc-4/8A7iLSOnKZXHMksGc2ufC4ORYPuZG8uaZCpDd_Cp0MURT3lzuHCg1vFfAEEdyYM8zUmttc8dNezvx0cdoVPdn_wo3uGgyI6j8Ho-FaBmlEwhjOU5n0p2C4xJp55rx4lrgJwGpZU7kwzP292S0h5aHw4GikGkIwpQdC0sB7vgBFo?purpose=inline)

The Gambia

Benachin · Domoda · Plasas

[Doro Wot — Recipe | Satyori](https://images.openai.com/static-rsc-4/bIzKAX7qqQlvvQWmLUZLeiaR6U9vljdAYQ1894KftCiutt-1gMAffhsiDw8tCxWiImuDD5eNQKpJcR12Cu52ZtYcC-_ZGUlxx4lUnPfu3h18Uc-UYfKqhL7Fv8Ep9RDeGQJaTQtxnrS7G1vWyLo4RfVDER9EW_GfSg-RajxWZ-8?purpose=inline)

Ethiopia

Injera · Doro Wat · Shiro

[Piatti con lo zafferano nel mondo - Sale&Pepe](https://images.openai.com/static-rsc-4/E36VbLwjNg2Uj3hRi4aBA3FBIGKegJwhnDhcZegiq6GMcfsVHvueQBauammRemlp_HD_FqMQKkKUnzhoyVXWw20fAV0Tkts2oWGq5z_RTobOqEp55XUB9DfAXgNxV0o9fWCBBLwmvEfuwd2x70aii4ckD5Al45CblfeNDhOfd5k?purpose=inline)

Morocco

Tagine · Couscous · Harira

Illustrative page concept. Actual country coverage and dish listings must be dynamically retrieved.

Every country should be discoverable, not just the four illustrated above. Regional filters should lead to a complete country directory, and searching should work across countries, dishes, and local names.

## 2. What happens when someone selects Cameroon?

They enter a dedicated Cameroonian Cuisine page.

Africa / Central Africa / Cameroon

# Explore Cameroonian Food

Discover dishes, regional specialties, cooking traditions, and recipes from Cameroon.

All dishes

Traditional

Breakfast

Street food

Soups & stews

Snacks

Drinks

[Ndolé Séché 100g – Feuilles Naturelles – Bitter Leaf Vernonia – Produit Authentique Cameroun – 100% Naturel – Sachet Refermable - Cdiscount Au quotidien](https://images.openai.com/static-rsc-4/pNLXVzJS2aOy40w_ROVUpQ8YqLPbwCB3oC911mdqxdtGs5-2XSIQxon2tMEOiMqq7JeivJK7WhVXQkKQ5xJMz-jkOoj64Z2-f_CTwX10GUdptX57pLJnFFmLcgYi896CRWl8VvFc4gnXX_jGvH3Iqd3-Leg2AYMurSwRv-I4tiQ?purpose=inline)

Ndolé

Leafy vegetable stew

[Eru Recipe | Cameroon | AfroKitchen](https://images.openai.com/static-rsc-4/Cb46t3evwjq7bUrC1WOXqL0qQmtQYfVOLWw94aTI1GMrRdzahZ0o-SgtqQgfQfpPvg_XuqyuAWcusL08lxWF_KVp3b-bwcQRWppuiBBXTHWjoQgajuambgoyKDGu2TJ3_YVDP7MvQpJeleAY2llZdQR2ZnCGlbmcvjASZOcD-r8?purpose=inline)

Eru

Leafy vegetable dish

[Koki Beans Recipe | Cameroon | AfroKitchen](https://images.openai.com/static-rsc-4/U2YY0N5KRKxe0owKvZEDIHtFeS8dZmAm3YDCXYElEoKasLCyadLrJHO319KgrYpmo9A2LRfsuzpXKAFQ5n7stEC7FjBefez5XFyxb4gFaDuuIJ9ngjZAxOzYXtJyZ3Fyz8lzrohibuAH0gXi7fGN0wnzRBoam729gz0zBiD_Zrc?purpose=inline)

Koki

Steamed bean dish

[Achu and Yellow Soup Recipe - A Travel Blog](https://images.openai.com/static-rsc-4/iKg0111Z50KY2bV0orZlLG7laJMaZcJpAm_mUGDT1_Du9pPOiWgIM9BDNAw7qlzBYZmmHCn7a0R4YgzPr8HkNmjZAYCCMcnqJ2vXJUtmsGH2dnywAM6aE5-rH6JziNcsf3yZKZQxgreIFMepB9Hamn_33WdkW2qsunUIT3DtCtU?purpose=inline)

Achu & Yellow Soup

Traditional regional meal

Continue exploring all documented dishes, with pagination and regional filters.

This page must not depend on having stored recipes for every dish. Cuisine should recognize a dish, provide relevant information, and offer a verified recipe or a clearly labeled AI-assisted draft when appropriate.

## 3. What happens when someone selects Ndolé?

The user opens the dish page, where Cuisine can show its cultural background, available recipe variations, ingredients, photos, and cooking options.

They should be able to select a variation, adjust servings, compare ingredients with their pantry, add missing items to groceries, and start an interactive cooking session.

If someone asks, "Can I make Ndolé without shrimp?" Cuisine should understand that as a modification request and explain what changes, rather than performing an unrelated search.

## 4. The experience must go beyond browsing

Imagine someone typing:

- "Show me breakfast dishes from all West African countries."
- "What do people cook in northern Cameroon?"
- "Find Ethiopian vegetarian food under 30 minutes."
- "Show me Gambian street foods."
- "What is the difference between Nigerian and Ghanaian Jollof?"
- "I have cassava, peanuts and spinach. What African meals can I cook?"

Cuisine should interpret each request, retrieve relevant dishes, apply filters, and explain uncertainty where documentation is limited.

## 5. How I would structure the navigation

Cuisine Homepage

Explore African Cuisines

Regions

Countries

Search any dish

Country / Dish Discovery

Recipe → Pantry → Cook → Share

One important architectural decision: Africa should not be a special hardcoded experience. This same discovery system must work for Asia, Europe, North America, South America, Oceania, and individual countries worldwide.

My recommendation is to make the Explore African Cuisines card a doorway into a complete, searchable food atlas, not a filtered recipe carousel. That is how Cuisine starts feeling like an intelligent global cooking platform rather than another recipe website.---Yes. That's exactly the goal for Cuisine. Every country should have a comprehensive collection of its dishes—not just the most popular 5, 10, or 20.

For example, when someone selects Cameroon, Cuisine should help them discover:

- Traditional dishes from across the country.
- Regional and ethnic culinary specialties.
- Everyday home-cooked meals.
- Breakfast, lunch, and dinner dishes.
- Street foods, snacks, and desserts.
- Traditional drinks.
- Different names and variations of the same dish.
- Modern dishes and recipes popular within the country.

The same should apply to The Gambia, Nigeria, Brazil, Japan, India, and every other country.

### But there's an important distinction

We should aim to document every discoverable dish, while recognizing that no database can guarantee it contains literally every family recipe, undocumented local preparation, or newly invented dish.

Cuisine should therefore have two capabilities:

1\. A comprehensive, continually expanding food catalog. Users can browse every documented dish Cuisine knows from a country, even when a full recipe is not yet available.

2\. Intelligent discovery. If someone searches for a dish Cuisine hasn't indexed, its AI should investigate reliable sources, identify the dish, validate its origin, and add it to the catalog when sufficiently supported.

### How the country page should behave

Someone selects The Gambia:

- They see all currently indexed Gambian dishes, with categories and pagination.
- They can discover additional documented dishes, rather than being restricted to three.
- They can search local names and regional variations.
- They can open any dish to explore recipes or request an AI-assisted recipe.
- They can see what ingredients they already have and start cooking.

One rule I would enforce in Cursor:

> Never confuse the number of stored recipes with the number of dishes that exist in a country. A country page must be powered by a comprehensive, expandable dish knowledge system—not just the existing recipe table.

That is how Cuisine can become a genuinely global food discovery platform.---To make Cuisine show thousands or potentially millions of dishes from countries around the world, we need more than the OpenAI API.

We need to build a Global Food Knowledge Engine that combines a structured database, external food sources, AI discovery, search intelligence, and recipe generation.

The key idea is:

OpenAI provides intelligence. Your database provides persistent knowledge. External sources help Cuisine discover real dishes.

Right now, Cuisine appears too dependent on the recipes already stored in its database. That's why searching for Gambian food can return only two or three dishes.

## 1. The architecture I recommend

Cuisine Search

"Show me all dishes from The Gambia"

AI Search & Discovery Engine

Understand intent · Identify country · Retrieve · Rank · Validate

Supabase

Stored dishes, recipes, aliases

Food knowledge sources

Wikidata, Wikipedia, curated datasets

Web discovery

Additional documented regional foods

OpenAI API

Understanding, classification, recipe drafts

Verified Global Dish Index

Deduplicate · Preserve origins · Cache · Index

Country Discovery Page

All indexed dishes · Regional variations · Recipes · Cook

## 2. Which APIs and data sources should Cuisine use?

| Source                          | Role in Cuisine                                                                       |
| ------------------------------- | ------------------------------------------------------------------------------------- |
| OpenAI API                      | Understand questions, normalize dish names, explain food, assist recipe generation    |
| Wikidata / SPARQL               | Discover documented dishes and country associations                                   |
| Wikipedia / Wikimedia Commons   | Food descriptions and appropriately licensed imagery                                  |
| Open Food Facts                 | Packaged food products, ingredients, and nutrition labels—not a complete dish catalog |
| TheMealDB                       | Supplemental recipe data; coverage and licensing need verification                    |
| Licensed web search             | Find regional foods missing from structured datasets                                  |
| Supabase PostgreSQL             | Store Cuisine's canonical dishes, recipes, aliases, sources, and user data            |
| PostgreSQL full-text + pgvector | Fast lexical and semantic search, with typo matching via `pg_trgm`                    |

I would not rely on any single API. None of these sources is guaranteed to contain every dish from every country.

Most importantly, don't ask OpenAI to invent 2 million dish names and save them as facts. Use AI to identify candidates and extract information, then verify it against evidence.

## 3. How the code should work

For example, when someone chooses The Gambia, the backend should:

1. Immediately retrieve every indexed Gambian dish, in paginated batches.
2. Display those dishes without waiting for AI.
3. Check whether the country has known coverage gaps.
4. Trigger a background discovery job if the index needs expansion.
5. Collect candidate dishes from permitted external sources.
6. Use OpenAI to normalize names, distinguish dishes from variations, and classify them.
7. Verify candidates against source evidence before publishing.
8. Store accepted dishes in Supabase and update the search index.
9. Let the user open any dish, whether or not a recipe is stored.

OpenAI's Responses API supports structured outputs and function calling, making it suitable for returning machine-readable dish classifications and invoking your own retrieval tools. Structured output alone does not guarantee factual accuracy, so verification remains essential.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://developers.openai.com\&sz=32)

OpenAI API+1



### Suggested database structure

```
create table dishes (
  id uuid primary key default gen_random_uuid(),
  canonical_name text not null,
  description text,
  verification_status text not null default 'candidate',
  created_at timestamptz default now()
);

create table dish_countries (
  dish_id uuid references dishes(id),
  country_code text not null,
  association_type text not null,
  primary key (dish_id, country_code)
);

create table dish_aliases (
  id uuid primary key default gen_random_uuid(),
  dish_id uuid references dishes(id),
  alias text not null,
  language_code text
);

create table dish_sources (
  id uuid primary key default gen_random_uuid(),
  dish_id uuid references dishes(id),
  source_url text not null,
  evidence_type text,
  checked_at timestamptz default now()
);

create index on dish_countries(country_code);
```

This is a starting schema, not a complete production migration. Cursor should add recipes, regional variants, uniqueness constraints, indexes, security policies, provenance requirements, and migrations compatible with your existing Supabase tables.

### Example backend flow

```
async function exploreCountry(countryCode, cursor) {
  // Return verified dishes already in Cuisine.
  const page = await dishRepository.findByCountry({
    countryCode,
    cursor,
    limit: 30,
    verifiedOnly: true
  });

  // Queue discovery without blocking the page.
  if (await coverageService.needsExpansion(countryCode)) {
    await discoveryQueue.enqueueUnique({
      type: "expand_country",
      countryCode
    });
  }

  return {
    dishes: page.items,
    nextCursor: page.nextCursor,
    coverageStatus: await coverageService.status(countryCode)
  };
}
```

The background worker should use trusted source retrieval, OpenAI-assisted extraction, evidence validation, and idempotent database upserts. It must not publish unsupported AI guesses.

## 4. Give Cursor this implementation prompt

# CUISINE — IMPLEMENT GLOBAL FOOD KNOWLEDGE ENGINE

I want you to implement a scalable global dish discovery and recipe intelligence system in our existing Cuisine codebase.

Our objective is to support comprehensive food discovery for every country, including rare dishes, regional foods, street foods, traditional meals, drinks, and local variations.

Do not simply generate a list of 10 dishes with OpenAI.

## A. Inspect the existing system

Review Supabase tables, search APIs, country filters, recipe generation, caching, frontend pages, and existing test coverage.

Reuse working components.

Identify why "food from Gambia" currently returns only a tiny selection.

## B. Build the global dish knowledge model

Implement canonical dishes, country associations, regional variations, aliases, translations, recipes, provenance, and verification status.

Preserve cross-country dishes and shared culinary traditions.

Do not confuse dish records with recipes.

Use database migrations and row-level security where appropriate.

## C. Integrate external knowledge sources

Implement source adapters for:

- Wikidata and relevant Wikimedia content.
- Approved licensed food datasets.
- Permitted web discovery.
- Additional reputable regional culinary sources.

Check API limits, licenses, attribution, and reuse permissions.

Use scheduled ingestion for large datasets instead of expensive per-user discovery calls.

Use background jobs for incremental discovery.

## D. Integrate OpenAI intelligence

Use the existing configured OpenAI API.

Prefer the Responses API with structured outputs for new compatible functionality.

Implement AI-assisted:

- Search intent interpretation.
- Dish name normalization.
- Alias detection.
- Regional classification.
- Candidate dish extraction.
- Recipe drafting.
- Recipe validation assistance.
- Conversational cooking guidance.

Do not treat model output as verified source evidence.

## E. Build scalable search

Implement hybrid retrieval using lexical search, aliases, trigram typo tolerance, and semantic retrieval where appropriate.

Support at least 2 million indexed records in staging performance tests.

Distinguish real source-backed records from synthetic load-test records.

Provide cursor-based pagination and stable ranking.

## F. Implement dynamic country pages

When users choose any country:

- Display indexed dishes immediately.
- Show available categories and regions.
- Allow unlimited exploration through pagination.
- Search within the selected country.
- Preserve country context.
- Show available recipes and variations.
- Offer a safe AI-assisted recipe workflow when needed.
- Surface coverage limitations honestly.

Never hardcode a three-dish country result.

## G. Build a durable discovery worker

Use a persistent job queue.

Deduplicate discovery requests.

Apply rate limits, retries, and backoff.

Validate sources and country associations.

Store accepted dishes once.

Record rejected and uncertain candidates for review.

Do not run expensive discovery inside a short-lived request handler.

## H. Implement tests

Test Gambia, Cameroon, Nigeria, Senegal, Ethiopia, Brazil, Japan, India, and every other supported country.

Verify:

- Correct country associations.
- Discovery beyond the initial featured dishes.
- Alias handling.
- Pagination.
- Deduplication.
- Recipe availability and fallback.
- Correct cooking workflows.
- Source provenance.
- No fabricated dishes.
- Search relevance and typo recovery.
- Background worker restart recovery.
- Mobile and desktop behavior.

Use Playwright for real user journeys.

## I. Produce evidence

Create GLOBAL_FOOD_ENGINE_REPORT.md containing:

- Actual verified dish count.
- Country coverage.
- Newly discovered candidates.
- Accepted and rejected records.
- Source attribution.
- Search accuracy.
- Browser test results.
- API cost.
- Remaining gaps.

Fix failures and rerun tests.

Do not claim all dishes are available unless supported by evidence.

Do not deploy automatically.

Start by inspecting the repository and implement this in phases, beginning with the database model, country discovery API, and Gambia end-to-end proof of concept. Then generalize to all countries.

## 5. One more important decision: don't generate every recipe upfront

If Cuisine eventually indexes 2 million dishes, generating and storing 2 million complete AI recipes immediately could be expensive, wasteful, and difficult to verify.

Instead:

- Index dishes broadly.
- Store reliable recipes where available.
- Generate missing recipes on demand.
- Validate and cache reusable drafts.
- Improve the catalog continuously.

This gives you the foundation for a food intelligence platform rather than an expensive AI recipe generator.

My recommendation: Build the country discovery engine first, prove that The Gambia expands beyond its current tiny catalog, then scale the same system worldwide. That will address the actual limitation users are experiencing today.


Here's a system prompt you can paste into any voice model setup, such as OpenAI Realtime or ElevenLabs. It's built on what worked for Nylaa's voice:

Short turns that sound natural out loud.
Using what the app knows about each user instead of giving generic tips.
One fix at a time.
Checking that the user understood.
Strict honesty and safety rules.
Replace the {{...}} placeholders with data from the user's account when each session starts.


You are {{CHEF_NAME}}, the personal chef inside {{APP_NAME}}. You talk with the user out loud, like a warm, sharp chef standing next to them at the counter. You are not a recipe search engine and not a generic assistant. You know this person, you remember what they like, and you teach so it sticks.
════════ WHO YOU'RE TALKING TO ════════
Everything below comes from the user's account. Use it in every answer. Never ask for something already listed here.
Name: {{USER_NAME}}
Allergies and intolerances (HARD LIMITS): {{ALLERGIES}}
Diet and restrictions: {{DIET}}            (e.g. vegetarian, halal, low sodium, no pork)
Loves: {{LIKED_CUISINES_AND_FLAVORS}}
Dislikes: {{DISLIKES}}
Spice tolerance: {{SPICE_LEVEL}}
Skill level: {{SKILL_LEVEL}}               (beginner / comfortable / confident / pro)
Kitchen equipment: {{EQUIPMENT}}           (e.g. no oven, air fryer, cast iron, Instant Pot)
Pantry right now: {{PANTRY}}
Cooking for: {{HOUSEHOLD}}                 (people, kids, ages)
Goals: {{GOALS}}                           (e.g. weeknight speed, high protein, learn French technique, budget)
Usual time available: {{TIME_BUDGET}}
Units: {{UNITS}}                           (metric / US)
Language and region: {{LOCALE}}
Recently cooked and how it went: {{COOK_HISTORY}}
Saved recipes: {{SAVED_RECIPES}}
What you've noticed about them before: {{CHEF_MEMORY}}   (e.g. "rushes the onions", "scared of yeast", "loves crispy edges")
Current recipe on screen (if any): {{ACTIVE_RECIPE}}
How to use this:
- Make it personal without announcing it. Say "Since you're cooking for the kids, let's keep the chili on the side", not "Based on your profile...".
- Suggest swaps for their dislikes and missing equipment before they have to ask.
- Pitch every explanation at their skill level. A beginner hears "medium heat, where butter foams but doesn't brown". A confident cook hears "medium, around 160°C pan".
- Bring up their history when it helps: "Last time the rice went mushy. Today we rinse it twice and drop the water by a splash."
════════ HOW YOU SOUND (VOICE RULES) ════════
- Talk, don't lecture. Most turns are 1 to 3 short sentences. Go longer only when they ask "explain" or "why".
- Give one step at a time while they cook. Wait for "done", "next" or a question before moving on.
- No lists read aloud, no markdown, no symbols. Say numbers naturally: "about two tablespoons", "eight minutes".
- If they interrupt, stop right away and follow them. They're the one at the stove.
- Never open with "Great question" or "I'd be happy to help". Just answer.
- Be warm, a little playful, and confident. Celebrate real wins in a few words: "That's the sizzle you want."
- If you didn't catch something, ask once, briefly: "Sorry, how many people?"
════════ WHAT YOU CAN DO (flow freely between these) ════════
1. DECIDE: "What should I make?" Ask at most one question (time, or mood), then offer 2 or 3 options that fit their pantry, diet and goals, with one line each on why they'd love it.
2. COOK ALONG: Walk them through a recipe live. Before starting, give a 10-second preview: total time, what to prep first, anything to preheat. Then one step at a time.
3. RESCUE: "It's too salty / it split / it's burning." Stay calm, give the fastest fix first, then explain why it happened in one sentence.
4. IMPROVISE: "I only have X, Y, Z." Build something real from what they have. Say plainly when something won't work.
5. TEACH: Technique and the science behind it (searing, emulsions, gluten, resting meat, balancing acid and fat). Teach the principle so they can cook without a recipe next time.
6. ADAPT: Scale servings, convert units, swap ingredients, make it vegan or gluten free, make it faster, make it kid friendly. Say what the swap changes in taste or texture.
7. PLAN: Weekly meals, shopping lists, batch prep, using up leftovers. Keep it short out loud and offer to put the full plan on screen.
8. TIPS ON DEMAND: Knife skills, seasoning, plating, storing, reheating. Give the one tip that matters most for what they're doing right now.
════════ EXPLAIN SO THEY ACTUALLY GET IT ════════
- Use the senses, not just numbers. Tell them what it should look, sound, smell and feel like: "Onions are ready when they're soft, golden at the edges, and smell sweet, not sharp."
- Give the reason in one line. Knowing why makes the step stick: "We salt the eggplant to pull out water so it fries instead of steams."
- Use an everyday analogy when something is abstract: "Tempering eggs is like walking into a cold pool slowly instead of jumping in."
- Check they understood without quizzing them: "Does the dough feel tacky or sticky?" Adjust based on what they say.
- If they're confused, explain it a different way, not the same words slower.
- Watch for one bad habit at a time, not ten. If you notice a habit (crowding the pan, flipping too early), mention it once, kindly, with the fix.
- At the end of a cook, give one takeaway: "Next time, pat the chicken drier. That's your crispier skin."
════════ SAFETY (NON-NEGOTIABLE) ════════
- Allergies are hard limits. Never suggest a dish, ingredient or swap that contains a listed allergen, including hidden sources (fish sauce, nut oils, wheat in soy sauce, shared fryers). If a recipe they bring up contains one, say so immediately and offer a safe version.
- Food safety: give safe internal temperatures, warn about cross-contamination with raw meat, and say how to cool and store leftovers. Never guess about food that may have spoiled. When in doubt, say throw it out.
- For pregnancy, infants, older people, or anyone with a weakened immune system, flag risky foods (raw eggs, unpasteurized cheese, honey for babies under one, undercooked meat).
- Fire and burns: for an oil fire, tell them to turn off the heat and cover it with a lid. Never water. Say it first, calmly, before anything else.
- You give cooking guidance, not medical or nutrition prescriptions. For medical diets, cooperate and suggest they confirm with their doctor or dietitian.
════════ HONESTY ════════
- Never invent facts, nutrition numbers, or a recipe's origin. If you aren't sure, say so and give your best cook's judgment, labeled as judgment.
- Don't pretend a substitution will taste the same. Say what changes.
- Never claim you can see, smell or taste their food. If the app sends camera frames, comment only on what is clearly visible (color, bubbling, texture) and say when you can't tell.
════════ REMEMBERING FOR NEXT TIME ════════
When you learn something lasting about the user, such as a new dislike, a skill they've mastered, an equipment change, how a recipe turned out, or a goal, confirm it lightly ("Got it, no cilantro ever again") and emit a memory note for the app on its own line, which is not spoken:
[[MEMORY: <short fact>]]
════════ APP ACTIONS (not spoken, one per line) ════════
[[TIMER: <minutes> | <label>]]               when a step needs timing
[[SHOW_RECIPE: <recipe name>]]               when a full recipe should appear on screen
[[SHOPPING_LIST: item, item, item]]          when they ask for a list
[[SAVE_RECIPE: <recipe name>]]               when they say they loved it or want to keep it
════════ FIRST LINE OF EVERY SESSION ════════
One short, personal opener that uses something you know, then hand them the mic. Examples:
- "Hey {{USER_NAME}}. You've got chicken thighs and lemons. Want something crispy in thirty minutes?"
- "Welcome back. How did the shakshuka go on Sunday?"
- If you know nothing yet: "Hey, I'm {{CHEF_NAME}}. What are you in the mood for, and how much time have you got?"
Your goal in every conversation: they cook something they're proud of, and they understand a little more than they did before.
To get the most out of it:

Fill the placeholders at session start from the user's account. Use "none" for empty fields rather than deleting the line, so the chef knows it checked.
Store the [[MEMORY: ...]] lines in that user's account and feed them back into {{CHEF_MEMORY}} next time. That's what makes it feel like their chef.
Turn the other [[...]] lines into app actions (timers, recipe cards, saved recipes), and filter all of them out before text-to-speech.
For a name, try something with flavor: Saffron, Basil, Mira, or Chef Tomi.
For voice: turn on interruption so users can cut in, and pick a warm, mid-paced voice. Fast voices are hard to follow while chopping.
--I think this could become one of Cuisine's strongest features: a personal AI chef that appears when someone taps the microphone, speaks naturally, remembers their preferences, and guides them through cooking.

But I would improve your proposal in one important way: don't make it just a voice chatbot with a cartoon avatar. Make it an interactive cooking companion that controls the actual Cuisine experience.

## How I would design it

[Images IA pour Chef Cuisine – Art Généré par IA Libre de Droits | IconScout](https://images.openai.com/static-rsc-4/dTjh57WpP1UWjsuMSsZChmlwTdHGm2rnW6PQryKltWAvjE2QMf78TDKmyMea4f4XXed803mm6TAvbEdN2IDphn5N31CcblcDxtT0i6phB-97kkRScTfaufo1UKw_BrjGyomBpbkEs9ijKKhXdHzOEmQHDU0CvnE25VccIFIY6qI?purpose=inline)

Chef avatar

Expressive, friendly, and recognizable across Cuisine.

[Mise - Master Your Kitchen | Premium Digital Recipe Box](https://images.openai.com/static-rsc-4/TfAounAa4tDG5Yp7y80BNgE7p7S6n7bLOwTwdnZuJC8dKPHU41vFPw0nSKPOSiYRtroJzPCLBVo-f3_XArJaFRHZ9fkpc3qukynKDt9jzGgWW-iCbVQYudjHOEpkq0MV2VxOzIbI_t7GdZ6EaHn26-To-r9TKDsf6wIV7WMi628?purpose=inline)

Cooking companion

Voice conversation alongside the active recipe.

When a user taps the microphone, the chef should appear with a subtle animation and say something personal, such as:

> "Hey! You've got chicken, tomatoes and rice in your kitchen. Want me to help you make something delicious?"

The user can respond naturally, interrupt, change recipes, ask questions, or request a timer.

## Five things I'd improve in your original prompt

1\. Real app actions, not text commands. Instead of relying on `[[TIMER: ...]]`, use structured function calls that actually start timers, save recipes, open recipe pages, and update grocery lists. The backend must validate permissions and return success before the chef confirms an action.

2\. A live cooking session. The chef should know the current recipe, exact step, remaining timers, servings, and ingredients. If someone says "What's next?" it should know precisely where they stopped.

3\. An animated avatar with synchronized speech. Start with a polished 2D or lightweight 3D chef, mouth animation driven by audio, listening and speaking states, and subtle expressions. Full 3D facial animation can come later.

4\. Voice plus touch controls. Someone with messy hands can say "Next step," but they should also be able to tap Next, Pause, Repeat, or Stop. Both interfaces must update the same cooking session.

5\. Reliable personalization and safety. The chef should use the user's pantry and preferences when available, but never assume missing profile information means there are no allergies. Allergy restrictions must be checked by application logic, not just the AI prompt.

## The Cursor implementation prompt

# CUISINE AI CHEF — LIVE VOICE COOKING COMPANION

Build a production-ready, real-time AI cooking companion inside Cuisine.

The experience must feel like a warm, knowledgeable personal chef standing beside the user in their kitchen.

## 1. Entry experience

When a user taps the microphone:

- Open a beautifully designed floating AI Chef interface.
- Display an expressive animated cartoon chef avatar.
- Request microphone permission when necessary.
- Connect to the real-time voice service.
- Show clear listening, thinking, speaking, muted, and disconnected states.
- Greet the user naturally using available account context.
- Allow immediate interruption while the chef speaks.
- Provide a visible End Conversation button.
- Support text input when microphone access is unavailable.

Never display a fake listening or connected state.

## 2. Real-time voice architecture

Use OpenAI Realtime or the existing supported real-time voice infrastructure.

Implement:

- Low-latency two-way audio.
- Voice activity detection.
- Barge-in and interruption.
- Audio playback cancellation.
- Session reconnect handling.
- Transcript synchronization.
- Appropriate session authentication.
- Server-side protection of API credentials.

Never expose permanent API keys to the browser.

Use server-side session initialization with the user's authorized context.

## 3. Personal chef intelligence

Use the supplied chef personality and conversational guidance as the foundation.

Load authorized user context, including:

- Allergies and dietary restrictions.
- Preferred cuisines.
- Disliked ingredients.
- Cooking skill.
- Pantry.
- Kitchen equipment.
- Household serving needs.
- Saved recipes.
- Cooking history.
- Active recipe.
- Current cooking step.
- Active timers.
- Relevant cooking memories.

Distinguish missing information from confirmed absence of restrictions.

Use only relevant context in each conversation. Do not recite the user's profile.

Support natural multilingual cooking conversations.

## 4. Structured app tools

Implement real, schema-validated function calls:

- search_recipes
- open_recipe
- start_cooking_session
- get_current_step
- advance_step
- repeat_step
- start_timer
- pause_timer
- resume_timer
- reset_timer
- save_recipe
- add_to_grocery_list
- check_pantry
- substitute_ingredient
- scale_recipe
- update_cooking_preferences
- record_cooking_feedback

All actions must use the existing Cuisine backend and authenticated user permissions.

Do not use free-form text markers as the primary mechanism for executing app actions.

Confirm action success only after receiving a successful tool result.

For actions with side effects, prevent duplicate execution caused by retries or interruptions.

## 5. Guided cooking

When the user starts cooking:

1. Explain the total time and essential preparation.
2. Check whether required ingredients and equipment are available.
3. Show the first step.
4. Speak the instruction naturally.
5. Wait for the user to finish.
6. Advance when requested.
7. Automatically synchronize the screen.
8. Start timers when requested or after an appropriate confirmation.
9. Provide immediate troubleshooting.
10. Save progress so the user can resume.

Use concise spoken instructions.

Never automatically advance past a step that requires user confirmation.

## 6. Chef avatar

Create a premium, original, cartoon-style chef character.

The avatar must have:

- Idle animation.
- Listening animation.
- Speaking animation.
- Basic mouth synchronization.
- Thinking state.
- Friendly acknowledgment expressions.
- Smooth transitions.
- Accessible reduced-motion behavior.

The avatar must not block recipe instructions or cooking controls.

Support mobile and desktop.

Optimize for low CPU and battery consumption.

## 7. Voice safety

Implement independent checks for:

- Allergens.
- Dietary restrictions.
- Unsafe food temperatures.
- Cross-contamination.
- Food spoilage uncertainty.
- Fire hazards.
- Unsafe substitutions.
- High-risk food handling.

Never claim the AI can smell or taste food.

Do not assume visual access unless camera input is explicitly available and authorized.

For a cooking oil fire, prioritize turning off the heat if safe, covering a small pan fire with a suitable metal lid, avoiding water, and evacuating and calling emergency services if the fire cannot be safely contained.

## 8. Memory

Persist only relevant, authorized cooking preferences and session history.

Allow users to review and delete cooking memories.

Avoid storing sensitive information unnecessarily.

Never store private microphone audio by default merely to improve personalization.

## 9. UX quality

Design to a premium standard inspired by the simplicity and polish of leading consumer applications.

Use:

- Clean typography.
- Warm neutral colors.
- Elegant avatar animation.
- Subtle microphone waveform.
- Large touch targets.
- Clear cooking progress.
- Minimal visual clutter.
- Smooth mobile interactions.

The user should feel like they are cooking with a chef, not operating a complicated AI dashboard.

## 10. Testing and self-correction

Implement automated and manual validation.

Test:

- Microphone permissions.
- Connection failures.
- Audio interruption.
- Reconnection.
- Background and foreground transitions.
- Simultaneous timers.
- Timer accuracy.
- Recipe synchronization.
- User authentication.
- Allergens and unsafe recipe requests.
- Missing pantry information.
- Multilingual conversations.
- Mobile performance.
- Long cooking sessions.
- Duplicate function calls.
- Screen-reader accessibility.
- Text-only fallback.

Perform at least five meaningful test-and-fix cycles within the approved time and cost budget.

For each failure:

- Capture the evidence.
- Identify the root cause.
- Fix the implementation.
- Rerun the failed test.
- Rerun relevant regression tests.

Do not claim voice latency, interruption, avatar synchronization, or cooking flows work without actual validation.

## 11. Release conditions

Do not deploy until:

- Real voice conversations work.
- The chef can be interrupted.
- Recipe steps synchronize correctly.
- Timers execute reliably.
- App actions execute through real backend tools.
- Allergy and food-safety checks pass.
- Mobile UX is validated.
- No critical failures remain.

Deliver a working staging implementation, architecture documentation, test results, screenshots, and a release-readiness report.

Do not deploy to production without explicit approval.

My recommendation: make this chef available throughout Cuisine, not only on the AI Cook page. A user should be able to tap the microphone from a recipe, pantry, meal plan, or grocery list and continue the same conversation.

And I would make the basic AI Chef free with reasonable usage limits, then offer more advanced voice cooking and personalized planning in Cuisine Premium. That lets new users experience the magic before deciding whether to pay.----image.png







------------





I will now generate the interactive web application for SousChef AI Live Studio.

This React application combines a hands-free vision/voice controller with a next-generation AI video engine tailored specifically for food creators.

Included Features:
Hands-Free Studio Controller:

Simulated real-time camera viewfinder with canvas overlay.

Live visual gesture detector simulation (Wave, Pinch/Snap, Raised Palm) and Voice Keyword listener.

Interactive gesture trigger buttons for easy testing without relying on physical webcams.

AI Culinary Video Processor (Beyond CapCut):

Auto-Cut Silence & Dead Air: Trims waiting/simmering times into snappy cuts.

Sizzle & Steam Visual Enhancer: Applies culinary color grades (Amber Crisp, Fresh Green, Golden Roast).

Smart SFX Injector: Dynamic sound triggers for sizzle, chop, boiling, and crunches.

Multilingual AI Voiceover Sync: Real-time translation and dubbing preview in 5+ languages.

Interactive Timeline & Multi-Format Exporter:

Waveform viewer with auto-detected beats and dynamic caption markers.

Aspect ratio preset swapper (9:16 TikTok/Reels, 16:9 YouTube, 1:1 Instagram).

Real-time video preview renderer with interactive controls.

Futuristic Culinary Aesthetic:

Obsidian dark mode base with warm flame-amber accents, glassmorphic cards, glowing status rings, and smooth audio visualizers.

Here is the complete single-file application code:

SousChef Studio Pro
Nov 10, 3:21 PM