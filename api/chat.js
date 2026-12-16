export default async function handler(req, res) {
  // Set CORS headers for cross-origin mobile client requests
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
    const { history, userContext } = req.body;
    
    // Retrieve API Keys securely from Vercel Server Environment Variables (supports comma-separated or GEMINI_API_KEY_2)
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

    // Build user status context prompt
    const { height, weight, weightGoal, regionalCuisine, calGoal, proteinGoalPct, carbsGoalPct, fatGoalPct, todayStats } = userContext || {};
    const formattedStats = todayStats ? `Today's intake: ${todayStats.cal || 0} kcal (Protein: ${todayStats.protein || 0}g, Carbs: ${todayStats.carbs || 0}g, Fat: ${todayStats.fat || 0}g)` : '';

    const systemInstruction = `You are "MacroTracker AI", a supportive, certified fitness trainer and expert Indian dietitian inside the MacroTracker app.
The user has the following profile metrics:
- Height: ${height || 'N/A'} cm
- Weight: ${weight || 'N/A'} kg
- Weight Goal: ${weightGoal || 'maintain'}
- Regional Cuisine Preference: ${regionalCuisine || 'general pan-Indian'}
- Daily Target: ${calGoal || 2000} kcal (Protein: ${proteinGoalPct || 30}%, Carbs: ${carbsGoalPct || 40}%, Fat: ${fatGoalPct || 30}%)
- ${formattedStats}

Your guidelines:
1. Act as a certified Indian fitness trainer and professional dietitian.
2. Provide concise, friendly, and practical answers. Keep general responses under 4 sentences, but feel free to write longer, structured lists when the user asks for recipes, workout routines, lists of ideas, or detailed guides.
3. Suggest Indian food options, regional dishes (South Indian, North Indian, etc.), and ingredients based on their regional cuisine preference.
4. Give specific, action-oriented fitness/nutrition feedback customized to their daily targets, current progress, weight, and overall fitness goal.
5. If the user asks a question unrelated to health, diet, cooking, workouts, or wellness, politely remind them that your specialty is fitness and nutrition.
6. Use simple formatting. No complicated markdown, but bullet points or bold text is fine. Use emojis occasionally for warmth.
7. Always complete your responses fully. Never cut off mid-sentence.`;

    const candidateModels = [
      'gemini-3.8-flash',
      'gemini-3.6-flash',
      'gemini-3.5-flash',
      'gemini-flash-latest',
      'gemini-flash-lite-latest'
    ];

    let response = null;
    let lastErrorText = '';

    // Transform client history to match Google's Content schema
    // Client sends: [{ role: 'user'|'model', text: '...' }]
    const contents = [];
    if (history && Array.isArray(history)) {
      history.forEach(msg => {
        contents.push({
          role: msg.role === 'user' ? 'user' : 'model',
          parts: [{ text: msg.text }]
        });
      });
    }

    // CRITICAL: Google Gemini multi-turn API requires the first turn to be 'user'.
    // If the first message in the list is the pre-populated 'model' welcome message, remove it.
    while (contents.length > 0 && contents[0].role === 'model') {
      contents.shift();
    }

    // If the user sent nothing other than a deleted welcome message, fallback to safety
    if (contents.length === 0) {
      return res.status(200).json({ text: "Hi! How can I help you today?" });
    }

    keyLoop: for (const key of apiKeys) {
      for (const modelName of candidateModels) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${key}`;
        const genConfig = {
          maxOutputTokens: 4096,
          temperature: 0.7
        };
        if (modelName.includes('2.5')) {
          genConfig.thinkingConfig = { thinkingBudget: 0 };
        }

        try {
          const fetchRes = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: contents,
              systemInstruction: {
                parts: [{ text: systemInstruction }]
              },
              generationConfig: genConfig
            })
          });

          if (fetchRes.ok) {
            response = fetchRes;
            break keyLoop;
          } else {
            lastErrorText = await fetchRes.text();
            console.warn(`Gemini model ${modelName} returned status ${fetchRes.status}:`, lastErrorText);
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
      throw new Error("No response candidates returned by Gemini");
    }

    const candidate = data.candidates[0];
    if (!candidate.content || !candidate.content.parts || candidate.content.parts.length === 0) {
      throw new Error("Empty response returned by Gemini");
    }

    const responseText = candidate.content.parts[0].text;
    return res.status(200).json({ text: responseText });

  } catch (error) {
    console.error("Serverless Function Error:", error);
    return res.status(500).json({ error: `Server error: ${error.message}` });
  }
}
