export default async function handler(req, res) {
  // Set CORS headers to authorize mobile app cross-origin API calls
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  // Handle browser CORS preflight OPTIONS request
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // Only allow POST requests for visual scanning
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const { image, angleImage, cuisine, accuracyMode, mealType, prepStyle, customNotes, spokenHint, containerScale, mode } = req.body;
    if (!image) {
      return res.status(400).json({ error: 'Missing image data' });
    }

    const activeCuisine = cuisine || 'all';
    const cuisineContextText = {
      south: "Regional hint: South Indian cuisine preference. Prioritize Tamil & South Indian culinary terms.",
      tamil: "Regional hint: South Indian / Tamil cuisine preference. Prioritize Tamil & South Indian culinary terms.",
      north: "Regional hint: North Indian cuisine preference.",
      all: "Regional hint: General Indian and Global cuisine."
    }[activeCuisine] || "Regional hint: General Indian and Global cuisine.";

    // Additional context for 99% Precision Engineering
    let contextPrompts = [];
    if (mealType && mealType !== 'auto') {
      contextPrompts.push(`MEAL TYPE: ${mealType.toUpperCase()}. Align portions and meal contents with typical ${mealType} distributions.`);
    }
    if (prepStyle && prepStyle !== 'auto') {
      if (prepStyle === 'home') {
        contextPrompts.push(`PREPARATION TYPE: HOME-COOKED (moderate oil, standard home portion density).`);
      } else if (prepStyle === 'restaurant') {
        contextPrompts.push(`PREPARATION TYPE: RESTAURANT / COMMERCIAL (higher butter, cream, oil, and richer gravies).`);
      } else if (prepStyle === 'packaged') {
        contextPrompts.push(`PREPARATION TYPE: PACKAGED / PROCESSED.`);
      }
    }
    if (spokenHint && spokenHint.trim() !== '') {
      contextPrompts.push(`USER SPOKEN AUDIO NOTE: "${spokenHint.trim()}". CRITICAL GROUND-TRUTH: The user explicitly stated this while snapping the food. Prioritize these exact ingredients, cooking fat (ghee/oil), and food items.`);
    }
    if (customNotes && customNotes.trim() !== '') {
      contextPrompts.push(`USER NOTES / HINTS: "${customNotes.trim()}". Incorporate into visual inspection and macro estimation.`);
    }
    if (containerScale && containerScale !== 'auto') {
      contextPrompts.push(`SPATIAL CONTAINER REFERENCE: Calibrated to container "${containerScale}" (e.g. standard dinner plate ~26cm diameter, katori ~8.5cm, tumbler ~150ml). Use this spatial anchor to calculate absolute volume (cm³) and grams.`);
    }
    if (angleImage) {
      contextPrompts.push(`3D DUAL-ANGLE VOLUMETRIC SCAN ENABLED: Two photographs are provided:
- Photo 1 (First Image): Top-down view (use for surface area coverage % and segmentation).
- Photo 2 (Second Image): 45° angle view (use for pile height, depth profiling, and 3D food thickness).
Calculate volume: Volume (cm³) = Surface Area (cm²) × Height (cm) × Shape Geometry Factor.`);
    }

    const extraContextText = contextPrompts.length > 0 ? "\nACCURACY CONTEXT:\n" + contextPrompts.join('\n') : "";

    const cleanBase64 = String(image || '').replace(/^data:image\/[a-zA-Z0-9.+_-]+;base64,/, '');
    if (!cleanBase64) {
      return res.status(400).json({ error: "Missing or invalid base64 image data" });
    }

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


    if (mode === 'foodlab') {
      const foodLabPrompt = `You are an elite Clinical Nutrition Scientist and Food Safety Auditor.
Analyze the provided photograph of packaged food, nutrition facts table, ingredient list, barcode, or product front.

Extract and evaluate:
1. Product identification: Product Name and Brand.
2. Nutri-Score / Health Rating (A, B, C, D, or E):
   - A (Dark Green): Whole, unprocessed, high protein/fiber, zero/low added sugar, minimal additives.
   - B (Light Green): Healthy, minimally processed, good nutrient profile.
   - C (Yellow): Moderately processed, acceptable in moderation.
   - D (Orange): High in refined sugar, saturated fat, or sodium; ultra-processed additives.
   - E (Red): Ultra-processed junk, excessive added sugars, palm oil, artificial colors/emulsifiers.
3. NOVA Classification: Group 1 (Unprocessed), Group 2 (Culinary ingredients), Group 3 (Processed), Group 4 (Ultra-Processed).
4. Hidden Traps Detection: Scan ingredients specifically for hidden sugars (maltodextrin, invert syrup, liquid glucose, high fructose corn syrup, dextrose), trans fats, hydrogenated palm oil, INS emulsifiers, and excessive sodium.
5. Per 100g Nutrition (estimate or read from label table if visible): Calories (kcal), Protein (g), Carbs (g), Fat (g), Added Sugar (g), Sodium (mg).
   - CRITICAL BEVERAGE RULE: For carbonated soft drinks, sodas, and clear beverages (e.g. Sprite, Coca-Cola, Pepsi, 7UP, Limca, Fanta, Thums Up, Club Soda, Energy Drinks), PROTEIN is STRICTLY 0g and FAT is STRICTLY 0g. Never output non-zero protein or fat for clear sodas.
6. Serving size (e.g. 30g / 2 biscuits / 1 pack).
7. Positive highlights (e.g. "Good source of dietary fiber", "Zero trans fats").
8. Clinical Dietitian Verdict: A clear, objective 2-sentence summary explaining whether this item is suitable for daily consumption, fitness, weight loss, or if it should be avoided.

Output MUST be valid JSON adhering strictly to this schema:
{
  "isFoodLab": true,
  "productName": "string",
  "brand": "string",
  "healthScore": "A",
  "scoreReason": "string",
  "novaGroup": "Group 4 (Ultra-Processed)",
  "per100g": {
    "cal": 450,
    "protein": 6.5,
    "carbs": 65.0,
    "fat": 18.0,
    "sugar": 32.0,
    "sodium": 280
  },
  "servingSize": "30g",
  "hiddenTraps": ["string"],
  "positiveHighlights": ["string"],
  "dietitianVerdict": "string"
}`;

      // Call Gemini for Food Lab
      const candidateModels = [
        'gemini-flash-lite-latest',
        'gemini-2.5-flash',
        'gemini-2.5-flash-lite',
        'gemini-flash-latest'
      ];

      let lastError = null;
      for (const key of apiKeys) {
        for (const modelName of candidateModels) {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${key}`;
          const genConfig = {
            responseMimeType: "application/json",
            maxOutputTokens: 2048,
            temperature: 0.1
          };
          if (modelName.includes('2.5')) {
            genConfig.thinkingConfig = { thinkingBudget: 0 };
          }

          const bodyPayload = {
            contents: [
              {
                parts: [
                  { text: foodLabPrompt },
                  { inlineData: { mimeType: "image/jpeg", data: cleanBase64 } }
                ]
              }
            ],
            generationConfig: genConfig
          };

          try {
            const apiRes = await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(bodyPayload)
            });

            if (!apiRes.ok) {
              const errTxt = await apiRes.text();
              lastError = new Error(`Gemini FoodLab error (${apiRes.status}): ${errTxt}`);
              continue;
            }

            const data = await apiRes.json();
            const textResponse = data.candidates?.[0]?.content?.parts?.[0]?.text;
            if (textResponse) {
              let parsed;
              try {
                parsed = JSON.parse(textResponse);
              } catch (e) {
                const cleaned = textResponse.replace(/```json/gi, '').replace(/```/g, '').trim();
                parsed = JSON.parse(cleaned);
              }

              // Post-processing Beverage & Soda Plausibility Sanity Check
              if (parsed && parsed.per100g) {
                const pName = (String(parsed.productName || '') + ' ' + String(parsed.brand || '')).toLowerCase();
                const isZeroMacroDrink = (
                  pName.includes('sprite') || pName.includes('coca-cola') || pName.includes('coca cola') ||
                  pName.includes('coke') || pName.includes('pepsi') || pName.includes('7up') ||
                  pName.includes('seven up') || pName.includes('limca') || pName.includes('thums up') ||
                  pName.includes('thumps up') || pName.includes('fanta') || pName.includes('mirinda') ||
                  pName.includes('mountain dew') || pName.includes('club soda') || pName.includes('soda water') ||
                  pName.includes('tonic water') || pName.includes('ginger ale') || pName.includes('soft drink') ||
                  pName.includes('carbonated') || pName.includes('aerated') || pName.includes('fizzy drink') ||
                  pName.includes('red bull') || pName.includes('sting') ||
                  (pName.includes('soda') && !pName.includes('baking') && !pName.includes('bi-carb'))
                );
                if (isZeroMacroDrink) {
                  parsed.per100g.protein = 0;
                  parsed.per100g.fat = 0;
                  if (pName.includes('zero') || pName.includes('diet') || pName.includes('sugar free') || pName.includes('club soda') || pName.includes('soda water')) {
                    parsed.per100g.cal = 0;
                    parsed.per100g.carbs = 0;
                    if (parsed.per100g.sugar !== undefined) parsed.per100g.sugar = 0;
                  }
                }
              }

              return res.status(200).json(parsed);
            }
          } catch (e) {
            lastError = e;
          }
        }
      }
      return res.status(500).json({ error: lastError?.message || 'Failed to analyze packaged food label.' });
    }

    const promptText = `You are a world-class AI Nutritionist, Food Computer Vision Scientist, and Mathematical Portion Estimation Engine aiming for 99% precision.
Analyze the provided plate photograph(s) using spatial calibration, NIN / IFCT density tables, and physical volume-to-weight calculation.

REGIONAL CONTEXT:
${cuisineContextText}
${extraContextText}

CRITICAL FOOD IDENTIFICATION & DISAMBIGUATION RULES:
1. READ VISIBLE TEXT & PACKAGING FIRST (OCR):
   - If the image contains packaging, labels, pouches, jars, boxes, or branding (e.g. "Jaggery", "Oats", "Dark Chocolate", "Amul", "Organic Tattva"), READ and prioritize the visible text.

2. INGREDIENT & POWDER DISAMBIGUATION:
   - Jaggery Powder: Crumbly golden/caramel-brown unrefined cane sugar granules in a bowl or packet. (~380 kcal/100g, 0g protein, 95g carbs).
   - Idli Podi: Coarse roasted lentil spice powder with visible split dal specks and chili flakes, served with oil/ghee next to idli/dosa. DO NOT classify brown powder as Idli Podi unless roasted dal specks/chili are clearly visible.
   - Chocolate Oats: Rolled oat flakes in dark chocolate/cocoa milk base. DO NOT confuse with halwa or dal.

3. BEVERAGES, SODAS, SOFT DRINKS, CANS & BOTTLES (CRITICAL ZERO-MACRO RULE):
   - Carbonated soft drinks, sodas, and colas (e.g. Sprite, Coca-Cola, Pepsi, 7UP, Limca, Thums Up, Fanta, Mirinda, Mountain Dew, Club Soda, Red Bull, Sting):
     * Pure water, carbonation, sweetener, flavoring, and acidulant.
     * PROTEIN IS STRICTLY ZERO (0g). NEVER estimate or hallucinate protein for sodas, soft drinks, or aerated drinks.
     * FAT IS STRICTLY ZERO (0g). NEVER estimate or hallucinate fat for sodas, soft drinks, or aerated drinks.
     * Standard 300ml or 330ml can/tin: ~120 - 144 kcal, 0g Protein, 30 - 36g Carbs (Sugar), 0g Fat.
     * Diet / Zero variants (Diet Coke, Coke Zero, Pepsi Black): 0 kcal, 0g Protein, 0g Carbs, 0g Fat.
     * Black coffee, black tea, green tea, plain water: 0g Protein, 0g Fat.

4. TAMIL & INDIAN CULINARY TAXONOMY:
   - Always output authentic familiar Indian & Tamil names:
     ❌ NEVER output "Bengal Gram" -> Use "Kadalai Paruppu (Chana Dal)" or "Chana Dal" (Tamil: கடலைப்பருப்பு)
     ❌ NEVER output "Pigeon Pea" -> Use "Thuvaram Paruppu (Toor Dal)" (Tamil: துவரம்பருப்பு)
     ❌ NEVER output "Green Gram" -> Use "Paasi Paruppu (Moong Dal)" (Tamil: பாசிப்பருப்பு)
     ❌ NEVER output "Black Gram" -> Use "Ulutham Paruppu (Urad Dal)" (Tamil: உளுத்தம்பருப்பு)
     ❌ NEVER output "Horse Gram" alone -> Use "Kollu (Horse Gram)" (Tamil: கொள்ளu)
     ❌ NEVER output "Garbanzo" alone -> Use "Konda Kadalai (Chickpeas)" (Tamil: கொண்டைக்கடலை)

4. NIN / IFCT (NATIONAL INSTITUTE OF NUTRITION) VOLUMETRIC DENSITY TABLE & CONTAINER CALIBRATION:
   Use standard physical density constants (g/cm³) and realistic container volumes to calculate real-world gram weight:
   - Biryani (Chicken/Mutton/Veg): Density 0.78 g/cm³.
     * Full dining bowl / plate (450 - 550 ml) with chicken pieces = ~380g - 480g (600 - 750 kcal).
     * Standard plate (400 - 450 ml) = ~350g (540 kcal).
     * Small katori / side portion (150 - 200 ml) = ~150g (240 kcal).
     * CRITICAL MEAT RULE: Bone-in chicken pieces weigh 100g - 150g each! If large chicken pieces are visible in a full bowl, the total dish weight MUST be 380g - 480g, NOT 150g!
   - Cooked Rice (Ponni/Basmati): Density 0.85 g/cm³ (Standard 200ml cup = ~160g, 208 kcal; Full plate 350ml = ~300g, 390 kcal)
   - Cooked Dal (Kadalai / Toor): Density 1.06 g/cm³ (Standard 180ml katori = ~190g, 205 kcal)
   - Sambar / Rasam: Density 1.02 g/cm³ (Standard 180ml katori = ~180g, 105 kcal)
   - South Indian Gravies / Salna / Kurma: Density 0.98 g/cm³ (180ml katori = ~175g)
   - Poriyal / Dry Sabji: Density 0.62 g/cm³ (Standard 180ml katori = ~110g, 80 kcal)
   - Aviyal (Veg Coconut Stew): Density 0.88 g/cm³ (Standard 180ml katori = ~160g, 170 kcal)
   - Chutney (Coconut / Tomato / Mint): Density 1.08 g/cm³ (2 tbsp = 30g, small cup = 60g)
   - Steamed Idli: Calibrated unit weight: 45g - 50g per piece (2 pcs = ~100g, 130 kcal)
   - Plain Dosa: 80g (135 kcal) / Ghee Roast Dosa: 120g (290 kcal) / Masala Dosa: 160g (280 kcal)
   - Medu Vada: 50g (130 kcal) / Masala Vada: 45g (125 kcal)
   - Poori: 35g (110 kcal) / Chapati: 40g (105 kcal) / Parotta: 80g (260 kcal)
   - Curd Rice (Thayir Sadam): Density 0.95 g/cm³ (Standard bowl = ~200g, 240 kcal)

5. SPATIAL GEOMETRY, PORTION HEURISTICS & MATHEMATICAL COHERENCE:
   - Identify each item with bounding box [ymin, xmin, ymax, xmax] (0-100 percentage coordinates).
   - Estimate volume: Volume (cm³) = Area (cm²) × Height (cm) × Shape Factor.
   - Grams = Volume (cm³) × Density (g/cm³).
   - MANDATORY CALORIC DENSITY COHERENCE:
     * Cooked meals with gravies, rice, and meat have a physical caloric density of 1.4 to 1.8 kcal/g.
     * Therefore, "estimatedGrams" and "cal" MUST strictly be coherent!
     * Example: If a bowl of chicken biryani is calculated as 650 kcal, its mass CANNOT be 150g (which would imply an impossible 4.3 kcal/g). At ~1.65 kcal/g, 650 kcal corresponds to ~390g - 420g. Output realistic estimatedGrams!
   - "cal", "protein", "carbs", "fat" MUST strictly match the calculated gram weight based on NIN/IFCT nutritional tables.

6. 1-TAP ACTIVE CLARIFICATION CHIPS:
   - For every detected food, provide 2 to 3 smart 1-tap clarification chips in "clarificationOptions" to enable 99.9% ground-truth verification:
     Example for Dosa:
     [
       { "label": "Plain (No Ghee)", "calDelta": 0, "fatDelta": 0 },
       { "label": "Ghee Roast (+80 kcal)", "calDelta": 80, "fatDelta": 9 },
       { "label": "Butter Roast (+70 kcal)", "calDelta": 70, "fatDelta": 8 }
     ]
     Example for Rice:
     [
       { "label": "Half Cup (~100g)", "qtyFactor": 0.6 },
       { "label": "Standard 1 Cup (~160g)", "qtyFactor": 1.0 },
       { "label": "Heaped Plate (~250g)", "qtyFactor": 1.55 }
     ]
     Example for Dal / Curry:
     [
       { "label": "Standard Oil", "calDelta": 0, "fatDelta": 0 },
       { "label": "Ghee Tadka (+50 kcal)", "calDelta": 50, "fatDelta": 6 },
       { "label": "Zero Oil / Boiled (-30 kcal)", "calDelta": -30, "fatDelta": -3 }
     ]

Output format:
If NOT food (person, face, room, inanimate non-food objects, animals), output:
{
  "isFood": false,
  "message": "This looks like a non-food item or room. Please point the camera at food or an ingredient!"
}

If it DOES contain food, output:
{
  "isFood": true,
  "foods": [
    {
      "name": "Recognized Food Name (e.g. Kadalai Paruppu (Chana Dal), Masala Dosa, Chocolate Oats)",
      "tamilName": "Tamil Name in Tamil Script (e.g. கடலைப்பருப்பு, மசால் தோசை)",
      "emoji": "🥣",
      "desc": "Accurate description with key ingredients and preparation details",
      "estimatedGrams": 190,
      "volumeCm3": 180,
      "unit": "cup" or "bowl" or "100g" or "piece" or "plate",
      "estimatedQuantity": 1,
      "cal": 210,
      "protein": 12,
      "carbs": 35,
      "fat": 2.5,
      "box_2d": [ymin, xmin, ymax, xmax],
      "clarificationOptions": [
        { "label": "Option 1", "calDelta": 0, "fatDelta": 0 },
        { "label": "Option 2", "calDelta": 50, "fatDelta": 6 }
      ]
    }
  ]
}
Output ONLY valid JSON.`;

    let response = null;
    let lastErrorText = '';


    const requestParts = [
      { text: promptText },
      { inlineData: { mimeType: 'image/jpeg', data: cleanBase64 } }
    ];
    if (angleImage) {
      const cleanAngle = String(angleImage).replace(/^data:image\/[a-zA-Z0-9.+_-]+;base64,/, '').trim();
      if (cleanAngle) {
        requestParts.push({ inlineData: { mimeType: 'image/jpeg', data: cleanAngle } });
      }
    }


    const candidateModels = [
      'gemini-flash-lite-latest',
      'gemini-2.5-flash',
      'gemini-2.5-flash-lite',
      'gemini-flash-latest'
    ];

    keyLoop: for (const key of apiKeys) {
      for (const modelName of candidateModels) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${key}`;
        const genConfig = {
          responseMimeType: "application/json",
          maxOutputTokens: 2048,
          temperature: 0.15
        };
        if (modelName.includes('2.5')) {
          genConfig.thinkingConfig = { thinkingBudget: 0 };
        }

        try {
          const fetchRes = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{
                parts: requestParts
              }],
              generationConfig: genConfig
            }),
            signal: AbortSignal.timeout(9000)
          });

          if (fetchRes.ok) {
            response = fetchRes;
            break keyLoop;
          } else {
            lastErrorText = await fetchRes.text();
            console.warn(`Gemini API model ${modelName} returned status ${fetchRes.status}:`, lastErrorText);
            continue; // Try next candidate model or next key on ANY error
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
      if (data.promptFeedback && data.promptFeedback.blockReason) {
        throw new Error(`Request blocked by Gemini safety filters: ${data.promptFeedback.blockReason}`);
      }
      throw new Error("No response candidates returned by Gemini");
    }

    const candidate = data.candidates[0];
    if (candidate.finishReason && candidate.finishReason !== 'STOP' && candidate.finishReason !== 'MAX_TOKENS') {
      throw new Error(`Generation finished prematurely. Reason: ${candidate.finishReason}`);
    }

    if (!candidate.content || !candidate.content.parts || candidate.content.parts.length === 0) {
      throw new Error("Empty content returned by Gemini");
    }

    const responseText = candidate.content.parts[0].text;
    if (!responseText) {
      throw new Error("Missing text in Gemini response parts");
    }

    let result;
    try {
      result = JSON.parse(responseText.trim());
    } catch (parseErr) {
      console.error("Failed to parse Gemini JSON, attempting cleanup:", responseText);
      const cleaned = responseText.replace(/```json/gi, '').replace(/```/g, '').trim();
      try {
        result = JSON.parse(cleaned);
      } catch (e) {
        throw new Error(`Gemini returned invalid JSON structure. Raw: ${responseText}`);
      }
    }

    // Guarantee result schema consistency
    if (result) {
      if (!result.foods && result.items) {
        result.foods = result.items;
      }
      if (Array.isArray(result.foods)) {
        result.foods = result.foods.map(item => enforcePortionAndMacroCoherence(normalizeIndianFoodName(item)));
        if (result.foods.length > 0) {
          result.isFood = true;
        }
      }
    }

    return res.status(200).json(result);
  } catch (error) {
    console.error("Serverless Function Error:", error);
    return res.status(500).json({ error: `Server error: ${error.message}` });
  }
}

function normalizeIndianFoodName(item) {
  if (!item) return item;
  let name = String(item.name || '').trim();
  const lowerName = name.toLowerCase();

  if (lowerName.includes('bengal gram')) {
    if (lowerName.includes('poriyal') || lowerName.includes('curry') || lowerName.includes('kootu')) {
      name = 'Kadalai Paruppu Poriyal (Chana Dal Curry)';
    } else if (lowerName.includes('sundal')) {
      name = 'Kadalai Paruppu Sundal';
    } else if (lowerName.includes('vadai') || lowerName.includes('vada')) {
      name = 'Paruppu Vadai (Masala Vada)';
    } else {
      name = 'Kadalai Paruppu (Chana Dal)';
    }
  } else if (lowerName.includes('pigeon pea') || lowerName.includes('red gram')) {
    name = 'Thuvaram Paruppu (Toor Dal)';
  } else if (lowerName.includes('green gram') || lowerName.includes('mung bean')) {
    name = 'Paasi Paruppu (Moong Dal)';
  } else if (lowerName.includes('black gram')) {
    name = 'Ulutham Paruppu (Urad Dal)';
  } else if (lowerName.includes('horse gram')) {
    name = 'Kollu (Horse Gram)';
  }

  item.name = name;
  return item;
}
const DISCRETE_PIECE_SPECS = [
  { match: ['kulfi', 'ice cream bar', 'popsicle'], defaultGrams: 60, maxSingleGrams: 85, defaultCal: 150, p: 3.5, c: 18, f: 7.5 },
  { match: ['idli'], defaultGrams: 50, maxSingleGrams: 75, defaultCal: 65, p: 2, c: 13, f: 0.3 },
  { match: ['medu vada', 'masala vada', 'paruppu vadai', 'vada', 'vadai'], defaultGrams: 50, maxSingleGrams: 75, defaultCal: 135, p: 4, c: 14, f: 8 },
  { match: ['poori', 'puri'], defaultGrams: 35, maxSingleGrams: 55, defaultCal: 110, p: 2.5, c: 16, f: 5 },
  { match: ['chapati', 'phulka', 'roti'], defaultGrams: 40, maxSingleGrams: 65, defaultCal: 105, p: 3.5, c: 19, f: 2 },
  { match: ['parotta', 'paratha'], defaultGrams: 80, maxSingleGrams: 110, defaultCal: 260, p: 5.5, c: 38, f: 10 },
  { match: ['samosa'], defaultGrams: 75, maxSingleGrams: 100, defaultCal: 220, p: 4, c: 24, f: 12 },
  { match: ['gulab jamun'], defaultGrams: 45, maxSingleGrams: 65, defaultCal: 150, p: 2.5, c: 24, f: 6 },
  { match: ['rasgulla'], defaultGrams: 45, maxSingleGrams: 65, defaultCal: 120, p: 3, c: 23, f: 1.5 },
  { match: ['laddu', 'ladoo'], defaultGrams: 45, maxSingleGrams: 65, defaultCal: 180, p: 3, c: 24, f: 9 },
  { match: ['jalebi'], defaultGrams: 30, maxSingleGrams: 50, defaultCal: 110, p: 1, c: 22, f: 2.5 },
  { match: ['boiled egg', 'egg'], defaultGrams: 50, maxSingleGrams: 65, defaultCal: 74, p: 6.3, c: 0.4, f: 5 }
];

function enforcePortionAndMacroCoherence(item) {
  if (!item) return item;
  let cal = Number(item.cal) || 0;
  let grams = Number(item.estimatedGrams) || 0;
  let qty = Math.max(1, Number(item.estimatedQuantity) || 1);
  const name = String(item.name || '').toLowerCase();

  // 1. Check for discrete countable piece foods
  const matchedSpec = DISCRETE_PIECE_SPECS.find(spec => spec.match.some(m => name.includes(m)));
  if (matchedSpec) {
    // If multiple pieces detected and the model returned aggregate grams instead of single-piece grams:
    if (qty > 1 && grams > matchedSpec.maxSingleGrams) {
      const perPiece = Math.round(grams / qty);
      if (perPiece >= Math.round(matchedSpec.defaultGrams * 0.5) && perPiece <= Math.round(matchedSpec.maxSingleGrams * 1.25)) {
        console.log(`[Plausibility Engine] Detected aggregate grams for ${qty}x ${item.name}: ${grams}g -> ${perPiece}g per piece`);
        grams = Math.min(matchedSpec.maxSingleGrams, perPiece);
        if (cal > matchedSpec.defaultCal * 1.3) {
          cal = Math.round(cal / qty);
          if (item.protein) item.protein = Math.round((Number(item.protein) / qty) * 10) / 10;
          if (item.carbs) item.carbs = Math.round((Number(item.carbs) / qty) * 10) / 10;
          if (item.fat) item.fat = Math.round((Number(item.fat) / qty) * 10) / 10;
        }
        if (item.volumeCm3) item.volumeCm3 = Math.round(Number(item.volumeCm3) / qty);
      } else {
        grams = matchedSpec.defaultGrams;
      }
    } else if (grams > matchedSpec.maxSingleGrams) {
      // Overestimated even for single piece
      console.log(`[Plausibility Engine] Clamping oversized piece for ${item.name}: ${grams}g -> ${matchedSpec.defaultGrams}g`);
      const ratio = matchedSpec.defaultGrams / grams;
      grams = matchedSpec.defaultGrams;
      cal = Math.round(cal * ratio);
      if (item.protein) item.protein = Math.round((Number(item.protein) * ratio) * 10) / 10;
      if (item.carbs) item.carbs = Math.round((Number(item.carbs) * ratio) * 10) / 10;
      if (item.fat) item.fat = Math.round((Number(item.fat) * ratio) * 10) / 10;
    } else if (!grams || grams <= 0) {
      grams = matchedSpec.defaultGrams;
      cal = matchedSpec.defaultCal;
      item.protein = matchedSpec.p;
      item.carbs = matchedSpec.c;
      item.fat = matchedSpec.f;
    }

    item.estimatedGrams = grams;
    item.cal = cal;
    if (!item.volumeCm3 || item.volumeCm3 > grams * 2) {
      item.volumeCm3 = Math.round(grams * 0.95);
    }
    return item;
  }

  // 2. Detect Carbonated Soft Drinks, Sodas, Colas & Clear Beverages (Sprite, Coke, Pepsi, etc.)
  const isZeroProteinFatBeverage = (
    name.includes('sprite') || name.includes('coca-cola') || name.includes('coca cola') ||
    name.includes('coke') || name.includes('pepsi') || name.includes('7up') ||
    name.includes('seven up') || name.includes('limca') || name.includes('thums up') ||
    name.includes('thumps up') || name.includes('fanta') || name.includes('mirinda') ||
    name.includes('mountain dew') || name.includes('club soda') || name.includes('soda water') ||
    name.includes('tonic water') || name.includes('ginger ale') || name.includes('sting') ||
    name.includes('red bull') || name.includes('monster energy') || name.includes('energy drink') ||
    name.includes('carbonated') || name.includes('aerated') || name.includes('fizzy drink') ||
    name.includes('soft drink') || (name.includes('soda') && !name.includes('baking') && !name.includes('bi-carb'))
  );

  if (isZeroProteinFatBeverage) {
    console.log(`[Plausibility Engine] Enforcing 0g protein & 0g fat for carbonated drink/soda: ${item.name}`);
    item.protein = 0;
    item.fat = 0;
    
    // Check if diet / zero sugar
    const isDiet = name.includes('diet') || name.includes('zero') || name.includes('black') || name.includes('sugar free');
    if (isDiet || name.includes('club soda') || name.includes('soda water')) {
      item.cal = 0;
      item.carbs = 0;
    } else {
      // Standard soda: if grams is missing or defaulting to standard food 150g, a standard can is 300ml (~300g)
      if (!grams || grams < 200 || grams === 150) {
        grams = 300;
        item.estimatedGrams = 300;
      }
      item.unit = item.unit || 'can (300ml)';
      if (!item.volumeCm3) item.volumeCm3 = grams;

      // Ensure caloric coherence with sugar: 1g carb = 4 kcal
      if (item.carbs && Number(item.carbs) > 0) {
        item.carbs = Math.round(Number(item.carbs) * 10) / 10;
        item.cal = Math.round(item.carbs * 4);
      } else if (cal > 0) {
        item.carbs = Math.round((cal / 4) * 10) / 10;
      } else {
        // Standard Sprite / soda ~10.6g carbs per 100ml -> ~32g carbs for 300ml
        const standardCarbs = Math.round((grams * 0.106) * 10) / 10;
        item.carbs = standardCarbs;
        item.cal = Math.round(standardCarbs * 4);
      }
    }
    return item;
  }

  // 3. Detect cooked rice / biryani / meat / composite meals
  const isCookedMeal = name.includes('biryani') || name.includes('pulao') || name.includes('rice') ||
                       name.includes('thali') || name.includes('curry') || name.includes('noodles') ||
                       name.includes('pasta') || name.includes('salna') || name.includes('gravy') ||
                       name.includes('pongal') || name.includes('sadam');

  if (isCookedMeal && cal >= 350) {
    const expectedMinGrams = Math.round(cal / 2.0); // e.g. 650 / 2.0 = 325g
    if (!grams || grams < expectedMinGrams) {
      const correctedGrams = Math.round(cal / 1.65); // e.g. 650 / 1.65 = 394g
      console.log(`[Plausibility Engine] Correcting unrealistic serving size for ${item.name}: ${grams}g -> ${correctedGrams}g for ${cal} kcal`);
      item.estimatedGrams = correctedGrams;
      if (!item.volumeCm3 || item.volumeCm3 < correctedGrams) {
        item.volumeCm3 = Math.round(correctedGrams * 1.25);
      }
    }
  } else if (!grams || grams <= 0) {
    if (name.includes('biryani') || name.includes('pulao')) item.estimatedGrams = 350;
    else if (name.includes('rice') || name.includes('sadam')) item.estimatedGrams = 200;
    else if (name.includes('dosa')) item.estimatedGrams = name.includes('masala') ? 160 : 80;
    else if (name.includes('idli')) item.estimatedGrams = 50;
    else if (name.includes('sambar') || name.includes('dal')) item.estimatedGrams = 180;
    else item.estimatedGrams = 150;
  }

  return item;
}
