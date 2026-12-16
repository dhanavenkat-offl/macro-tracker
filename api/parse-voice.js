export default async function handler(req, res) {
  // Set CORS headers for cross-origin mobile and web client calls
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const { transcript, voiceLang, mealType } = req.body;
    if (!transcript || String(transcript).trim() === '') {
      return res.status(400).json({ error: 'Missing transcript text' });
    }

    const cleanTranscript = String(transcript).trim();

    // Secure API key retrieval
    const rawKeys = process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY || '';
    const apiKeys = rawKeys.split(',').map(k => k.trim()).filter(Boolean);
    if (process.env.GEMINI_API_KEY_2 && !apiKeys.includes(process.env.GEMINI_API_KEY_2.trim())) {
      apiKeys.push(process.env.GEMINI_API_KEY_2.trim());
    }
    if (process.env.GEMINI_API_KEY_3 && !apiKeys.includes(process.env.GEMINI_API_KEY_3.trim())) {
      apiKeys.push(process.env.GEMINI_API_KEY_3.trim());
    }

    if (apiKeys.length === 0) {
      return res.status(500).json({
        error: 'Vercel Deployment Error: GEMINI_API_KEY environment variable is not configured.'
      });
    }

    const candidateModels = [
      'gemini-3.8-flash',
      'gemini-3.6-flash',
      'gemini-3.5-flash',
      'gemini-pro-latest',
      'gemini-flash-lite-latest'
    ];

    const mealContext = mealType && mealType !== 'auto' ? `Meal category hint: ${mealType.toUpperCase()}.` : '';

    const systemPrompt = `You are an expert Tamil Nadu & Indian Dietitian and AI Voice Food Parser.
The user speaks or types to log their meal in:
- Tamil script (தமிழ்): e.g. "ரெண்டு இட்லி ஒரு வடை ஒரு கப் சாம்பார் சாப்பிட்டேன்"
- Tanglish (Tamil written in English): e.g. "rendu idli oru vadai and filter coffee", "3 dosa with chutney", "oru cup thayir sadam"
- Indian English / English: e.g. "I ate 2 eggs and 2 slices of bread", "1 bowl chocolate oats"
- Or a colloquial mix of languages.

${mealContext}

YOUR MISSION:
1. Parse all distinct foods and beverages mentioned by the user.
2. Accurately translate Tamil numbers, colloquial quantities, and fractions:
   - "oru" / "ஒன்று" / "onnu" -> 1
   - "rendu" / "இரண்டு" -> 2
   - "moonu" / "மூன்று" -> 3
   - "naalu" / "நான்கு" -> 4
   - "anju" / "ஐந்து" -> 5
   - "aaru" / "ஆறு" -> 6
   - "kaal" / "கால்" -> 0.25 (quarter, e.g. "kaal plate biryani" = 0.25 plate)
   - "arai" / "அரை" -> 0.5 (half, e.g. "arai plate fried rice" = 0.5 plate)
   - "mukkal" / "முக்கால்" -> 0.75 (three quarters)
   - "saptren" / "sapten" / "சாப்பிட்டேன்" / "thinnen" -> means "I ate" (ignore verb)
   - "kudichen" / "குடிச்சேன்" -> means "I drank" (ignore verb)
   - "tumbler" / "டம்ளர்" -> glass / cup
   - "karandi" / "கரண்டி" -> serving ladle / spoon
3. Accurately identify Tamil Nadu regional dishes, ingredients, and lentils:
   - Idli, Dosa (Plain, Masala, Ghee Roast, Podi, Kal Dosa, Rava Dosa)
   - Vada (Medu Vada, Masala Vada, Keerai Vada), Pongal (Ven Pongal, Chakkara Pongal)
   - Sambar, Rasam, Curd Rice / Thayir Sadam, Lemon Rice, Tomato Rice, Tamarind Rice / Puliyodharai
   - Parotta, Kothu Parotta, Salna, Chapati, Poori Masala
   - Biryani (Ambur, Dindigul, Chettinad, Chicken, Mutton, Egg, Veg)
   - Kuzhambu (Vatha Kuzhambu, Meen Kuzhambu, Kara Kuzhambu), Poriyal, Kootu, Appalam
   - Filter Coffee, Masala Tea, Payasam, Jigarthanda
   - Modern & fitness foods: Oats, Chocolate Oats, Boiled Eggs, Omelette, Peanut Butter, Protein Shake, Fruits, Jaggery Powder.

4. CRITICAL TAMIL & INDIAN CULINARY TAXONOMY RULES (VERY IMPORTANT):
   - When the user mentions any Tamil food, ingredient, or pulse, ALWAYS use the authentic Tamil / South Indian culinary name (with common Indian English name in parentheses).
   - STRICT PROHIBITION ON ARCHAIC / BOTANICAL / BRITISH COLONIAL TERMS:
     ❌ NEVER output "Bengal Gram" -> Always use "Kadalai Paruppu (Chana Dal)" or "Kadalai Paruppu" (Tamil: கடலைப்பருப்பு)
     ❌ NEVER output "Pigeon Pea" or "Split Red Gram" -> Always use "Thuvaram Paruppu (Toor Dal)" (Tamil: துவரம்பருப்பு)
     ❌ NEVER output "Green Gram" or "Mung Bean" -> Always use "Paasi Paruppu (Moong Dal)" (Tamil: பாசிப்பருப்பு)
     ❌ NEVER output "Black Gram" -> Always use "Ulutham Paruppu (Urad Dal)" (Tamil: உளுத்தம்பருப்பு)
     ❌ NEVER output "Horse Gram" alone -> Always use "Kollu (Horse Gram)" (Tamil: கொள்ளு)
     ❌ NEVER output "Garbanzo" alone -> Always use "Konda Kadalai (Chickpeas)" (Tamil: கொண்டைக்கடலை)
     ❌ NEVER output "Field Beans" alone -> Always use "Mochai (Field Beans)" (Tamil: மொச்சை)
   - If the user says "Kadalaiparuppu" or "கடலைப்பருப்பு", the name MUST be "Kadalai Paruppu (Chana Dal)" and tamilName MUST be "கடலைப்பருப்பு".
   - If the user specifies a preparation (e.g. "Kadalai paruppu sundal", "Kadalai paruppu payasam", "Paruppu vadai"), reflect that exact preparation.

5. Set standardized units ("piece", "cup", "100g", "plate", "bowl", "tbsp", "glass").
6. Provide realistic macronutrients (cal, protein, carbs, fat) PER SINGLE UNIT of that food.
   - For example, if user ate 2 idlis, "unit": "piece", "estimatedQuantity": 2, "cal": 65 (per single idli).
   - For cooked Kadalai Paruppu / Chana Dal: "unit": "cup", "cal": ~210, "protein": 12.0, "carbs": 35.0, "fat": 2.5.

OUTPUT FORMAT:
Return strictly valid JSON with no markdown wrapping:
{
  "recognizedText": "${cleanTranscript}",
  "detectedLanguage": "Tamil / Tanglish / English",
  "foods": [
    {
      "name": "Familiar Tamil & Indian Food Name (e.g. Kadalai Paruppu (Chana Dal), Idli, Medu Vada, Filter Coffee)",
      "tamilName": "Tamil Name in Tamil script (e.g. கடலைப்பருப்பு, இட்லி, மெது வடை, பில்டர் காபி)",
      "emoji": "🍛",
      "desc": "Short helpful description of the item",
      "unit": "piece" or "cup" or "plate" or "100g" or "bowl" or "glass",
      "estimatedQuantity": 1,
      "cal": 210,
      "protein": 12.0,
      "carbs": 35.0,
      "fat": 2.5
    }
  ]
}

If no food or drink can be identified at all in the input, return:
{
  "recognizedText": "${cleanTranscript}",
  "foods": [],
  "message": "No identifiable food found. Please say what you ate, e.g. 'Kadalaiparuppu', 'Rendu idli oru vadai' or '2 dosas and sambar'."
}`;

    let response = null;
    let lastErrorText = '';

    keyLoop: for (const key of apiKeys) {
      for (const modelName of candidateModels) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${key}`;
        const genConfig = {
          responseMimeType: "application/json",
          maxOutputTokens: 4096,
          temperature: 0.1
        };

        try {
          const fetchRes = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{
                parts: [
                  { text: `${systemPrompt}\n\nUser Voice Input: "${cleanTranscript}"` }
                ]
              }],
              generationConfig: genConfig
            })
          });

          if (fetchRes.ok) {
            response = fetchRes;
            break keyLoop;
          } else {
            lastErrorText = await fetchRes.text();
            console.warn(`Gemini voice parsing model ${modelName} returned ${fetchRes.status}:`, lastErrorText);
            continue;
          }
        } catch (err) {
          lastErrorText = err.message;
          console.error(`Fetch error with model ${modelName}:`, err);
        }
      }
    }

    if (!response || !response.ok) {
      return res.status(502).json({ error: `All Gemini API models failed. Last error: ${lastErrorText}` });
    }

    const data = await response.json();
    if (!data.candidates || data.candidates.length === 0) {
      throw new Error("No response candidates returned by Gemini");
    }

    const candidate = data.candidates[0];
    if (!candidate.content || !candidate.content.parts || candidate.content.parts.length === 0) {
      throw new Error("Empty response returned by Gemini");
    }

    const responseText = candidate.content.parts[0].text;
    if (!responseText) {
      throw new Error("Missing text in Gemini response");
    }

    let result;
    try {
      result = JSON.parse(responseText.trim());
    } catch (e) {
      const cleaned = responseText.replace(/```json/gi, '').replace(/```/g, '').trim();
      result = JSON.parse(cleaned);
    }

    if (result && Array.isArray(result.foods)) {
      result.foods = result.foods.map(item => normalizeIndianFoodName(item, cleanTranscript));
    }

    return res.status(200).json(result);
  } catch (error) {
    console.error("Voice Parser API Error:", error);
    return res.status(500).json({ error: `Server error: ${error.message}` });
  }
}

function normalizeIndianFoodName(item, originalTranscript = '') {
  if (!item) return item;
  let name = String(item.name || '').trim();
  let tamilName = String(item.tamilName || '').trim();
  const lowerName = name.toLowerCase();
  const lowerTranscript = String(originalTranscript).toLowerCase();

  // 1. Kadalai Paruppu / Bengal Gram / Chana Dal
  const isKadalaiMentioned = lowerTranscript.includes('kadalai') || lowerTranscript.includes('கடலை');
  const isBengalGram = lowerName.includes('bengal gram');

  if (isBengalGram || isKadalaiMentioned) {
    if (lowerName.includes('poriyal') || lowerName.includes('curry') || lowerName.includes('kootu')) {
      name = 'Kadalai Paruppu Poriyal (Chana Dal Curry)';
      tamilName = 'கடலைப்பருப்பு பொரியல்';
    } else if (lowerName.includes('sundal') || lowerTranscript.includes('sundal') || lowerTranscript.includes('சுண்டல்')) {
      name = 'Kadalai Paruppu Sundal';
      tamilName = 'கடலைப்பருப்பு சுண்டல்';
    } else if (lowerName.includes('vadai') || lowerName.includes('vada') || lowerTranscript.includes('vadai') || lowerTranscript.includes('வடை')) {
      name = 'Paruppu Vadai (Masala Vada)';
      tamilName = 'பருப்பு வடை';
    } else if (lowerName.includes('payasam') || lowerTranscript.includes('payasam') || lowerTranscript.includes('பாயாசம்')) {
      name = 'Kadalai Paruppu Payasam';
      tamilName = 'கடலைப்பருப்பு பாயாசம்';
    } else {
      name = 'Kadalai Paruppu (Chana Dal)';
      tamilName = 'கடலைப்பருப்பு';
    }
    if (!item.emoji) item.emoji = '🥣';
    if (!item.unit) item.unit = 'cup';
  }
  // 2. Thuvaram Paruppu / Pigeon Pea / Toor Dal
  else if (lowerName.includes('pigeon pea') || lowerName.includes('red gram') || lowerTranscript.includes('thuvaram') || lowerTranscript.includes('துவரம்')) {
    name = 'Thuvaram Paruppu (Toor Dal)';
    tamilName = 'துவரம்பருப்பு';
  }
  // 3. Paasi Paruppu / Green Gram / Moong Dal
  else if (lowerName.includes('green gram') || lowerName.includes('mung bean') || lowerTranscript.includes('paasi') || lowerTranscript.includes('pasi paruppu') || lowerTranscript.includes('பாசிப்பருப்பு')) {
    name = 'Paasi Paruppu (Moong Dal)';
    tamilName = 'பாசிப்பருப்பு';
  }
  // 4. Ulutham Paruppu / Black Gram / Urad Dal
  else if (lowerName.includes('black gram') || lowerTranscript.includes('ulutham') || lowerTranscript.includes('ulundu') || lowerTranscript.includes('உளுத்தம்') || lowerTranscript.includes('உளுந்து')) {
    name = 'Ulutham Paruppu (Urad Dal)';
    tamilName = 'உளுத்தம்பருப்பு';
  }
  // 5. Kollu / Horse Gram
  else if (lowerName.includes('horse gram') || lowerTranscript.includes('kollu') || lowerTranscript.includes('கொள்ளு')) {
    name = 'Kollu (Horse Gram)';
    tamilName = 'கொள்ளு';
  }
  // 6. Konda Kadalai / Chickpeas
  else if (lowerTranscript.includes('konda kadalai') || lowerTranscript.includes('கொண்டைக்கடலை') || (lowerName.includes('chickpea') && (lowerTranscript.includes('chana') || lowerTranscript.includes('konda')))) {
    name = 'Konda Kadalai (Chickpeas)';
    tamilName = 'கொண்டைக்கடலை';
  }
  // 7. Vellam / Jaggery
  else if (lowerTranscript.includes('vellam') || lowerTranscript.includes('வெல்லம்') || (lowerName.includes('jaggery') && !lowerName.includes('powder'))) {
    name = 'Vellam (Jaggery)';
    tamilName = 'வெல்லம்';
  }

  item.name = name;
  item.tamilName = tamilName;
  return item;
}
