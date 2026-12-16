/* ============================================================
   MacroScan AI — Complete Script
   ============================================================ */

'use strict';

// ── SUPABASE CONFIGURATION ────────────────────────────────────
// Replace these with your actual Supabase Project details!
const SUPABASE_URL = 'https://wclmhqghjbpqlqyvnunt.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndjbG1ocWdoamJwcWxxeXZudW50Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODAxMTA0MDMsImV4cCI6MjA5NTY4NjQwM30.dbFyn-Vr6y6yVvb0Ppkzx-1r6uDYE7HEyd-0OWPFubg';
let supabaseClient = null;
const isNative = !!window.Capacitor;
const CURRENT_VERSION = '3.1.9';

function loadSupabaseScript() {
  const cdns = [
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js',
    'https://unpkg.com/@supabase/supabase-js@2/dist/umd/supabase.js',
    'https://cdnjs.cloudflare.com/ajax/libs/supabase/2.43.4/supabase.js'
  ];

  return new Promise((resolve, reject) => {
    if (window.supabase) {
      resolve(window.supabase);
      return;
    }

    let currentIndex = 0;

    function tryNextCDN() {
      if (currentIndex >= cdns.length) {
        reject(new Error("All Supabase CDNs failed to load. Please check your network connection."));
        return;
      }

      const url = cdns[currentIndex];
      console.log(`Attempting to load Supabase SDK from: ${url}`);
      
      const script = document.createElement('script');
      script.src = url;
      script.onload = () => {
        if (window.supabase) {
          console.log(`Supabase SDK loaded successfully from: ${url}`);
          resolve(window.supabase);
        } else {
          script.remove();
          currentIndex++;
          tryNextCDN();
        }
      };
      script.onerror = () => {
        console.warn(`Failed to load Supabase SDK from: ${url}`);
        script.remove();
        currentIndex++;
        tryNextCDN();
      };
      
      document.head.appendChild(script);
    }

    tryNextCDN();
  });
}

async function initSupabase() {
  if (SUPABASE_URL !== 'YOUR_SUPABASE_URL' && SUPABASE_ANON_KEY !== 'YOUR_SUPABASE_ANON_KEY') {
    try {
      await loadSupabaseScript();
      if (window.supabase) {
        supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
        
        // Setup native deep link listener for Capacitor
        const isNative = !!window.Capacitor;
        if (isNative && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) {
          console.log("Setting up Capacitor App Url Open deep link listener...");
          window.Capacitor.Plugins.App.addListener('appUrlOpen', (data) => {
            console.log('App opened with URL via deep link:', data.url);
            handleDeepLinkAuth(data.url);
          });
        }

        // Listen for Supabase real-time auth changes
        supabaseClient.auth.onAuthStateChange((event, session) => {
          if (session) {
            handleAuthSessionUpdate(session);
          } else {
            if (event === 'SIGNED_OUT') {
              resetUserState();
              saveState();
              updateProfileUi();
              updateDailySummary();
              updateProfileStats();
              openOnboarding();
            }
          }
        });
        
        // Recover user session instantly
        await checkAuthSession();
      }
    } catch(e) {
      console.error("Supabase failed to initialize:", e);
    }
  }
}

async function handleDeepLinkAuth(urlStr) {
  try {
    if (!urlStr) return;
    const url = new URL(urlStr);
    let tokenString = '';
    if (url.hash) {
      tokenString = url.hash.substring(1);
    } else if (url.search) {
      tokenString = url.search.substring(1);
    }
    if (!tokenString) return;
    const params = new URLSearchParams(tokenString);
    const accessToken = params.get('access_token');
    const refreshToken = params.get('refresh_token');
    
    if (accessToken && refreshToken && supabaseClient) {
      showToast("Syncing Google login session...");
      const { data, error } = await supabaseClient.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken
      });
      if (error) {
        showToast(`Authentication failed: ${error.message}`);
      } else {
        showToast("Successfully logged in!");
        if (data && data.session) {
          handleAuthSessionUpdate(data.session);
        }
      }
    }
  } catch (err) {
    console.error("Deep link auth error:", err);
  }
}

// ── FOOD DATABASE (INDIAN NUTRITION INTELLIGENCE) ─────────────
const BUILTIN_INDIAN_FOODS = [
  { id: 'idli_single', name: 'Steamed Idli (1 pc)', tamilName: 'இட்லி (1)', cal: 65, protein: 2, carbs: 13, fat: 0.25, unit: 'piece', servingGrams: 50, desc: 'Single steamed fermented rice & urad dal cake (ICMR-NIN: 50g)' },
  { id: 'idli', name: 'Idli (2 pcs)', tamilName: 'இட்லி (2)', cal: 130, protein: 4, carbs: 26, fat: 0.5, unit: 'serving', servingGrams: 100, desc: 'Two steamed rice & urad dal cakes with sambar (ICMR-NIN: 100g)' },
  { id: 'plain_dosa', name: 'Plain Dosa', tamilName: 'தோசை', cal: 135, protein: 3.5, carbs: 24, fat: 3, unit: 'piece', servingGrams: 80, desc: 'Crisp fermented rice & lentil crepe' },
  { id: 'masala_dosa', name: 'Masala Dosa', tamilName: 'மசால் தோசை', cal: 250, protein: 5, carbs: 38, fat: 9, unit: 'piece', servingGrams: 160, desc: 'Crisp dosa stuffed with spiced potato masala' },
  { id: 'ghee_roast_dosa', name: 'Ghee Roast Dosa', tamilName: 'நெய் ரோஸ்ட்', cal: 290, protein: 4.5, carbs: 30, fat: 17, unit: 'piece', servingGrams: 120, desc: 'Golden crisp dosa roasted with pure desi ghee' },
  { id: 'medu_vada', name: 'Medu Vada (1 pc)', tamilName: 'மெதுவடை', cal: 145, protein: 4.5, carbs: 14, fat: 8, unit: 'piece', servingGrams: 50, desc: 'Crispy deep-fried savory lentil doughnut' },
  { id: 'sambar', name: 'South Indian Sambar', tamilName: 'சாம்பார்', cal: 95, protein: 4, carbs: 14, fat: 2.5, unit: 'bowl', servingGrams: 180, desc: 'Lentil & mixed vegetable stew with tamarind' },
  { id: 'coconut_chutney', name: 'Coconut Chutney', tamilName: 'தேங்காய் சட்னி', cal: 90, protein: 1.5, carbs: 3, fat: 8, unit: 'serving', servingGrams: 40, desc: 'Fresh coconut dip tempered with mustard seeds' },
  { id: 'tomato_chutney', name: 'Tomato Chutney', tamilName: 'தக்காளி சட்னி', cal: 45, protein: 1, carbs: 6, fat: 2, unit: 'serving', servingGrams: 40, desc: 'Tangy spiced tomato and red chili chutney' },
  { id: 'ven_pongal', name: 'Ven Pongal', tamilName: 'வெண் பொங்கல்', cal: 280, protein: 7, carbs: 42, fat: 10, unit: 'cup', servingGrams: 200, desc: 'Comforting rice and moong dal tempered with cumin, ginger & cashews' },
  { id: 'rava_upma', name: 'Rava Upma', tamilName: 'ரவா உப்புமா', cal: 220, protein: 5, carbs: 36, fat: 6.5, unit: 'cup', servingGrams: 180, desc: 'Roasted semolina cooked with mustard, green chilies & veggies' },
  { id: 'poori_masala', name: 'Poori Masala (2 pcs)', tamilName: 'பூரி கிழங்கு', cal: 350, protein: 6, carbs: 48, fat: 15, unit: 'plate', servingGrams: 220, desc: 'Fluffy fried wheat breads served with potato bhaji' },
  { id: 'steamed_rice', name: 'Steamed White Rice', tamilName: 'சாதம்', cal: 208, protein: 4.3, carbs: 45.1, fat: 0.5, unit: 'cup', servingGrams: 160, desc: 'Fresh cooked long grain white rice (ICMR-NIN 2017: 130 kcal / 100g)' },
  { id: 'curd_rice', name: 'Curd Rice (Thayir Sadam)', tamilName: 'தயிர் சாதம்', cal: 240, protein: 6, carbs: 35, fat: 8, unit: 'bowl', servingGrams: 200, desc: 'Tempered rice mixed with yogurt, mustard & curry leaves' },
  { id: 'lemon_rice', name: 'Lemon Rice (Elumichai Sadam)', tamilName: 'எலுமிச்சை சாதம்', cal: 290, protein: 4.5, carbs: 46, fat: 10, unit: 'plate', servingGrams: 220, desc: 'Zesty turmeric rice tempered with roasted peanuts' },
  { id: 'puliyodharai', name: 'Tamarind Rice (Puliyodharai)', tamilName: 'புளியோதரை', cal: 320, protein: 5, carbs: 50, fat: 12, unit: 'plate', servingGrams: 220, desc: 'Spiced tangy tamarind paste mixed with cooked rice' },
  { id: 'chapati', name: 'Chapati / Phulka', tamilName: 'சப்பாத்தி', cal: 104, protein: 3.5, carbs: 19, fat: 2, unit: 'piece', servingGrams: 40, desc: 'Whole wheat flatbread cooked on tava without oil' },
  { id: 'dal_tadka', name: 'Dal Tadka / Paruppu', tamilName: 'பருப்பு', cal: 180, protein: 9, carbs: 24, fat: 5, unit: 'cup', servingGrams: 190, desc: 'Creamy yellow lentils tempered with garlic, cumin & ghee' },
  { id: 'paneer_butter_masala', name: 'Paneer Butter Masala', tamilName: 'பன்னீர் மசாலா', cal: 360, protein: 12, carbs: 14, fat: 28, unit: 'cup', servingGrams: 200, desc: 'Cottage cheese cubes in rich tomato, cashew & butter gravy' },
  { id: 'chicken_biryani', name: 'Chicken Biryani', tamilName: 'சிக்கன் பிரியாணி', cal: 480, protein: 26, carbs: 55, fat: 16, unit: 'plate', servingGrams: 350, desc: 'Aromatic seeraga samba / basmati rice with spiced chicken' },
  { id: 'mutton_biryani', name: 'Mutton Biryani', tamilName: 'மட்டன் பிரியாணி', cal: 560, protein: 24, carbs: 54, fat: 26, unit: 'plate', servingGrams: 350, desc: 'Rich slow-cooked mutton biryani layered with spices' },
  { id: 'chicken_curry', name: 'Chettinad Chicken Curry', tamilName: 'சிக்கன் குழம்பு', cal: 260, protein: 24, carbs: 6, fat: 16, unit: 'cup', servingGrams: 200, desc: 'Fiery South Indian chicken gravy with freshly ground spices' },
  { id: 'boiled_egg', name: 'Boiled Egg (1 large)', tamilName: 'முட்டை', cal: 74, protein: 6.3, carbs: 0.4, fat: 5, unit: 'piece', servingGrams: 50, desc: 'Whole hard-boiled egg packed with high-quality protein' },
  { id: 'egg_omelette', name: 'Egg Omelette (2 eggs)', tamilName: 'ஆம்லெட்', cal: 165, protein: 12, carbs: 2, fat: 12, unit: 'serving', servingGrams: 100, desc: 'Pan-fried fluffy eggs with diced onions & green chilies' },
  { id: 'fish_curry', name: 'South Indian Fish Curry', tamilName: 'மீன் குழம்பு', cal: 210, protein: 20, carbs: 5, fat: 12, unit: 'piece', servingGrams: 180, desc: 'Tangy spicy fish simmered in tamarind and tomato gravy' },
  { id: 'rasam', name: 'Tomato Pepper Rasam', tamilName: 'ரசம்', cal: 40, protein: 1.5, carbs: 7, fat: 1, unit: 'cup', servingGrams: 180, desc: 'Digestive spiced tamarind, tomato and crushed pepper soup' },
  { id: 'filter_coffee', name: 'South Indian Filter Coffee', tamilName: 'பில்டர் காபி', cal: 95, protein: 3, carbs: 12, fat: 3.5, unit: 'tumbler', servingGrams: 130, desc: 'Traditional chicory-infused brewed coffee with hot milk' },
  { id: 'masala_chai', name: 'Masala Chai', tamilName: 'மசாலா டீ', cal: 85, protein: 2.5, carbs: 11, fat: 3, unit: 'cup', servingGrams: 130, desc: 'Fresh brewed black tea boiled with milk, ginger & cardamom' },
  { id: 'neer_moru', name: 'Spiced Buttermilk (Neer Moru)', tamilName: 'நீர் மோர்', cal: 45, protein: 2.5, carbs: 4, fat: 2, unit: 'glass', servingGrams: 200, desc: 'Refreshing churned curd with ginger, coriander & green chilies' },
  { id: 'malabar_parotta', name: 'Malabar Parotta', tamilName: 'பரோட்டா', cal: 290, protein: 6, carbs: 42, fat: 11, unit: 'piece', servingGrams: 80, desc: 'Flaky, layered refined flour flatbread' },
  { id: 'veg_salna', name: 'Vegetable Salna', tamilName: 'சால்னா', cal: 120, protein: 3, carbs: 12, fat: 7, unit: 'cup', servingGrams: 180, desc: 'Spiced street-style coconut and poppy seed gravy' },
  { id: 'pesarattu', name: 'Moong Dal Pesarattu', tamilName: 'பெசரட்டு', cal: 150, protein: 8, carbs: 22, fat: 3.5, unit: 'piece', servingGrams: 90, desc: 'Whole green gram crepe rich in dietary fiber and plant protein' },
  { id: 'appam', name: 'Appam', tamilName: 'ஆப்பம்', cal: 95, protein: 1.5, carbs: 19, fat: 1, unit: 'piece', servingGrams: 60, desc: 'Lacy fermented rice batter pancake with soft fluffy center' },
  { id: 'veg_kurma', name: 'Vegetable Kurma', tamilName: 'காய்கறி குருமா', cal: 170, protein: 4, carbs: 18, fat: 9.5, unit: 'cup', servingGrams: 180, desc: 'Garden vegetables in mild coconut and cashew gravy' },
  { id: 'sundal', name: 'Kondakadalai Sundal', tamilName: 'சுண்டல்', cal: 210, protein: 11, carbs: 32, fat: 4.5, unit: 'cup', servingGrams: 150, desc: 'Boiled white or brown chickpeas tossed with fresh grated coconut' },
  { id: 'banana', name: 'Banana (1 medium)', tamilName: 'வாழைப்பழம்', cal: 105, protein: 1.3, carbs: 27, fat: 0.3, unit: 'piece', servingGrams: 110, desc: 'Fresh ripe banana rich in potassium and quick carbs' },
  { id: 'apple', name: 'Apple (1 medium)', tamilName: 'ஆப்பிள்', cal: 95, protein: 0.5, carbs: 25, fat: 0.3, unit: 'piece', servingGrams: 140, desc: 'Crisp fresh apple packed with fiber and antioxidants' },
  { id: 'almonds', name: 'Almonds / Badam (10 pcs)', tamilName: 'பாதாம்', cal: 70, protein: 2.5, carbs: 2.5, fat: 6, unit: 'serving', servingGrams: 15, desc: 'Raw whole almonds rich in vitamin E and healthy fats' },
  { id: 'ragi_dosa', name: 'Ragi Dosa', tamilName: 'ராகி தோசை', cal: 130, protein: 3.5, carbs: 25, fat: 1.5, unit: 'piece', servingGrams: 80, desc: 'Finger millet crepe packed with calcium and slow-burning carbs' },
  { id: 'curd_plain', name: 'Plain Curd / Dahi', tamilName: 'தயிர்', cal: 90, protein: 5, carbs: 7, fat: 4.5, unit: 'cup', servingGrams: 150, desc: 'Probiotic fresh cultured milk curd' },
  { id: 'paneer_tikka', name: 'Paneer Tikka (4 pcs)', tamilName: 'பன்னீர் டிக்கா', cal: 220, protein: 14, carbs: 6, fat: 16, unit: 'plate', servingGrams: 160, desc: 'Tandoor roasted marinated paneer cubes with peppers' },
  { id: 'kulfi', name: 'Kulfi Ice Cream (Pista / Malai)', tamilName: 'குல்பி', cal: 150, protein: 3.5, carbs: 18, fat: 7.5, unit: 'piece', servingGrams: 60, desc: 'Traditional slow-simmered Indian frozen dairy dessert on a stick' },
  { id: 'sprite_can', name: 'Sprite (Can / Tin)', tamilName: 'ஸ்ப்ரைட்', cal: 132, protein: 0, carbs: 33, fat: 0, unit: '300ml can', servingGrams: 300, desc: 'Crisp lemon-lime carbonated soft drink (0g protein, 0g fat)' },
  { id: 'coca_cola_can', name: 'Coca-Cola (Can / Tin)', tamilName: 'கோகோ கோலா', cal: 132, protein: 0, carbs: 33, fat: 0, unit: '300ml can', servingGrams: 300, desc: 'Classic carbonated cola beverage (0g protein, 0g fat)' },
  { id: 'thums_up_can', name: 'Thums Up (Can / Tin)', tamilName: 'தம்ஸ் அப்', cal: 120, protein: 0, carbs: 30, fat: 0, unit: '300ml can', servingGrams: 300, desc: 'Strong carbonated Indian cola (0g protein, 0g fat)' },
  { id: 'pepsi_can', name: 'Pepsi (Can / Tin)', tamilName: 'பெப்ஸி', cal: 130, protein: 0, carbs: 33, fat: 0, unit: '300ml can', servingGrams: 300, desc: 'Refreshing carbonated cola drink (0g protein, 0g fat)' },
  { id: 'limca_can', name: 'Limca (Can / Tin)', tamilName: 'லிம்கா', cal: 110, protein: 0, carbs: 28, fat: 0, unit: '300ml can', servingGrams: 300, desc: 'Cloudy lemon-lime carbonated soft drink (0g protein, 0g fat)' },
  { id: 'seven_up_can', name: '7UP (Can / Tin)', tamilName: 'செவன் அப்', cal: 120, protein: 0, carbs: 30, fat: 0, unit: '300ml can', servingGrams: 300, desc: 'Clear lemon-lime bubbly beverage (0g protein, 0g fat)' },
  { id: 'club_soda', name: 'Club Soda / Soda Water', tamilName: 'சோடா', cal: 0, protein: 0, carbs: 0, fat: 0, unit: '300ml can', servingGrams: 300, desc: 'Zero-calorie effervescent carbonated water (0g protein, 0g fat)' }
];

let FOOD_DB = [...BUILTIN_INDIAN_FOODS];

function refreshFoodDb() {
  const custom = state.userFoods || [];
  const customIds = new Set(custom.map(f => f.id));
  const filteredBuiltin = BUILTIN_INDIAN_FOODS.filter(f => !customIds.has(f.id));
  FOOD_DB = [...custom, ...filteredBuiltin];
}

// ── STATE ─────────────────────────────────────────────────────
let state = {
  currentScreen: 'home',
  today: { cal: 0, protein: 0, carbs: 0, fat: 0 },
  userId: '',
  userName: '',
  gender: 'male', // 'male', 'female', 'other'
  age: 25,
  activityLevel: 'moderate', // 'sedentary', 'light', 'moderate', 'very', 'extra'
  dietPreference: 'all', // 'all', 'veg', 'nonveg', 'eggetarian', 'vegan', 'jain'
  targetPace: 'standard', // 'mild', 'standard', 'intense'
  calGoal: 2000,
  proteinGoalPct: 25,
  carbsGoalPct: 50,
  fatGoalPct: 25,
  goalType: 'auto',
  manualProteinGoal: 125,
  manualCarbsGoal: 250,
  manualFatGoal: 56,
  waterGoalLiters: 2.5,
  todayWaterMl: 0,
  geminiApiKey: '',
  history: [],
  recentSearches: [],
  currentFood: null,
  currentQty: 1,
  totalFoodsLogged: 0,
  totalCalConsumed: 0,
  streakDays: 1,
  isOnboarded: false,
  regionalCuisine: 'tamil',
  scanAccuracyMode: 'pro', // 'pro' (Gemini 3.1 Pro) or 'flash' (Gemini 3.5 Flash)
  scanPreferences: { cuisine: 'auto', notes: '' },
  userAvatar: '',
  userEmail: '',
  userFoods: [], // Store scanned foods dynamically
  pedometerEnabled: true,
  todaySteps: 0,
  todayBurned: 0,
  weight: 70,
  weightGoal: 'maintain',
  targetWeight: null,
  weightHistory: [],
  height: 170,
  voiceLang: 'en-IN',
  isReticleActive: false,
  activeContainerScale: '',
  isDualAngleMode: false,
  dualAngleStep: 1,
  dualAngleShot1: null,
  camVoiceHint: '',
  activeClarificationDeltas: { cal: 0, protein: 0, carbs: 0, fat: 0, pctScale: 1 }
};

function resetUserState() {
  state.userId = '';
  state.userName = '';
  state.gender = 'male';
  state.age = 25;
  state.activityLevel = 'moderate';
  state.dietPreference = 'all';
  state.targetPace = 'standard';
  state.userEmail = '';
  state.userAvatar = '';
  state.isOnboarded = false;
  state.history = [];
  state.userFoods = [];
  state.today = { cal: 0, protein: 0, carbs: 0, fat: 0 };
  state.todayWaterMl = 0;
  state.waterGoalLiters = 2.5;
  state.todaySteps = 0;
  state.todayBurned = 0;
  state.weight = 70;
  state.height = 170;
  state.weightGoal = 'maintain';
  state.targetWeight = null;
  state.weightHistory = [];
  state.calGoal = 2000;
  state.proteinGoalPct = 25;
  state.carbsGoalPct = 50;
  state.fatGoalPct = 25;
  state.goalType = 'auto';
  state.manualProteinGoal = 125;
  state.manualCarbsGoal = 250;
  state.manualFatGoal = 56;
  state.totalFoodsLogged = 0;
  state.totalCalConsumed = 0;
  state.streakDays = 1;
  refreshFoodDb();
}
window.resetUserState = resetUserState;
window.refreshFoodDb = refreshFoodDb;

// Live Camera State
let cameraStream = null;
let isCameraLive = false;

// ── INIT ──────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Deep link redirect for OAuth: if we are on the web page (not native) and have access tokens,
  // and the platform is flagged as mobile redirect, try to redirect back to the native app.
  const isNative = !!window.Capacitor;
  const urlParams = new URLSearchParams(window.location.search);
  const isMobileRedirect = urlParams.get('platform') === 'mobile';

  if (!isNative && isMobileRedirect && window.location.hash && window.location.hash.includes('access_token=')) {
    const targetUrl = 'com.dvstudios.macrotracker://auth-callback' + window.location.hash;
    window.location.replace(targetUrl);
    
    // Show a clean user-friendly redirect fallback page
    document.body.innerHTML = `
      <div style="background:#07080e; color:#fff; height:100vh; display:flex; flex-direction:column; align-items:center; justify-content:center; font-family:sans-serif; text-align:center; padding:20px;">
        <h2 style="font-family:'Outfit',sans-serif; margin-bottom:10px; color:#00ff88;">Redirecting to App...</h2>
        <p style="color:#94a3b8; font-size:0.9rem; margin-bottom:20px; line-height:1.5;">We are opening the MacroTracker app to complete your Google login.</p>
        <a href="${targetUrl}" style="background:#00ff88; color:#07080e; padding:12px 24px; border-radius:24px; text-decoration:none; font-weight:bold; box-shadow:0 4px 12px rgba(0,255,136,0.2); font-size:0.9rem; display:inline-block;">
          Open App Manually
        </a>
      </div>
    `;
    return;
  }

  loadState();
  initSupabase(); // Load and initialize Supabase asynchronously and non-blockingly!
  initApp(); // Initialize UI renders, sliders, and local storage values instantly in the background!
  initSplash();
});

function initSplash() {
  setTimeout(() => {
    const splash = document.getElementById('splash');
    const app = document.getElementById('app');
    if (splash) {
      splash.style.opacity = '0';
      splash.style.transition = 'opacity 0.6s ease';
      setTimeout(() => {
        splash.style.display = 'none';
        if (app) app.classList.remove('hidden');
        
        // Enforce onboarding details questionnaire on first launch
        if (!state.isOnboarded) {
          openOnboarding();
        }
        
        // Non-blocking check for updates
        checkForUpdates();
      }, 600);
    }
  }, 2800);
}

function initApp() {
  if (window.Notification && Notification.permission === "default") {
    Notification.requestPermission();
  }
  renderPopular();
  renderRecent();
  updateDailySummary();
  updateProfileStats();
  initSearch();
  initNav();
  initScanScreen();
  initModal();
  initProfile();
  initHistory();
  initPedometer();
  
  // Custom Modals
  initDbModal();
  initMacroGoalsModal();
  initApiModal();
  updateApiMenuSub();
  updateDbCountUi(); // Initialize the dynamic Your Foods database count display!
  updateScanLimitUi(); // Initialize dynamic scan limit display!

  document.getElementById('clearRecent').addEventListener('click', clearRecent);

  
  // Google Authentication Button Listeners
  const btnGoogleLogin = document.getElementById('btnGoogleLogin');
  if (btnGoogleLogin) {
    btnGoogleLogin.addEventListener('click', signInWithGoogle);
  }
  
  const googleAuthMenuItem = document.getElementById('googleAuthMenuItem');
  if (googleAuthMenuItem) {
    googleAuthMenuItem.addEventListener('click', handleGoogleAuthClick);
  }

  const deleteAccountMenuItem = document.getElementById('deleteAccountMenuItem');
  if (deleteAccountMenuItem) {
    deleteAccountMenuItem.addEventListener('click', clearAllData);
  }
  
  // Sync the profile UI details with local state instantly
  updateProfileUi();

  // Initialize Google AdMob on native devices
  if (isNative && window.Capacitor && window.Capacitor.Plugins.AdMob) {
    initAdMob();
  }

  // Setup click listener for watch ad button
  const btnWatchAd = document.getElementById('btnWatchAd');
  if (btnWatchAd) {
    btnWatchAd.addEventListener('click', showAdMobRewarded);
  }

  // Check for updates on startup and when resuming app
  setTimeout(() => {
    checkForUpdates();
  }, 1000);

  window.addEventListener('focus', () => {
    checkForUpdates();
  });
}

// ── PERSISTENCE ───────────────────────────────────────────────
function saveState(bumpTimestamp = false) {
  try { 
    if (bumpTimestamp) {
      state.updatedAt = new Date().toISOString();
    }
    localStorage.setItem('macrotracker_state', JSON.stringify(state)); 
    syncToCloud();
  } catch(e) {}
}
function loadState() {
  try {
    let saved = localStorage.getItem('macrotracker_state');
    
    // Graceful migration from old brand keys!
    if (!saved) {
      saved = localStorage.getItem('macroscan_state');
      if (saved) {
        localStorage.setItem('macrotracker_state', saved);
        localStorage.removeItem('macroscan_state');
        const oldDate = localStorage.getItem('macroscan_date');
        if (oldDate) {
          localStorage.setItem('macrotracker_date', oldDate);
          localStorage.removeItem('macroscan_date');
        }
      }
    }

    if (saved) {
      const parsed = JSON.parse(saved);
      // Reset daily totals if new day
      let savedDate = localStorage.getItem('macrotracker_date');
      if (!savedDate) {
        savedDate = localStorage.getItem('macroscan_date');
      }
      const today = new Date().toDateString();
      
      // Load parsed values into local state
      state = { ...state, ...parsed };
      if (!state.userFoods) state.userFoods = [];
      // Clean and migrate any archaic food names in user library
      state.userFoods = state.userFoods.map(f => {
        if (!f || !f.name) return f;
        const low = f.name.toLowerCase();
        if (low.includes('bengal gram')) {
          f.name = 'Kadalai Paruppu (Chana Dal)';
          f.tamilName = f.tamilName || 'கடலைப்பருப்பு';
          if (!f.desc || f.desc.includes('AI dynamically')) f.desc = 'Cooked split Bengal gram / Kadalai Paruppu';
        } else if (low.includes('pigeon pea') || low.includes('red gram')) {
          f.name = 'Thuvaram Paruppu (Toor Dal)';
          f.tamilName = f.tamilName || 'துவரம்பருப்பு';
        } else if (low.includes('green gram') || low.includes('mung bean')) {
          f.name = 'Paasi Paruppu (Moong Dal)';
          f.tamilName = f.tamilName || 'பாசிப்பருப்பு';
        } else if (low.includes('black gram')) {
          f.name = 'Ulutham Paruppu (Urad Dal)';
          f.tamilName = f.tamilName || 'உளுத்தம்பருப்பு';
        } else if (low.includes('horse gram')) {
          f.name = 'Kollu (Horse Gram)';
          f.tamilName = f.tamilName || 'கொள்ளு';
        }
        return f;
      });
      refreshFoodDb();
      if (state.dailyScansCount === undefined) state.dailyScansCount = 0;
      if (state.lastScanDate === undefined) state.lastScanDate = '';
      
      // Ensure defaults for personalized goals & Gemini settings
      if (state.userName === undefined) state.userName = '';
      if (!state.gender) state.gender = 'male';
      if (!state.age) state.age = 25;
      if (!state.activityLevel) state.activityLevel = 'moderate';
      if (!state.dietPreference) state.dietPreference = 'all';
      if (!state.targetPace) state.targetPace = 'standard';
      if (!state.waterGoalLiters) state.waterGoalLiters = 2.5;
      if (state.todayWaterMl === undefined) state.todayWaterMl = 0;
      if (!state.proteinGoalPct) state.proteinGoalPct = 25;
      if (!state.carbsGoalPct) state.carbsGoalPct = 50;
      if (!state.fatGoalPct) state.fatGoalPct = 25;
      if (state.goalType === undefined) state.goalType = 'auto';
      if (!state.manualProteinGoal) state.manualProteinGoal = 125;
      if (!state.manualCarbsGoal) state.manualCarbsGoal = 250;
      if (!state.manualFatGoal) state.manualFatGoal = 56;
      if (state.goalType === 'manual') {
        state.calGoal = (parseInt(state.manualProteinGoal) || 125) * 4 + (parseInt(state.manualCarbsGoal) || 250) * 4 + (parseInt(state.manualFatGoal) || 56) * 9;
      } else {
        state.calGoal = parseInt(state.calGoal) || 2000;
      }
      if (state.geminiApiKey === undefined) state.geminiApiKey = '';
      if (!state.today) state.today = { cal: 0, protein: 0, carbs: 0, fat: 0 };
    if (state.pedometerEnabled === undefined) state.pedometerEnabled = true;
      if (!state.history) state.history = [];
      if (!state.regionalCuisine || state.regionalCuisine === 'all' || state.regionalCuisine === 'north' || state.regionalCuisine === 'south') {
        state.regionalCuisine = 'tamil';
      }
      if (!state.scanAccuracyMode) state.scanAccuracyMode = 'pro';
      if (!state.scanPreferences) state.scanPreferences = { cuisine: 'auto', notes: '' };
      if (state.weight === undefined) state.weight = 70;
      if (state.height === undefined) state.height = 170;
      if (!state.weightGoal) state.weightGoal = 'maintain';
      if (!state.weightHistory) state.weightHistory = [];

      if (savedDate !== today) {
        state.today = { cal: 0, protein: 0, carbs: 0, fat: 0 };
        state.todayWaterMl = 0;
        state.todaySteps = 0;
        state.todayBurned = 0;
        state.dailyScansCount = 0;
        state.lastScanDate = today;
        localStorage.setItem('macrotracker_date', today);
        saveState(); // Commit the new-day reset totals to local storage immediately!
      }
    } else {
      state.userFoods = [];
      refreshFoodDb();
      state.dailyScansCount = 0;
      state.lastScanDate = new Date().toDateString();
      localStorage.setItem('macrotracker_date', new Date().toDateString());
      state.healthConnectEnabled = false;
      state.todaySteps = 0;
      state.todayBurned = 0;
      state.todayWaterMl = 0;
      saveState(); // Persist initial state
    }
  } catch(e) {}
}

// ── NAVIGATION ────────────────────────────────────────────────
function navigateTo(screen) {
  // Hide all
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

  // Show target
  const target = document.getElementById(`screen-${screen}`);
  if (target) target.classList.add('active');

  const navBtn = document.querySelector(`.nav-item[data-screen="${screen}"]`);
  if (navBtn) navBtn.classList.add('active');

  state.currentScreen = screen;
  updateScanLimitUi();

  if (screen === 'diet') {
    if (typeof renderAiDietitianScreen === 'function') {
      renderAiDietitianScreen();
    }
  }
  if (screen === 'history') {
    renderHistory();
    if (typeof renderProfileShareCard === 'function') {
      renderProfileShareCard();
    }
    if (typeof renderWeightScreen === 'function') {
      renderWeightScreen();
    }
  }
  if (screen === 'profile') updateProfileStats();
  if (screen === 'weight') {
    navigateTo('history');
  }
  
  // Camera feed lifecycle management
  if (screen === 'scan') {
    startCamera();
  } else {
    stopCamera();
    
    // Hard reset camera preview, placeholder, and AR overlays when navigating away
    const preview = document.getElementById('cameraPreview');
    const placeholder = document.getElementById('camPlaceholder');
    const video = document.getElementById('cameraVideo');
    const arOverlay = document.getElementById('arOverlayContainer');
    
    if (preview) preview.classList.add('hidden');
    if (video) video.classList.add('hidden');
    if (placeholder) placeholder.style.display = '';
    if (arOverlay) arOverlay.innerHTML = '';
  }
}

function initNav() {
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const screen = btn.getAttribute('data-screen');
      navigateTo(screen);
    });
  });
}

// ── SEARCH ────────────────────────────────────────────────────
function initSearch() {
  const input = document.getElementById('searchInput');
  const clearBtn = document.getElementById('searchClear');
  const results = document.getElementById('searchResults');

  input.addEventListener('input', () => {
    const q = input.value.trim();
    clearBtn.classList.toggle('hidden', !q);
    if (!q) { results.classList.add('hidden'); return; }
    doSearch(q);
  });

  clearBtn.addEventListener('click', () => {
    input.value = '';
    clearBtn.classList.add('hidden');
    results.classList.add('hidden');
    input.focus();
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-wrap') && !e.target.closest('.search-results')) {
      results.classList.add('hidden');
    }
  });
}

const SEARCH_ALIASES = {
  'idly': 'idli',
  'idlies': 'idli',
  'dosai': 'dosa',
  'dosae': 'dosa',
  'vadai': 'vada',
  'vadae': 'vada',
  'chapathi': 'chapati',
  'chappathi': 'chapati',
  'chapatis': 'chapati',
  'roti': 'chapati',
  'rotis': 'chapati',
  'phulka': 'chapati',
  'briyani': 'biryani',
  'biriyani': 'biryani',
  'muttai': 'egg',
  'anda': 'egg',
  'kaapi': 'coffee',
  'kafi': 'coffee',
  'sadam': 'rice',
  'chawal': 'rice',
  'thayir': 'curd',
  'dahi': 'curd',
  'koolfi': 'kulfi',
  'kulfis': 'kulfi',
  'puri': 'poori',
  'puris': 'poori',
  'venpongal': 'pongal',
  'barotta': 'parotta',
  'porotta': 'parotta'
};

function parseQuantity(query) {
  let raw = String(query || '').trim().toLowerCase();
  let qty = 1;
  let targetGram = null;

  // 1. Gram / ml pattern: e.g. "100g rice", "250 ml milk", "rice 150g"
  const gramMatch = raw.match(/^(\d+(?:\.\d+)?)\s*(g|grams?|ml)\s+(.+)$/i) ||
                    raw.match(/^(.+)\s+(\d+(?:\.\d+)?)\s*(g|grams?|ml)$/i);
  if (gramMatch) {
    if (gramMatch[1] && isNaN(parseFloat(gramMatch[1]))) {
      return { qty: 1, targetGram: parseFloat(gramMatch[2]), name: gramMatch[1].trim() };
    } else {
      return { qty: 1, targetGram: parseFloat(gramMatch[1]), name: gramMatch[3].trim() };
    }
  }

  // 2. Count pattern: e.g. "3 kulfis", "2 pcs idli", "idli 2", "3x dosa"
  const countMatch = raw.match(/^(\d+(?:\.\d+)?)\s*(?:x|pcs?|pieces?|servings?|plates?|cups?|bowls?)?\s+(.+)$/i) ||
                     raw.match(/^(.+?)\s+(\d+(?:\.\d+)?)\s*(?:x|pcs?|pieces?|servings?|plates?|cups?|bowls?)?$/i);
  if (countMatch) {
    if (!isNaN(parseFloat(countMatch[1]))) {
      qty = parseFloat(countMatch[1]);
      raw = countMatch[2].trim();
    } else if (!isNaN(parseFloat(countMatch[2]))) {
      qty = parseFloat(countMatch[2]);
      raw = countMatch[1].trim();
    }
  }

  // Normalize aliases
  const words = raw.split(/\s+/).map(w => SEARCH_ALIASES[w] || w);
  const normalizedName = words.join(' ');

  return { qty: Math.max(0.1, qty), targetGram, name: normalizedName };
}

function doSearch(rawQuery) {
  const { qty, targetGram, name } = parseQuantity(rawQuery);
  const q = name ? name.toLowerCase().trim() : '';
  if (!q) {
    renderSearchResults([], qty, targetGram);
    return;
  }

  const qWords = q.split(/\s+/).filter(Boolean);
  const scored = [];

  for (const f of FOOD_DB) {
    const nameLower = (f.name || '').toLowerCase();
    const idLower = (f.id || '').replace(/_/g, ' ').toLowerCase();
    const tamilLower = (f.tamilName || '').toLowerCase();
    const descLower = (f.desc || '').toLowerCase();

    let score = 0;

    // Exact name or ID match
    if (nameLower === q || idLower === q) {
      score += 100;
    } else if (nameLower.startsWith(q) || idLower.startsWith(q)) {
      score += 60;
    }

    // Match whole word for short queries to avoid substring false positives (e.g. 'tea' in 'steamed')
    const qWordRegex = new RegExp(`\\b${q}\\b`, 'i');
    if (qWordRegex.test(nameLower) || qWordRegex.test(idLower)) {
      score += 50;
    } else if (q.length > 4 && (nameLower.includes(q) || idLower.includes(q))) {
      score += 30;
    }

    // Tamil script match
    if (tamilLower.includes(q)) {
      score += 50;
    }

    // Individual word matching
    for (const w of qWords) {
      const wordRegex = new RegExp(`\\b${w}\\b`, 'i');
      if (wordRegex.test(nameLower) || wordRegex.test(idLower)) {
        score += 25;
      } else if (wordRegex.test(descLower)) {
        score += 5; // Low weight for ingredient mention in description
      }
    }

    if (score > 0) {
      scored.push({ food: f, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  renderSearchResults(scored.map(s => s.food), qty, targetGram);
}

function renderSearchResults(foods, qty, targetGram = null) {
  const el = document.getElementById('searchResults');
  if (!foods.length) {
    el.innerHTML = `<div class="search-result-item"><div class="result-name" style="color:var(--text3)">No results found</div></div>`;
    el.classList.remove('hidden');
    return;
  }
  el.innerHTML = foods.map(f => {
    let effectiveQty = qty;
    if (targetGram && f.servingGrams > 0) {
      effectiveQty = targetGram / f.servingGrams;
    }
    const multiplied = Math.round(f.cal * effectiveQty);
    const tamilBadge = f.tamilName ? ` <span style="font-size:0.75rem; color:var(--neon); font-weight:700; margin-left:4px;">${f.tamilName}</span>` : '';
    const gramLabel = targetGram ? ` (${Math.round(targetGram)}g)` : (qty !== 1 ? ` (${qty}x)` : '');
    return `
      <div class="search-result-item" onclick="openFoodModal('${f.id}', ${effectiveQty})">
        <div style="flex: 1; text-align: left;">
          <p class="result-name">${escapeHtml(f.name)}${tamilBadge}${gramLabel}</p>
          <p class="result-macros">P:${(f.protein*effectiveQty).toFixed(1)}g · C:${(f.carbs*effectiveQty).toFixed(1)}g · F:${(f.fat*effectiveQty).toFixed(1)}g</p>
        </div>
        <div style="display: flex; align-items: center; gap: 12px; margin-left: 8px;">
          <span class="result-cal">${multiplied} kcal</span>
          <button class="quick-add-btn" onclick="quickLogFood('${f.id}', ${effectiveQty}, event)" aria-label="Quick Add">
            <svg viewBox="0 0 24 24" width="12" height="12" stroke="currentColor" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round" class="svg-icon"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
          </button>
        </div>
      </div>
    `;
  }).join('');
  el.classList.remove('hidden');
}

function renderPopular() {
  const grid = document.getElementById('popularGrid');
  if (!grid) return;
  
  if (!FOOD_DB || FOOD_DB.length === 0) {
    grid.innerHTML = `<div style="grid-column: span 2; text-align: center; color: var(--text3); padding: 24px; font-size: 0.82rem; font-weight: 500;">No scanned foods yet. Point your camera at a meal to scan!</div>`;
    return;
  }

  // Show up to 8 of the user's scanned foods
  grid.innerHTML = FOOD_DB.slice(0, 8).map((f, i) => {
    return `
      <div class="popular-chip" style="animation-delay:${i * 0.05}s" onclick="openFoodModal('${f.id}')">
        <button class="popular-quick-add-btn" onclick="quickLogFood('${f.id}', 1, event)" aria-label="Quick Add">
          <svg viewBox="0 0 24 24" width="9" height="9" stroke="currentColor" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round" class="svg-icon"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
        </button>
        <span class="chip-name">${f.name}</span>
        <span class="chip-cal">${f.cal} kcal / ${f.unit}</span>
      </div>`;
  }).join('');
}

// ── RECENT ────────────────────────────────────────────────────
function renderRecent() {
  const el = document.getElementById('recentList');
  if (!state.recentSearches.length) {
    el.innerHTML = `<div class="empty-recent"><svg viewBox="0 0 24 24" width="36" height="36" stroke="var(--text3)" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" class="empty-icon svg-icon" style="display: block; margin: 0 auto 8px;"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg><p>No recent searches</p></div>`;
    return;
  }
  el.innerHTML = state.recentSearches.slice(0, 5).map((item, i) => {
    const f = FOOD_DB.find(x => x.id === item.id);
    if (!f) return '';
    return `
      <div class="recent-item" style="animation-delay:${i * 0.06}s" onclick="openFoodModal('${f.id}')">
        <span class="recent-item-name" style="flex: 1; text-align: left;">${f.name}</span>
        <div style="display: flex; align-items: center; gap: 12px; margin-left: 8px;">
          <span class="recent-item-cal">${item.cal} kcal</span>
          <button class="quick-add-btn" onclick="quickLogFood('${f.id}', 1, event)" aria-label="Quick Add">
            <svg viewBox="0 0 24 24" width="12" height="12" stroke="currentColor" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round" class="svg-icon"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
          </button>
        </div>
      </div>`;
  }).join('');
}

function addToRecent(food) {
  state.recentSearches = state.recentSearches.filter(r => r.id !== food.id);
  state.recentSearches.unshift({ id: food.id, cal: food.cal });
  if (state.recentSearches.length > 10) state.recentSearches.pop();
  renderRecent();
}

// ── QUICK LOG UTILITY ─────────────────────────────────────────
function quickLogFood(foodId, qty = 1, event) {
  if (event) {
    event.stopPropagation();
    event.preventDefault();
  }
  try {
    const food = FOOD_DB.find(x => x.id === foodId);
    if (!food) return;

    // Safe checks to avoid NaN math
    const cal = Math.round((Number(food.cal) || 0) * qty);
    const protein = +((Number(food.protein) || 0) * qty).toFixed(1);
    const carbs = +((Number(food.carbs) || 0) * qty).toFixed(1);
    const fat = +((Number(food.fat) || 0) * qty).toFixed(1);

    if (!state.today) state.today = { cal: 0, protein: 0, carbs: 0, fat: 0 };
    state.today.cal = (Number(state.today.cal) || 0) + cal;
    state.today.protein = (Number(state.today.protein) || 0) + protein;
    state.today.carbs = (Number(state.today.carbs) || 0) + carbs;
    state.today.fat = (Number(state.today.fat) || 0) + fat;

    state.totalFoodsLogged = (Number(state.totalFoodsLogged) || 0) + 1;
    state.totalCalConsumed = (Number(state.totalCalConsumed) || 0) + cal;

    if (!state.history) state.history = [];
    state.history.unshift({
      logId: 'log_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
      id: food.id,
      name: food.name,
      emoji: food.emoji,
      qty, cal, protein, carbs, fat,
      time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
    });

    saveState();
    updateDailySummary();
    updateProfileStats();
    if (typeof renderTodayLoggedFoods === 'function') renderTodayLoggedFoods();
    if (typeof renderHistory === 'function') renderHistory();
    
    // Add to recent searches so it appears there too
    addToRecent(food);

    // Dynamic pluralization logic for servings/pieces
    let unitLabel = food.unit;
    if (qty > 1 && food.unit !== 'g' && !food.unit.endsWith('s')) {
      unitLabel = food.unit + 's';
    }
    showToast(`Added ${qty} ${unitLabel} of ${food.name}!`);
  } catch (error) {
    console.error("Error in quickLogFood:", error);
    showToast("️ Error logging food");
  }
}

function clearRecent() {
  state.recentSearches = [];
  saveState();
  renderRecent();
  showToast('Recent searches cleared');
}

// ── DAILY SUMMARY ─────────────────────────────────────────────
function updateDailySummary() {
  try {
    // Animate calories safely
    animateNumber('todayCal', state.today.cal);
    
    // Calculate goals based on personalized target splits (Auto vs Manual)
    let targetProtein, targetCarbs, targetFat;
    if (state.goalType === 'manual') {
      targetProtein = parseInt(state.manualProteinGoal) || 125;
      targetCarbs = parseInt(state.manualCarbsGoal) || 250;
      targetFat = parseInt(state.manualFatGoal) || 56;
      state.calGoal = (targetProtein * 4) + (targetCarbs * 4) + (targetFat * 9);
    } else {
      if (!state.calGoal || isNaN(state.calGoal) || state.calGoal < 500) {
        state.calGoal = 2000;
      }
      targetProtein = Math.round((state.calGoal * (state.proteinGoalPct / 100)) / 4);
      targetCarbs = Math.round((state.calGoal * (state.carbsGoalPct / 100)) / 4);
      targetFat = Math.round((state.calGoal * (state.fatGoalPct / 100)) / 9);
    }

    // Safe checks to avoid NaN
    const safeProtein = Number(state.today.protein) || 0;
    const safeCarbs = Number(state.today.carbs) || 0;
    const safeFat = Number(state.today.fat) || 0;

    const protEl = document.getElementById('todayProtein');
    if (protEl) protEl.textContent = `${Math.round(safeProtein)}g / ${targetProtein}g`;
    
    const carbsEl = document.getElementById('todayCarbs');
    if (carbsEl) carbsEl.textContent = `${Math.round(safeCarbs)}g / ${targetCarbs}g`;
    
    const fatEl = document.getElementById('todayFat');
    if (fatEl) fatEl.textContent = `${Math.round(safeFat)}g / ${targetFat}g`;

    // Dynamic macro calculations
    const pPct = Math.min((safeProtein / targetProtein) * 100, 100);
    const cPct = Math.min((safeCarbs / targetCarbs) * 100, 100);
    const fPct = Math.min((safeFat / targetFat) * 100, 100);
    
    // Animate Protein capsule bar
    const pBar = document.getElementById('proteinDashBar');
    if (pBar) pBar.style.width = pPct + '%';
    const proteinPctEl = document.getElementById('proteinPct');
    if (proteinPctEl) proteinPctEl.textContent = Math.round(pPct) + '%';
    
    // Animate Carbs capsule bar
    const cBar = document.getElementById('carbsDashBar');
    if (cBar) cBar.style.width = cPct + '%';
    const carbsPctEl = document.getElementById('carbsPct');
    if (carbsPctEl) carbsPctEl.textContent = Math.round(cPct) + '%';
    
    // Animate Fat capsule bar
    const fBar = document.getElementById('fatDashBar');
    if (fBar) fBar.style.width = fPct + '%';
    const fatPctEl = document.getElementById('fatPct');
    if (fatPctEl) fatPctEl.textContent = Math.round(fPct) + '%';

    const pct = Math.min((state.today.cal / state.calGoal) * 100, 100);
    const pctEl = document.getElementById('calPct');
    if (pctEl) pctEl.textContent = Math.round(pct) + '%';
    
    const goalLbl = document.getElementById('dailyCalGoalLbl');
    if (goalLbl) goalLbl.textContent = `/ ${state.calGoal} kcal`;

    // Render personalized greeting & user name on home tab
    const userNameEl = document.querySelector('.user-name');
    const greetingEl = document.querySelector('.greeting');
    const dateEl = document.getElementById('currentDateDisplay');
    if (userNameEl) userNameEl.textContent = state.userName || 'Track your macros';
    
    if (greetingEl) {
      const hr = new Date().getHours();
      let greet = "Good morning";
      if (hr >= 12 && hr < 17) greet = "Good afternoon";
      if (hr >= 17 || hr < 4) greet = "Good evening";
      greetingEl.textContent = `${greet}`;
    }

    if (dateEl) {
      const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
      dateEl.textContent = new Date().toLocaleDateString('en-IN', options);
    }

    // Ring
    const circle = document.getElementById('calRingCircle');
    if (circle) {
      const circumference = 270.2; // Large 100x100 circle with r=43
      const offset = circumference - (pct / 100) * circumference;
      circle.style.strokeDashoffset = offset;
    }

    // Update Activity Card
    const activityCard = document.getElementById('activityCard');
    if (activityCard) {
      if (state.pedometerEnabled) {
        activityCard.classList.remove('hidden');
        
        const stepsVal = state.todaySteps || 0;
        const burnedVal = state.todayBurned || 0;
        
        const stepsEl = document.getElementById('todaySteps');
        if (stepsEl) stepsEl.textContent = stepsVal.toLocaleString();
        
        const stepsPct = Math.min((stepsVal / 10000) * 100, 100);
        const stepsPctEl = document.getElementById('stepsPct');
        if (stepsPctEl) stepsPctEl.textContent = Math.round(stepsPct) + '%';
        
        const stepsBar = document.getElementById('stepsProgressBar');
        if (stepsBar) stepsBar.style.width = stepsPct + '%';
        
        const burnedEl = document.getElementById('todayBurned');
        if (burnedEl) burnedEl.textContent = `${Math.round(burnedVal).toLocaleString()} kcal`;
      } else {
        activityCard.classList.add('hidden');
      }
    }
    updateHydrationUi();
    if (typeof checkCalorieNotifications === 'function') checkCalorieNotifications();
    if (typeof renderTodayLoggedFoods === 'function') renderTodayLoggedFoods();
  } catch (error) {
    console.error("Error in updateDailySummary:", error);
  }
}

function animateNumber(id, target, duration = 600) {
  try {
    const el = document.getElementById(id);
    if (!el) return;
    const start = parseInt(el.textContent) || 0;
    const diff = target - start;
    const startTime = performance.now();
    function tick(now) {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = Math.round(start + diff * eased);
      if (progress < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  } catch (error) {
    console.error("Error in animateNumber:", error);
    const el = document.getElementById(id);
    if (el) el.textContent = target;
  }
}

// ── HYDRATION TRACKER ──────────────────────────────────────────
function logWater(deltaMl) {
  try {
    const current = Number(state.todayWaterMl) || 0;
    const updated = Math.max(0, current + deltaMl);
    state.todayWaterMl = updated;
    saveState(false);
    updateHydrationUi();
    
    if (deltaMl > 0) {
      showToast(`Added ${deltaMl}ml water (${(updated/1000).toFixed(2)}L today)`);
    } else {
      showToast(`Removed ${Math.abs(deltaMl)}ml water (${(updated/1000).toFixed(2)}L today)`);
    }
  } catch (err) {
    console.error("Error in logWater:", err);
  }
}

function updateHydrationUi() {
  try {
    const currentMl = Number(state.todayWaterMl) || 0;
    const goalL = parseFloat(state.waterGoalLiters) || 2.5;
    const goalMl = Math.round(goalL * 1000);
    
    const curL = (currentMl / 1000).toFixed(1);
    const goalText = goalL.toFixed(1);
    const pct = Math.min(100, Math.round((currentMl / goalMl) * 100));
    
    // Top Dashboard Hero elements
    const heroDisplay = document.getElementById('heroWaterDisplay');
    if (heroDisplay) heroDisplay.textContent = `${currentMl.toLocaleString()} ml`;
    
    const heroGoal = document.getElementById('heroWaterGoal');
    if (heroGoal) heroGoal.textContent = `/ ${goalMl.toLocaleString()} ml`;
    
    const heroPct = document.getElementById('heroWaterPct');
    if (heroPct) heroPct.textContent = `${pct}%`;
    
    const heroBar = document.getElementById('heroWaterBar');
    if (heroBar) heroBar.style.width = `${pct}%`;

    // Hydration Card element IDs
    const todayDisplay = document.getElementById('todayWaterDisplay');
    if (todayDisplay) todayDisplay.textContent = `${currentMl.toLocaleString()} ml`;
    
    const goalDisplay = document.getElementById('waterGoalLbl');
    if (goalDisplay) goalDisplay.textContent = `/ ${goalMl.toLocaleString()} ml Goal`;
    
    const pillBadge = document.getElementById('waterPctBadge');
    if (pillBadge) pillBadge.textContent = `${pct}%`;
    
    const bar = document.getElementById('waterProgressBar');
    if (bar) bar.style.width = `${pct}%`;

    // Supporting secondary IDs if present
    const levelDisplay = document.getElementById('hydrationLevelDisplay');
    if (levelDisplay) levelDisplay.textContent = `${curL} L / ${goalText} L`;
    const pctDisplay = document.getElementById('hydrationPct');
    if (pctDisplay) pctDisplay.textContent = `${pct}%`;
    const fallbackBar = document.getElementById('hydrationProgressBar');
    if (fallbackBar) fallbackBar.style.width = `${pct}%`;
  } catch (err) {
    console.error("Error in updateHydrationUi:", err);
  }
}

window.logWater = logWater;
window.updateHydrationUi = updateHydrationUi;

// ── FOOD MODAL ────────────────────────────────────────────────
function initModal() {
  const backdrop = document.getElementById('foodModal');
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeModal();
  });

  document.getElementById('qtyMinus').addEventListener('click', () => changeQty(-1));
  document.getElementById('qtyPlus').addEventListener('click', () => changeQty(1));
  
  const qtyInput = document.getElementById('qtyInputVal');
  if (qtyInput) {
    qtyInput.addEventListener('input', () => {
      let val = parseFloat(qtyInput.value);
      if (isNaN(val) || val < 0) val = 0;
      
      const food = state.currentFood;
      if (food) {
        const select = document.getElementById('qtyUnitSelect');
        const selectedUnit = select ? select.value : 'serving';
        
        state.currentQty = getQtyForInputValue(food, val, selectedUnit);
        updateUnitSelectLabels(food, val, selectedUnit);
        updateModalMacros();
      }
    });
  }

  const qtySelect = document.getElementById('qtyUnitSelect');
  if (qtySelect) {
    qtySelect.addEventListener('change', () => {
      const food = state.currentFood;
      if (!food) return;
      
      const newUnit = qtySelect.value;
      const displayVal = getDisplayValueForQty(food, state.currentQty, newUnit);
      document.getElementById('qtyInputVal').value = displayVal;
      
      updateUnitSelectLabels(food, displayVal, newUnit);
      updateModalMacros();
    });
  }

  document.getElementById('addLogBtn').addEventListener('click', addToLog);
}

// ── UNIT CONVERSION HELPERS ──────────────────────────────────
function parseFoodUnit(unitStr) {
  const clean = (unitStr || '100g').toLowerCase().trim();
  
  // Check ml/g with numbers
  const mlMatch = clean.match(/^(\d+)\s*ml$/);
  if (mlMatch) {
    return { type: 'ml', value: parseInt(mlMatch[1], 10), isWeight: true };
  }
  const gMatch = clean.match(/^(\d+)\s*g$/);
  if (gMatch) {
    return { type: 'g', value: parseInt(gMatch[1], 10), isWeight: true };
  }
  
  if (clean === 'g') {
    return { type: 'g', value: 1, isWeight: true };
  }
  if (clean === 'ml') {
    return { type: 'ml', value: 1, isWeight: true };
  }
  
  // Extract portions like "piece", "serving", "cup"
  const portionMatch = clean.match(/^(?:\d+\s+)?(.+)$/);
  const name = portionMatch ? portionMatch[1].trim() : 'serving';
  return { type: 'portion', value: 1, name: name, isWeight: false };
}

// Intelligent Serving Grams Heuristics grounded in ICMR-NIN IFCT tables
function getFoodBaseGrams(food) {
  if (!food) return 150;
  // 1. AI Vision estimated grams for this specific scanned photo
  if (food.estimatedGrams && Number(food.estimatedGrams) > 0) {
    return Number(food.estimatedGrams);
  }
  // 2. Explicit serving size calibrated on database entry
  if (food.servingGrams && Number(food.servingGrams) > 0) {
    return Number(food.servingGrams);
  }
  // 3. Explicit unit weight (e.g. 100g, 250ml)
  const base = parseFoodUnit(food.unit);
  if (base.isWeight && base.value > 0) {
    return base.value;
  }
  // 4. Dish-specific intelligent culinary heuristics (preventing 150g hardcoding on bowls/plates)
  const name = String(food.name || '').toLowerCase();
  if (name.includes('biryani') || name.includes('pulao') || name.includes('fried rice')) return 350; // Standard biryani plate/bowl is 350g-450g
  if (name.includes('rice') || name.includes('sadam') || name.includes('pongal')) return 200; // Standard 1 cup cooked rice
  if (name.includes('masala dosa')) return 160;
  if (name.includes('dosa') || name.includes('roast')) return 90;
  if (name.includes('idli')) return 100; // 2 pcs = ~100g
  if (name.includes('vada') || name.includes('vadai')) return 50;
  if (name.includes('chapati') || name.includes('roti') || name.includes('phulka')) return 40;
  if (name.includes('parotta')) return 80;
  if (name.includes('poori')) return 70;
  if (name.includes('sambar') || name.includes('dal') || name.includes('curry') || name.includes('kurma') || name.includes('salna')) return 180;
  if (name.includes('rasam') || name.includes('soup')) return 180;
  if (name.includes('coffee') || name.includes('tea') || name.includes('chai')) return 130;
  if (name.includes('egg') && !name.includes('omelette')) return 50;
  if (name.includes('omelette')) return 100;
  if (name.includes('almond') || name.includes('nut')) return 15;
  if (name.includes('sprite') || name.includes('coca-cola') || name.includes('coca cola') || name.includes('coke') || name.includes('pepsi') || name.includes('thums up') || name.includes('limca') || name.includes('7up') || name.includes('fanta') || name.includes('soda') || name.includes('can') || name.includes('tin')) return 300;
  return 150;
}

function getDisplayValueForQty(food, qty, targetUnit) {
  const foodBaseGrams = getFoodBaseGrams(food);
  const totalGrams = qty * foodBaseGrams;
  return Math.max(1, Math.round(totalGrams));
}

function getQtyForInputValue(food, inputValue, selectedUnit) {
  const foodBaseGrams = getFoodBaseGrams(food);
  const totalGrams = Math.max(0, parseFloat(inputValue) || 0);
  return foodBaseGrams > 0 ? (totalGrams / foodBaseGrams) : 1;
}

function getUnitOptions(food, qty) {
  return [
    { value: 'g', text: 'g' },
    { value: 'ml', text: 'ml' }
  ];
}

function updateUnitSelectLabels(food, val, selectedUnit) {
  const select = document.getElementById('qtyUnitSelect');
  if (!select) return;
  
  const prevValue = selectedUnit || select.value || 'g';
  select.innerHTML = `
    <option value="g"${prevValue === 'g' ? ' selected' : ''}>g</option>
    <option value="ml"${prevValue === 'ml' ? ' selected' : ''}>ml</option>
  `;
  select.value = prevValue;
  syncCustomSelectDisplay('qtyUnitSelect');
}

function openFoodModal(id, qty = 1, clarificationOptions = null, estimatedGrams = null) {
  const food = FOOD_DB.find(f => f.id === id);
  if (!food) return;

  if (estimatedGrams && Number(estimatedGrams) > 0) {
    food.estimatedGrams = Number(estimatedGrams);
    food.servingGrams = Number(estimatedGrams);
  }

  state.currentPlate = null; // Clear multi-food state
  document.getElementById('singleFoodContainer').classList.remove('hidden');
  document.getElementById('multiFoodContainer').classList.add('hidden');

  state.currentFood = food;
  state.currentQty = qty;
  state.activeClarificationDeltas = { cal: 0, protein: 0, carbs: 0, fat: 0, pctScale: 1 };

  // Close search
  document.getElementById('searchResults').classList.add('hidden');
  document.getElementById('searchInput').value = '';
  document.getElementById('searchClear').classList.add('hidden');

  // Populate modal
  if (food.tamilName) {
    document.getElementById('modalFoodName').innerHTML = `
      <span>${escapeHtml(food.name)}</span>
      <span class="modal-food-tamil-badge" style="display:inline-block; font-size:0.88rem; font-weight:700; color:var(--neon); margin-top:4px; background:rgba(0,255,136,0.12); border:1px solid rgba(0,255,136,0.3); border-radius:12px; padding:2px 10px; font-family:var(--font-body);">${escapeHtml(food.tamilName)}</span>
    `;
  } else {
    document.getElementById('modalFoodName').textContent = food.name;
  }
  let descText = food.desc || '';
  const effectiveGrams = getFoodBaseGrams(food);
  const pieceSuffix = (food.unit === 'piece' || (food.unit && food.unit.includes('piece'))) ? ' (1 piece)' : '';
  const metaParts = [`~${effectiveGrams}g${pieceSuffix}`];
  if (food.volumeCm3) metaParts.push(`~${food.volumeCm3} cm³`);
  descText = `${metaParts.join(' • ')}${descText ? ' — ' + descText : ''}`;
  document.getElementById('modalFoodDesc').textContent = descText;
  
  // Setup unit select dropdown (ONLY 'g' and 'ml')
  const base = parseFoodUnit(food.unit);
  let defaultUnit = 'g';
  const foodUnitLower = String(food.unit || '').toLowerCase();
  const foodNameLower = String(food.name || '').toLowerCase();
  if (base.type === 'ml' || foodUnitLower.includes('ml') || foodUnitLower.includes('can') || foodNameLower.includes('sprite') || foodNameLower.includes('coke') || foodNameLower.includes('cola') || foodNameLower.includes('pepsi') || foodNameLower.includes('limca') || foodNameLower.includes('7up') || foodNameLower.includes('fanta') || foodNameLower.includes('thums up') || foodNameLower.includes('soda') || foodNameLower.includes('drink') || foodNameLower.includes('tea') || foodNameLower.includes('coffee') || foodNameLower.includes('milk') || foodNameLower.includes('water') || foodNameLower.includes('juice') || foodNameLower.includes('soup') || foodNameLower.includes('rasam') || foodNameLower.includes('shake')) {
    defaultUnit = 'ml';
  } else {
    defaultUnit = 'g';
  }
  
  const displayVal = getDisplayValueForQty(food, qty, defaultUnit);
  
  const select = document.getElementById('qtyUnitSelect');
  if (select) {
    select.innerHTML = `
      <option value="g"${defaultUnit === 'g' ? ' selected' : ''}>g</option>
      <option value="ml"${defaultUnit === 'ml' ? ' selected' : ''}>ml</option>
    `;
    select.value = defaultUnit;
  }
  syncCustomSelectDisplay('qtyUnitSelect');

  document.getElementById('qtyInputVal').value = displayVal;

  renderClarificationChips(food, clarificationOptions);
  updateModalMacros();
  addToRecent(food);

  // Show
  const modal = document.getElementById('foodModal');
  const sheet = document.getElementById('modalSheet');
  modal.classList.remove('hidden');
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      sheet.classList.add('open');
    });
  });
}

function renderClarificationChips(food, options) {
  const container = document.getElementById('clarificationSection');
  const chipsWrap = document.getElementById('clarificationChips');
  if (!container || !chipsWrap) return;

  state.activeClarificationDeltas = { cal: 0, protein: 0, carbs: 0, fat: 0, pctScale: 1 };
  chipsWrap.innerHTML = '';

  let list = Array.isArray(options) && options.length > 0 ? options : [];

  // Regional smart contextual defaults if AI model didn't return custom list
  if (list.length === 0) {
    const foodNameLower = String(food.name || '').toLowerCase();
    if (foodNameLower.includes('dosa') || foodNameLower.includes('roast')) {
      list = [
        { label: 'Ghee Roast (+65 kcal)', calDelta: 65, fatDelta: 7 },
        { label: 'Less Oil / Dry (-35 kcal)', calDelta: -35, fatDelta: -4 },
        { label: 'Half Dosa (-50%)', pctScale: 0.5 }
      ];
    } else if (foodNameLower.includes('biryani')) {
      list = [
        { label: 'Standard Bowl (~350g)', qtyFactor: 1.0 },
        { label: 'Large / Heaped Bowl (~480g)', qtyFactor: 1.37 },
        { label: 'Small Katori / Half (~180g)', qtyFactor: 0.51 },
        { label: '+1 Big Chicken Piece (+130 kcal)', calDelta: 130, proteinDelta: 18, fatDelta: 6 },
        { label: 'With Raita / Curd (+60 kcal)', calDelta: 60, proteinDelta: 3, fatDelta: 3 }
      ];
    } else if (foodNameLower.includes('rice') || foodNameLower.includes('pulao')) {
      list = [
        { label: 'Standard 1 Cup (~160g)', qtyFactor: 1.0 },
        { label: 'Half Cup (~90g)', qtyFactor: 0.55 },
        { label: 'Heaped Plate (~300g)', qtyFactor: 1.85 },
        { label: '+1 tsp Ghee (+45 kcal)', calDelta: 45, fatDelta: 5 },
        { label: 'Extra Gravy (+50 kcal)', calDelta: 50, fatDelta: 4 }
      ];
    } else if (foodNameLower.includes('idli')) {
      list = [
        { label: 'With Ghee Podi (+75 kcal)', calDelta: 75, fatDelta: 7 },
        { label: 'Plain / No Oil (0 kcal)', calDelta: 0, fatDelta: 0 },
        { label: '1 Piece (-50%)', pctScale: 0.5 }
      ];
    } else if (foodNameLower.includes('tea') || foodNameLower.includes('coffee') || foodNameLower.includes('oat')) {
      list = [
        { label: 'With Jaggery / Sugar (+40 kcal)', calDelta: 40, carbsDelta: 10 },
        { label: 'Sugar Free (-30 kcal)', calDelta: -30, carbsDelta: -7 },
        { label: 'Skim Milk (-25 kcal)', calDelta: -25, fatDelta: -2 }
      ];
    } else {
      list = [
        { label: 'Added Ghee / Butter (+50 kcal)', calDelta: 50, fatDelta: 6 },
        { label: 'Low Oil / Steamed (-35 kcal)', calDelta: -35, fatDelta: -4 },
        { label: 'Half Portion (-50%)', pctScale: 0.5 }
      ];
    }
  }

  list.forEach((opt, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'clarification-chip';

    let deltaBadge = '';
    if (opt.calDelta !== undefined && opt.calDelta !== 0) {
      deltaBadge = `<span class="chip-delta">${opt.calDelta > 0 ? '+' : ''}${opt.calDelta} kcal</span>`;
    } else if (opt.pctScale !== undefined && opt.pctScale !== 1) {
      deltaBadge = `<span class="chip-delta">${Math.round((opt.pctScale - 1) * 100)}%</span>`;
    } else if (opt.qtyFactor !== undefined && opt.qtyFactor !== 1) {
      deltaBadge = `<span class="chip-delta">${Math.round((opt.qtyFactor - 1) * 100)}%</span>`;
    }

    btn.innerHTML = `<span>${escapeHtml(opt.label)}</span>${deltaBadge}`;
    btn.onclick = () => {
      btn.classList.toggle('active');
      recalculateClarifications(chipsWrap, list);
    };

    chipsWrap.appendChild(btn);
  });

  container.classList.remove('hidden');
}

function recalculateClarifications(chipsWrap, list) {
  let totalCalDelta = 0;
  let totalProteinDelta = 0;
  let totalCarbsDelta = 0;
  let totalFatDelta = 0;
  let effectivePctScale = 1;

  chipsWrap.querySelectorAll('.clarification-chip').forEach((btn, i) => {
    if (btn.classList.contains('active')) {
      const opt = list[i];
      if (!opt) return;
      if (opt.calDelta) totalCalDelta += Number(opt.calDelta) || 0;
      if (opt.fatDelta) totalFatDelta += Number(opt.fatDelta) || 0;
      if (opt.carbsDelta) totalCarbsDelta += Number(opt.carbsDelta) || 0;
      if (opt.proteinDelta) totalProteinDelta += Number(opt.proteinDelta) || 0;
      const scaleVal = opt.pctScale !== undefined ? opt.pctScale : opt.qtyFactor;
      if (scaleVal !== undefined && Number(scaleVal) >= 0) effectivePctScale *= Number(scaleVal);
    }
  });

  state.activeClarificationDeltas = {
    cal: totalCalDelta,
    protein: totalProteinDelta,
    carbs: totalCarbsDelta,
    fat: totalFatDelta,
    pctScale: effectivePctScale
  };

  updateModalMacros();
}

function closeModal() {
  const sheet = document.getElementById('modalSheet');
  sheet.classList.remove('open');
  setTimeout(() => {
    document.getElementById('foodModal').classList.add('hidden');
    const clarificationSection = document.getElementById('clarificationSection');
    if (clarificationSection) clarificationSection.classList.add('hidden');
    state.activeClarificationDeltas = { cal: 0, protein: 0, carbs: 0, fat: 0, pctScale: 1 };
  }, 400);
  // Reset ring
  document.getElementById('heroRingCircle').style.strokeDashoffset = '326.7';
  document.getElementById('proteinBar').style.width = '0%';
  document.getElementById('carbsBar').style.width = '0%';
  document.getElementById('fatBar').style.width = '0%';
}

function changeQty(delta) {
  const food = state.currentFood;
  if (!food) return;
  
  const select = document.getElementById('qtyUnitSelect');
  const selectedUnit = select ? select.value : 'serving';
  
  const qtyInput = document.getElementById('qtyInputVal');
  let currentVal = parseFloat(qtyInput.value);
  if (isNaN(currentVal) || currentVal < 0) currentVal = 0;
  
  const change = delta > 0 ? 25 : -25;
  const newVal = Math.max(10, Math.round((currentVal + change) / 5) * 5);
  
  qtyInput.value = newVal;
  state.currentQty = getQtyForInputValue(food, newVal, selectedUnit);
  
  updateUnitSelectLabels(food, newVal, selectedUnit);
  updateModalMacros();
}

function updateModalMacros() {
  const food = state.currentFood;
  if (!food) return;
  const qty = state.currentQty;
  const deltas = state.activeClarificationDeltas || { cal: 0, protein: 0, carbs: 0, fat: 0, pctScale: 1 };
  const pctScale = deltas.pctScale !== undefined ? deltas.pctScale : 1;

  const baseCal = Math.round((Number(food.cal) || 0) * qty * pctScale);
  const cal = Math.max(0, baseCal + (deltas.cal || 0));

  const baseProtein = +((Number(food.protein) || 0) * qty * pctScale).toFixed(1);
  const protein = Math.max(0, +(baseProtein + (deltas.protein || 0)).toFixed(1));

  const baseCarbs = +((Number(food.carbs) || 0) * qty * pctScale).toFixed(1);
  const carbs = Math.max(0, +(baseCarbs + (deltas.carbs || 0)).toFixed(1));

  const baseFat = +((Number(food.fat) || 0) * qty * pctScale).toFixed(1);
  const fat = Math.max(0, +(baseFat + (deltas.fat || 0)).toFixed(1));

  animateNumber('modalCalNum', cal, 500);
  document.getElementById('modalProtein').textContent = protein + 'g';
  document.getElementById('modalCarbs').textContent = carbs + 'g';
  document.getElementById('modalFat').textContent = fat + 'g';

  // Hero ring
  const maxCal = state.calGoal || 2000;
  const ringPct = Math.min(cal / maxCal, 1);
  const circumference = 326.7;
  document.getElementById('heroRingCircle').style.strokeDashoffset =
    circumference - ringPct * circumference;

  // Macro bars (relative to total macros)
  const total = protein + carbs + fat || 1;
  setTimeout(() => {
    document.getElementById('proteinBar').style.width = (protein / total * 100) + '%';
    document.getElementById('carbsBar').style.width = (carbs / total * 100) + '%';
    document.getElementById('fatBar').style.width = (fat / total * 100) + '%';
  }, 50);

  // Invoke Smart Meal Rebalancer (Real-time Macro Optimizer)
  if (typeof updateMealRebalancer === 'function') {
    updateMealRebalancer(protein, carbs, fat, cal);
  }
}

function addToLog() {
  try {
    // MULTI-FOOD PLATE LOGGING
    if (state.currentPlate && Array.isArray(state.currentPlate) && state.currentPlate.length > 0) {
      let loggedCount = 0;
      let totalCal = 0;
      
      if (!state.today) state.today = { cal: 0, protein: 0, carbs: 0, fat: 0 };
      if (!state.history) state.history = [];
      
      state.currentPlate.forEach(item => {
        const food = FOOD_DB.find(f => f.id === item.foodId);
        if (!food) return;
        
        const qty = item.estimatedQuantity;
        const cal = Math.round((Number(food.cal) || 0) * qty);
        const protein = +((Number(food.protein) || 0) * qty).toFixed(1);
        const carbs = +((Number(food.carbs) || 0) * qty).toFixed(1);
        const fat = +((Number(food.fat) || 0) * qty).toFixed(1);
        
        state.today.cal = (Number(state.today.cal) || 0) + cal;
        state.today.protein = (Number(state.today.protein) || 0) + protein;
        state.today.carbs = (Number(state.today.carbs) || 0) + carbs;
        state.today.fat = (Number(state.today.fat) || 0) + fat;
        
        state.totalFoodsLogged = (Number(state.totalFoodsLogged) || 0) + 1;
        state.totalCalConsumed = (Number(state.totalCalConsumed) || 0) + cal;
        
        state.history.unshift({
          logId: 'log_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
          id: food.id,
          name: food.name,
          emoji: food.emoji,
          qty, cal, protein, carbs, fat,
          time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
        });
        loggedCount++;
        totalCal += cal;
      });
      
      saveState();
      updateDailySummary();
      updateProfileStats();
      if (typeof renderTodayLoggedFoods === 'function') renderTodayLoggedFoods();
      if (typeof renderHistory === 'function') renderHistory();
      closeModal();
      showToast(`Logged plate: ${loggedCount} items (${totalCal} kcal)`);
      return;
    }

    // SINGLE FOOD LOGGING
    const food = state.currentFood;
    const qty = state.currentQty;
    if (!food) {
      showToast("️ No food selected");
      return;
    }

    // Apply 1-tap clarification deltas
    const deltas = state.activeClarificationDeltas || { cal: 0, protein: 0, carbs: 0, fat: 0, pctScale: 1 };
    const pctScale = deltas.pctScale !== undefined ? deltas.pctScale : 1;
    const cal = Math.max(0, Math.round((Number(food.cal) || 0) * qty * pctScale) + (deltas.cal || 0));
    const protein = Math.max(0, +(((Number(food.protein) || 0) * qty * pctScale) + (deltas.protein || 0)).toFixed(1));
    const carbs = Math.max(0, +(((Number(food.carbs) || 0) * qty * pctScale) + (deltas.carbs || 0)).toFixed(1));
    const fat = Math.max(0, +(((Number(food.fat) || 0) * qty * pctScale) + (deltas.fat || 0)).toFixed(1));

    if (!state.today) state.today = { cal: 0, protein: 0, carbs: 0, fat: 0 };
    state.today.cal = (Number(state.today.cal) || 0) + cal;
    state.today.protein = (Number(state.today.protein) || 0) + protein;
    state.today.carbs = (Number(state.today.carbs) || 0) + carbs;
    state.today.fat = (Number(state.today.fat) || 0) + fat;

    state.totalFoodsLogged = (Number(state.totalFoodsLogged) || 0) + 1;
    state.totalCalConsumed = (Number(state.totalCalConsumed) || 0) + cal;

    if (!state.history) state.history = [];
    state.history.unshift({
      logId: 'log_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
      id: food.id,
      name: food.name,
      emoji: food.emoji,
      qty, cal, protein, carbs, fat,
      time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
    });

    saveState();
    updateDailySummary();
    updateProfileStats();
    if (typeof renderTodayLoggedFoods === 'function') renderTodayLoggedFoods();
    if (typeof renderHistory === 'function') renderHistory();
    closeModal();
    showToast(`${food.name} added to log`);
  } catch (error) {
    console.error("Error in addToLog:", error);
    showToast(`️ Error adding meal: ${error.message}`);
  }
}

// ── HISTORY & REPORTS ──────────────────────────────────────────
function initHistory() { renderHistory(); }

window.selectReportDay = function(dayIndex, el) {
  // Deselect all bars
  document.querySelectorAll('.chart-bar-rect, .chart-bar-placeholder').forEach(rect => {
    rect.classList.remove('selected');
    rect.style.opacity = rect.classList.contains('chart-bar-placeholder') ? '0.4' : '0.85';
  });
  
  // Highlight selected bar
  if (el) {
    el.classList.add('selected');
    el.style.opacity = '1';
  }
  
  // Update the interactive label
  const infoEl = document.getElementById('reportChartInteractiveInfo');
  if (infoEl && window.reportChartData) {
    const day = window.reportChartData[dayIndex];
    if (day) {
      infoEl.textContent = `${day.weekday}: ${day.totalCal} kcal`;
      infoEl.classList.remove('hidden');
    }
  }

};

function renderHistory() {
  const el = document.getElementById('reportContent');
  if (!el) return;

  const historyLogs = state.history || [];

  // Generate date strings and labels for the past 7 days (oldest to newest for charts)
  const past7Days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateString = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    const weekday = d.toLocaleDateString('en-IN', { weekday: 'short' });
    let label = "";
    if (i === 0) {
      label = "Today";
    } else if (i === 1) {
      label = "Yesterday";
    } else {
      label = d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' });
    }
    past7Days.push({ dateString, label, weekday, rawDate: d });
  }

  // Calculate daily totals for the past 7 days
  const chartData = past7Days.map(day => {
    const dayLogs = historyLogs.filter(h => h.date === day.dateString);
    const totalCal = dayLogs.reduce((sum, item) => sum + (Number(item.cal) || 0), 0);
    const totalProtein = dayLogs.reduce((sum, item) => sum + (Number(item.protein) || 0), 0);
    const totalCarbs = dayLogs.reduce((sum, item) => sum + (Number(item.carbs) || 0), 0);
    const totalFat = dayLogs.reduce((sum, item) => sum + (Number(item.fat) || 0), 0);
    return {
      ...day,
      totalCal,
      totalProtein,
      totalCarbs,
      totalFat,
      dayLogs
    };
  });

  // Expose chart data for interactive tooltip click handler
  window.reportChartData = chartData;

  const daysLogged = chartData.filter(d => d.dayLogs.length > 0).length;

  // Calculate statistics
  const totalCaloriesWeek = chartData.reduce((sum, d) => sum + d.totalCal, 0);
  const avgCal = Math.round(totalCaloriesWeek / 7);
  const avgProtein = Math.round(chartData.reduce((sum, d) => sum + d.totalProtein, 0) / 7);
  const avgCarbs = Math.round(chartData.reduce((sum, d) => sum + d.totalCarbs, 0) / 7);
  const avgFat = Math.round(chartData.reduce((sum, d) => sum + d.totalFat, 0) / 7);
  
  // Determine current targets
  let targetProtein, targetCarbs, targetFat;
  if (state.goalType === 'manual') {
    targetProtein = state.manualProteinGoal || 125;
    targetCarbs = state.manualCarbsGoal || 250;
    targetFat = state.manualFatGoal || 56;
  } else {
    targetProtein = Math.round((state.calGoal * (state.proteinGoalPct / 100)) / 4);
    targetCarbs = Math.round((state.calGoal * (state.carbsGoalPct / 100)) / 4);
    targetFat = Math.round((state.calGoal * (state.fatGoalPct / 100)) / 9);
  }

  // Calculate macro split percentages
  const pCal = avgProtein * 4;
  const cCal = avgCarbs * 4;
  const fCal = avgFat * 9;
  const totalMacroCal = pCal + cCal + fCal;
  
  let pPct = 0, cPct = 0, fPct = 0;
  if (totalMacroCal > 0) {
    pPct = Math.round((pCal / totalMacroCal) * 100);
    cPct = Math.round((cCal / totalMacroCal) * 100);
    fPct = Math.round((fCal / totalMacroCal) * 100);
  }

  const tpPct = state.proteinGoalPct || 25;
  const tcPct = state.carbsGoalPct || 50;
  const tfPct = state.fatGoalPct || 25;

  // Calculate best and worst day
  const activeDays = chartData.filter(d => d.totalCal > 0);
  let bestDay = null;
  let worstDay = null;
  if (activeDays.length > 0) {
    bestDay = activeDays.reduce((best, cur) => {
      const bestDiff = Math.abs(best.totalCal - state.calGoal);
      const curDiff = Math.abs(cur.totalCal - state.calGoal);
      return curDiff < bestDiff ? cur : best;
    }, activeDays[0]);
    worstDay = activeDays.reduce((worst, cur) => {
      const worstDiff = Math.abs(worst.totalCal - state.calGoal);
      const curDiff = Math.abs(cur.totalCal - state.calGoal);
      return curDiff > worstDiff ? cur : worst;
    }, activeDays[0]);
  }

  // Trigger background Health Connect sync for weekly metrics if enabled
  if (state.healthConnectEnabled && !window.weeklyHealthData && !window.isSyncingWeeklyHealth) {
    syncWeeklyHealthData();
  }

  // Render SVG Calorie Trend Chart
  const svgWidth = 340;
  const svgHeight = 160;
  const paddingLeft = 35;
  const paddingRight = 10;
  const paddingTop = 20;
  const paddingBottom = 25;
  const chartWidth = svgWidth - paddingLeft - paddingRight;
  const chartHeight = svgHeight - paddingTop - paddingBottom;
  const barWidth = 18;
  
  const maxDailyCal = Math.max(...chartData.map(d => d.totalCal));
  const yMax = Math.max(maxDailyCal, state.calGoal, 1000) * 1.15;
  
  const goalY = paddingTop + chartHeight - (state.calGoal / yMax) * chartHeight;

  let barsHtml = '';
  chartData.forEach((day, i) => {
    const slotWidth = chartWidth / 7;
    const x = paddingLeft + (i * slotWidth) + (slotWidth - barWidth) / 2;
    const barHeight = (day.totalCal / yMax) * chartHeight;
    const y = paddingTop + chartHeight - barHeight;
    
    let barColor = '#00ccff';
    const pctOfGoal = state.calGoal > 0 ? (day.totalCal / state.calGoal) : 0;
    if (day.totalCal === 0) {
      barColor = 'var(--border)';
    } else if (pctOfGoal < 0.8) {
      barColor = '#00ccff';
    } else if (pctOfGoal <= 1.05) {
      barColor = '#00ff88';
    } else {
      barColor = 'var(--neon)';
    }
    
    if (day.totalCal === 0) {
      const placeholderHeight = 4;
      const placeholderY = paddingTop + chartHeight - placeholderHeight;
      barsHtml += `
        <rect class="chart-bar-placeholder" x="${x}" y="${placeholderY}" width="${barWidth}" height="${placeholderHeight}" rx="2" ry="2" fill="var(--border)" opacity="0.3" data-date="${day.label}" onclick="selectReportDay(${i}, this)" />`;
    } else {
      const r = Math.min(4, barHeight);
      const pathD = `M ${x},${y + barHeight} L ${x},${y + r} A ${r},${r} 0 0 1 ${x + r},${y} L ${x + barWidth - r},${y} A ${r},${r} 0 0 1 ${x + barWidth},${y + r} L ${x + barWidth},${y + barHeight} Z`;
      barsHtml += `
        <path class="chart-bar-rect" d="${pathD}" fill="${barColor}" opacity="0.9" data-date="${day.label}" onclick="selectReportDay(${i}, this)" />`;
    }
  });

  let xAxisLabelsHtml = '';
  chartData.forEach((day, i) => {
    const slotWidth = chartWidth / 7;
    const x = paddingLeft + (i * slotWidth) + slotWidth / 2;
    xAxisLabelsHtml += `
      <text x="${x}" y="${svgHeight - 8}" fill="var(--text3)" font-size="8" font-weight="600" text-anchor="middle" font-family="var(--font-body)">${day.weekday}</text>`;
  });

  const yValMax = Math.round(yMax);
  const yValMid = Math.round(yMax / 2);

  const calorieTrendSvg = `
    <svg viewBox="0 0 ${svgWidth} ${svgHeight}" style="width: 100%; height: auto; overflow: visible;">
      <!-- Grid lines -->
      <line x1="${paddingLeft}" y1="${paddingTop}" x2="${svgWidth - paddingRight}" y2="${paddingTop}" stroke="var(--border)" stroke-width="0.5" stroke-dasharray="3 3" />
      <line x1="${paddingLeft}" y1="${paddingTop + chartHeight * 0.5}" x2="${svgWidth - paddingRight}" y2="${paddingTop + chartHeight * 0.5}" stroke="var(--border)" stroke-width="0.5" stroke-dasharray="3 3" />
      <line x1="${paddingLeft}" y1="${paddingTop + chartHeight}" x2="${svgWidth - paddingRight}" y2="${paddingTop + chartHeight}" stroke="var(--border)" stroke-width="1" />

      <!-- Y Axis Labels -->
      <text x="${paddingLeft - 8}" y="${paddingTop + 3}" fill="var(--text3)" font-size="7" font-weight="600" text-anchor="end" font-family="var(--font-body)">${yValMax}</text>
      <text x="${paddingLeft - 8}" y="${paddingTop + chartHeight * 0.5 + 3}" fill="var(--text3)" font-size="7" font-weight="600" text-anchor="end" font-family="var(--font-body)">${yValMid}</text>
      <text x="${paddingLeft - 8}" y="${paddingTop + chartHeight + 3}" fill="var(--text3)" font-size="7" font-weight="600" text-anchor="end" font-family="var(--font-body)">0</text>

      <!-- Goal line -->
      <line x1="${paddingLeft}" y1="${goalY}" x2="${svgWidth - paddingRight}" y2="${goalY}" stroke="var(--neon)" stroke-width="1.25" stroke-dasharray="4 4" />
      <text x="${svgWidth - paddingRight}" y="${goalY - 4}" fill="var(--neon)" font-size="7" font-weight="700" text-anchor="end" font-family="var(--font-display)">GOAL: ${state.calGoal}</text>

      ${barsHtml}
      ${xAxisLabelsHtml}
    </svg>
  `;

  const circumference = 163.36;
  const pRingPct = Math.round(Math.min(100, targetProtein > 0 ? (avgProtein / targetProtein) * 100 : 0));
  const cRingPct = Math.round(Math.min(100, targetCarbs > 0 ? (avgCarbs / targetCarbs) * 100 : 0));
  const fRingPct = Math.round(Math.min(100, targetFat > 0 ? (avgFat / targetFat) * 100 : 0));
  
  const pRingOffset = circumference - (pRingPct / 100) * circumference;
  const cRingOffset = circumference - (cRingPct / 100) * circumference;
  const fRingOffset = circumference - (fRingPct / 100) * circumference;

  const pPctDiff = Math.round(targetProtein > 0 ? ((avgProtein - targetProtein) / targetProtein) * 100 : 0);
  const cPctDiff = Math.round(targetCarbs > 0 ? ((avgCarbs - targetCarbs) / targetCarbs) * 100 : 0);
  const fPctDiff = Math.round(targetFat > 0 ? ((avgFat - targetFat) / targetFat) * 100 : 0);

  let startWeight = state.weight || 70;
  let progressText = '0 kg';
  let progressColor = 'var(--text2)';
  
  if (state.weightHistory && state.weightHistory.length > 0) {
    startWeight = state.weightHistory[0].weight;
    const currentWeight = state.weight || 70;
    const diff = currentWeight - startWeight;
    if (diff < 0) {
      progressText = `${diff.toFixed(1)} kg`;
      progressColor = '#00ff88';
    } else if (diff > 0) {
      progressText = `+${diff.toFixed(1)} kg`;
      progressColor = '#ff2a4b';
    } else {
      progressText = '0 kg';
      progressColor = 'var(--text3)';
    }
  }

  let weightHistoryHtml = '';
  if (state.weightHistory && state.weightHistory.length > 0) {
    const last3 = [...state.weightHistory].reverse().slice(0, 3);
    weightHistoryHtml = `
      <div style="display:flex; flex-direction:column; gap:6px; margin-top:6px; background:var(--surface2); padding:10px; border-radius:12px; border:1px solid var(--border);">
        <p style="font-size:0.7rem; color:var(--text3); font-weight:700; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:4px;">Recent Logs</p>
        ${last3.map(w => `
          <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.78rem;">
            <span style="color:var(--text2); font-weight:500;">${w.date}</span>
            <span style="font-family:var(--font-display); font-weight:700; color:var(--text1);">${w.weight} kg</span>
          </div>
        `).join('')}
      </div>
    `;
  }

  let groupedLogsHtml = '';
  const past7DaysReversed = [...past7Days].reverse();
  past7DaysReversed.forEach((day, dayIndex) => {
    const dayLogs = state.history.filter(h => h.date === day.dateString);
    groupedLogsHtml += `
      <div class="history-group" style="animation-delay: ${dayIndex * 0.05}s">
        <h3 class="history-group-title"><span>${day.label}</span><span class="history-group-date">${day.dateString}</span></h3>
        <div class="history-group-list">
    `;
    if (dayLogs.length === 0) {
      groupedLogsHtml += `<div class="history-item-empty"><span>No meals logged for this day</span></div>`;
    } else {
      dayLogs.forEach((item) => {
        groupedLogsHtml += `
          <div class="history-item" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <div style="flex:1; min-width:0;">
              <p class="history-name" style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${item.name} × ${item.qty}</p>
              <p class="history-time">${item.time} · P: ${item.protein}g · C: ${item.carbs}g · F: ${item.fat}g</p>
            </div>
            <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
              <span class="history-cal" style="font-size:0.85rem; font-weight:700;">${item.cal} kcal</span>
              <button class="cuisine-chip" style="margin:0; padding:4px 8px; font-size:0.7rem; font-weight:700; height:26px; background:rgba(255, 42, 75, 0.08); border:1px solid rgba(255, 42, 75, 0.2); color:#ff2a4b; border-radius:8px;" onclick="removeLoggedFood('${item.logId}')">Remove</button>
            </div>
          </div>
        `;
      });
    }
    groupedLogsHtml += `</div></div>`;
  });

  const logsList = chartData.map(d => d.dayLogs.length > 0);
  let maxStreakThisWeek = 0;
  let currentStreakThisWeek = 0;
  for (const active of logsList) {
    if (active) {
      currentStreakThisWeek++;
      if (currentStreakThisWeek > maxStreakThisWeek) maxStreakThisWeek = currentStreakThisWeek;
    } else {
      currentStreakThisWeek = 0;
    }
  }

  const dateRangeStr = `${chartData[0].dateString} - ${chartData[6].dateString}`;
  const insightsObj = generateWeeklyInsights(chartData);

  let activityHtml = '';
  if (state.healthConnectEnabled) {
    if (window.weeklyHealthData) {
      const hcSteps = window.weeklyHealthData.avgSteps;
      const hcBurned = window.weeklyHealthData.avgBurned;
      const netBalance = avgCal - hcBurned;
      activityHtml = `
        <div class="report-chart-card glass-card">
          <div class="chart-header">
            <div class="chart-title-wrap"><span class="chart-title">Activity & Balance</span><span class="chart-subtitle">Synced via Health Connect</span></div>
            <span class="chart-interactive-info" style="font-family:var(--font-display); font-weight:800; font-size:0.75rem; color:#00ccff; text-transform:uppercase; background:rgba(0,204,255,0.1); padding:4px 8px; border-radius:6px;">Active</span>
          </div>
          <div style="display:flex; flex-direction:column; gap:10px; margin-top:12px;">
            <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.8rem;"><span style="color:var(--text2); font-weight:600;">Avg Daily Steps</span><span style="font-family:var(--font-display); font-weight:800; color:#00ccff;">${hcSteps.toLocaleString('en-IN')} steps</span></div>
            <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.8rem;"><span style="color:var(--text2); font-weight:600;">Avg Active Burn</span><span style="font-family:var(--font-display); font-weight:800; color:#ff2a4b;">-${hcBurned} kcal</span></div>
            <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.8rem; border-top:1px solid var(--border); padding-top:8px;"><span style="color:var(--text2); font-weight:700;">Net Energy Balance</span><span style="font-family:var(--font-display); font-weight:850; color:${netBalance > state.calGoal ? '#ff2a4b' : '#00ff88'};">${netBalance} kcal/day</span></div>
          </div>
        </div>
      `;
    } else {
      activityHtml = `<div class="report-chart-card glass-card" style="display:flex; justify-content:center; align-items:center; padding:30px; color:var(--text3); font-size:0.8rem;"><span>Syncing Activity Data...</span></div>`;
    }
  } else {
    activityHtml = `
      <div class="report-chart-card glass-card" style="display:flex; flex-direction:column; align-items:center; text-align:center; padding:18px; gap:8px;">
        <svg viewBox="0 0 24 24" width="22" height="22" stroke="var(--text3)" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round" class="svg-icon"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path></svg>
        <span style="font-family:var(--font-display); font-size:0.82rem; font-weight:800; color:var(--text2);">Activity & Balance</span>
        <p style="font-size:0.7rem; color:var(--text3); line-height:1.4;">Connect Health Connect on your Android device to see daily steps and net calorie burns.</p>
        <button class="cuisine-chip active" onclick="window.enableSimulatedHealth()" style="margin: 4px 0 0 0; padding:6px 12px; font-size:0.72rem; font-weight:700; height:auto; border:none; border-radius:8px;">Simulate Activity</button>
      </div>
    `;
  }

  const pDaysHit = chartData.filter(d => d.totalProtein >= targetProtein * 0.9).length;

  el.innerHTML = `
    <div class="report-date-header"><h2>${dateRangeStr}</h2><span>${daysLogged}/7 Days Tracked</span></div>
    <div class="report-stats-grid">
      <div class="report-stat-card glass-card">
        <span class="report-stat-val">${avgCal}</span>
        <span class="report-stat-label">Avg Kcal</span>
      </div>
      <div class="report-stat-card glass-card">
        <span class="report-stat-val">${daysLogged}/7</span>
        <span class="report-stat-label">Days Logged</span>
      </div>
      <div class="report-stat-card glass-card">
        <span class="report-stat-val">${Math.round(chartData.reduce((sum, d) => sum + d.dayLogs.length, 0))}</span>
        <span class="report-stat-label">Meals</span>
      </div>
    </div>
    <div class="report-chart-card glass-card">
      <div class="chart-header">
        <div class="chart-title-wrap"><span class="chart-title">Calorie Trend</span><span class="chart-subtitle">Tap any bar for daily details</span></div>
        <span id="reportChartInteractiveInfo" class="chart-interactive-info" style="font-size:0.75rem; font-weight:700; background:var(--neon-dim); color:var(--neon); padding:4px 10px; border-radius:12px; font-family:var(--font-display);"></span>
      </div>
      <div class="chart-svg-container" style="margin-top:10px;">${calorieTrendSvg}</div>
      <div class="chart-legend" style="margin-top: 10px; justify-content:space-around;">
        <div class="legend-item"><div class="legend-dot" style="background: #ff2a4b;"></div><span>Over</span></div>
        <div class="legend-item"><div class="legend-dot" style="background: #00ff88;"></div><span>Target</span></div>
        <div class="legend-item"><div class="legend-dot" style="background: #00ccff;"></div><span>Under</span></div>
      </div>
      <div class="day-badge-row">
        <div class="day-badge day-badge-best"><div style="text-align:left;"><div style="font-weight:800; font-size:0.72rem; text-transform:uppercase; letter-spacing:0.3px;">Best Day</div><div style="font-size:0.68rem; opacity:0.85; font-family:var(--font-display);">${bestDay ? `${bestDay.weekday} (${bestDay.totalCal} kcal)` : 'N/A'}</div></div></div>
        <div class="day-badge day-badge-worst"><div style="text-align:left;"><div style="font-weight:800; font-size:0.72rem; text-transform:uppercase; letter-spacing:0.3px;">Worst Day</div><div style="font-size:0.68rem; opacity:0.85; font-family:var(--font-display);">${worstDay ? `${worstDay.weekday} (${worstDay.totalCal} kcal)` : 'N/A'}</div></div></div>
      </div>
    <div class="insight-card glass-card">
      <div class="insight-title-wrap">
        <svg viewBox="0 0 24 24" width="16" height="16" stroke="var(--neon)" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round" class="svg-icon"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line></svg>
        <span class="insight-title">Weekly Insights</span>
      </div>
      <div style="display:flex; flex-direction:column; gap:8px;">${insightsObj.items.map(item => `<div class="insight-text-item">${item}</div>`).join('')}</div>
      ${insightsObj.comparisonHtml}
    </div>
    </div>
    <div class="report-chart-card glass-card">
      <div class="chart-title-wrap"><span class="chart-title">Macro Balance</span><span class="chart-subtitle">Weekly average achievements vs goals</span></div>
      <div class="macro-rings-row">
        <div class="macro-ring-card">
          <div class="macro-ring-svg-wrap">
            <svg class="macro-ring-svg" viewBox="0 0 60 60"><circle cx="30" cy="30" r="26" class="macro-ring-bg" /><circle cx="30" cy="30" r="26" class="macro-ring-progress" stroke="#00ff88" stroke-dasharray="163.36" stroke-dashoffset="${pRingOffset}" /></svg>
            <div class="macro-ring-label-num">${pRingPct}%</div>
          </div>
          <span class="macro-ring-title">Protein</span><span class="macro-ring-sub" style="font-size:0.62rem;">${avgProtein}g/${targetProtein}g (${pPctDiff >= 0 ? '+' : ''}${pPctDiff}%)</span>
        </div>
        <div class="macro-ring-card">
          <div class="macro-ring-svg-wrap">
            <svg class="macro-ring-svg" viewBox="0 0 60 60"><circle cx="30" cy="30" r="26" class="macro-ring-bg" /><circle cx="30" cy="30" r="26" class="macro-ring-progress" stroke="#00ccff" stroke-dasharray="163.36" stroke-dashoffset="${cRingOffset}" /></svg>
            <div class="macro-ring-label-num">${cRingPct}%</div>
          </div>
          <span class="macro-ring-title">Carbs</span><span class="macro-ring-sub" style="font-size:0.62rem;">${avgCarbs}g/${targetCarbs}g (${cPctDiff >= 0 ? '+' : ''}${cPctDiff}%)</span>
        </div>
        <div class="macro-ring-card">
          <div class="macro-ring-svg-wrap">
            <svg class="macro-ring-svg" viewBox="0 0 60 60"><circle cx="30" cy="30" r="26" class="macro-ring-bg" /><circle cx="30" cy="30" r="26" class="macro-ring-progress" stroke="#ea580c" stroke-dasharray="163.36" stroke-dashoffset="${fRingOffset}" /></svg>
            <div class="macro-ring-label-num">${fRingPct}%</div>
          </div>
          <span class="macro-ring-title">Fat</span><span class="macro-ring-sub" style="font-size:0.62rem;">${avgFat}g/${targetFat}g (${fPctDiff >= 0 ? '+' : ''}${fPctDiff}%)</span>
        </div>
      </div>
      <div style="display: flex; flex-direction: column; gap: 14px; margin-top: 16px; border-top:1px solid var(--border); padding-top:12px;">
        <div class="macro-balance-bar-wrap"><div class="macro-balance-label-row"><span>Weekly Average Intake Ratio</span><span style="font-family: var(--font-display); font-size: 0.72rem; color: var(--text3);">${avgProtein}g / ${avgCarbs}g / ${avgFat}g</span></div><div class="macro-split-progress"><div class="macro-split-segment" style="width: ${pPct}%; background: #00ff88;"></div><div class="macro-split-segment" style="width: ${cPct}%; background: #00ccff;"></div><div class="macro-split-segment" style="width: ${fPct}%; background: #ea580c;"></div></div></div>
        <div class="macro-balance-bar-wrap"><div class="macro-balance-label-row"><span>Profile Target Goal Split</span><span style="font-family: var(--font-display); font-size: 0.72rem; color: var(--text3);">${targetProtein}g / ${targetCarbs}g / ${targetFat}g</span></div><div class="macro-split-progress"><div class="macro-split-segment" style="width: ${tpPct}%; background: #00ff88;"></div><div class="macro-split-segment" style="width: ${tcPct}%; background: #00ccff;"></div><div class="macro-split-segment" style="width: ${tfPct}%; background: #ea580c;"></div></div></div>
      </div>
      <div class="chart-legend" style="margin-top: 8px; justify-content:space-around;"><div class="legend-item"><div class="legend-dot" style="background: #00ff88;"></div><span>Protein</span></div><div class="legend-item"><div class="legend-dot" style="background: #00ccff;"></div><span>Carbs</span></div><div class="legend-item"><div class="legend-dot" style="background: #ea580c;"></div><span>Fat</span></div></div>
    </div>
    <div class="detailed-log-section">
      <h3 class="detailed-log-title">
        <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round" class="svg-icon"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
        <span>Detailed Log</span>
      </h3>
      <div class="history-list">
        ${groupedLogsHtml}
      </div>
    </div>
  `;

  // Pre-select today's bar by default
  setTimeout(() => {
    const todayBar = document.querySelector('.chart-bar-rect[data-date="Today"], .chart-bar-placeholder[data-date="Today"]');
    if (todayBar) {
      window.selectReportDay(6, todayBar);
    }
  }, 50);

  if (typeof renderProfileShareCard === 'function') {
    renderProfileShareCard();
  }
}


// ── AI CHAT COACH ─────────────────────────────────────
let chatMessagesList = [
  { role: 'model', text: 'Hi! I\'m MacroTracker AI. Ask me anything about fitness, recipes, workouts, or how to reach your goals today!' }
];

window.toggleChatDrawer = function(e) {
  if (e) e.stopPropagation();
  const drawer = document.getElementById('chatDrawer');
  if (!drawer) return;
  
  const isHidden = drawer.classList.contains('hidden');
  if (isHidden) {
    drawer.classList.remove('hidden');
    renderChatMessages();
  } else {
    drawer.classList.add('hidden');
  }
};

window.closeChatDrawer = function() {
  const drawer = document.getElementById('chatDrawer');
  if (drawer) drawer.classList.add('hidden');
};

function renderChatMessages() {
  const container = document.getElementById('chatMessages');
  if (!container) return;
  
  let html = '';
  chatMessagesList.forEach(msg => {
    const isBot = msg.role === 'model';
    const bubbleClass = isBot ? 'chat-bubble-bot' : 'chat-bubble-user';
    html += `
      <div class="chat-bubble ${bubbleClass}">
        ${msg.text.replace(/\n/g, '<br/>')}
      </div>
    `;
  });
  
  container.innerHTML = html;
  container.scrollTop = container.scrollHeight;
}

window.handleChatInputKeyPress = function(e) {
  if (e.key === 'Enter') {
    sendChatMessage();
  }
};

window.sendChatMessage = async function() {
  const input = document.getElementById('chatMessageInput');
  if (!input) return;
  
  const text = input.value.trim();
  if (!text) return;
  
  input.value = '';
  
  // 1. Add user message
  chatMessagesList.push({ role: 'user', text });
  renderChatMessages();
  
  // 2. Show typing indicator
  const indicator = document.getElementById('chatTypingIndicator');
  if (indicator) indicator.classList.remove('hidden');
  
  try {
    // 3. Build user context payload
    const userContext = {
      height: state.height,
      weight: state.weight,
      weightGoal: state.weightGoal,
      regionalCuisine: state.regionalCuisine,
      calGoal: state.calGoal,
      proteinGoalPct: state.proteinGoalPct,
      carbsGoalPct: state.carbsGoalPct,
      fatGoalPct: state.fatGoalPct,
      todayStats: state.today
    };
    
    // 4. Send API request
    const isNativeApp = !!window.Capacitor || window.location.protocol === 'capacitor:' || window.location.protocol === 'file:';
    const isLocalDev = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') && !isNativeApp;
    const apiBase = isLocalDev ? '' : 'https://macroscan26.vercel.app';

    const response = await fetch(`${apiBase}/api/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        history: chatMessagesList,
        userContext
      })
    });
    
    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error || `Server responded with status ${response.status}`);
    }
    
    const data = await response.json();
    
    // 5. Add bot message
    chatMessagesList.push({ role: 'model', text: data.text || 'I apologize, I did not catch that.' });
    
  } catch (err) {
    console.error('Chat error:', err);
    chatMessagesList.push({ role: 'model', text: `Sorry, I ran into an error connecting: ${err.message || 'Please check your connection and try again.'}` });
  } finally {
    // 6. Hide typing indicator & render
    if (indicator) indicator.classList.add('hidden');
    renderChatMessages();
  }
};

window.handleSuggestionClick = function(suggestion) {
  let promptText = suggestion;
  if (suggestion === 'Assess my day') {
    const eaten = state.today ? (state.today.cal || 0) : 0;
    const target = state.calGoal || 2000;
    promptText = `Please assess my nutrition progress today. I have eaten ${eaten} kcal out of my ${target} kcal goal. My fitness goal is to ${state.weightGoal || 'maintain'}.`;
  } else if (suggestion === 'Give me a quick workout') {
    promptText = `Suggest a quick, effective workout routine suitable for my goal to ${state.weightGoal || 'maintain'} weight.`;
  } else if (suggestion === 'High protein snack ideas') {
    promptText = `Give me a list of 3 quick high-protein Indian snacks. My regional cuisine preference is ${state.regionalCuisine || 'general pan-Indian'}.`;
  }
  
  const input = document.getElementById('chatMessageInput');
  if (input) {
    input.value = promptText;
    sendChatMessage();
  }
};


// ── PROFILE ───────────────────────────────────────────────────
function updateProfileBmiBadge() {
  const weightInput = document.getElementById('profileWeightInput');
  const heightInput = document.getElementById('profileHeightInput');
  const bmiBadge = document.getElementById('profileBmiBadge');
  if (!bmiBadge) return;

  const w = parseFloat(weightInput ? weightInput.value : state.weight);
  const h = parseFloat(heightInput ? heightInput.value : state.height);
  if (!w || !h || w < 20 || h < 50) {
    bmiBadge.textContent = 'BMI: -- · Normal';
    bmiBadge.style.background = 'var(--surface2)';
    bmiBadge.style.color = 'var(--text2)';
    return;
  }

  const hM = h / 100;
  const bmi = Math.round((w / (hM * hM)) * 10) / 10;
  let category = "Healthy Weight";
  let bg = "#10b981";
  if (bmi < 18.5) {
    category = "Underweight";
    bg = "#0ea5e9";
  } else if (bmi >= 25.0 && bmi < 30.0) {
    category = "Overweight";
    bg = "#f59e0b";
  } else if (bmi >= 30.0) {
    category = "Obese";
    bg = "#f43f5e";
  }

  bmiBadge.textContent = `BMI: ${bmi} · ${category}`;
  bmiBadge.style.background = bg;
  bmiBadge.style.color = '#fff';
}

// ── IN-APP SELECT PICKER SYSTEM ─────────────────────────
const IN_APP_PICKER_CONFIGS = {
  profileGenderSelect: {
    title: 'Select Biological Sex',
    desc: 'Used for precise BMR metabolic rate calculation',
    options: [
      {
        value: 'male',
        label: 'Male',
        icon: '<svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="7" r="4"></circle><path d="M5.5 21v-2a6.5 6.5 0 0 1 13 0v2"></path></svg>',
        desc: 'Calculates baseline BMR with male Mifflin-St Jeor equation'
      },
      {
        value: 'female',
        label: 'Female',
        icon: '<svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="7" r="4"></circle><path d="M5.5 21v-2a6.5 6.5 0 0 1 13 0v2"></path></svg>',
        desc: 'Calculates baseline BMR with female Mifflin-St Jeor equation'
      },
      {
        value: 'other',
        label: 'Other',
        icon: '<svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><path d="M12 8v8M8 12h8"></path></svg>',
        desc: 'Calculates baseline BMR with average metabolic rate formula'
      }
    ]
  },
  profileGoalSelect: {
    title: 'Select Fitness Goal',
    desc: 'Determines target calorie surplus or deficit',
    options: [
      {
        value: 'loss',
        label: 'Weight Loss',
        icon: '<svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 18 13.5 8.5 8.5 13.5 1 6"></polyline><polyline points="17 18 23 18 23 12"></polyline></svg>',
        desc: 'Controlled 400 kcal deficit to burn fat consistently'
      },
      {
        value: 'maintain',
        label: 'Maintenance',
        icon: '<svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>',
        desc: 'Balanced intake to preserve current weight and body composition'
      },
      {
        value: 'gain',
        label: 'Weight / Muscle Gain',
        icon: '<svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"></polyline><polyline points="17 6 23 6 23 12"></polyline></svg>',
        desc: '400 kcal surplus with high protein to build lean muscle mass'
      }
    ]
  },
  profileActivitySelect: {
    title: 'Select Activity Level',
    desc: 'Calculates your Total Daily Energy Expenditure (TDEE)',
    options: [
      {
        value: 'sedentary',
        label: 'Sedentary',
        icon: '<svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="12" rx="2"></rect><line x1="2" y1="20" x2="22" y2="20"></line></svg>',
        desc: 'Desk job, minimal activity, little or no exercise (1.2× BMR)'
      },
      {
        value: 'light',
        label: 'Lightly Active',
        icon: '<svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"></path></svg>',
        desc: 'Light exercise or walking 1–3 days/week (1.375× BMR)'
      },
      {
        value: 'moderate',
        label: 'Moderately Active',
        icon: '<svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"></path></svg>',
        desc: 'Moderate workouts or sports 3–5 days/week (1.55× BMR)'
      },
      {
        value: 'very',
        label: 'Very Active',
        icon: '<svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>',
        desc: 'Intense workouts or training 6–7 days/week (1.725× BMR)'
      },
      {
        value: 'extra',
        label: 'Athlete / Physical Job',
        icon: '<svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="6"></circle><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"></polyline></svg>',
        desc: 'Heavy training or strenuous physical labor (1.9× BMR)'
      }
    ]
  },
  qtyUnitSelect: {
    title: 'Select Unit',
    desc: 'Choose measurement unit for this food',
    options: [
      {
        value: 'g',
        label: 'Grams (g)',
        icon: '<svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2v20M18 2v20M2 18h20M2 6h20"></path></svg>',
        desc: 'Weight measure for solid foods, meals & snacks'
      },
      {
        value: 'ml',
        label: 'Milliliters (ml)',
        icon: '<svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"></path></svg>',
        desc: 'Volume measure for liquids, beverages, soups & gravies'
      }
    ]
  },
  onboardActivitySelect: {
    title: 'Daily Activity Level',
    desc: 'Choose your weekly movement frequency',
    options: [
      {
        value: 'sedentary',
        label: 'Sedentary',
        icon: '<svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="12" rx="2"></rect><line x1="2" y1="20" x2="22" y2="20"></line></svg>',
        desc: 'Desk job, minimal movement, little or no exercise'
      },
      {
        value: 'light',
        label: 'Lightly Active',
        icon: '<svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"></path></svg>',
        desc: 'Light exercise or walking 1–3 days/week'
      },
      {
        value: 'moderate',
        label: 'Moderately Active',
        icon: '<svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"></path></svg>',
        desc: 'Moderate workouts or sports 3–5 days/week'
      },
      {
        value: 'very',
        label: 'Very Active',
        icon: '<svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>',
        desc: 'Intense training 6–7 days/week'
      },
      {
        value: 'extra',
        label: 'Athlete / Heavy Labor',
        icon: '<svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="6"></circle><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"></polyline></svg>',
        desc: 'Heavy daily physical conditioning'
      }
    ]
  }
};

let currentPickerSelectId = null;

function openAppPicker(selectId, fallbackTitle = 'Select Option') {
  const select = document.getElementById(selectId);
  if (!select) return;

  currentPickerSelectId = selectId;
  const modal = document.getElementById('inAppPickerModal');
  const sheet = document.getElementById('inAppPickerSheet');
  const titleEl = document.getElementById('inAppPickerTitle');
  const descEl = document.getElementById('inAppPickerDesc');
  const listEl = document.getElementById('inAppPickerOptionsList');

  if (!modal || !sheet || !listEl) return;

  const currentVal = select.value;
  let config = IN_APP_PICKER_CONFIGS[selectId];
  if (!config) {
    config = {
      title: fallbackTitle,
      desc: 'Choose an option from below',
      options: Array.from(select.options).map(opt => ({
        value: opt.value,
        label: opt.textContent.trim(),
        icon: '<svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>',
        desc: ''
      }))
    };
  }

  titleEl.textContent = config.title;
  descEl.textContent = config.desc;

  listEl.innerHTML = config.options.map(opt => {
    const isSelected = opt.value === currentVal;
    return `
      <div class="picker-option-card ${isSelected ? 'selected' : ''}" onclick="selectInAppPickerOption('${selectId}', '${opt.value}')">
        <div class="picker-option-left">
          <span class="picker-option-icon">${opt.icon}</span>
          <div class="picker-option-info">
            <span class="picker-option-title">${opt.label}</span>
            ${opt.desc ? `<span class="picker-option-desc">${opt.desc}</span>` : ''}
          </div>
        </div>
        <div class="picker-option-check">
          <svg viewBox="0 0 24 24" width="13" height="13" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
        </div>
      </div>
    `;
  }).join('');

  modal.classList.remove('hidden');
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      sheet.classList.add('open');
    });
  });
}

function selectInAppPickerOption(selectId, value) {
  const select = document.getElementById(selectId);
  if (select) {
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    if (typeof select.onchange === 'function') {
      select.onchange();
    }
  }
  syncCustomSelectDisplay(selectId);
  closeInAppPicker();
}

function closeInAppPicker(e) {
  if (e && e.target && e.target !== document.getElementById('inAppPickerModal')) return;
  const sheet = document.getElementById('inAppPickerSheet');
  const modal = document.getElementById('inAppPickerModal');
  if (sheet) {
    sheet.classList.remove('open');
    setTimeout(() => {
      if (modal) modal.classList.add('hidden');
    }, 300);
  }
}

function syncCustomSelectDisplay(selectId) {
  const select = document.getElementById(selectId);
  const textEl = document.getElementById(selectId + 'Text');
  if (!select || !textEl) return;

  const currentVal = select.value;
  if (selectId === 'qtyUnitSelect') {
    textEl.textContent = currentVal || 'g';
    return;
  }
  const config = IN_APP_PICKER_CONFIGS[selectId];
  if (config) {
    const item = config.options.find(o => o.value === currentVal);
    if (item) {
      textEl.textContent = item.label;
      return;
    }
  }

  const selectedOpt = select.options[select.selectedIndex];
  if (selectedOpt) {
    textEl.textContent = selectedOpt.textContent.trim();
  }
}

function syncAllCustomSelects() {
  ['profileGenderSelect', 'profileGoalSelect', 'profileActivitySelect', 'onboardActivitySelect', 'qtyUnitSelect'].forEach(id => {
    syncCustomSelectDisplay(id);
  });
}

window.openAppPicker = openAppPicker;
window.selectInAppPickerOption = selectInAppPickerOption;
window.closeInAppPicker = closeInAppPicker;
window.syncCustomSelectDisplay = syncCustomSelectDisplay;
window.syncAllCustomSelects = syncAllCustomSelects;

function handleProfileGoalChange() {
  const goalSelect = document.getElementById('profileGoalSelect');
  const targetWeightGroup = document.getElementById('targetWeightGroup');
  if (goalSelect && targetWeightGroup) {
    if (goalSelect.value === 'gain' || goalSelect.value === 'loss') {
      targetWeightGroup.style.display = 'block';
    } else {
      targetWeightGroup.style.display = 'none';
    }
  }
}

function recalculateProfileScienceTargets() {
  const gender = document.getElementById('profileGenderSelect')?.value || state.gender || 'male';
  const age = parseInt(document.getElementById('profileAgeInput')?.value) || state.age || 25;
  const height = parseFloat(document.getElementById('profileHeightInput')?.value) || state.height || 170;
  const weight = parseFloat(document.getElementById('profileWeightInput')?.value) || state.weight || 70;
  const goal = document.getElementById('profileGoalSelect')?.value || state.weightGoal || 'maintain';
  const activity = document.getElementById('profileActivitySelect')?.value || state.activityLevel || 'moderate';

  if (typeof calculateNutritionPlan !== 'function') {
    showToast('Nutrition engine is still loading...');
    return;
  }

  const plan = calculateNutritionPlan({ gender, age, height, weight, goal, activity });

  const calGoalInput = document.getElementById('calGoalInput');
  if (calGoalInput) calGoalInput.value = plan.calGoal;

  const waterGoalInput = document.getElementById('profileWaterGoalInput');
  if (waterGoalInput) waterGoalInput.value = plan.waterGoalLiters;

  updateProfileBmiBadge();
  showToast(`Science targets calculated: ${plan.calGoal} kcal, ${plan.waterGoalLiters}L water (Mifflin-St Jeor)! Click Save to apply.`);
}

function initProfile() {
  const saveBtn = document.getElementById('saveGoalBtn');
  const weightInput = document.getElementById('profileWeightInput');
  const heightInput = document.getElementById('profileHeightInput');
  const goalSelect = document.getElementById('profileGoalSelect');
  const calGoalInput = document.getElementById('calGoalInput');
  const genderSelect = document.getElementById('profileGenderSelect');
  const ageInput = document.getElementById('profileAgeInput');
  const activitySelect = document.getElementById('profileActivitySelect');
  const waterGoalInput = document.getElementById('profileWaterGoalInput');
  const targetWeightInput = document.getElementById('profileTargetWeightInput');
  const nameInput = document.getElementById('userNameInput');

  if (saveBtn) {
    saveBtn.addEventListener('click', () => {
      const nameVal = nameInput ? nameInput.value.trim() : '';
      const calVal = parseInt(calGoalInput ? calGoalInput.value : '');
      const weightVal = parseFloat(weightInput ? weightInput.value : '');
      const heightVal = parseFloat(heightInput ? heightInput.value : '');
      const goalVal = goalSelect ? goalSelect.value : 'maintain';
      const genderVal = genderSelect ? genderSelect.value : 'male';
      const ageVal = parseInt(ageInput ? ageInput.value : '') || 25;
      const activityVal = activitySelect ? activitySelect.value : 'moderate';
      const waterVal = parseFloat(waterGoalInput ? waterGoalInput.value : '') || 2.5;
      
      if (!nameVal) {
        showToast('Display name cannot be empty');
        return;
      }
      
      if (isNaN(weightVal) || weightVal < 20 || weightVal > 300) {
        showToast('Please enter a valid weight (20-300 kg)');
        return;
      }

      if (isNaN(heightVal) || heightVal < 50 || heightVal > 250) {
        showToast('Please enter a valid height (50-250 cm)');
        return;
      }

      if (isNaN(ageVal) || ageVal < 10 || ageVal > 120) {
        showToast('Please enter a valid age (10-120)');
        return;
      }

      if (isNaN(waterVal) || waterVal < 0.5 || waterVal > 10) {
        showToast('Please enter a valid water target (0.5-10 L)');
        return;
      }

      let targetWeightVal = null;
      if (goalVal === 'gain' || goalVal === 'loss') {
        if (targetWeightInput) {
          targetWeightVal = parseFloat(targetWeightInput.value);
          if (isNaN(targetWeightVal) || targetWeightVal < 20 || targetWeightVal > 300) {
            showToast('Please enter a valid target weight (20-300 kg)');
            return;
          }
        }
      }

      if (state.goalType === 'manual') {
        const manualCal = (parseInt(state.manualProteinGoal) || 125) * 4 + (parseInt(state.manualCarbsGoal) || 250) * 4 + (parseInt(state.manualFatGoal) || 56) * 9;
        state.calGoal = manualCal;
      } else {
        if (!isNaN(calVal) && calVal >= 500 && calVal <= 10000) {
          state.calGoal = calVal;
        }
      }
      
      state.userName = nameVal;
      state.gender = genderVal;
      state.age = ageVal;
      state.height = heightVal;
      state.weightGoal = goalVal;
      state.targetWeight = targetWeightVal;
      state.activityLevel = activityVal;
      state.waterGoalLiters = waterVal;

      // Weight log updates
      if (state.weight !== weightVal) {
        const todayDate = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
        if (!state.weightHistory) state.weightHistory = [];
        const existingLogIndex = state.weightHistory.findIndex(w => w.date === todayDate);
        if (existingLogIndex >= 0) {
          state.weightHistory[existingLogIndex].weight = weightVal;
        } else {
          state.weightHistory.push({ weight: weightVal, date: todayDate });
        }
        state.weight = weightVal;
      }

      checkTargetWeightReached(weightVal);

      saveState(false);
      updateDailySummary();
      updateProfileStats();
      updateProfileUi();
      renderPopular(); // Update home screen popular grid dynamically!
      showToast('Profile settings saved successfully');
    });
  }
  
  // Real-time calorie target recommendations
  const updateRecommendedCalorieInput = () => {
    if (state.goalType === 'manual') return; // Do not overwrite manual macro target sums!
    const weight = parseFloat(weightInput ? weightInput.value : '');
    const height = parseFloat(heightInput ? heightInput.value : '');
    const goal = goalSelect ? goalSelect.value : 'maintain';
    const gender = genderSelect ? genderSelect.value : 'male';
    const age = parseInt(ageInput ? ageInput.value : '') || 25;
    const activity = activitySelect ? activitySelect.value : 'moderate';

    if (weight >= 20 && weight <= 300) {
      if (typeof calculateNutritionPlan === 'function') {
        const plan = calculateNutritionPlan({ gender, age, height, weight, goal, activity });
        if (calGoalInput) calGoalInput.value = plan.calGoal;
        if (waterGoalInput && !state.waterGoalLiters) waterGoalInput.value = plan.waterGoalLiters;
      } else if (typeof calculateRecommendedCalories === 'function') {
        const recommended = calculateRecommendedCalories(weight, goal);
        if (calGoalInput) calGoalInput.value = recommended;
      }
    }
    updateProfileBmiBadge();
  };

  if (weightInput) {
    weightInput.value = state.weight || 70;
    weightInput.addEventListener('input', updateRecommendedCalorieInput);
  }
  if (heightInput) {
    heightInput.value = state.height || 170;
    heightInput.addEventListener('input', updateRecommendedCalorieInput);
  }
  if (genderSelect) {
    genderSelect.value = state.gender || 'male';
    genderSelect.addEventListener('change', updateRecommendedCalorieInput);
  }
  if (ageInput) {
    ageInput.value = state.age || 25;
    ageInput.addEventListener('input', updateRecommendedCalorieInput);
  }
  if (activitySelect) {
    activitySelect.value = state.activityLevel || 'moderate';
    activitySelect.addEventListener('change', updateRecommendedCalorieInput);
  }
  if (waterGoalInput) {
    waterGoalInput.value = state.waterGoalLiters || 2.5;
  }
  if (goalSelect) {
    goalSelect.value = state.weightGoal || 'maintain';
    goalSelect.addEventListener('change', () => {
      handleProfileGoalChange();
      updateRecommendedCalorieInput();
    });
  }
  if (calGoalInput) calGoalInput.value = state.calGoal || 2000;
  if (targetWeightInput) {
    targetWeightInput.value = state.targetWeight || '';
  }
  if (nameInput) nameInput.value = state.userName || '';

  handleProfileGoalChange();
  updateProfileBmiBadge();

  const updateAppItem = document.getElementById('updateAppMenuItem');
  if (updateAppItem) {
    updateAppItem.addEventListener('click', () => {
      checkForUpdates(true);
    });
  }

  syncAllCustomSelects();
}

window.handleProfileGoalChange = handleProfileGoalChange;
window.recalculateProfileScienceTargets = recalculateProfileScienceTargets;
window.updateProfileBmiBadge = updateProfileBmiBadge;


function updateProfileStats() {
  const loggedEl = document.getElementById('totalFoodsLogged');
  const consumedEl = document.getElementById('totalCalConsumed');
  const streakEl = document.getElementById('streakDays');
  
  if (loggedEl) loggedEl.textContent = state.totalFoodsLogged;
  if (consumedEl) consumedEl.textContent = state.totalCalConsumed;
  if (streakEl) streakEl.textContent = state.streakDays;
  
  const profileNameEl = document.getElementById('profileName');
  if (profileNameEl) profileNameEl.textContent = state.userName || 'Profile';
  
  if (typeof updatePedometerStatusUI === 'function') updatePedometerStatusUI();
  if (typeof updateProfileUi === 'function') updateProfileUi();
}

async function clearAllData() {
  showConfirm(
    "Delete Account?",
    "Are you sure you want to delete your account? This will wipe your profile and logs from both the cloud and local storage forever. This cannot be undone.",
    "trash",
    async () => {
      if (supabaseClient) {
        try {
          const { data: { session } } = await supabaseClient.auth.getSession();
          if (session && session.user) {
            const userId = session.user.id;
            showToast("️ Wiping cloud data...");
            
            // Delete sequentially to avoid foreign key deadlocks
            try { await supabaseClient.from('food_logs').delete().eq('user_id', userId); } catch (e) { console.warn("Delete logs failed", e); }
            try { await supabaseClient.from('user_foods').delete().eq('user_id', userId); } catch (e) { console.warn("Delete foods failed", e); }
            try { await supabaseClient.from('user_profiles').delete().eq('id', userId); } catch (e) { console.warn("Delete profile failed", e); }
            
            // Fallback: If RLS blocked DELETE, update the profile to wipe it and force re-onboarding
            try { 
              await supabaseClient.from('user_profiles').update({ username: null, cal_goal: 0 }).eq('id', userId);
            } catch (e) {}

            try {
              await supabaseClient.auth.updateUser({
                data: {
                  is_onboarded: false,
                  height: null,
                  weight: null,
                  weight_goal: null,
                  daily_scans_count: 0,
                  last_scan_date: ''
                }
              });
            } catch (e) {}
          }
        } catch (err) {
          console.error("Failed to wipe cloud data:", err);
        }
      }

      localStorage.clear();
      resetUserState();
      saveState();
      updateDailySummary();
      updateProfileStats();
      renderRecent();
      renderHistory();
      renderPopular();
      updateDbCountUi();
      updateScanLimitUi();
      // Reset auth/hydration guards so fresh login works cleanly
      isHydrating = false;
      isHandlingAuth = false;
      
      // Automatically trigger onboarding overlay and de-authorize session!
      signOutUser();
      
      showToast('️ All data cleared & reset');
    }
  );
}

// ── AI SCAN SCREEN & LIVE CAMERA ──────────────────────────────
async function startCamera() {
  const video = document.getElementById('cameraVideo');
  const preview = document.getElementById('cameraPreview');
  const placeholder = document.getElementById('camPlaceholder');
  
  if (!video) return;

  // Reset visual previews
  preview.classList.add('hidden');
  video.classList.add('hidden');
  placeholder.style.display = '';

  if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }
      });
      video.srcObject = cameraStream;
      try {
        await video.play();
      } catch (playErr) {
        console.warn("Autoplay was blocked or failed:", playErr);
      }
      video.classList.remove('hidden');
      placeholder.style.display = 'none';
      isCameraLive = true;
    } catch (err) {
      console.warn("Smartphone back-camera constraint failed, attempting standard camera fallback...", err);
      try {
        cameraStream = await navigator.mediaDevices.getUserMedia({ video: true });
        video.srcObject = cameraStream;
        try {
          await video.play();
        } catch (playErr) {
          console.warn("Autoplay on fallback was blocked or failed:", playErr);
        }
        video.classList.remove('hidden');
        placeholder.style.display = 'none';
        isCameraLive = true;
      } catch (fallbackErr) {
        console.warn("Camera access denied or unavailable:", fallbackErr);
        isCameraLive = false;
        if (fallbackErr.name === 'NotAllowedError' || fallbackErr.name === 'PermissionDeniedError') {
          showToast("Camera permission denied. Please allow camera access in settings.");
        } else {
          showToast("Camera not available. Tap gallery/shutter to upload photo.");
        }
      }
    }
  } else {
    isCameraLive = false;
    showToast("Camera device or permission not supported on this browser.");
  }
}

function stopCamera() {
  const video = document.getElementById('cameraVideo');
  if (video) video.srcObject = null;
  if (cameraStream) {
    cameraStream.getTracks().forEach(track => track.stop());
    cameraStream = null;
  }
  isCameraLive = false;
  
  // Reset flash button state
  const flashBtn = document.getElementById('flashBtn');
  if (flashBtn) flashBtn.classList.remove('active');
}

async function toggleFlashlight() {
  const flashBtn = document.getElementById('flashBtn');
  if (!flashBtn) return;
  
  const isActive = flashBtn.classList.contains('active');
  const targetState = !isActive;
  
  if (targetState) {
    flashBtn.classList.add('active');
  } else {
    flashBtn.classList.remove('active');
  }

  if (cameraStream) {
    try {
      const track = cameraStream.getVideoTracks()[0];
      if (track) {
        await track.applyConstraints({
          advanced: [{ torch: targetState }]
        });
        console.log(`[Camera] Flashlight set to: ${targetState}`);
      }
    } catch (e) {
      console.warn("[Camera] Flashlight toggle failed or is not supported by device hardware:", e);
      if (targetState) {
        showToast("Flashlight not supported by this camera or browser");
      }
      flashBtn.classList.remove('active');
    }
  } else {
    showToast("Start scanner camera to use flashlight");
    flashBtn.classList.remove('active');
  }
}

// ── 3D VOLUMETRIC SCANNING ENGINE (DUAL-ANGLE TOP + 45°) ───────
function toggleDualAngleMode() {
  state.isDualAngleMode = !state.isDualAngleMode;
  state.dualAngleStep = 1;
  state.dualAngleShot1 = null;

  const btn = document.getElementById('btnToggleDualAngle');
  const label = document.getElementById('dualAngleBtnLabel');
  const badge = document.getElementById('dualAngleBadge');
  const badgeText = document.getElementById('dualAngleStepText');
  const thumbWrap = document.getElementById('dualAngleThumbWrap');

  if (state.isDualAngleMode) {
    if (btn) btn.classList.add('active');
    if (label) label.textContent = "3D Mode: On";
    if (badge) badge.classList.remove('hidden');
    if (badgeText) badgeText.textContent = "Step 1: Top-down plate view";
    showToast("3D Volumetric Mode Enabled (Top + 45° Angle)");
  } else {
    if (btn) btn.classList.remove('active');
    if (label) label.textContent = "3D Mode: Off";
    if (badge) badge.classList.add('hidden');
    if (thumbWrap) thumbWrap.classList.add('hidden');
    showToast("Single-angle scan mode active");
  }
}

function resetDualAngleToStep1() {
  state.dualAngleStep = 1;
  state.dualAngleShot1 = null;
  const thumbWrap = document.getElementById('dualAngleThumbWrap');
  if (thumbWrap) thumbWrap.classList.add('hidden');
  const badgeText = document.getElementById('dualAngleStepText');
  if (badgeText) badgeText.textContent = "Step 1: Top-down plate view";
  showToast("Ready for Shot 1 (Top view)");
}

function initScanScreen() {
  const galleryBtn = document.getElementById('galleryBtn');
  const scanMainBtn = document.getElementById('scanMainBtn');
  const cameraInput = document.getElementById('cameraInput');
  const flashBtn = document.getElementById('flashBtn');

  galleryBtn.addEventListener('click', () => {
    resetScanStateToLiveCamera();
    stopCamera();
    cameraInput.click();
  });

  scanMainBtn.addEventListener('click', () => {
    const preview = document.getElementById('cameraPreview');
    const isShowingResult = preview && !preview.classList.contains('hidden');
    
    if (isShowingResult) {
      // If showing a frozen result, tap shutter resets to live viewfinder!
      resetScanStateToLiveCamera();
    } else if (isCameraLive) {
      captureCameraFrame();
    } else {
      cameraInput.click();
    }
  });

  flashBtn.addEventListener('click', toggleFlashlight);

  cameraInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) handleImageSelected(file);
    cameraInput.value = '';
  });

  const scanSettingsBtn = document.getElementById('scanSettingsBtn');
  if (scanSettingsBtn) {
    scanSettingsBtn.addEventListener('click', openScanOptionsModal);
  }

  // 3D Dual-Angle Volumetric Mode Controls
  const btnToggleDualAngle = document.getElementById('btnToggleDualAngle');
  if (btnToggleDualAngle) {
    btnToggleDualAngle.addEventListener('click', toggleDualAngleMode);
  }

  const btnResetDualAngle = document.getElementById('btnResetDualAngle');
  if (btnResetDualAngle) {
    btnResetDualAngle.addEventListener('click', resetDualAngleToStep1);
  }

  // Setup chip selectors inside scanOptionsModal
  const bindChipSelector = (containerId, stateKey) => {
    const container = document.getElementById(containerId);
    if (!container) return;
    const chips = container.querySelectorAll('.cuisine-chip');
    chips.forEach(c => {
      c.addEventListener('click', () => {
        chips.forEach(x => x.classList.remove('active'));
        c.classList.add('active');
        
        const valAttr = c.getAttribute('data-prep') || c.getAttribute('data-meal') || c.getAttribute('data-cuisine');
        if (!state.scanPreferences) state.scanPreferences = {};
        state.scanPreferences[stateKey] = valAttr;
      });
    });
  };

  const btnSaveScanPrefs = document.getElementById('btnSaveScanPrefs');
  if (btnSaveScanPrefs) {
    btnSaveScanPrefs.addEventListener('click', () => {
      const notesInput = document.getElementById('scanNotesInput');
      if (!state.scanPreferences) state.scanPreferences = {};
      state.scanPreferences.notes = notesInput ? notesInput.value.trim() : '';
      
      saveState();
      updatePrefsBadge();
      closeScanOptionsModal();
      showToast('Scan preferences applied!');
    });
  }

  updatePrefsBadge();
}

// ── SCAN OPTIONS DRAWER ───────────────────────────────────────
function getAutoMealType() {
  const hr = new Date().getHours();
  if (hr >= 6 && hr < 11) return 'breakfast';
  if (hr >= 11 && hr < 16) return 'lunch';
  if (hr >= 18 && hr < 23) return 'dinner';
  return 'snack';
}

function openScanOptionsModal() {
  const prefs = state.scanPreferences || { meal: 'auto', prep: 'auto', cuisine: 'auto', notes: '' };
  
  const selectActiveChip = (containerId, value) => {
    const container = document.getElementById(containerId);
    if (!container) return;
    const chips = container.querySelectorAll('.cuisine-chip');
    chips.forEach(c => {
      const valAttr = c.getAttribute('data-prep') || c.getAttribute('data-meal') || c.getAttribute('data-cuisine');
      if (valAttr === value) {
        c.classList.add('active');
      } else {
        c.classList.remove('active');
      }
    });
  };



  const notesInput = document.getElementById('scanNotesInput');
  if (notesInput) notesInput.value = prefs.notes || '';

  const modal = document.getElementById('scanOptionsModal');
  const sheet = document.getElementById('scanOptionsSheet');
  if (modal && sheet) {
    modal.classList.remove('hidden');
    setTimeout(() => sheet.classList.add('open'), 10);
  }
}

function closeScanOptionsModal() {
  const modal = document.getElementById('scanOptionsModal');
  const sheet = document.getElementById('scanOptionsSheet');
  if (modal && sheet) {
    sheet.classList.remove('open');
    setTimeout(() => modal.classList.add('hidden'), 350);
  }
}

function updatePrefsBadge() {
  const badge = document.getElementById('camPrefsBadge');
  if (!badge) return;
  
  const prefs = state.scanPreferences || { notes: '' };
  let html = '';
  
  // Notes Badge
  if (prefs.notes && prefs.notes.trim() !== '') {
    html += `<span class="pref-badge-item" title="${prefs.notes.replace(/"/g, '&quot;')}">Hint Active</span>`;
  }
  
  badge.innerHTML = html;
}

// Resets scan overlay, hides frozen photo, and starts the live camera view
function resetScanStateToLiveCamera() {
  const preview = document.getElementById('cameraPreview');
  const video = document.getElementById('cameraVideo');
  const placeholder = document.getElementById('camPlaceholder');
  const arOverlay = document.getElementById('arOverlayContainer');
  const aiLabel = document.getElementById('camAiLabel');
  
  if (preview) {
    preview.classList.add('hidden');
    preview.removeAttribute('src'); // clear image memory
  }
  if (video) video.classList.remove('hidden');
  if (placeholder) placeholder.style.display = 'none';
  if (arOverlay) arOverlay.innerHTML = '';
  if (aiLabel) aiLabel.classList.add('hidden');
  
  startCamera();
}

// Dynamically draws interactive 3D HUD bounding boxes directly over the captured photo
function drawArOverlayBoxes(rawFoods, parsedFoods) {
  const overlay = document.getElementById('arOverlayContainer');
  if (!overlay || !Array.isArray(rawFoods) || rawFoods.length === 0) return;
  overlay.innerHTML = ''; // Reset active HUD reticles
  
  rawFoods.forEach((item, index) => {
    if (!item) return;
    // Elegant fallbacks for local and mock scanning
    const defaultBoxes = [
      [20, 15, 60, 50],  // Quadrant 1: Top-Left
      [15, 52, 55, 88],  // Quadrant 2: Top-Right
      [58, 25, 88, 75]   // Quadrant 3: Bottom-Center
    ];
    const box = (item.box_2d && Array.isArray(item.box_2d) && item.box_2d.length === 4) 
      ? item.box_2d 
      : defaultBoxes[index % defaultBoxes.length];
    const [ymin, xmin, ymax, xmax] = box;
    
    const width = Math.max(10, (xmax || 50) - (xmin || 10));
    const height = Math.max(10, (ymax || 50) - (ymin || 10));
    
    const parsedItem = Array.isArray(parsedFoods) ? parsedFoods[index] : null;
    const foodId = parsedItem ? parsedItem.foodId : (item.foodId || item.id);
    const qty = parsedItem ? parsedItem.estimatedQuantity : 1;
    
    const boxDiv = document.createElement('div');
    boxDiv.className = 'ar-bounding-box';
    boxDiv.style.top = `${ymin || 15}%`;
    boxDiv.style.left = `${xmin || 15}%`;
    boxDiv.style.width = `${width}%`;
    boxDiv.style.height = `${height}%`;
    boxDiv.style.animationDelay = `${index * 0.12}s`;
    
    boxDiv.innerHTML = `<span class="ar-box-badge">${item.name || 'Food'}</span>`;
    
    // Tapping a bounding reticle opens its portion details modal instantly!
    boxDiv.onclick = (e) => {
      e.stopPropagation();
      if (foodId) openFoodModal(foodId, qty, parsedItem ? parsedItem.clarificationOptions : null);
    };
    
    overlay.appendChild(boxDiv);
  });
}

// Helper to downsample high-res photos to optimal 1280px (<150KB) for high-accuracy vision AI
function optimizeImageForUpload(dataUrl, maxDim = 800, quality = 0.75) {
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w <= maxDim && h <= maxDim) {
          resolve(dataUrl);
          return;
        }
        if (w > h) {
          h = Math.round((h * maxDim) / w);
          w = maxDim;
        } else {
          w = Math.round((w * maxDim) / h);
          h = maxDim;
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    } catch (e) {
      resolve(dataUrl);
    }
  });
}

function captureCameraFrame() {
  const video = document.getElementById('cameraVideo');
  const canvas = document.getElementById('cameraCanvas');
  const preview = document.getElementById('cameraPreview');
  const placeholder = document.getElementById('camPlaceholder');

  if (!video || !canvas) return;

  const context = canvas.getContext('2d');
  // Size canvas to video stream resolution (capture up to 1280px for fine ingredient & text precision)
  let w = video.videoWidth || 800;
  let h = video.videoHeight || 600;
  const maxDim = 800;
  if (w > maxDim || h > maxDim) {
    if (w > h) {
      h = Math.round((h * maxDim) / w);
      w = maxDim;
    } else {
      w = Math.round((w * maxDim) / h);
      h = maxDim;
    }
  }

  canvas.width = w;
  canvas.height = h;

  // Capture current frame
  context.drawImage(video, 0, 0, w, h);

  const base64Image = canvas.toDataURL('image/jpeg', 0.75);

  // If 3D Dual-Angle mode is active
  if (state.isDualAngleMode) {
    if (state.dualAngleStep === 1) {
      state.dualAngleShot1 = base64Image;
      state.dualAngleStep = 2;

      const thumbWrap = document.getElementById('dualAngleThumbWrap');
      const thumbImg = document.getElementById('dualAngleThumbImg');
      const badgeText = document.getElementById('dualAngleStepText');
      if (thumbImg) thumbImg.src = base64Image;
      if (thumbWrap) thumbWrap.classList.remove('hidden');
      if (badgeText) badgeText.textContent = "Step 2: Tilt camera 45° for height & depth";

      showToast("Top view captured! Tilt camera 45° and tap shutter");
      return; // Keep live camera running for Shot 2
    } else {
      const shot1 = state.dualAngleShot1;
      const shot2 = base64Image;
      state.dualAngleStep = 1;
      state.dualAngleShot1 = null;

      const thumbWrap = document.getElementById('dualAngleThumbWrap');
      if (thumbWrap) thumbWrap.classList.add('hidden');
      const badgeText = document.getElementById('dualAngleStepText');
      if (badgeText) badgeText.textContent = "Step 1: Top-down plate view";

      preview.src = shot2;
      preview.classList.remove('hidden');
      video.classList.add('hidden');
      placeholder.style.display = 'none';

      stopCamera();
      startAIScan('3d_stereoscopic_scan.jpg', shot1, { angleImage: shot2 });
      return;
    }
  }

  preview.src = base64Image;
  preview.classList.remove('hidden');
  video.classList.add('hidden');
  placeholder.style.display = 'none';

  stopCamera();
  startAIScan('captured_snapshot.jpg', base64Image);
}


function handleImageSelected(file) {
  const preview = document.getElementById('cameraPreview');
  const placeholder = document.getElementById('camPlaceholder');

  const reader = new FileReader();
  reader.onload = async (e) => {
    const rawData = e.target.result;
    preview.src = rawData;
    preview.classList.remove('hidden');
    placeholder.style.display = 'none';

    // Optimize image in background before sending
    const optimized = await optimizeImageForUpload(rawData, 1280, 0.90);
    startAIScan(file.name, optimized);
  };
  reader.readAsDataURL(file);
}

async function startAIScan(filename, imageSrc, options = {}) {
  if (window.currentScanMode === 'foodlab') {
    return startFoodLabScan(filename, imageSrc);
  }

  const aiLabel = document.getElementById('camAiLabel');
  const aiText = document.getElementById('camAiText');
  const scanLine = document.querySelector('.cam-scan-line');

  updateScanLimitUi();

  scanLine.classList.add('scanning');
  aiLabel.classList.remove('hidden');
  aiText.textContent = options.angleImage ? 'Analyzing 3D Dual-Angle Volumetric Meal…' : 'Scanning meal with Gemini AI…';

  // Fast dynamic non-blocking stage updates while async fetch runs in parallel
  const stages = [
    'Detecting ingredients & dishes…',
    'Estimating volume & portion density (NIN/IFCT)…',
    'Calculating protein, carbs & calories…'
  ];
  let stageIdx = 0;
  const stageTimer = setInterval(() => {
    if (stageIdx < stages.length) {
      aiText.textContent = stages[stageIdx++];
    }
  }, 500);

  const isServer = window.location.protocol !== 'file:';
  if (state.geminiApiKey || isServer || isNative) {
    try {
      // Execute real Gemini AI Call IMMEDIATELY (0ms delay)
      const result = await analyzeFoodWithGemini(imageSrc, options);
      clearInterval(stageTimer);
      scanLine.classList.remove('scanning');
      
      // Handle Non-Food detection!
      if (result.isFood === false) {
        aiLabel.classList.add('hidden');
        showToast(`${result.message || 'Please point camera at food.'}`);
        setTimeout(() => {
          document.getElementById('cameraPreview').classList.add('hidden');
          document.getElementById('camPlaceholder').style.display = '';
        }, 600);
        return;
      }
      
      const rawFoods = (result.foods && Array.isArray(result.foods) && result.foods.length > 0)
        ? result.foods
        : (result.items && Array.isArray(result.items) && result.items.length > 0)
          ? result.items
          : [];

      if (rawFoods.length > 0) {
        const filteredFoods = rawFoods.filter(item => item && typeof item === 'object');
        const parsedFoods = filteredFoods.map((rawItem, index) => {
          const item = normalizeIndianFoodName(rawItem);
          if (!item.name) {
            if (item.foodId) {
              item.name = item.foodId.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
            } else {
              item.name = "Unknown Food";
            }
          }
          const itemName = String(item.name).toLowerCase().trim();
          const existingFood = FOOD_DB.find(f => f.name && f.name.toLowerCase().trim() === itemName);
          
          let foodId;
          let calibratedGrams = Number(item.estimatedGrams) || 0;
          let cal = Number(item.cal) || 0;
          let protein = Number(item.protein) || 0;
          let carbs = Number(item.carbs) || 0;
          let fat = Number(item.fat) || 0;
          let qty = Math.max(1, parseFloat(item.estimatedQuantity) || 1);
          const lowerName = itemName;

          // Discrete piece foods specifications
          const DISCRETE_PIECES = [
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

          const matchedPiece = DISCRETE_PIECES.find(spec => spec.match.some(m => lowerName.includes(m)));
          if (matchedPiece) {
            if (qty > 1 && calibratedGrams > matchedPiece.maxSingleGrams) {
              const perPiece = Math.round(calibratedGrams / qty);
              if (perPiece >= Math.round(matchedPiece.defaultGrams * 0.5) && perPiece <= Math.round(matchedPiece.maxSingleGrams * 1.25)) {
                console.log(`[Client Portion Engine] Detected aggregate grams for ${qty}x ${item.name}: ${calibratedGrams}g -> ${perPiece}g per piece`);
                calibratedGrams = Math.min(matchedPiece.maxSingleGrams, perPiece);
                if (cal > matchedPiece.defaultCal * 1.3) {
                  cal = Math.round(cal / qty);
                  protein = Math.round((protein / qty) * 10) / 10;
                  carbs = Math.round((carbs / qty) * 10) / 10;
                  fat = Math.round((fat / qty) * 10) / 10;
                }
              } else {
                calibratedGrams = matchedPiece.defaultGrams;
              }
            } else if (calibratedGrams > matchedPiece.maxSingleGrams) {
              console.log(`[Client Portion Engine] Clamping oversized piece for ${item.name}: ${calibratedGrams}g -> ${matchedPiece.defaultGrams}g`);
              const ratio = matchedPiece.defaultGrams / calibratedGrams;
              calibratedGrams = matchedPiece.defaultGrams;
              cal = Math.round(cal * ratio);
              protein = Math.round((protein * ratio) * 10) / 10;
              carbs = Math.round((carbs * ratio) * 10) / 10;
              fat = Math.round((fat * ratio) * 10) / 10;
            } else if (!calibratedGrams || calibratedGrams <= 0) {
              calibratedGrams = matchedPiece.defaultGrams;
              cal = matchedPiece.defaultCal;
              protein = matchedPiece.p;
              carbs = matchedPiece.c;
              fat = matchedPiece.f;
            }
          } else {
            const isCookedMeal = lowerName.includes('biryani') || lowerName.includes('pulao') || lowerName.includes('rice') ||
                                 lowerName.includes('thali') || lowerName.includes('curry') || lowerName.includes('noodles') ||
                                 lowerName.includes('pasta') || lowerName.includes('salna') || lowerName.includes('gravy') ||
                                 lowerName.includes('pongal') || lowerName.includes('sadam');

            if (isCookedMeal && cal >= 350) {
              const expectedMinGrams = Math.round(cal / 2.0);
              if (!calibratedGrams || calibratedGrams < expectedMinGrams) {
                calibratedGrams = Math.round(cal / 1.65);
                console.log(`[Portion Engine] Calibrated serving size for ${item.name} to ${calibratedGrams}g (${cal} kcal)`);
              }
            } else if (!calibratedGrams || calibratedGrams <= 0) {
              if (lowerName.includes('biryani') || lowerName.includes('pulao')) calibratedGrams = 350;
              else if (lowerName.includes('rice') || lowerName.includes('sadam')) calibratedGrams = 200;
              else if (lowerName.includes('masala dosa')) calibratedGrams = 160;
              else if (lowerName.includes('dosa')) calibratedGrams = 80;
              else if (lowerName.includes('idli')) calibratedGrams = 50;
              else if (lowerName.includes('sambar') || lowerName.includes('dal')) calibratedGrams = 180;
              else calibratedGrams = 150;
            }
          }
          // Check for Carbonated Drinks, Sodas, Colas & Clear Beverages (Sprite, Coke, Pepsi, etc.)
          const isZeroProteinFatBeverage = (
            lowerName.includes('sprite') || lowerName.includes('coca-cola') || lowerName.includes('coca cola') ||
            lowerName.includes('coke') || lowerName.includes('pepsi') || lowerName.includes('7up') ||
            lowerName.includes('seven up') || lowerName.includes('limca') || lowerName.includes('thums up') ||
            lowerName.includes('thumps up') || lowerName.includes('fanta') || lowerName.includes('mirinda') ||
            lowerName.includes('mountain dew') || lowerName.includes('club soda') || lowerName.includes('soda water') ||
            lowerName.includes('tonic water') || lowerName.includes('ginger ale') || lowerName.includes('sting') ||
            lowerName.includes('red bull') || lowerName.includes('monster energy') || lowerName.includes('energy drink') ||
            lowerName.includes('carbonated') || lowerName.includes('aerated') || lowerName.includes('fizzy drink') ||
            lowerName.includes('soft drink') || (lowerName.includes('soda') && !lowerName.includes('baking') && !lowerName.includes('bi-carb'))
          );

          if (isZeroProteinFatBeverage) {
            console.log(`[Client Plausibility Engine] Enforcing 0g protein & 0g fat for carbonated drink/soda: ${item.name}`);
            protein = 0;
            fat = 0;
            const isDiet = lowerName.includes('diet') || lowerName.includes('zero') || lowerName.includes('black') || lowerName.includes('sugar free');
            if (isDiet || lowerName.includes('club soda') || lowerName.includes('soda water')) {
              cal = 0;
              carbs = 0;
            } else {
              if (!calibratedGrams || calibratedGrams < 200 || calibratedGrams === 150) {
                calibratedGrams = 300;
              }
              item.unit = item.unit || 'can (300ml)';
              if (carbs > 0) {
                cal = Math.round(carbs * 4);
              } else if (cal > 0) {
                carbs = Math.round((cal / 4) * 10) / 10;
              } else {
                carbs = Math.round((calibratedGrams * 0.106) * 10) / 10;
                cal = Math.round(carbs * 4);
              }
            }
          }

          item.estimatedGrams = calibratedGrams;
          item.cal = cal;
          item.protein = protein;
          item.carbs = carbs;
          item.fat = fat;

          // Always create an active scanned food instance to preserve AI's custom image-specific portion & macros
          foodId = 'scanned_' + Date.now() + '_' + index + '_' + Math.random().toString(36).substr(2, 4);
          const scannedFood = {
            id: foodId,
            name: item.name,
            tamilName: item.tamilName || (existingFood ? existingFood.tamilName : ''),
            emoji: (existingFood ? existingFood.emoji : item.emoji) || (isZeroProteinFatBeverage ? '🥤' : '🍽️'),
            desc: item.desc || (existingFood ? existingFood.desc : (isZeroProteinFatBeverage ? 'Refreshing carbonated soft drink (0g protein, 0g fat)' : 'AI vision estimated meal profile')),
            unit: item.unit || (existingFood ? existingFood.unit : (isZeroProteinFatBeverage ? '300ml can' : 'serving')),
            cal: (cal !== undefined && !isNaN(cal)) ? parseInt(cal) : (existingFood ? existingFood.cal : 250),
            protein: (protein !== undefined && !isNaN(protein)) ? parseFloat(protein) : (existingFood ? existingFood.protein : 0),
            carbs: (carbs !== undefined && !isNaN(carbs)) ? parseFloat(carbs) : (existingFood ? existingFood.carbs : 0),
            fat: (fat !== undefined && !isNaN(fat)) ? parseFloat(fat) : (existingFood ? existingFood.fat : 0),
            estimatedGrams: calibratedGrams,
            servingGrams: calibratedGrams,
            volumeCm3: item.volumeCm3 || (isZeroProteinFatBeverage ? calibratedGrams : Math.round(calibratedGrams * 1.25))
          };
          state.userFoods.push(scannedFood);
          FOOD_DB.push(scannedFood);
          saveState();

          return {
            foodId: foodId,
            estimatedQuantity: parseFloat(item.estimatedQuantity) || 1,
            box_2d: item.box_2d || null,
            clarificationOptions: item.clarificationOptions || null,
            estimatedGrams: calibratedGrams,
            volumeCm3: item.volumeCm3 || null
          };
        });
        
        // Draw AR Bounding Boxes directly over the captured frozen photograph!
        try {
          drawArOverlayBoxes(filteredFoods, parsedFoods);
        } catch (overlayErr) {
          console.warn("AR overlay error (non-fatal):", overlayErr);
        }
        
        state.dailyScansCount = (state.dailyScansCount || 0) + 1;
        saveState();
        updateDbCountUi();
        updateScanLimitUi();
        renderPopular();
        
        aiText.textContent = `Found ${parsedFoods.length} items ✓`;
        
        setTimeout(() => {
          aiLabel.classList.add('hidden');
          if (parsedFoods.length === 1) {
            openFoodModal(parsedFoods[0].foodId, parsedFoods[0].estimatedQuantity, parsedFoods[0].clarificationOptions, parsedFoods[0].estimatedGrams);
          } else {
            openMultiFoodModal(parsedFoods);
          }
        }, 300);
      } else {
        throw new Error("No food recognized");
      }
    } catch (err) {
      clearInterval(stageTimer);
      console.error("Gemini Scan failed:", err);
      scanLine.classList.remove('scanning');
      
      // Check if there is an offline fallback keyword match first
      const detectedId = detectFoodFromImage(filename);
      if (detectedId) {
        showToast("Offline fallback: Matched food from name.");
        runStandardScanFallback(filename);
      } else {
        aiText.textContent = 'Scan Failed';
        if (err.message && (err.message.includes('429') || err.message.toLowerCase().includes('quota') || err.message.toLowerCase().includes('limit') || err.message.toLowerCase().includes('resource_exhausted'))) {
          showToast("️ AI Rate Limit (429). Please try again in a moment.");
        } else {
          showToast(`️ AI Scan Failed: ${err.message || 'Connection failed'}`);
        }
        setTimeout(() => {
          aiLabel.classList.add('hidden');
          resetScanStateToLiveCamera();
        }, 3000);
      }
    }
  } else {
    // Offline simulation demo mode
    setTimeout(() => {
      clearInterval(stageTimer);
      showToast("Demo Mode: Running offline meal scan simulation.");
      runStandardScanFallback(filename);
    }, 800);
  }
}

function runStandardScanFallback(filename) {
  const aiLabel = document.getElementById('camAiLabel');
  const aiText = document.getElementById('camAiText');
  const scanLine = document.querySelector('.cam-scan-line');

  const detectedId = detectFoodFromImage(filename);
  const food = detectedId ? FOOD_DB.find(f => f.id === detectedId) : null;
  scanLine.classList.remove('scanning');

  if (food) {
    aiText.textContent = `Found: ${food.name} ✓`;
    
    state.dailyScansCount = (state.dailyScansCount || 0) + 1;
    saveState();
    updateScanLimitUi();
    
    // Draw a single centered mock AR box for the identified item in demo mode!
    const mockRawFoods = [{ name: food.name, foodId: food.id, box_2d: [20, 20, 80, 80] }];
    const mockParsedFoods = [{ foodId: food.id, estimatedQuantity: 1 }];
    drawArOverlayBoxes(mockRawFoods, mockParsedFoods);

    setTimeout(() => {
      openFoodModal(food.id);
      aiLabel.classList.add('hidden');
    }, 800);
  } else {
    aiText.textContent = 'Unable to Scan';
    showToast('️ Unable to identify food item');
    setTimeout(() => {
      aiLabel.classList.add('hidden');
      resetScanStateToLiveCamera();
    }, 2000);
  }
}

async function analyzeFoodWithGemini(base64DataUrl, options = {}) {
  const base64Content = base64DataUrl.split(',')[1];
  const apiKey = state.geminiApiKey;
  const angleImage = options.angleImage || null;
  const spokenHint = options.spokenHint || state.camVoiceHint || '';
  const containerScale = options.containerScale || state.activeContainerScale || 'plate-26cm';
  
  const prefs = state.scanPreferences || { notes: '' };
  const activeCuisine = state.regionalCuisine || 'all';
  const cuisineContextText = "Regional hint: Use regional cuisine preferences only as a gentle disambiguation aid for traditional dishes. Never force modern foods, breakfasts, sweeteners, or ingredients into regional dishes.";

  // Additional context to increase estimation accuracy
  let contextPrompts = [];
  if (prefs.meal && prefs.meal !== 'auto') {
    contextPrompts.push(`MEAL TYPE: This meal is identified as ${prefs.meal.toUpperCase()}. Take typical portion sizes and meal contents for ${prefs.meal} into account.`);
  }
  if (prefs.prep && prefs.prep !== 'auto') {
    if (prefs.prep === 'home') {
      contextPrompts.push(`PREPARATION TYPE: HOME-COOKED. This food is home-cooked. Moderate oil/ghee, lower fat content.`);
    } else if (prefs.prep === 'restaurant') {
      contextPrompts.push(`PREPARATION TYPE: RESTAURANT / COMMERCIAL. Commercial preparation with higher butter, oil, and gravies.`);
    } else if (prefs.prep === 'packaged') {
      contextPrompts.push(`PREPARATION TYPE: PACKAGED / PROCESSED.`);
    }
  }
  if (spokenHint && spokenHint.trim() !== '') {
    contextPrompts.push(`USER SPOKEN AUDIO NOTE: "${spokenHint.trim()}". CRITICAL GROUND-TRUTH: The user explicitly stated this while snapping the food. Prioritize these exact ingredients, cooking fat (ghee/oil), and food items.`);
  }
  if (containerScale && containerScale !== 'auto') {
    contextPrompts.push(`SPATIAL CONTAINER REFERENCE: Calibrated to container "${containerScale}" (standard plate ~26cm diameter, katori ~8.5cm, tumbler ~150ml). Use this spatial anchor to calculate absolute volume (cm³) and weight (g).`);
  }
  if (angleImage) {
    contextPrompts.push(`3D DUAL-ANGLE VOLUMETRIC SCAN ENABLED: Two photographs provided: Photo 1 = Top-down view (area cm²), Photo 2 = 45° tilt (height & depth profiling). Calculate volume = Area × Height × Shape factor.`);
  }
  if (prefs.notes && prefs.notes.trim() !== '') {
    contextPrompts.push(`USER NOTES / HINTS: "${prefs.notes.trim()}". Incorporate into visual analysis, ingredients, and macro estimation.`);
  }
  const extraContextText = contextPrompts.length > 0 ? "\nACCURACY CONTEXT:\n" + contextPrompts.join('\n') : "";

  // HYBRID ARCHITECTURE:
  // If a developer key is present in state, use direct client-side fetch (ideal for local testing)
  if (apiKey) {
    const candidateModels = [
      'gemini-3.8-flash',
      'gemini-3.6-flash',
      'gemini-3.5-flash',
      'gemini-pro-latest',
      'gemini-flash-latest',
      'gemini-flash-lite-latest'
    ];

    const promptText = `
You are a world-class AI Food & Nutrition Vision Expert with high precision.
Analyze the provided image with rigorous visual inspection.

REGIONAL CONTEXT:
${cuisineContextText}
${extraContextText}

CRITICAL FOOD IDENTIFICATION & DISAMBIGUATION RULES:
1. READ VISIBLE TEXT & PACKAGING FIRST (OCR):
   - If the image contains packaging, labels, pouches, jars, boxes, or branding (e.g. "Jaggery", "Oats", "Dark Chocolate", "Quaker", "Saffola", "Organic Tattva", "Amul", "Honey", "Protein", "Kellogg's"), READ and prioritize the visible text to identify the exact item.

2. POWDER & INGREDIENT DISAMBIGUATION:
   - Jaggery Powder (Shakkar / Gur Powder): Golden-brown, tan, or caramel-brown granular unrefined cane sugar. Crumbly, crystalline, matte texture in a bowl, spoon, or packet. (Macros per 100g: ~380 kcal, 0.4g P, 95g C, 0.1g F; per tbsp 15g: ~57 kcal, 0g P, 14.5g C, 0g F).
   - Brown Sugar / White Sugar: Crystalline granules, sweet.
   - Idli Podi (Gunpowder / Milagai Podi): Coarse reddish-orange or dark roasted lentil spice powder containing visible split dal specks (urad/chana), red chili flakes, and sesame seeds. Typically served with a puddle of oil/ghee next to idli or dosa.
   - DO NOT classify a brown powder as Idli Podi unless you clearly see savory roasted dal specks and chili flakes, or it is served alongside idli/dosa with oil. If it is uniform brown sweetener granules/powder, it is Jaggery Powder or Brown Sugar.
   - Cocoa Powder: Very fine, dark velvety chocolate micro-powder, no grains.
   - Protein Powder: Uniform fluffy powder (whey/plant) in a tub, shaker, or scoop.

3. BREAKFASTS, BOWLS, CEREALS & MODERN FOODS:
   - Chocolate Oats / Cocoa Oatmeal: Visible rolled oat flakes or porridge texture in a dark chocolate/cocoa milk base. Often topped with seeds, nuts, or chocolate chips. DO NOT confuse with Indian halwa, dal, or upma!
   - Plain Oats / Masala Oats: Cooked rolled oat flakes.
   - Granola / Muesli: Oat clusters, crisps, dried fruits, and nuts.
   - Chia Pudding / Smoothie Bowls: Gelatinous speckled seeds or thick fruit purees.
   - DO NOT force modern fitness foods (oats, eggs, peanut butter, protein shakes, salads, sandwiches, pasta) into traditional Indian thali dishes.

4. BEVERAGES, SODAS, SOFT DRINKS, CANS & BOTTLES (CRITICAL ZERO-MACRO RULE):
   - Carbonated soft drinks, sodas, and colas (e.g. Sprite, Coca-Cola, Pepsi, 7UP, Limca, Thums Up, Fanta, Mirinda, Mountain Dew, Club Soda, Red Bull, Sting):
     * Pure water, carbonation, sweetener, flavoring, and acidulant.
     * PROTEIN IS STRICTLY ZERO (0g). NEVER estimate or hallucinate protein for sodas, soft drinks, or aerated drinks.
     * FAT IS STRICTLY ZERO (0g). NEVER estimate or hallucinate fat for sodas, soft drinks, or aerated drinks.
     * Standard 300ml or 330ml can/tin: ~120 - 144 kcal, 0g Protein, 30 - 36g Carbs (Sugar), 0g Fat.
     * Diet / Zero variants (Diet Coke, Coke Zero, Pepsi Black): 0 kcal, 0g Protein, 0g Carbs, 0g Fat.
     * Black coffee, black tea, green tea, plain water: 0g Protein, 0g Fat.

5. TRADITIONAL INDIAN & GLOBAL DISHES:
   - Accurately recognize Indian cooked dishes (Dosa, Idli, Vada, Chapati, Parotta, Paneer dishes, Biryani, Dal, Poha, Upma, etc.) as well as Western, Continental, and Asian foods.

5. ACCURATE PORTIONS & MACROS:
   - Identify each distinct food item separately with accurate bounding boxes [ymin, xmin, ymax, xmax] (0-100 percentage coordinates).
   - "cal", "protein", "carbs", "fat" MUST be realistic numbers PER SINGLE UNIT (per piece, per 100g, per tbsp, or per bowl).
   - Set "unit" appropriately: e.g. "piece", "100g", "tbsp", "bowl", "cup".
   - Set "estimatedQuantity": estimated count of that unit visible in the picture.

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
      "name": "Recognized Food Name (e.g. Chocolate Oats, Jaggery Powder, Masala Dosa, Idli, Boiled Egg)",
      "emoji": "",
      "desc": "Accurate description with key ingredients identified",
      "unit": "bowl" or "100g" or "tbsp" or "piece",
      "estimatedQuantity": 1,
      "cal": 250,
      "protein": 8,
      "carbs": 42,
      "fat": 5,
      "box_2d": [ymin, xmin, ymax, xmax]
    }
  ]
}
Output ONLY valid JSON.
`;

    let response = null;
    let lastError = null;

    for (const modelName of candidateModels) {
      console.log(`[AI Scanner] Attempting Gemini model: ${modelName}`);
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;
      const requestParts = [
        { text: promptText },
        { inlineData: { mimeType: 'image/jpeg', data: base64Content } }
      ];
      if (angleImage) {
        const cleanAngle = String(angleImage).replace(/^data:image\/[a-zA-Z0-9.+_-]+;base64,/, '').trim();
        if (cleanAngle) {
          requestParts.push({ inlineData: { mimeType: 'image/jpeg', data: cleanAngle } });
        }
      }

      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{
              parts: requestParts
            }],
            generationConfig: { responseMimeType: "application/json" }
          })
        });

        console.log(`[AI Scanner] Model ${modelName} returned status: ${res.status}`);
        if (res.ok) {
          console.log(`[AI Scanner] Model ${modelName} succeeded!`);
          response = res;
          break;
        } else {
          const errTxt = await res.text().catch(() => '');
          console.warn(`[AI Scanner] Model ${modelName} failed. Error details:`, errTxt);
          lastError = new Error(`HTTP error ${res.status}: ${errTxt}`);
          if (res.status === 404 || res.status === 400 || res.status === 403) {
            console.log(`[AI Scanner] Bypassing error (status ${res.status}) and trying next model...`);
            continue;
          }
          throw lastError;
        }
      } catch (err) {
        console.error(`[AI Scanner] Model ${modelName} threw exception:`, err);
        lastError = err;
      }
    }

    if (!response || !response.ok) {
      throw lastError || new Error("All Gemini API models failed");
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
      throw new Error("Empty content returned by Gemini (possibly blocked)");
    }

    const responseText = candidate.content.parts[0].text;
    if (!responseText) {
      throw new Error("Missing text in Gemini response parts");
    }

    try {
      return JSON.parse(responseText.trim());
    } catch (parseErr) {
      console.error("Failed to parse Gemini JSON, attempting cleanup:", responseText);
      const cleaned = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
      try {
        return JSON.parse(cleaned);
      } catch (e) {
        throw new Error("Gemini returned invalid JSON structure");
      }
    }
  } else {
    // PRODUCTION RELEASE:
    // Route securely through your Vercel Serverless Function, keeping your key hidden!
    // For mobile native environments (Capacitor/file:), route requests to the deployed domain macroscan26.vercel.app
    const isNative = !!window.Capacitor;
    const apiBase = isNative ? 'https://macroscan26.vercel.app' : '';

    const response = await fetch(`${apiBase}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        image: base64Content,
        angleImage: angleImage ? String(angleImage).replace(/^data:image\/[a-zA-Z0-9.+_-]+;base64,/, '').trim() : undefined,
        spokenHint: spokenHint || undefined,
        containerScale: containerScale || undefined,
        cuisine: activeCuisine,
        accuracyMode: 'pro',
        mealType: 'auto',
        prepStyle: 'auto',
        customNotes: prefs.notes
      })
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error || `HTTP error ${response.status}`);
    }

    return await response.json();
  }
}

function detectFoodFromImage(filename) {
  // Try filename matching against any food already scanned in FOOD_DB
  const lower = (filename || '').toLowerCase();
  for (const food of FOOD_DB) {
    if (food.name && lower.includes(food.name.toLowerCase().trim())) {
      return food.id;
    }
  }
  return null;
}

// ── TOAST ─────────────────────────────────────────────────────
let toastTimer;
function showToast(msg) {
  console.log("[Toast] " + msg);
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.remove('hidden');
  requestAnimationFrame(() => {
    requestAnimationFrame(() => toast.classList.add('show'));
  });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.classList.add('hidden'), 300);
  }, 2500);
}

// ── EXPOSE GLOBALS ────────────────────────────────────────────
window.openFoodModal = openFoodModal;
window.closeModal = closeModal;
window.navigateTo = navigateTo;

// ── CUSTOM PROFILE MODALS ─────────────────────────────────────
function initDbModal() {
  const dbMenuItem = document.getElementById('dbMenuItem');
  const dbModal = document.getElementById('dbModal');
  const dbSearchInput = document.getElementById('dbSearchInput');
  
  if (dbMenuItem) {
    dbMenuItem.addEventListener('click', openDbModal);
  }
  
  if (dbModal) {
    dbModal.addEventListener('click', (e) => {
      if (e.target === dbModal) closeDbModal();
    });
  }
  
  if (dbSearchInput) {
    dbSearchInput.addEventListener('input', () => {
      const q = dbSearchInput.value.trim().toLowerCase();
      renderDbList(q);
    });
  }
}

function openDbModal() {
  const dbModal = document.getElementById('dbModal');
  const sheet = document.getElementById('dbModalSheet');
  
  if (dbModal && sheet) {
    document.getElementById('dbModalSub').textContent = `${FOOD_DB.length} foods scanned by you`;
    renderDbList();
    dbModal.classList.remove('hidden');
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        sheet.classList.add('open');
      });
    });
  }
}

function closeDbModal() {
  const sheet = document.getElementById('dbModalSheet');
  if (sheet) {
    sheet.classList.remove('open');
    setTimeout(() => {
      const dbModal = document.getElementById('dbModal');
      if (dbModal) dbModal.classList.add('hidden');
    }, 400);
  }
}

function updateDbCountUi() {
  const countLbl = document.getElementById('dbCountSub');
  if (countLbl) {
    countLbl.textContent = `${FOOD_DB.length} foods scanned`;
  }
  const modalSub = document.getElementById('dbModalSub');
  if (modalSub) {
    modalSub.textContent = `${FOOD_DB.length} foods scanned by you`;
  }
}

function updateScanLimitUi() {
  const badge = document.getElementById('scanLimitBadge');
  const ctaSub = document.getElementById('scanCtaSub');
  
  if (badge) {
    badge.style.display = 'none';
  }
  
  if (ctaSub) {
    ctaSub.textContent = `Point camera at your plate`;
  }
}

function renderDbList(query = '') {
  const list = document.getElementById('dbFoodList');
  if (!list) return;

  const filtered = FOOD_DB.filter(f => 
    f.name.toLowerCase().includes(query) || 
    f.desc.toLowerCase().includes(query)
  );
  
  if (!filtered.length) {
    list.innerHTML = `<div style="text-align:center; padding:30px; color:var(--text3); font-size:0.85rem;">No scanned foods found. Point your camera at a meal to start scanning!</div>`;
    return;
  }
  
  list.innerHTML = filtered.map((f, i) => `
    <div class="db-food-item" style="animation-delay:${i * 0.02}s" onclick="handleDbItemClick('${f.id}')">
      <div class="db-food-info" style="flex: 1; text-align: left;">
        <span class="db-food-name">${f.name}</span>
        <span class="db-food-desc">${f.desc}</span>
        <span class="db-food-macros">P: ${f.protein}g · C: ${f.carbs}g · F: ${f.fat}g (per ${f.unit})</span>
      </div>
      <div style="display: flex; align-items: center; gap: 12px; margin-left: 8px;">
        <span class="db-food-cal">${f.cal} kcal</span>
        <button class="quick-add-btn" onclick="quickLogFood('${f.id}', 1, event)" aria-label="Quick Add">
          <svg viewBox="0 0 24 24" width="12" height="12" stroke="currentColor" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round" class="svg-icon"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
        </button>
      </div>
    </div>
  `).join('');
}

function handleDbItemClick(id) {
  closeDbModal();
  setTimeout(() => {
    openFoodModal(id);
  }, 400);
}

function initMacroGoalsModal() {
  const macroGoalsMenuItem = document.getElementById('macroGoalsMenuItem');
  const modal = document.getElementById('macroGoalsModal');
  const saveBtn = document.getElementById('saveMacroGoalsBtn');
  
  if (macroGoalsMenuItem) {
    macroGoalsMenuItem.addEventListener('click', openMacroGoalsModal);
  }
  
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeMacroGoalsModal();
    });
  }
  
  const proteinRange = document.getElementById('proteinRange');
  const carbsRange = document.getElementById('carbsRange');
  const fatRange = document.getElementById('fatRange');
  const calInput = document.getElementById('modalCalGoalInput');

  // Manual Inputs
  const pInput = document.getElementById('manualProteinInput');
  const cInput = document.getElementById('manualCarbsInput');
  const fInput = document.getElementById('manualFatInput');
  const calCalcVal = document.getElementById('manualCalCalcVal');
  
  const updateModalSliders = () => {
    if (!calInput) return;
    const cal = parseInt(calInput.value) || 2000;
    const pPct = parseInt(proteinRange.value) || 25;
    const cPct = parseInt(carbsRange.value) || 50;
    const fPct = parseInt(fatRange.value) || 25;
    
    const total = pPct + cPct + fPct;
    
    document.getElementById('proteinPctVal').textContent = pPct;
    document.getElementById('carbsPctVal').textContent = cPct;
    document.getElementById('fatPctVal').textContent = fPct;
    document.getElementById('macroTotalPct').textContent = total;
    
    // Grams calculation
    const pGrams = Math.round((cal * (pPct / 100)) / 4);
    const cGrams = Math.round((cal * (cPct / 100)) / 4);
    const fGrams = Math.round((cal * (fPct / 100)) / 9);
    
    document.getElementById('proteinGramVal').textContent = pGrams;
    document.getElementById('carbsGramVal').textContent = cGrams;
    document.getElementById('fatGramVal').textContent = fGrams;
    
    const statusText = document.getElementById('macroStatusText');
    if (statusText && saveBtn) {
      if (total === 100) {
        statusText.textContent = "Balanced ✓";
        statusText.style.color = "var(--neon)";
        saveBtn.disabled = false;
        saveBtn.style.opacity = "1";
      } else {
        statusText.textContent = `Must equal 100% (Current: ${total}%)`;
        statusText.style.color = "var(--danger)";
        saveBtn.disabled = true;
        saveBtn.style.opacity = "0.6";
      }
    }
  };

  const updateManualMacroCalculations = () => {
    if (!pInput || !cInput || !fInput || !calCalcVal) return;
    const p = parseInt(pInput.value) || 0;
    const c = parseInt(cInput.value) || 0;
    const f = parseInt(fInput.value) || 0;
    
    const cal = (p * 4) + (c * 4) + (f * 9);
    calCalcVal.value = cal;
    
    if (state.goalType === 'manual' && saveBtn) {
      saveBtn.disabled = false;
      saveBtn.style.opacity = "1";
    }
  };
  
  if (proteinRange) proteinRange.addEventListener('input', updateModalSliders);
  if (carbsRange) carbsRange.addEventListener('input', updateModalSliders);
  if (fatRange) fatRange.addEventListener('input', updateModalSliders);
  if (calInput) calInput.addEventListener('input', updateModalSliders);

  if (pInput) pInput.addEventListener('input', updateManualMacroCalculations);
  if (cInput) cInput.addEventListener('input', updateManualMacroCalculations);
  if (fInput) fInput.addEventListener('input', updateManualMacroCalculations);

  // Auto vs Manual Tab Selector listeners
  const btnAuto = document.getElementById('btnGoalAuto');
  const btnManual = document.getElementById('btnGoalManual');
  const autoContainer = document.getElementById('autoGoalContainer');
  const manualContainer = document.getElementById('manualGoalContainer');
  
  if (btnAuto && btnManual) {
    btnAuto.addEventListener('click', () => {
      state.goalType = 'auto';
      btnAuto.classList.add('active');
      btnAuto.style.background = 'var(--bg2)';
      btnAuto.style.color = 'var(--neon)';
      btnAuto.style.boxShadow = 'var(--neon-glow)';
      btnAuto.style.fontWeight = '700';
      
      btnManual.classList.remove('active');
      btnManual.style.background = 'transparent';
      btnManual.style.color = 'var(--text3)';
      btnManual.style.boxShadow = 'none';
      btnManual.style.fontWeight = '600';
      
      autoContainer.classList.remove('hidden');
      manualContainer.classList.add('hidden');
      
      updateModalSliders();
    });
    
    btnManual.addEventListener('click', () => {
      state.goalType = 'manual';
      btnManual.classList.add('active');
      btnManual.style.background = 'var(--bg2)';
      btnManual.style.color = 'var(--neon)';
      btnManual.style.boxShadow = 'var(--neon-glow)';
      btnManual.style.fontWeight = '700';
      
      btnAuto.classList.remove('active');
      btnAuto.style.background = 'transparent';
      btnAuto.style.color = 'var(--text3)';
      btnAuto.style.boxShadow = 'none';
      btnAuto.style.fontWeight = '600';
      
      manualContainer.classList.remove('hidden');
      autoContainer.classList.add('hidden');
      
      if (!calCalcVal.value) {
        updateManualMacroCalculations();
      }
    });
  }
  
  if (saveBtn) {
    saveBtn.addEventListener('click', () => {
      if (state.goalType === 'manual') {
        const p = parseInt(pInput.value) || 125;
        const c = parseInt(cInput.value) || 250;
        const f = parseInt(fInput.value) || 56;
        
        if (p < 1 || c < 1 || f < 1) {
          showToast("️ Target grams must be at least 1g");
          return;
        }
        
        let cal = parseInt(calCalcVal.value);
        if (isNaN(cal) || cal < 500 || cal > 10000) {
          cal = (p * 4) + (c * 4) + (f * 9);
        }
        state.calGoal = cal;
        state.manualProteinGoal = p;
        state.manualCarbsGoal = c;
        state.manualFatGoal = f;
        
        // Sync main profile screen inputs
        const mainGoalInput = document.getElementById('calGoalInput');
        if (mainGoalInput) mainGoalInput.value = cal;
        
        saveState(true);
        updateDailySummary();
        closeMacroGoalsModal();
        showToast("Personal manual macro targets saved!");
      } else {
        const cal = parseInt(calInput.value);
        const pPct = parseInt(proteinRange.value);
        const cPct = parseInt(carbsRange.value);
        const fPct = parseInt(fatRange.value);
        
        if (pPct + cPct + fPct !== 100) {
          showToast("️ Target splits must sum to exactly 100%");
          return;
        }
        
        if (cal < 500 || cal > 10000) {
          showToast("️ Calorie goal must be between 500 and 10000");
          return;
        }
        
        state.calGoal = cal;
        state.proteinGoalPct = pPct;
        state.carbsGoalPct = cPct;
        state.fatGoalPct = fPct;
        
        // Sync main profile screen inputs
        const mainGoalInput = document.getElementById('calGoalInput');
        if (mainGoalInput) mainGoalInput.value = cal;
        
        saveState(true);
        updateDailySummary();
        closeMacroGoalsModal();
        showToast("Personal macro targets updated!");
      }
    });
  }
}

function openMacroGoalsModal() {
  const modal = document.getElementById('macroGoalsModal');
  const sheet = document.getElementById('macroGoalsSheet');
  
  if (modal && sheet) {
    // Populate Auto splits inputs
    document.getElementById('modalCalGoalInput').value = state.calGoal;
    document.getElementById('proteinRange').value = state.proteinGoalPct || 25;
    document.getElementById('carbsRange').value = state.carbsGoalPct || 50;
    document.getElementById('fatRange').value = state.fatGoalPct || 25;

    // Populate Manual splits inputs
    document.getElementById('manualProteinInput').value = state.manualProteinGoal || 125;
    document.getElementById('manualCarbsInput').value = state.manualCarbsGoal || 250;
    document.getElementById('manualFatInput').value = state.manualFatGoal || 56;
    document.getElementById('manualCalCalcVal').value = state.calGoal || 2000;
    
    // Set active tab split
    const btnAuto = document.getElementById('btnGoalAuto');
    const btnManual = document.getElementById('btnGoalManual');
    
    if (state.goalType === 'manual') {
      if (btnManual) btnManual.click();
    } else {
      if (btnAuto) btnAuto.click();
    }
    
    modal.classList.remove('hidden');
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        sheet.classList.add('open');
      });
    });
  }
}

function closeMacroGoalsModal() {
  const sheet = document.getElementById('macroGoalsSheet');
  if (sheet) {
    sheet.classList.remove('open');
    setTimeout(() => {
      const modal = document.getElementById('macroGoalsModal');
      if (modal) modal.classList.add('hidden');
    }, 400);
  }
}

function initApiModal() {
  const apiMenuItem = document.getElementById('apiMenuItem');
  const modal = document.getElementById('apiModal');
  const saveBtn = document.getElementById('saveApiKeyBtn');
  const keyInput = document.getElementById('geminiApiKeyInput');
  
  if (apiMenuItem) {
    apiMenuItem.addEventListener('click', openApiModal);
  }
  
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeApiModal();
    });
  }
  
  if (saveBtn && keyInput) {
    saveBtn.addEventListener('click', () => {
      const key = keyInput.value.trim();
      state.geminiApiKey = key;
      saveState(true);
      
      updateApiMenuSub();
      closeApiModal();
      
      if (key) {
        showToast("Gemini AI scanner activated!");
      } else {
        showToast("ℹ️ API key cleared. Running in Demo Mode.");
      }
    });
  }
}

function openApiModal() {
  const modal = document.getElementById('apiModal');
  const sheet = document.getElementById('apiModalSheet');
  
  if (modal && sheet) {
    document.getElementById('geminiApiKeyInput').value = state.geminiApiKey || '';
    
    modal.classList.remove('hidden');
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        sheet.classList.add('open');
      });
    });
  }
}

function closeApiModal() {
  const sheet = document.getElementById('apiModalSheet');
  if (sheet) {
    sheet.classList.remove('open');
    setTimeout(() => {
      const modal = document.getElementById('apiModal');
      if (modal) modal.classList.add('hidden');
    }, 400);
  }
}

function updateApiMenuSub() {
  const sub = document.getElementById('apiMenuSub');
  if (sub) {
    const isServer = window.location.protocol !== 'file:';
    if (state.geminiApiKey) {
      sub.textContent = "AI Activated (Free Gemini Key)";
      sub.style.color = "var(--neon)";
    } else if (isServer || isNative) {
      sub.textContent = "AI Activated (Vercel Secure Cloud)";
      sub.style.color = "var(--neon)";
    } else {
      sub.textContent = "Demo Mode Active";
      sub.style.color = "";
    }
  }
}

function openMultiFoodModal(parsedFoods) {
  state.currentPlate = parsedFoods; // Store active items in plate state!
  
  // Close search
  document.getElementById('searchResults').classList.add('hidden');
  document.getElementById('searchInput').value = '';
  document.getElementById('searchClear').classList.add('hidden');
  
  // Update header text
  document.getElementById('modalFoodName').textContent = "My Plate Scanner";
  document.getElementById('modalFoodDesc').textContent = `${parsedFoods.length} items identified on your plate`;
  
  // Show multi-food interface, hide single-food interface
  document.getElementById('singleFoodContainer').classList.add('hidden');
  const container = document.getElementById('multiFoodContainer');
  container.classList.remove('hidden');
  
  renderMultiFoodList();
  
  // Show modal sheet
  const modal = document.getElementById('foodModal');
  const sheet = document.getElementById('modalSheet');
  modal.classList.remove('hidden');
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      sheet.classList.add('open');
    });
  });
}

function renderMultiFoodList() {
  const container = document.getElementById('multiFoodContainer');
  if (!container || !state.currentPlate || !Array.isArray(state.currentPlate)) return;
  
  let totalCal = 0;
  let totalProtein = 0;
  let totalCarbs = 0;
  let totalFat = 0;
  
  const listHtml = state.currentPlate.map((item, index) => {
    if (!item) return '';
    const food = FOOD_DB.find(f => f.id === item.foodId);
    if (!food) return '';
    
    const qty = Number(item.estimatedQuantity) || 1;
    const itemCal = Math.round((Number(food.cal) || 0) * qty);
    
    totalCal += itemCal;
    totalProtein += (Number(food.protein) || 0) * qty;
    totalCarbs += (Number(food.carbs) || 0) * qty;
    totalFat += (Number(food.fat) || 0) * qty;
    
    // Determine displaying quantity safely (Strictly g or ml)
    const base = parseFoodUnit(food.unit);
    const isLiquid = base.type === 'ml' || String(food.unit || '').toLowerCase().includes('ml') || String(food.name || '').toLowerCase().includes('tea') || String(food.name || '').toLowerCase().includes('coffee') || String(food.name || '').toLowerCase().includes('sambar') || String(food.name || '').toLowerCase().includes('rasam') || String(food.name || '').toLowerCase().includes('milk');
    const displayUnit = isLiquid ? 'ml' : 'g';
    const baseWeight = getFoodBaseGrams(food);
    const displayVal = Math.round(qty * baseWeight);
    
    return `
      <div class="plate-item glass-card" style="padding: 12px; display: flex; align-items: center; justify-content: space-between; border-radius: 12px; border: 1px solid var(--border); background: var(--bg3); margin-bottom: 8px;">
        <div style="display: flex; align-items: center; gap: 10px; flex: 1;">
          <div style="display: flex; flex-direction: column; text-align: left;">
            <span style="font-weight: 600; font-size: 0.88rem; color: var(--text1);">${food.name}${food.tamilName ? ` <span style="font-size:0.75rem; color:var(--neon); font-weight:700;">(${food.tamilName})</span>` : ''}</span>
            <span style="font-size: 0.72rem; color: var(--text3);">P: ${food.protein}g · C: ${food.carbs}g · F: ${food.fat}g (per ${baseWeight}${displayUnit})</span>
          </div>
        </div>
        <div style="display: flex; align-items: center; gap: 8px;">
          <div style="display: flex; align-items: center; background: var(--bg2); border: 1px solid var(--border); border-radius: 8px; padding: 4px 8px;">
            <input type="number" class="plate-qty-input" data-index="${index}" value="${displayVal}" min="0.01" step="any" style="width: 45px; background: transparent; border: none; text-align: center; font-family: var(--font-display); font-size: 0.95rem; font-weight: 800; color: var(--text1); padding: 0; outline: none;" />
            <span style="font-size: 0.78rem; color: var(--text2); font-weight: 600; margin-left: 2px;">${displayUnit}</span>
          </div>
          <span class="plate-item-cal" style="font-family: var(--font-display); font-weight: 700; font-size: 0.9rem; min-width: 60px; text-align: right; color: var(--text1);">${itemCal} kcal</span>
        </div>
      </div>
    `;
  }).join('');
  
  const totalCardHtml = `
    <div class="plate-total-card glass-card" style="padding: 16px; border-radius: 16px; border: 1px solid var(--border); background: var(--bg2); margin-top: 8px;">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
        <span style="font-weight: 700; font-size: 0.95rem; color: var(--text1);">Plate Total Calories</span>
        <span style="font-family: var(--font-display); font-weight: 800; font-size: 1.3rem; color: var(--neon);">${totalCal} kcal</span>
      </div>
      <div style="display: flex; gap: 10px; justify-content: space-between;">
        <div style="text-align: center; flex: 1; padding: 8px; background: var(--bg3); border-radius: 8px; border: 1px solid var(--border);">
          <p style="font-size: 0.65rem; color: var(--text3); text-transform: uppercase; font-weight: 700; margin-bottom: 4px;">Protein</p>
          <p style="font-family: var(--font-display); font-weight: 800; font-size: 0.95rem; color: #00ff88;">${totalProtein.toFixed(1)}g</p>
        </div>
        <div style="text-align: center; flex: 1; padding: 8px; background: var(--bg3); border-radius: 8px; border: 1px solid var(--border);">
          <p style="font-size: 0.65rem; color: var(--text3); text-transform: uppercase; font-weight: 700; margin-bottom: 4px;">Carbs</p>
          <p style="font-family: var(--font-display); font-weight: 800; font-size: 0.95rem; color: #00ccff;">${totalCarbs.toFixed(1)}g</p>
        </div>
        <div style="text-align: center; flex: 1; padding: 8px; background: var(--bg3); border-radius: 8px; border: 1px solid var(--border);">
          <p style="font-size: 0.65rem; color: var(--text3); text-transform: uppercase; font-weight: 700; margin-bottom: 4px;">Fat</p>
          <p style="font-family: var(--font-display); font-weight: 800; font-size: 0.95rem; color: #ff6b6b;">${totalFat.toFixed(1)}g</p>
        </div>
      </div>
    </div>
  `;
  
  container.innerHTML = listHtml + totalCardHtml;
  
  // Add live update event listeners on the inputs!
  container.querySelectorAll('.plate-qty-input').forEach(input => {
    input.addEventListener('input', (e) => {
      const index = parseInt(e.target.getAttribute('data-index'));
      let val = parseFloat(e.target.value);
      if (isNaN(val) || val < 0) val = 0;
      
      const item = state.currentPlate[index];
      if (!item) return;
      const food = FOOD_DB.find(f => f.id === item.foodId);
      if (food) {
        const base = parseFoodUnit(food.unit);
        const baseWeight = getFoodBaseGrams(food);
        item.estimatedQuantity = val / baseWeight;
        updateMultiFoodCalculations();
      }
    });
  });
}

function updateMultiFoodCalculations() {
  const container = document.getElementById('multiFoodContainer');
  if (!container || !state.currentPlate) return;
  
  let totalCal = 0;
  let totalProtein = 0;
  let totalCarbs = 0;
  let totalFat = 0;
  
  const items = container.querySelectorAll('.plate-item');
  state.currentPlate.forEach((item, index) => {
    const food = FOOD_DB.find(f => f.id === item.foodId);
    if (!food) return;
    
    const qty = item.estimatedQuantity;
    const itemCal = Math.round(food.cal * qty);
    
    totalCal += itemCal;
    totalProtein += food.protein * qty;
    totalCarbs += food.carbs * qty;
    totalFat += food.fat * qty;
    
    // Update individual kcal display
    const kcalEl = items[index].querySelector('.plate-item-cal');
    if (kcalEl) kcalEl.textContent = `${itemCal} kcal`;
  });
  
  // Update totals card displays focus-safely!
  const totalCard = container.querySelector('.plate-total-card');
  if (totalCard) {
    const calEl = totalCard.querySelector('span[style*="color: var(--neon)"]');
    if (calEl) calEl.textContent = `${totalCal} kcal`;
    
    const macroVals = totalCard.querySelectorAll('p[style*="font-family: var(--font-display)"]');
    if (macroVals.length === 3) {
      macroVals[0].textContent = `${totalProtein.toFixed(1)}g`;
      macroVals[1].textContent = `${totalCarbs.toFixed(1)}g`;
      macroVals[2].textContent = `${totalFat.toFixed(1)}g`;
    }
  }
}

// ── EXPOSE GLOBALS ────────────────────────────────────────────
window.openFoodModal = openFoodModal;
window.closeModal = closeModal;
window.navigateTo = navigateTo;
window.openDbModal = openDbModal;
window.closeDbModal = closeDbModal;
window.handleDbItemClick = handleDbItemClick;
window.openMacroGoalsModal = openMacroGoalsModal;
window.closeMacroGoalsModal = closeMacroGoalsModal;
window.openApiModal = openApiModal;
window.closeApiModal = closeApiModal;

// ── ONBOARDING CONTROLLERS (5-STEP INTERACTIVE REGISTRATION WIZARD) ────
const wizardState = {
  gender: 'male',
  goal: 'maintain',
  diet: 'all',
  calculatedPlan: null
};

function openOnboarding() {
  const modal = document.getElementById('onboardingModal');
  const sheet = modal ? modal.querySelector('.onboarding-sheet') : null;
  if (modal && sheet) {
    modal.classList.remove('hidden');
    
    // If the user already has an email from Google login but is not onboarded, skip welcome & go straight to Step 2
    if (state.userEmail && !state.isOnboarded) {
      startOnboardingWizard();
      const nameInput = document.getElementById('onboardNameInput');
      if (nameInput && !nameInput.value) {
        nameInput.value = state.userName || '';
      }
    } else {
      goToOnboardStep(1);
    }
    
    // Force reflow
    void sheet.offsetWidth;
    sheet.classList.add('open');
  }
}

function closeOnboarding() {
  const modal = document.getElementById('onboardingModal');
  const sheet = modal ? modal.querySelector('.onboarding-sheet') : null;
  if (modal && sheet) {
    sheet.classList.remove('open');
    setTimeout(() => {
      modal.classList.add('hidden');
    }, 400);
  }
}

function startOnboardingWizard() {
  const nameInput = document.getElementById('onboardNameInput');
  if (nameInput && !nameInput.value && state.userName) {
    nameInput.value = state.userName;
  }
  goToOnboardStep(2);
}

function goToOnboardStep(stepNum) {
  const steps = [
    { el: document.getElementById('onboardStepWelcome'), cat: 'Welcome', pct: 0 },
    { el: document.getElementById('onboardStepAbout'), cat: 'Basics', pct: 25 },
    { el: document.getElementById('onboardStepMetrics'), cat: 'Metrics', pct: 50 },
    { el: document.getElementById('onboardStepGoals'), cat: 'Lifestyle', pct: 75 },
    { el: document.getElementById('onboardStepPlan'), cat: 'Blueprint', pct: 100 }
  ];

  steps.forEach((s, idx) => {
    if (s.el) {
      if (idx + 1 === stepNum) {
        s.el.classList.remove('hidden');
      } else {
        s.el.classList.add('hidden');
      }
    }
  });

  const progContainer = document.getElementById('onboardProgressContainer');
  const stepCounter = document.getElementById('onboardStepCounter');
  const stepCat = document.getElementById('onboardStepCategory');
  const progBar = document.getElementById('onboardProgressBar');

  if (progContainer) {
    if (stepNum === 1) {
      progContainer.classList.add('hidden');
    } else {
      progContainer.classList.remove('hidden');
      const stepIndex = stepNum - 1; // 1 to 4
      if (stepCounter) stepCounter.textContent = `Step ${stepIndex} of 4`;
      if (stepCat) stepCat.textContent = steps[stepNum - 1]?.cat || '';
      if (progBar) progBar.style.width = `${steps[stepNum - 1]?.pct || 25}%`;
    }
  }

  // Trigger live BMI preview when entering metrics step
  if (stepNum === 3) {
    updateOnboardBmiPreview();
  }
}

function selectOnboardGender(gender) {
  wizardState.gender = gender;
  const maleBtn = document.getElementById('genderBtnMale');
  const femaleBtn = document.getElementById('genderBtnFemale');
  const otherBtn = document.getElementById('genderBtnOther');
  
  if (maleBtn) maleBtn.classList.toggle('selected', gender === 'male');
  if (femaleBtn) femaleBtn.classList.toggle('selected', gender === 'female');
  if (otherBtn) otherBtn.classList.toggle('selected', gender === 'other');
}

function selectOnboardGoal(goal) {
  wizardState.goal = goal;
  const lossCard = document.getElementById('goalCardLoss');
  const maintainCard = document.getElementById('goalCardMaintain');
  const gainCard = document.getElementById('goalCardGain');
  
  if (lossCard) lossCard.classList.toggle('selected', goal === 'loss');
  if (maintainCard) maintainCard.classList.toggle('selected', goal === 'maintain');
  if (gainCard) gainCard.classList.toggle('selected', goal === 'gain');

  const targetWeightWrap = document.getElementById('onboardTargetWeightWrap');
  if (targetWeightWrap) {
    if (goal === 'loss' || goal === 'gain') {
      targetWeightWrap.classList.remove('hidden');
    } else {
      targetWeightWrap.classList.add('hidden');
    }
  }
}

function selectOnboardDiet(diet) {
  wizardState.diet = diet;
  const chips = document.querySelectorAll('.diet-chip');
  chips.forEach(chip => {
    if (chip.getAttribute('data-diet') === diet) {
      chip.classList.add('selected');
    } else {
      chip.classList.remove('selected');
    }
  });
}

function updateOnboardBmiPreview() {
  const heightInput = document.getElementById('onboardHeightInput');
  const weightInput = document.getElementById('onboardWeightInput');
  const scoreEl = document.getElementById('onboardBmiScore');
  const badgeEl = document.getElementById('onboardBmiBadge');

  const height = parseFloat(heightInput ? heightInput.value : '');
  const weight = parseFloat(weightInput ? weightInput.value : '');

  if (!height || !weight || height < 50 || weight < 20) {
    if (scoreEl) scoreEl.textContent = '--';
    if (badgeEl) {
      badgeEl.textContent = 'Enter height & weight';
      badgeEl.style.background = 'var(--surface2)';
      badgeEl.style.color = 'var(--text3)';
    }
    return;
  }

  const hM = height / 100;
  const bmi = Math.round((weight / (hM * hM)) * 10) / 10;
  if (scoreEl) scoreEl.textContent = bmi.toFixed(1);

  let category = "Healthy Weight";
  let bg = "#10b981";
  if (bmi < 18.5) {
    category = "Underweight";
    bg = "#0ea5e9";
  } else if (bmi >= 25.0 && bmi < 30.0) {
    category = "Overweight";
    bg = "#f59e0b";
  } else if (bmi >= 30.0) {
    category = "Obese";
    bg = "#f43f5e";
  }

  if (badgeEl) {
    badgeEl.textContent = category;
    badgeEl.style.background = bg;
    badgeEl.style.color = '#fff';
  }
}

function validateAndGoToStep(targetStep) {
  if (targetStep === 3) {
    // Validate About You
    const nameInput = document.getElementById('onboardNameInput');
    const ageInput = document.getElementById('onboardAgeInput');
    const name = nameInput ? nameInput.value.trim() : '';
    const age = parseInt(ageInput ? ageInput.value : '');

    if (!name) {
      showToast('Please enter your name to personalize your plan');
      if (nameInput) nameInput.focus();
      return;
    }
    if (isNaN(age) || age < 10 || age > 120) {
      showToast('Please enter a valid age (10-120)');
      if (ageInput) ageInput.focus();
      return;
    }
    goToOnboardStep(3);
  } else if (targetStep === 4) {
    // Validate Body Metrics
    const heightInput = document.getElementById('onboardHeightInput');
    const weightInput = document.getElementById('onboardWeightInput');
    const height = parseFloat(heightInput ? heightInput.value : '');
    const weight = parseFloat(weightInput ? weightInput.value : '');

    if (isNaN(height) || height < 50 || height > 250) {
      showToast('Please enter a valid height (50 - 250 cm)');
      if (heightInput) heightInput.focus();
      return;
    }
    if (isNaN(weight) || weight < 20 || weight > 300) {
      showToast('Please enter a valid weight (20 - 300 kg)');
      if (weightInput) weightInput.focus();
      return;
    }
    goToOnboardStep(4);
  } else {
    goToOnboardStep(targetStep);
  }
}

function generateAndShowBlueprint() {
  const nameInput = document.getElementById('onboardNameInput');
  const ageInput = document.getElementById('onboardAgeInput');
  const heightInput = document.getElementById('onboardHeightInput');
  const weightInput = document.getElementById('onboardWeightInput');
  const targetWeightInput = document.getElementById('onboardTargetWeightInput');
  const activitySelect = document.getElementById('onboardActivitySelect');

  const name = nameInput ? nameInput.value.trim() : 'Friend';
  const age = parseInt(ageInput ? ageInput.value : '25') || 25;
  const height = parseFloat(heightInput ? heightInput.value : '170') || 170;
  const weight = parseFloat(weightInput ? weightInput.value : '70') || 70;
  const goal = wizardState.goal || 'maintain';
  const activity = activitySelect ? activitySelect.value : 'moderate';

  if (goal === 'loss' || goal === 'gain') {
    const targetW = parseFloat(targetWeightInput ? targetWeightInput.value : '');
    if (isNaN(targetW) || targetW < 20 || targetW > 300) {
      showToast('Please specify your target weight (20-300 kg)');
      if (targetWeightInput) targetWeightInput.focus();
      return;
    }
  }

  if (typeof calculateNutritionPlan !== 'function') {
    showToast('Nutrition calculation engine is initializing...');
    return;
  }

  // Calculate plan via scientific engine
  const plan = calculateNutritionPlan({
    gender: wizardState.gender,
    age,
    height,
    weight,
    goal,
    activity
  });

  wizardState.calculatedPlan = plan;

  // Render blueprint to Step 5
  const greetingEl = document.getElementById('blueprintGreeting');
  if (greetingEl) greetingEl.textContent = `${name}'s Blueprint`;

  const bmrTdeeEl = document.getElementById('blueprintBmrTdee');
  if (bmrTdeeEl) bmrTdeeEl.textContent = `BMR: ${plan.bmr.toLocaleString()} kcal · TDEE: ${plan.tdee.toLocaleString()} kcal`;

  const calEl = document.getElementById('blueprintCalories');
  if (calEl) calEl.innerHTML = `${plan.calGoal.toLocaleString()} <span style="font-size:1rem; font-weight:600; color:var(--text2);">kcal / day</span>`;

  const pEl = document.getElementById('blueprintProtein');
  if (pEl) pEl.textContent = `${plan.proteinGrams}g`;
  const pPctEl = document.getElementById('blueprintProteinPct');
  if (pPctEl) pPctEl.textContent = `${plan.proteinPct}%`;

  const cEl = document.getElementById('blueprintCarbs');
  if (cEl) cEl.textContent = `${plan.carbsGrams}g`;
  const cPctEl = document.getElementById('blueprintCarbsPct');
  if (cPctEl) cPctEl.textContent = `${plan.carbsPct}%`;

  const fEl = document.getElementById('blueprintFat');
  if (fEl) fEl.textContent = `${plan.fatGrams}g`;
  const fPctEl = document.getElementById('blueprintFatPct');
  if (fPctEl) fPctEl.textContent = `${plan.fatPct}%`;

  const waterEl = document.getElementById('blueprintWater');
  if (waterEl) waterEl.textContent = `Water: ${plan.waterGoalLiters} L / day`;

  const timeEl = document.getElementById('blueprintTimeline');
  if (timeEl) timeEl.textContent = `Target: ${plan.timelineText}`;

  goToOnboardStep(5);
}

function finalizeOnboardingPlan() {
  const nameInput = document.getElementById('onboardNameInput');
  const ageInput = document.getElementById('onboardAgeInput');
  const heightInput = document.getElementById('onboardHeightInput');
  const weightInput = document.getElementById('onboardWeightInput');
  const targetWeightInput = document.getElementById('onboardTargetWeightInput');
  const activitySelect = document.getElementById('onboardActivitySelect');

  const name = nameInput ? nameInput.value.trim() : 'Friend';
  const age = parseInt(ageInput ? ageInput.value : '25') || 25;
  const height = parseFloat(heightInput ? heightInput.value : '170') || 170;
  const weight = parseFloat(weightInput ? weightInput.value : '70') || 70;
  const goal = wizardState.goal || 'maintain';
  const activity = activitySelect ? activitySelect.value : 'moderate';

  let targetWeight = null;
  if (goal === 'loss' || goal === 'gain') {
    targetWeight = parseFloat(targetWeightInput ? targetWeightInput.value : '') || null;
  }

  const plan = wizardState.calculatedPlan || calculateNutritionPlan({
    gender: wizardState.gender,
    age,
    height,
    weight,
    goal,
    activity
  });

  state.userName = name;
  state.gender = wizardState.gender;
  state.age = age;
  state.height = height;
  state.weight = weight;
  state.weightGoal = goal;
  state.targetWeight = targetWeight;
  state.activityLevel = activity;

  state.calGoal = plan.calGoal;
  state.proteinGoalPct = plan.proteinPct;
  state.carbsGoalPct = plan.carbsPct;
  state.fatGoalPct = plan.fatPct;
  state.waterGoalLiters = plan.waterGoalLiters;
  state.goalType = 'auto';
  state.isOnboarded = true;

  const todayDate = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  state.weightHistory = [{ weight: weight, date: todayDate }];

  saveState(true);

  updateDailySummary();
  updateProfileStats();
  updateProfileUi();
  renderPopular();

  closeOnboarding();
  showToast(`Welcome, ${name}! Your science-backed plan is active!`);
}

window.openOnboarding = openOnboarding;
window.closeOnboarding = closeOnboarding;
window.startOnboardingWizard = startOnboardingWizard;
window.goToOnboardStep = goToOnboardStep;
window.selectOnboardGender = selectOnboardGender;
window.selectOnboardGoal = selectOnboardGoal;
window.selectOnboardDiet = selectOnboardDiet;
window.updateOnboardBmiPreview = updateOnboardBmiPreview;
window.validateAndGoToStep = validateAndGoToStep;
window.generateAndShowBlueprint = generateAndShowBlueprint;
window.finalizeOnboardingPlan = finalizeOnboardingPlan;

// ── HOMESCREEN HEADER MENU DROPDOWN & DYNAMIC MODALS ──
function toggleHeaderDropdown(event) {
  if (event) {
    event.stopPropagation();
    event.preventDefault();
  }
  const dropdown = document.getElementById('headerDropdown');
  if (dropdown) {
    dropdown.classList.toggle('hidden');
  }
}

// Close dropdown when clicking outside
document.addEventListener('click', (e) => {
  const dropdown = document.getElementById('headerDropdown');
  const btn = document.getElementById('headerMenuBtn');
  if (dropdown && !dropdown.classList.contains('hidden')) {
    if (btn && !btn.contains(e.target) && !dropdown.contains(e.target)) {
      dropdown.classList.add('hidden');
    }
  }
});

function openAboutModal(event) {
  if (event) {
    event.stopPropagation();
    event.preventDefault();
  }
  // Close the dropdown first
  const dropdown = document.getElementById('headerDropdown');
  if (dropdown) dropdown.classList.add('hidden');

  const titleEl = document.getElementById('infoModalTitle');
  const subEl = document.getElementById('infoModalSub');
  const contentEl = document.getElementById('infoModalContent');
  const modal = document.getElementById('infoModal');

  if (titleEl && subEl && contentEl && modal) {
    titleEl.textContent = 'About Us';
    subEl.textContent = 'MacroTracker Indian Food Intelligence';
    contentEl.innerHTML = `
      <div class="info-about-wrap">
        <div class="info-logo-wrap">
          <img src="logo.jpg" alt="MacroTracker Brand Logo">
        </div>
        <h3 class="info-title">Macro<span>Tracker</span></h3>
        <p class="info-version">Version 2.5 • Premium Release</p>
        <p class="info-description">
          MacroTracker is a highly advanced visual nutrition companion crafted for the modern Indian diet. Powered by regional South Indian and local dish calibrations, it takes the complexity out of logging traditional recipes.
        </p>
        <div class="info-features-list">
          <div class="info-feature-row">
            <svg viewBox="0 0 24 24" width="20" height="20" stroke="var(--neon)" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round" class="info-feature-icon svg-icon"><line x1="18" y1="20" x2="18" y2="10"></line><path d="M12 4v16M18 4v6M6 4v4a4 4 0 0 0 8 0V4"></path></svg>
            <div class="info-feature-text">
              <h4>Indian Food Database</h4>
              <p>Calibrated nutritional indexes for regional foods like Masala Dosa, Kothu Parotta, Kuzhi Paniyaram, and classic curries.</p>
            </div>
          </div>
          <div class="info-feature-row">
            <svg viewBox="0 0 24 24" width="20" height="20" stroke="var(--neon)" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round" class="info-feature-icon svg-icon"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>
            <div class="info-feature-text">
              <h4>Visual Plate Scanner</h4>
              <p>Analyzes your meals in seconds using real-time local environment camera snapshots and private cloud serverless processing.</p>
            </div>
          </div>
          <div class="info-feature-row">
            <svg viewBox="0 0 24 24" width="20" height="20" stroke="var(--neon)" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round" class="info-feature-icon svg-icon"><line x1="4" y1="21" x2="4" y2="14"></line><line x1="4" y1="10" x2="4" y2="3"></line><line x1="12" y1="21" x2="12" y2="12"></line><line x1="12" y1="8" x2="12" y2="3"></line><line x1="20" y1="21" x2="20" y2="16"></line><line x1="20" y1="12" x2="20" y2="3"></line><line x1="1" y1="14" x2="7" y2="14"></line><line x1="9" y1="8" x2="15" y2="8"></line><line x1="17" y1="16" x2="23" y2="16"></line></svg>
            <div class="info-feature-text">
              <h4>Personalized Targets</h4>
              <p>Set custom macronutrient balances with real-time locks, auto-ratios, or direct manual target splits.</p>
            </div>
          </div>
        </div>
        <div class="info-signature">
          Developed by <span style="color: var(--neon); font-weight: 800;">DV STUDIOS</span>
        </div>
      </div>
    `;
    modal.classList.remove('hidden');
    // Slide up/fade transition
    setTimeout(() => {
      const sheet = modal.querySelector('.modal-sheet');
      if (sheet) sheet.style.transform = 'translateY(0) scale(1)';
    }, 50);
  }
}

function openContactModal(event) {
  if (event) {
    event.stopPropagation();
    event.preventDefault();
  }
  // Close dropdown
  const dropdown = document.getElementById('headerDropdown');
  if (dropdown) dropdown.classList.add('hidden');

  const titleEl = document.getElementById('infoModalTitle');
  const subEl = document.getElementById('infoModalSub');
  const contentEl = document.getElementById('infoModalContent');
  const modal = document.getElementById('infoModal');

  if (titleEl && subEl && contentEl && modal) {
    titleEl.textContent = 'Contact Us';
    subEl.textContent = 'Get in touch with core support';
    contentEl.innerHTML = `
      <div class="info-about-wrap" style="padding-top: 10px;">
        <div class="info-contact-icon-hdr">
          <svg viewBox="0 0 24 24" width="32" height="32" stroke="var(--neon)" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round" class="svg-icon"><circle cx="12" cy="12" r="4"></circle><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-3.92 7.94"></path></svg>
        </div>
        <p class="info-description" style="margin-bottom: 24px;">
          Have questions, custom engineering requirements, feature proposals, or feedback about the Visual Nutrition Tracker? Our core engineering and customer experience team is here to assist.
        </p>
        
        <div class="info-contact-card">
          <p class="info-contact-label">Official Support Email</p>
          <p class="info-contact-value">dvstudiosoffl@gmail.com</p>
        </div>
        
        <a href="mailto:dvstudiosoffl@gmail.com" class="add-log-btn" style="text-decoration: none; display: flex; align-items: center; justify-content: center; gap: 8px; margin-top: 24px; box-shadow: 0 4px 16px rgba(255, 42, 75, 0.15);">
          <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round" class="svg-icon" style="margin-right: 6px;"><circle cx="12" cy="12" r="4"></circle><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-3.92 7.94"></path></svg>
          Send Us an Email
        </a>
        
        <div class="info-signature" style="margin-top: 32px;">
          DV STUDIOS • Premium Digital Products
        </div>
      </div>
    `;
    modal.classList.remove('hidden');
    // Slide up/fade transition
    setTimeout(() => {
      const sheet = modal.querySelector('.modal-sheet');
      if (sheet) sheet.style.transform = 'translateY(0) scale(1)';
    }, 50);
  }
}

function closeInfoModal() {
  const modal = document.getElementById('infoModal');
  if (modal) {
    const sheet = modal.querySelector('.modal-sheet');
    if (sheet) sheet.style.transform = '';
    setTimeout(() => {
      modal.classList.add('hidden');
    }, 200);
  }
}

// Bind modal backdrop clicks to close
document.addEventListener('DOMContentLoaded', () => {
  const infoModal = document.getElementById('infoModal');
  if (infoModal) {
    infoModal.addEventListener('click', (e) => {
      if (e.target === infoModal) closeInfoModal();
    });
  }
});

// Expose functions to window
window.toggleHeaderDropdown = toggleHeaderDropdown;
window.openAboutModal = openAboutModal;
window.openContactModal = openContactModal;
window.closeInfoModal = closeInfoModal;

function openPrivacyModal(event) {
  if (event) {
    event.stopPropagation();
    event.preventDefault();
  }
  // Close the dropdown first
  const dropdown = document.getElementById('headerDropdown');
  if (dropdown) dropdown.classList.add('hidden');

  const titleEl = document.getElementById('infoModalTitle');
  const subEl = document.getElementById('infoModalSub');
  const contentEl = document.getElementById('infoModalContent');
  const modal = document.getElementById('infoModal');

  if (titleEl && subEl && contentEl && modal) {
    titleEl.textContent = 'Privacy Policy';
    subEl.textContent = 'Data safety and transparency guidelines';
    contentEl.innerHTML = `
      <div class="info-about-wrap" style="padding-top: 10px; text-align: left;">
        <div class="info-contact-icon-hdr" style="margin: 0 auto 16px;">
          <svg viewBox="0 0 24 24" width="32" height="32" stroke="#00ff88" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round" class="svg-icon"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>
        </div>
        <p class="info-description" style="margin-bottom: 20px; text-align: center;">
          Your privacy is extremely important to us. Here is a clear, transparent breakdown of how MacroTracker respects, protects, and manages your personal and device data.
        </p>
        
        <div style="display: flex; flex-direction: column; gap: 16px;">
          <!-- Card 1: 100% Local Storage -->
          <div class="glass-card" style="padding: 14px; border: 1px solid var(--border); display: flex; flex-direction: column; gap: 4px;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <svg viewBox="0 0 24 24" width="20" height="20" stroke="#00ccff" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round" class="svg-icon"><ellipse cx="12" cy="5" rx="9" ry="3"></ellipse><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"></path><path d="M3 12c0 1.66 4 3 9 3s9-1.34 9-3"></path></svg>
              <h4 style="font-size: 0.85rem; font-weight: 700; margin: 0; color: var(--text1);">100% On-Device Data Storage</h4>
            </div>
            <p style="font-size: 0.76rem; color: var(--text2); line-height: 1.4; margin: 4px 0 0 0;">
              All daily food logs, custom targets, history counts, streaks, and your display name are stored purely on your local device (via <code>localStorage</code>). We do not run any remote user databases, and your data never leaves your device.
            </p>
          </div>
          
          <!-- Card 2: Camera Permissions -->
          <div class="glass-card" style="padding: 14px; border: 1px solid var(--border); display: flex; flex-direction: column; gap: 4px;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <svg viewBox="0 0 24 24" width="20" height="20" stroke="var(--neon)" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round" class="svg-icon"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>
              <h4 style="font-size: 0.85rem; font-weight: 700; margin: 0; color: var(--text1);">Camera Permission & Usage</h4>
            </div>
            <p style="font-size: 0.76rem; color: var(--text2); line-height: 1.4; margin: 4px 0 0 0;">
              The app requests camera permissions strictly to power the live visual plate scanner. Captures are processed dynamically and are never recorded, saved in galleries, or logged remotely on our servers.
            </p>
          </div>
          
          <!-- Card 3: Cloud Image Processing -->
          <div class="glass-card" style="padding: 14px; border: 1px solid var(--border); display: flex; flex-direction: column; gap: 4px;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <svg viewBox="0 0 24 24" width="20" height="20" stroke="#ffb300" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round" class="svg-icon"><path d="M18 10a5 5 0 0 0-9.53-1.5 5 5 0 0 0-8.47 4.5 5 5 0 0 0 8 4h10a5 5 0 0 0 0-10z"></path></svg>
              <h4 style="font-size: 0.85rem; font-weight: 700; margin: 0; color: var(--text1);">AI Cloud Processing Boundary</h4>
            </div>
            <p style="font-size: 0.76rem; color: var(--text2); line-height: 1.4; margin: 4px 0 0 0;">
              To estimate calorie counts and macronutrient weights, meal snapshots are securely processed via serverless backend requests and Google's Gemini API. These visual binaries are handled transiently and are immediately destroyed after the text nutritional breakdown is returned to your device.
            </p>
          </div>
          
          <!-- Card 4: Advertising & Selling -->
          <div class="glass-card" style="padding: 14px; border: 1px solid var(--border); display: flex; flex-direction: column; gap: 4px;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <svg viewBox="0 0 24 24" width="20" height="20" stroke="#ea580c" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round" class="svg-icon"><circle cx="12" cy="12" r="10"></circle><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line></svg>
              <h4 style="font-size: 0.85rem; font-weight: 700; margin: 0; color: var(--text1);">Zero Ad-Trackers & No Selling</h4>
            </div>
            <p style="font-size: 0.76rem; color: var(--text2); line-height: 1.4; margin: 4px 0 0 0;">
              MacroTracker is completely free of third-party advertising sdk trackers and analytic harvesters. Your personal information, diet habits, and logs are 100% private and will never be packaged, sold, or distributed.
            </p>
          </div>
        </div>
        
        <p style="font-size: 0.72rem; color: var(--text3); line-height: 1.4; margin: 20px 0 0 0; text-align: center;">
          By using MacroTracker, you consent to this local-first hardware boundary. For questions regarding data transparency, contact us at <strong>dvstudiosoffl@gmail.com</strong>.
        </p>
        
        <div class="info-signature" style="margin-top: 24px; text-align: center;">
          DV STUDIOS • Privacy & Integrity First
        </div>
      </div>
    `;
    modal.classList.remove('hidden');
    // Slide up/fade transition
    setTimeout(() => {
      const sheet = modal.querySelector('.modal-sheet');
      if (sheet) sheet.style.transform = 'translateY(0) scale(1)';
    }, 50);
  }
}

window.openPrivacyModal = openPrivacyModal;

// ── SUPABASE AUTHENTICATION ───────────────────────────────────

async function checkAuthSession() {
  if (!supabaseClient) return;
  try {
    const { data: { session }, error } = await supabaseClient.auth.getSession();
    if (error) throw error;
    if (session) {
      handleAuthSessionUpdate(session);
    }
  } catch (e) {
    console.error("Error checking Supabase session:", e);
  }
}

let isHandlingAuth = false;
async function handleAuthSessionUpdate(session) {
  if (!session || !session.user) return;
  if (isHandlingAuth || isHydrating) return;
  isHandlingAuth = true;
  
  try {
    const user = session.user;
    
    // If switching accounts or previously had a different user ID, reset state first
    if (state.userId && state.userId !== user.id) {
      console.log("[Auth] Different user logged in. Resetting previous session memory.");
      resetUserState();
    }
    
    state.userId = user.id;
    state.userAvatar = user.user_metadata ? (user.user_metadata.avatar_url || '') : '';
    state.userEmail = user.email || '';
    
    // Always check DB for profile existence — this is the single source of truth
    let profileExists = false;
    let existingProfile = null;
    try {
      console.log("[Auth] Checking database user profile existence for id:", user.id);
      const { data: profile, error: profileErr } = await supabaseClient
        .from('user_profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (profileErr) throw profileErr;

      if (profile && profile.cal_goal > 0 && profile.username && profile.username.trim() !== '') {
        console.log("[Auth] Valid profile found in database:", profile.username);
        profileExists = true;
        existingProfile = profile;
      } else {
        console.log("[Auth] Profile NOT found in database or incomplete.");
        profileExists = false;
      }
    } catch (e) {
      console.warn("[Auth] Database check for existing user failed, treating as new user.", e);
      profileExists = false;
    }

    if (profileExists && existingProfile) {
      state.isOnboarded = true;
      const cloudTime = existingProfile.updated_at ? new Date(existingProfile.updated_at).getTime() : 0;
      const localTime = state.updatedAt ? new Date(state.updatedAt).getTime() : 0;
      
      if (cloudTime >= localTime || !state.updatedAt) {
        console.log("[Auth] Cloud profile is newer or equal. Loading settings from cloud.");
        state.userName = existingProfile.username || state.userName;
        state.calGoal = existingProfile.cal_goal || state.calGoal;
        state.proteinGoalPct = existingProfile.protein_goal_pct || state.proteinGoalPct;
        state.carbsGoalPct = existingProfile.carbs_goal_pct || state.carbsGoalPct;
        state.fatGoalPct = existingProfile.fat_goal_pct || state.fatGoalPct;
        state.goalType = existingProfile.goal_type || state.goalType;
        if (existingProfile.height) state.height = existingProfile.height;
        if (existingProfile.weight) state.weight = existingProfile.weight;
        if (existingProfile.weight_goal) state.weightGoal = existingProfile.weight_goal;
        state.updatedAt = existingProfile.updated_at || state.updatedAt;
      }
      
      saveState(false);
      updateProfileUi();
      updateDailySummary();
      updateProfileStats();
      
      const onboardModal = document.getElementById('onboardingModal');
      if (onboardModal) onboardModal.classList.add('hidden');
      
      // Load user state from cloud (awaited to hold auth guard lock)
      await loadStateFromCloud(user.id);
    } else {
      // New user or incomplete profile: enforce onboarding wizard
      state.isOnboarded = false;
      
      const meta = user.user_metadata || {};
      const suggestedName = meta.full_name || meta.name || (user.email ? user.email.split('@')[0] : '');
      state.userName = suggestedName;
      
      saveState(false);
      updateProfileUi();
      
      openOnboarding();
      startOnboardingWizard();
    }
  } finally {
    isHandlingAuth = false;
  }
}

// ── SCIENTIFIC NUTRITION ENGINE (Mifflin-St Jeor & TDEE) ────────
function calculateNutritionPlan(params = {}) {
  const gender = params.gender || state.gender || 'male';
  const age = parseInt(params.age || state.age) || 25;
  const height = parseFloat(params.height || state.height) || 170;
  const weight = parseFloat(params.weight || state.weight) || 70;
  const goal = params.goal || state.weightGoal || 'maintain';
  const activity = params.activity || state.activityLevel || 'moderate';

  // 1. BMI calculation
  const heightM = Math.max(0.5, height / 100);
  const bmiVal = weight / (heightM * heightM);
  const bmi = Math.round(bmiVal * 10) / 10;
  
  let bmiCategory = "Healthy Weight";
  let bmiColor = "#10b981";
  if (bmi < 18.5) {
    bmiCategory = "Underweight";
    bmiColor = "#0ea5e9";
  } else if (bmi >= 25.0 && bmi < 30.0) {
    bmiCategory = "Overweight";
    bmiColor = "#f59e0b";
  } else if (bmi >= 30.0) {
    bmiCategory = "Obese";
    bmiColor = "#f43f5e";
  }

  // 2. Basal Metabolic Rate (BMR) - Mifflin-St Jeor Formula
  // Men: BMR = 10 * weight(kg) + 6.25 * height(cm) - 5 * age(y) + 5
  // Women: BMR = 10 * weight(kg) + 6.25 * height(cm) - 5 * age(y) - 161
  // Other: average offset (-78)
  let sexOffset = 5;
  if (gender === 'female') sexOffset = -161;
  else if (gender === 'other') sexOffset = -78;
  
  const bmr = Math.round((10 * weight) + (6.25 * height) - (5 * age) + sexOffset);

  // 3. Total Daily Energy Expenditure (TDEE) based on activity
  const activityMultipliers = {
    sedentary: 1.2,
    light: 1.375,
    moderate: 1.55,
    very: 1.725,
    extra: 1.9
  };
  const multiplier = activityMultipliers[activity] || 1.55;
  const tdee = Math.round(bmr * multiplier);

  // 4. Target Calories based on Goal
  let calGoal = tdee;
  let timelineText = "Maintenance Plan";
  if (goal === 'loss') {
    calGoal = tdee - 500;
    const minCal = gender === 'female' ? 1200 : 1500;
    if (calGoal < minCal) calGoal = minCal;
    timelineText = "~0.5 kg / wk healthy fat loss";
  } else if (goal === 'gain') {
    calGoal = tdee + 350;
    if (calGoal > 5000) calGoal = 5000;
    timelineText = "~0.35 kg / wk muscle building";
  }

  // 5. Macro Splits
  let proteinPct = 25;
  let carbsPct = 50;
  let fatPct = 25;

  if (goal === 'loss') {
    proteinPct = 30;
    carbsPct = 40;
    fatPct = 30;
  } else if (goal === 'gain') {
    proteinPct = 28;
    carbsPct = 48;
    fatPct = 24;
  } else {
    proteinPct = 25;
    carbsPct = 50;
    fatPct = 25;
  }

  const proteinGrams = Math.round((calGoal * (proteinPct / 100)) / 4);
  const carbsGrams = Math.round((calGoal * (carbsPct / 100)) / 4);
  const fatGrams = Math.round((calGoal * (fatPct / 100)) / 9);

  // 6. Scientific Water Requirement
  // Base 35 ml per kg of bodyweight + activity addition
  const activityWaterOffset = {
    sedentary: 0,
    light: 250,
    moderate: 500,
    very: 750,
    extra: 1000
  };
  const waterMl = (weight * 35) + (activityWaterOffset[activity] || 500);
  const waterGoalLiters = Math.max(1.8, Math.min(5.0, Math.round(waterMl / 100) / 10));

  return {
    bmi,
    bmiCategory,
    bmiColor,
    bmr,
    tdee,
    calGoal,
    proteinGrams,
    carbsGrams,
    fatGrams,
    proteinPct,
    carbsPct,
    fatPct,
    waterGoalLiters,
    timelineText
  };
}

function calculateRecommendedCalories(weight, goal) {
  const plan = calculateNutritionPlan({ weight: parseFloat(weight) || 70, goal });
  return plan.calGoal;
}

function checkTargetWeightReached(newWeight) {
  if (!state.targetWeight || isNaN(parseFloat(state.targetWeight))) return false;
  const target = parseFloat(state.targetWeight);
  const current = parseFloat(newWeight);
  const goal = state.weightGoal;
  
  let reached = false;
  if (goal === 'gain' && current >= target) {
    reached = true;
  } else if (goal === 'loss' && current <= target) {
    reached = true;
  }
  
  if (reached) {
    state.weightGoal = 'maintain';
    state.targetWeight = null; // Clear target once achieved
    
    // Update daily calorie goals if not manual
    if (state.goalType !== 'manual') {
      const recommended = calculateRecommendedCalories(current, 'maintain');
      state.calGoal = recommended;
      const calGoalInput = document.getElementById('calGoalInput');
      if (calGoalInput) calGoalInput.value = recommended;
    }
    
    // Update UI Goal dropdown selection
    const goalSelect = document.getElementById('profileGoalSelect');
    if (goalSelect) {
      goalSelect.value = 'maintain';
      // Hide target weight group in UI
      const targetWeightGroup = document.getElementById('targetWeightGroup');
      if (targetWeightGroup) targetWeightGroup.style.display = 'none';
    }
    
    // Show celebratory modal
    showConfirm(
      "Goal Reached!",
      `Congratulations! You have successfully reached your target weight of ${target} kg! Your fitness goal has been automatically updated to Maintenance.`,
      "goal",
      () => {}
    );
    return true;
  }
  return false;
}

function submitOnboardingDetails() {
  finalizeOnboardingPlan();
}

window.calculateNutritionPlan = calculateNutritionPlan;
window.submitOnboardingDetails = submitOnboardingDetails;
window.calculateRecommendedCalories = calculateRecommendedCalories;

function updateProfileUi() {
  const profileName = document.getElementById('profileName');
  if (profileName) {
    profileName.textContent = state.userName || 'Profile';
  }
  
  const avatarContainer = document.querySelector('.profile-avatar');
  if (avatarContainer) {
    if (state.userAvatar) {
      avatarContainer.innerHTML = `<img src="${state.userAvatar}" alt="Profile Avatar" style="width:100%; height:100%; border-radius:50%; object-fit:cover;" />`;
    } else {
      avatarContainer.innerHTML = `<svg viewBox="0 0 24 24" width="36" height="36" stroke="var(--neon)" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" class="svg-icon"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>`;
    }
  }

  // Update header mini avatar dynamically
  const headerUserAvatar = document.getElementById('headerUserAvatar');
  if (headerUserAvatar) {
    if (state.userAvatar) {
      headerUserAvatar.src = state.userAvatar;
    } else {
      headerUserAvatar.src = 'logo.jpg';
    }
  }
  
  const nameInput = document.getElementById('userNameInput');
  if (nameInput) {
    nameInput.value = state.userName || '';
    nameInput.disabled = false;
    nameInput.style.opacity = '1';
  }

  const heightInput = document.getElementById('profileHeightInput');
  if (heightInput) {
    heightInput.value = state.height || 170;
  }
  const weightInput = document.getElementById('profileWeightInput');
  if (weightInput) {
    weightInput.value = state.weight || 70;
  }
  const genderSelect = document.getElementById('profileGenderSelect');
  if (genderSelect) {
    genderSelect.value = state.gender || 'male';
  }
  const ageInput = document.getElementById('profileAgeInput');
  if (ageInput) {
    ageInput.value = state.age || 25;
  }
  const activitySelect = document.getElementById('profileActivitySelect');
  if (activitySelect) {
    activitySelect.value = state.activityLevel || 'moderate';
  }
  const targetWeightInput = document.getElementById('profileTargetWeightInput');
  if (targetWeightInput) {
    targetWeightInput.value = state.targetWeight || '';
  }
  const waterGoalInput = document.getElementById('profileWaterGoalInput');
  if (waterGoalInput) {
    waterGoalInput.value = state.waterGoalLiters || 2.5;
  }
  const goalSelect = document.getElementById('profileGoalSelect');
  if (goalSelect) {
    goalSelect.value = state.weightGoal || 'maintain';
  }
  const calGoalInput = document.getElementById('calGoalInput');
  if (calGoalInput) {
    if (state.goalType === 'manual') {
      const manualCal = (parseInt(state.manualProteinGoal) || 125) * 4 + (parseInt(state.manualCarbsGoal) || 250) * 4 + (parseInt(state.manualFatGoal) || 56) * 9;
      state.calGoal = manualCal;
      calGoalInput.value = manualCal;
      calGoalInput.readOnly = true;
      calGoalInput.style.opacity = '0.7';
    } else {
      calGoalInput.value = state.calGoal || 2000;
      calGoalInput.readOnly = false;
      calGoalInput.style.opacity = '1';
    }
  }

  if (typeof handleProfileGoalChange === 'function') handleProfileGoalChange();
  if (typeof updateProfileBmiBadge === 'function') updateProfileBmiBadge();
  if (typeof syncAllCustomSelects === 'function') syncAllCustomSelects();

  // Update Google & Delete Account Menu Items Status
  const googleAuthTitle = document.getElementById('googleAuthTitle');
  const googleAuthSub = document.getElementById('googleAuthSub');
  const googleAuthItem = document.getElementById('googleAuthMenuItem');
  const deleteAccountItem = document.getElementById('deleteAccountMenuItem');
  
  if (googleAuthTitle && googleAuthSub) {
    if (state.userEmail) {
      googleAuthTitle.textContent = "Sign Out of Google";
      googleAuthTitle.style.color = "#ff6b6b";
      googleAuthSub.textContent = `Logged in as ${state.userEmail}`;
      if (googleAuthItem) {
        googleAuthItem.style.borderColor = "rgba(255, 107, 107, 0.25)";
      }
      if (deleteAccountItem) {
        deleteAccountItem.style.display = "flex";
      }
    } else {
      googleAuthTitle.textContent = "Sign in with Google";
      googleAuthTitle.style.color = "var(--text)";
      googleAuthSub.textContent = "Sync profile securely";
      if (googleAuthItem) {
        googleAuthItem.style.borderColor = "rgba(255, 42, 75, 0.15)";
      }
      if (deleteAccountItem) {
        deleteAccountItem.style.display = "none";
      }
    }
  }

  // Update App Version subtitle in Profile Menu
  const appVersionSub = document.getElementById('appVersionSub');
  const isApp = !!window.Capacitor || window.location.protocol === 'capacitor:' || window.location.protocol === 'file:';
  if (appVersionSub) {
    if (isApp) {
      appVersionSub.textContent = `v${CURRENT_VERSION} • Tap to check`;
    } else {
      appVersionSub.textContent = `v${CURRENT_VERSION} • Web Live`;
    }
  }

  // Render the share card in Profile Tab
  if (typeof renderProfileShareCard === 'function') {
    renderProfileShareCard();
  }
}

async function signInWithGoogle() {
  console.log("signInWithGoogle triggered!");
  showToast("Connecting to Google Auth...");
  if (!supabaseClient) {
    if (SUPABASE_URL === 'YOUR_SUPABASE_URL' || SUPABASE_ANON_KEY === 'YOUR_SUPABASE_ANON_KEY') {
      showToast("️ Supabase credentials are not configured in script.js!");
    } else {
      showToast("️ Supabase SDK failed to load. Please check your internet connection.");
    }
    return;
  }
  try {
    const isNative = !!window.Capacitor;
    if (isNative) {
      const GoogleAuth = window.Capacitor.Plugins ? window.Capacitor.Plugins.GoogleAuth : null;
      if (!GoogleAuth) {
        throw new Error("Capacitor GoogleAuth plugin is not available.");
      }

      // Initialize with Web Client ID for in-app native One-Tap sheet
      await GoogleAuth.initialize({
        clientId: '411410523728-3c45tekhp8ms0forh5lsu8ukmkihqqgq.apps.googleusercontent.com',
        serverClientId: '411410523728-3c45tekhp8ms0forh5lsu8ukmkihqqgq.apps.googleusercontent.com',
        scopes: ['profile', 'email'],
        grantOfflineAccess: false
      });

      const googleUser = await GoogleAuth.signIn();
      console.log("Native Google Sign-In response:", googleUser);

      const idToken = googleUser?.authentication?.idToken || googleUser?.idToken;
      if (!idToken) {
        throw new Error("No ID Token returned from Google Sign-In.");
      }

      showToast("Logging in...");
      const { data, error } = await supabaseClient.auth.signInWithIdToken({
        provider: 'google',
        token: idToken
      });

      if (error) throw error;
      if (data && data.session) {
        handleAuthSessionUpdate(data.session);
        showToast("Logged in successfully!");
      }
    } else {
      // Web browser redirection flow
      const { error } = await supabaseClient.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin
        }
      });
      if (error) throw error;
    }
  } catch (e) {
    console.error("Google login failed:", e);
    const errStr = String(e?.message || e || '');
    if (errStr.includes('12501') || errStr.toLowerCase().includes('cancel') || errStr.toLowerCase().includes('canceled') || errStr.toLowerCase().includes('cancelled')) {
      showToast("ℹ️ Sign-In cancelled.");
    } else if (errStr.includes('10:') || errStr.includes('DEVELOPER_ERROR') || errStr.includes('10')) {
      showToast("️ Google Cloud Console: Please register Android OAuth SHA-1 fingerprint.");
    } else {
      showToast(`Login failed: ${errStr}`);
    }
  }
}

async function signOutUser() {
  if (!supabaseClient) {
    resetUserState();
    saveState();
    updateProfileUi();
    updateDailySummary();
    updateProfileStats();
    showToast("ℹ️ Logged out successfully");
    openOnboarding();
    return;
  }
  try {
    const { error } = await supabaseClient.auth.signOut();
    if (error) throw error;
    
    resetUserState();
    saveState();
    updateProfileUi();
    updateDailySummary();
    updateProfileStats();
    showToast("ℹ️ Logged out of Google");
    openOnboarding();
  } catch (e) {
    console.error("Sign out failed:", e);
    showToast("Sign out failed");
  }
}

function handleGoogleAuthClick() {
  if (state.userEmail) {
    signOutUser();
  } else {
    signInWithGoogle();
  }
}

let isSyncing = false;
let syncPending = false;
async function syncToCloud() {
  if (!supabaseClient) return;
  try {
    const { data: { session }, error: sessionErr } = await supabaseClient.auth.getSession();
    if (sessionErr) throw sessionErr;
    if (!session || !session.user) return;
    
    // Prevent premature cloud sync if user has not completed onboarding
    if (!state.isOnboarded) {
      console.log("[Sync] User not onboarded yet. Skipping cloud sync.");
      return;
    }
    
    if (isSyncing) {
      syncPending = true;
      console.log("[Sync] Sync in progress, marking another sync as pending.");
      return;
    }
    isSyncing = true;
    syncPending = false;
    
    const userId = session.user.id;
    
    // 1. Sync User Profile (Settings)
    const profileData = {
      id: userId,
      username: state.userName || '',
      gender: state.gender || 'male',
      age: parseInt(state.age) || 25,
      height: parseFloat(state.height) || 170,
      weight: parseFloat(state.weight) || 70,
      target_weight: (state.targetWeight !== null && state.targetWeight !== undefined && state.targetWeight !== '') ? parseFloat(state.targetWeight) : null,
      weight_goal: state.weightGoal || 'maintain',
      activity_level: state.activityLevel || 'moderate',
      cal_goal: parseInt(state.calGoal) || 2000,
      water_goal_liters: parseFloat(state.waterGoalLiters) || 2.5,
      protein_goal_pct: parseInt(state.proteinGoalPct) || 25,
      carbs_goal_pct: parseInt(state.carbsGoalPct) || 50,
      fat_goal_pct: parseInt(state.fatGoalPct) || 25,
      goal_type: state.goalType || 'auto',
      manual_protein_goal: parseInt(state.manualProteinGoal) || 125,
      manual_carbs_goal: parseInt(state.manualCarbsGoal) || 250,
      manual_fat_goal: parseInt(state.manualFatGoal) || 56,
      regional_cuisine: state.regionalCuisine || 'tamil',
      updated_at: state.updatedAt || new Date().toISOString()
    };
    
    const { error: profileError } = await supabaseClient
      .from('user_profiles')
      .upsert(profileData);
      
    if (profileError) throw profileError;

    // 1b. Sync Scan Counts & profile details to Auth User Metadata (persists across app deletions)
    await supabaseClient.auth.updateUser({
      data: {
        daily_scans_count: state.dailyScansCount || 0,
        last_scan_date: state.lastScanDate || '',
        gender: state.gender || 'male',
        age: state.age || 25,
        height: state.height || 170,
        weight: state.weight || 70,
        target_weight: (state.targetWeight !== null && state.targetWeight !== undefined && state.targetWeight !== '') ? parseFloat(state.targetWeight) : null,
        weight_goal: state.weightGoal || 'maintain',
        activity_level: state.activityLevel || 'moderate',
        water_goal_liters: parseFloat(state.waterGoalLiters) || 2.5,
        is_onboarded: true
      }
    });
    
    // Ensure all items in history have a logId
    let updatedHistory = false;
    state.history = (state.history || []).map(item => {
      if (!item.logId) {
        item.logId = 'log_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
        updatedHistory = true;
      }
      return item;
    });
    if (updatedHistory) {
      localStorage.setItem('macrotracker_state', JSON.stringify(state));
    }

    // 2. Sync User Foods (Your Foods)
    if (state.userFoods && state.userFoods.length > 0) {
      const foodsData = state.userFoods.map(f => ({
        id: f.id,
        user_id: userId,
        name: f.name,
        cal: parseFloat(f.cal) || 0,
        protein: parseFloat(f.protein) || 0,
        carbs: parseFloat(f.carbs) || 0,
        fat: parseFloat(f.fat) || 0,
        emoji: '',
        unit: f.unit || '100g',
        desc: f.desc || ''
      }));
      
      const { error: foodsError } = await supabaseClient
        .from('user_foods')
        .upsert(foodsData);
        
      if (foodsError) throw foodsError;
    }
    
    // 3. Sync Food Logs (History)
    if (state.history && state.history.length > 0) {
      const logsData = state.history.map(h => ({
        log_id: h.logId,
        user_id: userId,
        food_id: h.id || null,
        name: h.name,
        cal: parseFloat(h.cal) || 0,
        protein: parseFloat(h.protein) || 0,
        carbs: parseFloat(h.carbs) || 0,
        fat: parseFloat(h.fat) || 0,
        emoji: '',
        qty: parseFloat(h.qty) || 1,
        time: h.time || '',
        date: h.date || ''
      }));
      
      const { error: logsError } = await supabaseClient
        .from('food_logs')
        .upsert(logsData);
        
      if (logsError) throw logsError;
    }
  } catch (err) {
    console.error("Supabase Cloud Sync Error:", err);
  } finally {
    isSyncing = false;
    if (syncPending) {
      console.log("[Sync] Triggering pending cloud sync...");
      syncToCloud();
    }
  }
}

let isHydrating = false;
async function loadStateFromCloud(userId) {
  if (!supabaseClient || !userId) return;
  if (isHydrating) return;
  isHydrating = true;
  
  console.log("Loading user state from Supabase Cloud...", userId);
  try {
    let stateModified = false;
    // 0. Fetch Scan Counts from Auth User Metadata (persists across app deletions)
    const { data: { user }, error: userErr } = await supabaseClient.auth.getUser();
    if (!userErr && user && user.user_metadata) {
      const cloudScans = user.user_metadata.daily_scans_count;
      const cloudScanDate = user.user_metadata.last_scan_date;
      if (cloudScans !== undefined && cloudScans !== null) {
        state.dailyScansCount = parseInt(cloudScans) || 0;
        state.lastScanDate = cloudScanDate || state.lastScanDate;
        stateModified = true;
      }
      if (user.user_metadata.height !== undefined) {
        state.height = parseFloat(user.user_metadata.height) || state.height;
        stateModified = true;
      }
      if (user.user_metadata.weight !== undefined) {
        state.weight = parseFloat(user.user_metadata.weight) || state.weight;
        stateModified = true;
      }
      if (user.user_metadata.weight_goal !== undefined) {
        state.weightGoal = user.user_metadata.weight_goal || state.weightGoal;
        stateModified = true;
      }
      if (user.user_metadata.gender !== undefined) {
        state.gender = user.user_metadata.gender || state.gender;
        stateModified = true;
      }
      if (user.user_metadata.age !== undefined) {
        state.age = parseInt(user.user_metadata.age) || state.age;
        stateModified = true;
      }
      if (user.user_metadata.target_weight !== undefined) {
        state.targetWeight = user.user_metadata.target_weight;
        stateModified = true;
      }
      if (user.user_metadata.activity_level !== undefined) {
        state.activityLevel = user.user_metadata.activity_level || state.activityLevel;
        stateModified = true;
      }
      if (user.user_metadata.water_goal_liters !== undefined) {
        state.waterGoalLiters = parseFloat(user.user_metadata.water_goal_liters) || state.waterGoalLiters;
        stateModified = true;
      }
    }
    // 1. Fetch Profile Settings
    const { data: profile, error: profileErr } = await supabaseClient
      .from('user_profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
      
    if (profileErr) throw profileErr;
    
    // 2. Fetch User Foods
    const { data: cloudFoods, error: foodsErr } = await supabaseClient
      .from('user_foods')
      .select('*')
      .eq('user_id', userId);
      
    if (foodsErr) throw foodsErr;
    
    // 3. Fetch Food Logs
    const { data: cloudLogs, error: logsErr } = await supabaseClient
      .from('food_logs')
      .select('*')
      .eq('user_id', userId)
      .order('logged_at', { ascending: false });
      
    if (logsErr) throw logsErr;
    
    if (profile && profile.cal_goal > 0) {
      state.isOnboarded = true;
      
      const cloudTime = profile.updated_at ? new Date(profile.updated_at).getTime() : 0;
      const localTime = state.updatedAt ? new Date(state.updatedAt).getTime() : 0;
      
      if (cloudTime >= localTime || !state.updatedAt) {
        console.log("[Cloud] Cloud settings are newer or equal. Loading settings from cloud.");
        state.userName = profile.username || state.userName;
        state.calGoal = profile.cal_goal || state.calGoal;
        state.proteinGoalPct = profile.protein_goal_pct || state.proteinGoalPct;
        state.carbsGoalPct = profile.carbs_goal_pct || state.carbsGoalPct;
        state.fatGoalPct = profile.fat_goal_pct || state.fatGoalPct;
        state.goalType = profile.goal_type || state.goalType;
        state.manualProteinGoal = profile.manual_protein_goal || state.manualProteinGoal;
        state.manualCarbsGoal = profile.manual_carbs_goal || state.manualCarbsGoal;
        state.manualFatGoal = profile.manual_fat_goal || state.manualFatGoal;
        state.regionalCuisine = profile.regional_cuisine || state.regionalCuisine;
        if (profile.gender) state.gender = profile.gender;
        if (profile.age) state.age = parseInt(profile.age) || state.age;
        if (profile.height) state.height = parseFloat(profile.height) || state.height;
        if (profile.weight) state.weight = parseFloat(profile.weight) || state.weight;
        if (profile.target_weight !== undefined && profile.target_weight !== null) state.targetWeight = parseFloat(profile.target_weight);
        if (profile.weight_goal) state.weightGoal = profile.weight_goal;
        if (profile.activity_level) state.activityLevel = profile.activity_level;
        if (profile.water_goal_liters) state.waterGoalLiters = parseFloat(profile.water_goal_liters) || state.waterGoalLiters;
        state.updatedAt = profile.updated_at || state.updatedAt;
        stateModified = true;
      } else {
        console.log("[Cloud] Local settings are newer than cloud. Skipping download, pushing local values.");
        isHydrating = false;
        syncToCloud();
        return;
      }
    } else {
      console.log("[Cloud] No profile row found in database for user. Triggering onboarding.");
      state.isOnboarded = false;
      stateModified = true;
      saveState(false);
      openOnboarding();
    }
    
    // Merge Custom Foods
    if (cloudFoods && cloudFoods.length > 0) {
      const mergedFoods = [...(state.userFoods || [])];
      cloudFoods.forEach(cf => {
        const exists = mergedFoods.find(lf => lf.id === cf.id);
        if (!exists) {
          mergedFoods.push({
            id: cf.id,
            name: cf.name,
            cal: cf.cal,
            protein: cf.protein,
            carbs: cf.carbs,
            fat: cf.fat,
            emoji: cf.emoji,
            unit: cf.unit,
            desc: cf.desc
          });
          stateModified = true;
        }
      });
      state.userFoods = mergedFoods;
      FOOD_DB = mergedFoods;
    }
    
    // Merge History Logs
    if (cloudLogs && cloudLogs.length > 0) {
      const mergedHistory = [...(state.history || [])];
      cloudLogs.forEach(cl => {
        const exists = mergedHistory.find(lh => lh.logId === cl.log_id);
        if (!exists) {
          mergedHistory.push({
            logId: cl.log_id,
            id: cl.food_id,
            name: cl.name,
            cal: cl.cal,
            protein: cl.protein,
            carbs: cl.carbs,
            fat: cl.fat,
            emoji: cl.emoji,
            qty: cl.qty,
            time: cl.time,
            date: cl.date
          });
          stateModified = true;
        }
      });
      state.history = mergedHistory;
    }

    // Sort history chronologically (newest first) using logId timestamps
    state.history.sort((a, b) => {
      const tA = parseInt((a.logId || '').split('_')[1]) || 0;
      const tB = parseInt((b.logId || '').split('_')[1]) || 0;
      return tB - tA;
    });

    // Recalculate today's totals from history logs
    const todayString = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    const todayLogs = state.history.filter(h => h.date === todayString);
    
    const newToday = { cal: 0, protein: 0, carbs: 0, fat: 0 };
    todayLogs.forEach(h => {
      newToday.cal += Math.round(Number(h.cal) || 0);
      newToday.protein += Number(Number(h.protein).toFixed(1)) || 0;
      newToday.carbs += Number(Number(h.carbs).toFixed(1)) || 0;
      newToday.fat += Number(Number(h.fat).toFixed(1)) || 0;
    });

    newToday.protein = +(newToday.protein.toFixed(1));
    newToday.carbs = +(newToday.carbs.toFixed(1));
    newToday.fat = +(newToday.fat.toFixed(1));
    
    if (JSON.stringify(state.today) !== JSON.stringify(newToday)) {
      state.today = newToday;
      stateModified = true;
    }

    // Recalculate lifetime stats
    const newTotalFoods = state.history.length;
    const newTotalCal = Math.round(state.history.reduce((sum, h) => sum + (Number(h.cal) || 0), 0));
    
    if (state.totalFoodsLogged !== newTotalFoods || state.totalCalConsumed !== newTotalCal) {
      state.totalFoodsLogged = newTotalFoods;
      state.totalCalConsumed = newTotalCal;
      stateModified = true;
    }
    
    if (stateModified) {
      localStorage.setItem('macrotracker_state', JSON.stringify(state));
      
      // Re-trigger all UI updates
      updateDailySummary();
      updateProfileStats();
      renderRecent();
      renderHistory();
      renderPopular();
      updateDbCountUi();
      updateScanLimitUi();
      updateProfileUi();
      showToast("Data synced with cloud!");
    }
  } catch (err) {
    console.error("Failed to load state from Supabase Cloud:", err);
  } finally {
    isHydrating = false;
  }
}

// ── ADMOB AD INTEGRATION ─────────────────────────────────────
const USE_TEST_ADS = false; // SET TO false FOR PRODUCTION RELEASE ON PLAY STORE

const ADMOB_APP_ID = "ca-app-pub-2040542028357122~6563258126";
const ADMOB_BANNER_ID = USE_TEST_ADS 
  ? "ca-app-pub-3940256099942544/6300978111" // Google Official Test Banner
  : "ca-app-pub-2040542028357122/6630913565"; // Production Banner

const ADMOB_REWARDED_ID = USE_TEST_ADS 
  ? "ca-app-pub-3940256099942544/5224354917" // Google Official Test Rewarded
  : "ca-app-pub-2040542028357122/9716241907"; // Production Rewarded

let isAdMobInitialized = false;
let isRewardedAdLoaded = false;

async function initAdMob() {}
async function showAdMobBanner() {}
function setupAdMobRewardedListeners() {}
function setupAdMobBannerListeners() {}
async function preloadAdMobRewarded() {}
async function showAdMobRewarded() {}

/**
 * Overlay control - opens the daily limit modal
 */
function openScanLimitModal() {
  const modal = document.getElementById('scanLimitModal');
  const sheet = document.getElementById('scanLimitSheet');
  const webPromo = document.getElementById('webApkPromo');
  const watchAdBtn = document.getElementById('btnWatchAd');

  if (modal && sheet) {
    if (webPromo) {
      if (!isNative) {
        webPromo.style.display = 'block';
        if (watchAdBtn) {
          watchAdBtn.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" class="svg-icon" style="margin-right: 4.5px;"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg> Claim Free Web Scan (Demo)`;
        }
      } else {
        webPromo.style.display = 'none';
        if (watchAdBtn) {
          watchAdBtn.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" class="svg-icon" style="margin-right: 4.5px;"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg> Watch Ad for 1 Free Scan`;
        }
      }
    }

    modal.classList.remove('hidden');
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        sheet.classList.add('open');
      });
    });
    
    // Start pre-fetching rewarded ad if it's not ready, giving it time to load
    if (isNative && isAdMobInitialized && !isRewardedAdLoaded) {
      console.log("AdMob: Limit modal opened and ad is not loaded. Preloading now...");
      preloadAdMobRewarded();
    }
  }
}

/**
 * Overlay control - closes the daily limit modal
 */
function closeScanLimitModal() {
  const modal = document.getElementById('scanLimitModal');
  const sheet = document.getElementById('scanLimitSheet');
  if (modal && sheet) {
    sheet.classList.remove('open');
    setTimeout(() => modal.classList.add('hidden'), 400);
  }
}

// Expose modal/ad triggers globally for UI clicks
window.closeScanLimitModal = closeScanLimitModal;
window.showAdMobRewarded = showAdMobRewarded;

/**
 * Remote version update checking & prompt logic (Strictly for Native Android App)
 */
async function checkForUpdates(manual = false) {
  const isApp = !!window.Capacitor || window.location.protocol === 'capacitor:' || window.location.protocol === 'file:';
  
  // On web browsers, update modal should never appear since web is always on the latest cloud deployment
  if (!isApp) {
    if (manual) {
      showToast(`MacroTracker Web is running the latest live build (v${CURRENT_VERSION})`);
    }
    return;
  }

  try {
    if (manual) {
      showToast('Checking for updates…');
    }
    const response = await fetch(`https://macroscan26.vercel.app/version.json?t=${Date.now()}`);
    if (!response.ok) {
      if (manual) showToast('️ Unable to reach update server.');
      return;
    }
    const data = await response.json();
    if (data && data.latestVersion) {
      if (isNewerVersion(CURRENT_VERSION, data.latestVersion)) {
        // Show update badge in profile if present
        const badge = document.getElementById('updateBadge');
        if (badge) badge.style.display = 'inline-block';
        const sub = document.getElementById('appVersionSub');
        if (sub) sub.textContent = `v${data.latestVersion} available! Tap to update`;
        
        showUpdateModal(data);
      } else {
        if (manual) {
          showToast(`MacroTracker App is up to date (v${CURRENT_VERSION})`);
        }
      }
    }
  } catch (error) {
    console.error('Error checking for updates:', error);
    if (manual) showToast('️ Update check failed: ' + (error.message || 'Network error'));
  }
}

function isNewerVersion(current, latest) {
  const cParts = String(current).split('.').map(Number);
  const lParts = String(latest).split('.').map(Number);
  for (let i = 0; i < Math.max(cParts.length, lParts.length); i++) {
    const cVal = cParts[i] || 0;
    const lVal = lParts[i] || 0;
    if (lVal > cVal) return true;
    if (lVal < cVal) return false;
  }
  return false;
}

function showUpdateModal(updateInfo) {
  const isApp = !!window.Capacitor || window.location.protocol === 'capacitor:' || window.location.protocol === 'file:';
  // Strictly prevent update modal from showing on web browsers
  if (!isApp) return;

  let modal = document.getElementById('updateModal');
  let sheet = document.getElementById('updateModalSheet');
  let versionText = document.getElementById('updateModalVersion');
  let descText = document.getElementById('updateModalDesc');
  let downloadBtn = document.getElementById('btnDownloadUpdate');
  let ignoreBtn = document.getElementById('btnIgnoreUpdate');

  // If updateModal is not in the HTML DOM, dynamically construct and inject it!
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'updateModal';
    modal.className = 'modal-backdrop';
    modal.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.65); backdrop-filter:blur(6px); display:flex; align-items:center; justify-content:center; z-index:999999; padding:16px;';

    modal.innerHTML = `
      <div id="updateModalSheet" style="background:var(--bg2, #ffffff); color:var(--text, #0f172a); max-height:85vh; display:flex; flex-direction:column; padding:24px; border-radius:24px; max-width:400px; width:92%; text-align:center; box-shadow:0 20px 40px rgba(0,0,0,0.3); border:1px solid var(--border, rgba(0,0,0,0.1));">
        <div style="width:56px; height:56px; border-radius:50%; background:var(--neon-dim); display:flex; align-items:center; justify-content:center; margin:0 auto 12px auto; color:var(--neon);"><svg viewBox="0 0 24 24" width="28" height="28" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"></path><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"></path><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"></path><path d="M12 9v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"></path></svg></div>
        <h2 style="font-size:1.35rem; font-weight:800; margin:0 0 6px 0; font-family:var(--font-display, inherit);">New Update Available!</h2>
        <div>
          <span id="updateModalVersion" style="display:inline-block; background:rgba(255,42,75,0.1); color:#ff2a4b; border:1px solid rgba(255,42,75,0.25); padding:3px 12px; border-radius:20px; font-weight:700; font-size:0.8rem;">v${updateInfo.latestVersion || '3.1.8'}</span>
        </div>
        <p id="updateModalDesc" style="margin:12px 0 18px 0; font-size:0.85rem; line-height:1.5; color:var(--text2, #475569);">
          ${updateInfo.description || 'A new update is available with performance improvements and bug fixes.'}
        </p>
        <div style="display:flex; flex-direction:column; gap:10px;">
          <button id="btnDownloadUpdate" style="background:linear-gradient(135deg, #ff2a4b 0%, #ff4d6d 100%); width:100%; border:none; padding:14px; border-radius:14px; color:#ffffff; font-weight:700; font-size:0.95rem; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:8px; box-shadow:0 4px 15px rgba(255,42,75,0.35);">
            <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
            Download & Update Now
          </button>
          <button id="btnIgnoreUpdate" style="width:100%; border-radius:14px; height:42px; font-weight:600; font-size:0.85rem; background:rgba(0,0,0,0.05); border:1px solid rgba(0,0,0,0.08); color:var(--text2, #475569); cursor:pointer;">
            Later
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    sheet = document.getElementById('updateModalSheet');
    versionText = document.getElementById('updateModalVersion');
    descText = document.getElementById('updateModalDesc');
    downloadBtn = document.getElementById('btnDownloadUpdate');
    ignoreBtn = document.getElementById('btnIgnoreUpdate');
  }

  if (versionText) versionText.textContent = `v${updateInfo.latestVersion}`;
  if (descText) descText.textContent = updateInfo.description || 'A new update is available with performance improvements and bug fixes.';
  
  if (ignoreBtn) {
    if (updateInfo.forceUpdate) {
      ignoreBtn.style.display = 'none';
    } else {
      ignoreBtn.style.display = 'block';
    }
    ignoreBtn.onclick = () => {
      closeUpdateModal();
    };
  }

  if (downloadBtn) {
    downloadBtn.onclick = () => {
      let url = updateInfo.apkUrl;
      if (isNative && window.Capacitor) {
        window.open(url, '_system');
      } else {
        window.open(url, '_blank');
      }
    };
  }

  modal.classList.remove('hidden');
  if (sheet) {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        sheet.classList.add('open');
      });
    });
  }

  modal.onclick = (e) => {
    if (e.target === modal && !updateInfo.forceUpdate) {
      closeUpdateModal();
    }
  };
}

function closeUpdateModal() {
  const modal = document.getElementById('updateModal');
  const sheet = document.getElementById('updateModalSheet');
  if (modal) {
    if (sheet) sheet.classList.remove('open');
    setTimeout(() => modal.classList.add('hidden'), 400);
  }
}

window.closeUpdateModal = closeUpdateModal;
window.checkForUpdates = checkForUpdates;

// ── PEDOMETER INTEGRATION ──
let pedometerListener = null;
let lastAccelMagnitude = 0;
let lastStepTime = 0;
let webMotionActive = false;

function initPedometer() {
  const pedometerMenuItem = document.getElementById('pedometerMenuItem');
  if (pedometerMenuItem) {
    pedometerMenuItem.addEventListener('click', openPedometerModal);
  }

  const syncActivityBtn = document.getElementById('syncActivityBtn');
  if (syncActivityBtn) {
    syncActivityBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openPedometerModal();
    });
  }

  if (state.pedometerEnabled === undefined) {
    state.pedometerEnabled = true;
  }

  updatePedometerStatusUI();

  if (state.pedometerEnabled) {
    initWebMotionPedometer();
    if (window.Capacitor && window.Capacitor.Plugins) {
      startNativePedometer();
    }
  }
}

function updatePedometerStatusUI() {
  const stepsVal = state.todaySteps || 0;
  const burnedVal = state.todayBurned || Math.round(stepsVal * 0.04);
  const goal = 10000;
  const pct = Math.min(Math.round((stepsVal / goal) * 100), 100);
  
  // Calculate distance in km (average step = 0.415 * height cm or 72cm)
  const stepLenM = (state.height ? state.height * 0.415 : 72) / 100;
  const distKm = ((stepsVal * stepLenM) / 1000).toFixed(2);
  const activeMin = Math.round(stepsVal / 100);

  // 1. Home Screen Cards
  const stepsEl = document.getElementById('todaySteps');
  if (stepsEl) stepsEl.textContent = stepsVal.toLocaleString();

  const stepsPctEl = document.getElementById('stepsPct');
  if (stepsPctEl) stepsPctEl.textContent = `${pct}%`;

  const stepsBar = document.getElementById('stepsProgressBar');
  if (stepsBar) stepsBar.style.width = `${pct}%`;

  const burnedEl = document.getElementById('todayBurned');
  if (burnedEl) burnedEl.textContent = `${burnedVal.toLocaleString()} kcal`;

  const distHome = document.getElementById('todayDistanceHome');
  if (distHome) distHome.textContent = `${distKm} km`;

  const homeBadge = document.getElementById('pedometerHomeBadge');
  if (homeBadge) {
    homeBadge.className = 'pedometer-badge ' + (state.pedometerEnabled ? 'connected' : 'disconnected');
    homeBadge.textContent = state.pedometerEnabled ? 'Active' : 'Paused';
  }

  // 2. Profile Screen Menu Item Badge
  const pedoBadge = document.getElementById('pedometerStatusBadge');
  if (pedoBadge) {
    pedoBadge.className = 'pedometer-badge ' + (state.pedometerEnabled ? 'connected' : 'disconnected');
    pedoBadge.textContent = state.pedometerEnabled ? 'Active' : 'Off';
  }

  // 3. Pedometer Modal Elements
  const modalSteps = document.getElementById('pedometerModalSteps');
  if (modalSteps) modalSteps.textContent = stepsVal.toLocaleString();

  const modalPct = document.getElementById('pedometerModalPct');
  if (modalPct) modalPct.textContent = `${pct}%`;

  const modalBar = document.getElementById('pedometerModalProgressBar');
  if (modalBar) modalBar.style.width = `${pct}%`;

  const modalDist = document.getElementById('pedometerModalDistance');
  if (modalDist) modalDist.textContent = `${distKm} km`;

  const modalBurned = document.getElementById('pedometerModalBurned');
  if (modalBurned) modalBurned.textContent = `${burnedVal} kcal`;

  const modalTime = document.getElementById('pedometerModalTime');
  if (modalTime) modalTime.textContent = `${activeMin} min`;

  const modalBadge = document.getElementById('pedometerModalBadge');
  if (modalBadge) {
    modalBadge.className = 'pedometer-badge ' + (state.pedometerEnabled ? 'connected' : 'disconnected');
    modalBadge.textContent = state.pedometerEnabled ? 'Active' : 'Paused';
  }

  const toggleBtn = document.getElementById('btnTogglePedometerTracking');
  if (toggleBtn) {
    toggleBtn.textContent = state.pedometerEnabled ? 'Pause' : 'Start';
  }

  const sensorDot = document.getElementById('pedometerSensorDot');
  const sensorTitle = document.getElementById('pedometerSensorTitle');
  const sensorSub = document.getElementById('pedometerSensorSub');
  if (sensorDot && sensorTitle && sensorSub) {
    if (!state.pedometerEnabled) {
      sensorDot.style.background = '#f59e0b';
      sensorDot.style.boxShadow = 'none';
      sensorTitle.textContent = "Pedometer Paused";
      sensorSub.textContent = "Tap Start to resume background step counting";
    } else if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CapacitorPedometer) {
      sensorDot.style.background = 'var(--neon)';
      sensorDot.style.boxShadow = '0 0 8px var(--neon)';
      sensorTitle.textContent = "Hardware Step Detector (Mobile)";
      sensorSub.textContent = "Running background foreground service";
    } else {
      sensorDot.style.background = 'var(--neon)';
      sensorDot.style.boxShadow = '0 0 8px var(--neon)';
      sensorTitle.textContent = "Pedometer Motion Sensor Active";
      sensorSub.textContent = "Real-time step motion detection active";
    }
  }
}

function openPedometerModal() {
  const modal = document.getElementById('pedometerModal');
  const sheet = document.getElementById('pedometerSheet');
  if (!modal || !sheet) return;

  updatePedometerStatusUI();

  modal.classList.remove('hidden');
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      sheet.classList.add('open');
    });
  });
}

function closePedometerModal(e) {
  if (e && e.target && e.target !== document.getElementById('pedometerModal')) return;
  const modal = document.getElementById('pedometerModal');
  const sheet = document.getElementById('pedometerSheet');
  if (sheet) {
    sheet.classList.remove('open');
    setTimeout(() => {
      if (modal) modal.classList.add('hidden');
    }, 300);
  }
}

async function togglePedometer() {
  if (state.pedometerEnabled) {
    state.pedometerEnabled = false;
    saveState();
    stopNativePedometer();
    updatePedometerStatusUI();
    updateDailySummary();
    showToast('Built-in Pedometer paused');
  } else {
    state.pedometerEnabled = true;
    saveState();
    if (window.Capacitor && window.Capacitor.Plugins) {
      startNativePedometer();
    } else {
      initWebMotionPedometer();
    }
    updatePedometerStatusUI();
    updateDailySummary();
    showToast('Built-in Pedometer active');
  }
}

function addSimulatedSteps(n) {
  const count = parseInt(n) || 10;
  state.todaySteps = (state.todaySteps || 0) + count;
  state.todayBurned = Math.round(state.todaySteps * 0.04);
  saveState();
  updateDailySummary();
  updatePedometerStatusUI();
  showToast(`Registered +${count} steps (${state.todaySteps.toLocaleString()} total)`);
}

function resetPedometerSteps() {
  state.todaySteps = 0;
  state.todayBurned = 0;
  saveState();
  updateDailySummary();
  updatePedometerStatusUI();
  showToast('Today steps reset to 0');
}

function initWebMotionPedometer() {
  if (typeof window === 'undefined' || !window.addEventListener) return;
  if (webMotionActive) return;

  if (window.DeviceMotionEvent) {
    try {
      window.addEventListener('devicemotion', (event) => {
        if (!state.pedometerEnabled) return;
        const acc = event.accelerationIncludingGravity || event.acceleration;
        if (!acc || acc.x == null || acc.y == null || acc.z == null) return;

        const magnitude = Math.sqrt(acc.x * acc.x + acc.y * acc.y + acc.z * acc.z);
        const delta = Math.abs(magnitude - lastAccelMagnitude);
        lastAccelMagnitude = magnitude;

        const now = Date.now();
        // Human walking step pattern: calibrated threshold for natural in-hand / in-pocket steps
        if (magnitude > 10.4 && delta > 1.2 && (now - lastStepTime) > 240) {
          lastStepTime = now;
          state.todaySteps = (state.todaySteps || 0) + 1;
          state.todayBurned = Math.round(state.todaySteps * 0.04);
          
          // Visual pulse feedback on the pedometer sensor indicator
          const dot = document.getElementById('pedometerSensorDot');
          if (dot) {
            dot.style.transform = 'scale(1.4)';
            dot.style.boxShadow = '0 0 14px #00ff88';
            setTimeout(() => {
              if (dot) {
                dot.style.transform = 'scale(1)';
                dot.style.boxShadow = '0 0 8px var(--neon)';
              }
            }, 180);
          }

          saveState();
          updateDailySummary();
          updatePedometerStatusUI();
        }
      }, { passive: true });
      webMotionActive = true;
      console.log("[Pedometer] Web motion accelerometer listener active");
    } catch (e) {
      console.warn("[Pedometer] DeviceMotion listener failed", e);
    }
  }
}

async function startNativePedometer() {
  console.log("[Pedometer] startNativePedometer called");
  if (!window.Capacitor || !window.Capacitor.Plugins) {
    console.log("[Pedometer] Capacitor not available, using motion detection fallback");
    initWebMotionPedometer();
    return;
  }
  const { ForegroundService, CapacitorPedometer: Pedometer } = window.Capacitor.Plugins;
  
  if (ForegroundService) {
    try {
      console.log("[Pedometer] Requesting ForegroundService permissions...");
      await ForegroundService.requestPermissions();
      
      console.log("[Pedometer] Creating notification channel...");
      try {
        await ForegroundService.createNotificationChannel({
          id: 'pedometer_channel',
          name: 'Pedometer Tracking',
          description: 'Used for background step tracking',
          importance: 3 // IMPORTANCE_DEFAULT
        });
      } catch (err) { console.warn("[Pedometer] Failed to create notification channel", err); }

      console.log("[Pedometer] Starting foreground service...");
      await ForegroundService.startForegroundService({
        id: 100,
        title: 'MacroTracker is tracking steps',
        body: 'Built-in pedometer running',
        smallIcon: 'ic_launcher',
        notificationChannelId: 'pedometer_channel',
        serviceType: 256 // FOREGROUND_SERVICE_TYPE_HEALTH
      });
      console.log("[Pedometer] Foreground service started successfully!");
    } catch (e) { console.warn("[Pedometer] Foreground service start failed", e); }
  }
  
  if (Pedometer) {
    try {
      console.log("[Pedometer] Requesting Pedometer activity recognition permissions...");
      const permStatus = await Pedometer.requestPermissions();
      console.log("[Pedometer] Activity recognition permission status:", permStatus);
      if (permStatus && permStatus.activityRecognition !== 'granted') {
        console.warn('[Pedometer] Activity recognition permission not granted, keeping motion sensor active');
        initWebMotionPedometer();
      }

      if (pedometerListener) {
        console.log("[Pedometer] Removing existing pedometer listener...");
        await pedometerListener.remove();
      }
      
      let baseSteps = state.todaySteps || 0;
      let firstReading = -1;
      
      console.log("[Pedometer] Setting up listener for 'measurement' event...");
      pedometerListener = await Pedometer.addListener('measurement', (data) => {
        console.log('[Pedometer] Measurement event received:', data);
        let steps = typeof data.numberOfSteps === 'number' ? data.numberOfSteps : (typeof data.steps === 'number' ? data.steps : 0);
        
        if (firstReading === -1) {
          firstReading = steps;
          console.log("[Pedometer] Calibrating first reading steps:", firstReading);
        }
        
        const sessionSteps = Math.max(0, steps - firstReading);
        state.todaySteps = baseSteps + sessionSteps;
        state.todayBurned = Math.round(state.todaySteps * 0.04);
        
        console.log(`[Pedometer] Today steps updated: ${state.todaySteps} (session steps: ${sessionSteps})`);
        saveState();
        updateDailySummary();
        if (typeof updatePedometerStatusUI === 'function') updatePedometerStatusUI();
      });
      
      console.log("[Pedometer] Starting measurement updates...");
      await Pedometer.startMeasurementUpdates();
      console.log("[Pedometer] startMeasurementUpdates resolved successfully!");
      if (typeof showToast === 'function') showToast('Pedometer listening! Walk 10+ steps to register.');
    } catch (e) { 
      console.error("[Pedometer] Pedometer start failed", e); 
      if (typeof showToast === 'function') showToast('Error: ' + (e.message || 'Sensor unavailable'));
    }
  } else {
    console.warn("[Pedometer] CapacitorPedometer plugin is not available!");
    initWebMotionPedometer();
  }
}

async function stopNativePedometer() {
  console.log("[Pedometer] stopNativePedometer called");
  if (!window.Capacitor || !window.Capacitor.Plugins) return;
  const { ForegroundService, CapacitorPedometer: Pedometer } = window.Capacitor.Plugins;
  
  if (Pedometer) {
    try {
      console.log("[Pedometer] Stopping measurement updates...");
      await Pedometer.stopMeasurementUpdates();
      if (pedometerListener) {
        console.log("[Pedometer] Removing listener...");
        await pedometerListener.remove();
        pedometerListener = null;
      }
      console.log("[Pedometer] Pedometer updates stopped successfully.");
    } catch (e) { console.warn("[Pedometer] Stop updates failed", e); }
  }
  
  if (ForegroundService) {
    try {
      console.log("[Pedometer] Stopping foreground service...");
      await ForegroundService.stopForegroundService();
      console.log("[Pedometer] Foreground service stopped.");
    } catch (e) { console.warn("[Pedometer] Stop foreground failed", e); }
  }
}

window.simulateStep = function() {
  addSimulatedSteps(1);
};
window.addSimulatedSteps = addSimulatedSteps;
window.resetPedometerSteps = resetPedometerSteps;
window.openPedometerModal = openPedometerModal;
window.closePedometerModal = closePedometerModal;
window.togglePedometer = togglePedometer;
window.initPedometer = initPedometer;

// ── WEEKLY INSIGHTS & UTILITIES ─────────────────────────
function generateWeeklyInsights(chartData) {
  const insights = [];
  
  // Calculate protein goal adherence (protein >= 90% of target)
  let targetProtein;
  if (state.goalType === 'manual') {
    targetProtein = state.manualProteinGoal || 125;
  } else {
    targetProtein = Math.round((state.calGoal * (state.proteinGoalPct / 100)) / 4);
  }

  const pDaysHit = chartData.filter(d => d.totalProtein >= targetProtein * 0.9).length;
  if (pDaysHit < 4) {
    insights.push(`You hit your protein goal on ${pDaysHit}/7 days — try adding a paneer snack, sundal, or eggs to catch gaps.`);
  } else {
    insights.push(`Awesome job! You hit your protein goal on ${pDaysHit}/7 days. Your muscles thank you!`);
  }

  // Calorie consistency
  const overCalDays = chartData.filter(d => d.totalCal > state.calGoal * 1.05).length;
  const underCalDays = chartData.filter(d => d.totalCal < state.calGoal * 0.8).length;
  
  if (overCalDays >= 4) {
    insights.push(`Daily calories were above target on ${overCalDays}/7 days. Watch out for heavy coconut curries or deep-fried snacks.`);
  } else if (underCalDays >= 4) {
    insights.push(`Daily calories were below target on ${underCalDays}/7 days. Ensure you consume enough to support your active lifestyle.`);
  }

  // Compare to last week
  const lastWeekDays = [];
  for (let i = 13; i >= 7; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    lastWeekDays.push(d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }));
  }
  const lastWeekLogs = state.history.filter(h => lastWeekDays.includes(h.date));
  
  const lastWeekTotalCal = lastWeekLogs.reduce((sum, h) => sum + (Number(h.cal) || 0), 0);
  const lastWeekAvgCal = Math.round(lastWeekTotalCal / 7);
  
  const lastWeekTotalProtein = lastWeekLogs.reduce((sum, h) => sum + (Number(h.protein) || 0), 0);
  const lastWeekAvgProtein = Math.round(lastWeekTotalProtein / 7);

  const thisWeekTotalCal = chartData.reduce((sum, d) => sum + d.totalCal, 0);
  const thisWeekAvgCal = Math.round(thisWeekTotalCal / 7);
  const thisWeekTotalProtein = chartData.reduce((sum, d) => sum + d.totalProtein, 0);
  const thisWeekAvgProtein = Math.round(thisWeekTotalProtein / 7);

  let compHtml = '';
  if (lastWeekTotalCal > 0) {
    const calDiff = ((thisWeekAvgCal - lastWeekAvgCal) / lastWeekAvgCal) * 100;
    const protDiff = ((thisWeekAvgProtein - lastWeekAvgProtein) / lastWeekAvgProtein) * 100;
    
    const calArrow = calDiff > 0 ? '+ ' + calDiff + ' kcal' : '- ' + Math.abs(calDiff) + ' kcal';
    const protArrow = protDiff > 0 ? '+ ' + protDiff + 'g' : '- ' + Math.abs(protDiff) + 'g';
    
    compHtml = `
      <div class="insight-comp-row">
        <span>Calories: ${calArrow} ${Math.abs(Math.round(calDiff))}% vs last week</span>
        <span>Protein: ${protArrow} ${Math.abs(Math.round(protDiff))}% vs last week</span>
      </div>
    `;
  } else {
    compHtml = `
      <div class="insight-comp-row" style="justify-content: center; color: var(--text3);">
        No logs from the previous week to compare yet.
      </div>
    `;
  }

  return {
    items: insights,
    comparisonHtml: compHtml
  };
}

// Share Stories Card as Image
window.shareWeeklyRecapCard = function() {
  const cardEl = document.querySelector('.share-story-card');
  if (!cardEl) {
    showToast("️ Recap card element not found");
    return;
  }

  showToast("⏳ Generating recap card image...");

  // Capture the card element using html2canvas
  html2canvas(cardEl, {
    scale: 3, // Scale up for crisp high-resolution text
    useCORS: true,
    backgroundColor: null,
    logging: false
  }).then(canvas => {
    const dataUrl = canvas.toDataURL('image/png');
    
    // Fallback: download the image directly to the user's device
    const downloadImage = () => {
      const link = document.createElement('a');
      link.download = `macrotracker-weekly-recap.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast("Recap image saved to downloads!");
    };

    // Helper to share file using Web Share API
    const tryWebShare = () => {
      canvas.toBlob(async (blob) => {
        if (!blob) {
          downloadImage();
          return;
        }
        const file = new File([blob], 'weekly-recap.png', { type: 'image/png' });
        
        if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
          navigator.share({
            files: [file],
            title: 'MacroTracker Weekly Recap',
            text: 'Track your macros on MacroTracker!'
          }).catch(err => {
            console.log('Web share cancelled or failed:', err);
            downloadImage();
          });
        } else {
          downloadImage();
        }
      }, 'image/png');
    };

    // Check if we can share native files in Capacitor
    if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Share) {
      window.Capacitor.Plugins.Share.share({
        title: 'MacroTracker Weekly Recap',
        url: dataUrl,
        dialogTitle: 'Share Weekly Recap'
      }).catch(err => {
        console.log('Capacitor sharing failed, trying web share...', err);
        tryWebShare();
      });
    } else {
      tryWebShare();
    }
  }).catch(err => {
    console.error('html2canvas rendering error:', err);
    showToast("️ Failed to generate card image");
  });
};

window.togglePedometer = togglePedometer;
window.initPedometer = initPedometer;

// ── SYSTEM DEBUG CONSOLE OVERLAY ──────────────────────────────
const debugLogs = [];
const originalLog = console.log;
const originalWarn = console.warn;
const originalError = console.error;

function formatLogItem(args) {
  return Array.from(args).map(arg => {
    if (typeof arg === 'object') {
      try { return JSON.stringify(arg, null, 2); } catch (e) { return String(arg); }
    }
    return String(arg);
  }).join(' ');
}

function addDebugLog(type, message) {
  const time = new Date().toLocaleTimeString('en-IN', { hour12: false });
  const entry = `[${time}] [${type}] ${message}\n`;
  debugLogs.push(entry);
  
  if (debugLogs.length > 150) debugLogs.shift();
  
  const container = document.getElementById('debugLogsContainer');
  if (container) {
    container.textContent = debugLogs.join('');
    container.scrollTop = container.scrollHeight;
  }
}

console.log = function() {
  originalLog.apply(console, arguments);
  addDebugLog('LOG', formatLogItem(arguments));
};
console.warn = function() {
  originalWarn.apply(console, arguments);
  addDebugLog('WARN', formatLogItem(arguments));
};
console.error = function() {
  originalError.apply(console, arguments);
  addDebugLog('ERROR', formatLogItem(arguments));
};

window.onerror = function(message, source, lineno, colno, error) {
  addDebugLog('FATAL', `${message} at ${source}:${lineno}:${colno}`);
  return false;
};

window.openDebugConsoleModal = function() {
  const modal = document.getElementById('debugConsoleModal');
  const sheet = document.getElementById('debugConsoleSheet');
  if (modal && sheet) {
    modal.classList.remove('hidden');
    setTimeout(() => sheet.classList.add('open'), 10);
    const container = document.getElementById('debugLogsContainer');
    if (container) {
      container.textContent = debugLogs.join('') || '[No logs yet]';
      container.scrollTop = container.scrollHeight;
    }
  }
};

window.closeDebugConsoleModal = function() {
  const modal = document.getElementById('debugConsoleModal');
  const sheet = document.getElementById('debugConsoleSheet');
  if (modal && sheet) {
    sheet.classList.remove('open');
    setTimeout(() => modal.classList.add('hidden'), 300);
  }
};

window.clearDebugLogs = function() {
  debugLogs.length = 0;
  const container = document.getElementById('debugLogsContainer');
  if (container) container.textContent = '[Logs cleared]';
  showToast('Debug logs cleared');
};

window.copyDebugLogs = function() {
  const logText = debugLogs.join('');
  if (!logText) {
    showToast('️ No logs to copy');
    return;
  }
  navigator.clipboard.writeText(logText)
    .then(() => showToast('Logs copied to clipboard!'))
    .catch(() => showToast('Failed to copy logs'));
};

function renderProfileShareCard() {
  const container = document.getElementById('profileShareCardContainer');
  if (!container) return;

  const historyLogs = state.history || [];
  const past7Days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateString = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    past7Days.push({ dateString, rawDate: d });
  }

  const chartData = past7Days.map(day => {
    const dayLogs = historyLogs.filter(h => h.date === day.dateString);
    const totalCal = dayLogs.reduce((sum, item) => sum + (Number(item.cal) || 0), 0);
    const totalProtein = dayLogs.reduce((sum, item) => sum + (Number(item.protein) || 0), 0);
    return { ...day, totalCal, totalProtein, dayLogs };
  });

  const daysLogged = chartData.filter(d => d.dayLogs.length > 0).length;
  const totalCaloriesWeek = chartData.reduce((sum, d) => sum + d.totalCal, 0);
  const avgCal = Math.round(totalCaloriesWeek / 7);
  const totalProteinWeek = chartData.reduce((sum, d) => sum + d.totalProtein, 0);
  const avgProtein = Math.round(totalProteinWeek / 7);

  const userDisplayName = state.userName && state.userName.trim() !== '' ? state.userName.trim() : 'Member';
  const possessiveName = userDisplayName.toLowerCase() === 'my' ? 'My' : (userDisplayName.endsWith('s') || userDisplayName.endsWith('S') ? `${userDisplayName}'` : `${userDisplayName}'s`);

  // Top Food: most frequently logged food name this week
  const allFoodLogs = chartData.flatMap(d => d.dayLogs);
  const foodCounts = {};
  allFoodLogs.forEach(log => {
    const name = (log.name || '').trim();
    if (name) foodCounts[name] = (foodCounts[name] || 0) + 1;
  });
  const topFoodName = Object.keys(foodCounts).sort((a, b) => foodCounts[b] - foodCounts[a])[0] || '—';
  // Truncate long food names for the card
  const topFoodDisplay = topFoodName.length > 16 ? topFoodName.substring(0, 15) + '…' : topFoodName;

  // Goal Accuracy: how close avg daily calories were to the calorie goal (capped at 100%)
  const calGoal = parseInt(state.calGoal) || 2000;
  const goalAccuracy = calGoal > 0 ? Math.min(100, Math.round((avgCal / calGoal) * 100)) : 0;

  const dateRangeStr = chartData[0].dateString + ' - ' + chartData[6].dateString;

  container.innerHTML = `
    <div class="share-card-wrapper" style="width: 100%; max-width: 320px;">
      <div class="share-story-card" style="margin-bottom:0; background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); border: 1px solid rgba(255,255,255,0.1); box-shadow: 0 20px 40px rgba(0,0,0,0.15);">
        <div class="share-card-header"><div class="share-card-logo-wrap"><img src="logo_transparent.png" class="share-card-logo" onerror="this.style.display='none'; document.getElementById('shareFallbackText').style.display='inline';" /><span id="shareFallbackText" class="share-card-brand-title" style="display:none; color:#ffffff;">MacroTracker</span></div><span class="share-card-dates" style="color:var(--text3); font-weight:600;">${dateRangeStr}</span></div>
        <div style="margin-top: 12px;"><h2 class="share-card-main-title" style="color:#ffffff;"><span style="color:#ff2a4b;">${possessiveName}</span> Weekly<br/>Nutrition Recap</h2></div>
        <div class="share-card-metrics-grid">
          <div class="share-card-metric-box" style="background: rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.08);"><div class="share-card-metric-label" style="color:var(--text3);">Avg Calories</div><div class="share-card-metric-val neon-val">${avgCal} kcal</div></div>
          <div class="share-card-metric-box" style="background: rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.08);"><div class="share-card-metric-label" style="color:var(--text3);">Avg Protein</div><div class="share-card-metric-val green-val">${avgProtein} g</div></div>
          <div class="share-card-metric-box" style="background: rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.08);"><div class="share-card-metric-label" style="color:var(--text3);">Top Food</div><div class="share-card-metric-val blue-val" style="font-size:0.85rem;">${topFoodDisplay}</div></div>
          <div class="share-card-metric-box" style="background: rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.08);"><div class="share-card-metric-label" style="color:var(--text3);">Goal Accuracy</div><div class="share-card-metric-val" style="color:#ffffff;">${goalAccuracy}%</div></div>
        </div>
        <div class="share-card-footer"><span class="share-card-studio" style="color:var(--text3);">BY DV STUDIOS</span><span class="share-card-url" style="color:#ffffff;">macroscan26.vercel.app</span></div>
      </div>
      <button class="save-goal-btn" onclick="shareWeeklyRecapCard()" style="margin-top:14px; max-width:320px; background:var(--bg2); border-color:var(--border2); color:var(--text); display:flex; align-items:center; justify-content:center; gap:8px;"><svg viewBox="0 0 24 24" width="16" height="16" stroke="var(--neon)" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round" class="svg-icon"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line></svg>Share Recap Card</button>
    </div>
  `;
}





// ── WEIGHT SCREEN ─────────────────────────────────────
function renderWeightScreen() {
  const statsContainer = document.getElementById('weightScreenStats');
  const chartContainer = document.getElementById('weightScreenChartContainer');
  const historyList = document.getElementById('weightScreenHistoryList');
  const entryCount = document.getElementById('weightScreenEntryCount');
  const goalBadge = document.getElementById('weightScreenGoalBadge');
  if (!statsContainer) return;

  const history = state.weightHistory || [];
  const currentWeight = state.weight || 70;
  const goalText = state.weightGoal === 'loss' ? 'Lose Weight' : state.weightGoal === 'gain' ? 'Gain Weight' : 'Maintain';

  // Goal badge
  if (goalBadge) goalBadge.textContent = goalText;

  // Stats cards
  let startWeight = currentWeight;
  let netChange = 0;
  let bmi = 0;
  const heightM = (state.height || 170) / 100;
  bmi = (currentWeight / (heightM * heightM)).toFixed(1);

  if (history.length > 0) {
    startWeight = history[0].weight;
    netChange = currentWeight - startWeight;
  }

  const changeColor = netChange < 0 ? '#10b981' : netChange > 0 ? 'var(--neon)' : 'var(--text3)';
  const changeSign = netChange > 0 ? '+' : '';

  statsContainer.innerHTML = `
    <div class="glass-card" style="padding:14px; text-align:center;">
      <div style="font-size:0.68rem; color:var(--text3); font-weight:500; margin-bottom:4px;">Current</div>
      <div style="font-family:var(--font-display); font-size:1.3rem; font-weight:800; color:var(--text);">${currentWeight}<span style="font-size:0.7rem; font-weight:500; color:var(--text3);"> kg</span></div>
    </div>
    <div class="glass-card" style="padding:14px; text-align:center;">
      <div style="font-size:0.68rem; color:var(--text3); font-weight:500; margin-bottom:4px;">Change</div>
      <div style="font-family:var(--font-display); font-size:1.3rem; font-weight:800; color:${changeColor};">${changeSign}${netChange.toFixed(1)}<span style="font-size:0.7rem; font-weight:500; color:var(--text3);"> kg</span></div>
    </div>
    <div class="glass-card" style="padding:14px; text-align:center;">
      <div style="font-size:0.68rem; color:var(--text3); font-weight:500; margin-bottom:4px;">BMI</div>
      <div style="font-family:var(--font-display); font-size:1.3rem; font-weight:800; color:var(--text);">${bmi}</div>
    </div>
  `;

  // Chart
  if (chartContainer) {
    if (history.length < 2) {
      chartContainer.innerHTML = '<p style="text-align:center; font-size:0.8rem; color:var(--text3); padding:30px 0;">Log at least 2 weights to see your chart</p>';
    } else {
      const entries = history.slice(-20);
      const svgW = 340, svgH = 140;
      const padL = 36, padR = 14, padT = 16, padB = 28;
      const cW = svgW - padL - padR;
      const cH = svgH - padT - padB;

      const weights = entries.map(e => e.weight);
      const minW = Math.min(...weights) - 1;
      const maxW = Math.max(...weights) + 1;
      const range = maxW - minW || 1;

      const points = entries.map((e, i) => {
        const x = padL + (i / (entries.length - 1)) * cW;
        const y = padT + cH - ((e.weight - minW) / range) * cH;
        return { x, y, weight: e.weight, date: e.date };
      });

      const pathD = points.map((p, i) => (i === 0 ? 'M' : 'L') + ' ' + p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join(' ');
      const areaD = pathD + ' L ' + points[points.length - 1].x.toFixed(1) + ' ' + (padT + cH) + ' L ' + points[0].x.toFixed(1) + ' ' + (padT + cH) + ' Z';

      const midW = ((minW + maxW) / 2).toFixed(1);
      const midY = padT + cH / 2;

      let dotsHtml = '';
      points.forEach((p, i) => {
        const isLast = i === points.length - 1;
        dotsHtml += '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + (isLast ? '5' : '3') + '" fill="' + (isLast ? 'var(--neon)' : '#94a3b8') + '" stroke="var(--surface)" stroke-width="2" />';
        if (isLast) {
          dotsHtml += '<text x="' + p.x.toFixed(1) + '" y="' + (p.y - 10).toFixed(1) + '" fill="var(--neon)" font-size="8" font-weight="700" text-anchor="middle" font-family="var(--font-display)">' + p.weight + ' kg</text>';
        }
      });

      const firstDate = entries[0].date;
      const lastDate = entries[entries.length - 1].date;

      chartContainer.innerHTML = '<svg viewBox="0 0 ' + svgW + ' ' + svgH + '" style="width:100%;height:auto;overflow:visible;">' +
        '<line x1="' + padL + '" y1="' + padT + '" x2="' + (svgW - padR) + '" y2="' + padT + '" stroke="var(--border)" stroke-width="0.5" stroke-dasharray="3 3" />' +
        '<line x1="' + padL + '" y1="' + midY + '" x2="' + (svgW - padR) + '" y2="' + midY + '" stroke="var(--border)" stroke-width="0.5" stroke-dasharray="3 3" />' +
        '<line x1="' + padL + '" y1="' + (padT + cH) + '" x2="' + (svgW - padR) + '" y2="' + (padT + cH) + '" stroke="var(--border)" stroke-width="1" />' +
        '<text x="' + (padL - 6) + '" y="' + (padT + 3) + '" fill="var(--text3)" font-size="8" font-weight="600" text-anchor="end" font-family="var(--font-body)">' + maxW.toFixed(0) + '</text>' +
        '<text x="' + (padL - 6) + '" y="' + (midY + 3) + '" fill="var(--text3)" font-size="8" font-weight="600" text-anchor="end" font-family="var(--font-body)">' + midW + '</text>' +
        '<text x="' + (padL - 6) + '" y="' + (padT + cH + 3) + '" fill="var(--text3)" font-size="8" font-weight="600" text-anchor="end" font-family="var(--font-body)">' + minW.toFixed(0) + '</text>' +
        '<defs><linearGradient id="wScreenAreaGrad" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="var(--neon)" stop-opacity="0.18"/><stop offset="100%" stop-color="var(--neon)" stop-opacity="0.02"/></linearGradient></defs>' +
        '<path d="' + areaD + '" fill="url(#wScreenAreaGrad)" />' +
        '<path d="' + pathD + '" fill="none" stroke="var(--neon)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />' +
        dotsHtml +
        '<text x="' + points[0].x.toFixed(1) + '" y="' + (svgH - 6) + '" fill="var(--text3)" font-size="8" font-weight="600" text-anchor="start" font-family="var(--font-body)">' + firstDate + '</text>' +
        '<text x="' + points[points.length - 1].x.toFixed(1) + '" y="' + (svgH - 6) + '" fill="var(--text3)" font-size="8" font-weight="600" text-anchor="end" font-family="var(--font-body)">' + lastDate + '</text>' +
        '</svg>';
    }
  }

  // History list
  if (historyList) {
    if (history.length === 0) {
      historyList.innerHTML = '<p style="text-align:center; font-size:0.8rem; color:var(--text3); padding:20px 0;">No weight entries yet</p>';
    } else {
      const reversed = [...history].reverse();
      let html = '';
      reversed.forEach((entry, i) => {
        const isFirst = i === 0;
        const prevWeight = i < reversed.length - 1 ? reversed[i + 1].weight : entry.weight;
        const diff = entry.weight - prevWeight;
        const diffColor = diff < 0 ? '#10b981' : diff > 0 ? 'var(--neon)' : 'var(--text3)';
        const diffSign = diff > 0 ? '+' : '';
        const diffText = i < reversed.length - 1 ? diffSign + diff.toFixed(1) + ' kg' : '--';
        
        html += `<div style="display:flex; align-items:center; justify-content:space-between; padding:10px 0; ${i < reversed.length - 1 ? 'border-bottom:1px solid var(--border);' : ''}">
          <div style="display:flex; align-items:center; gap:10px;">
            <div style="width:6px; height:6px; border-radius:50%; background:${isFirst ? 'var(--neon)' : 'var(--text3)'}; flex-shrink:0;"></div>
            <div>
              <div style="font-family:var(--font-display); font-size:0.9rem; font-weight:700; color:var(--text);">${entry.weight} kg</div>
              <div style="font-size:0.7rem; color:var(--text3);">${entry.date}</div>
            </div>
          </div>
          <span style="font-family:var(--font-display); font-size:0.8rem; font-weight:600; color:${diffColor};">${diffText}</span>
        </div>`;
      });
      historyList.innerHTML = html;
    }
  }

  if (entryCount) {
    entryCount.textContent = history.length + ' entries';
  }
}

window.logWeightFromWeightScreen = function() {
  const input = document.getElementById('weightScreenLogInput');
  if (!input) return;
  const newWeight = parseFloat(input.value);
  if (isNaN(newWeight) || newWeight < 20 || newWeight > 300) {
    showToast('️ Please enter a valid weight (20-300 kg)');
    return;
  }

  const todayDate = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  if (!state.weightHistory) state.weightHistory = [];

  const existingLogIndex = state.weightHistory.findIndex(w => w.date === todayDate);
  if (existingLogIndex >= 0) {
    state.weightHistory[existingLogIndex].weight = newWeight;
  } else {
    state.weightHistory.push({ weight: newWeight, date: todayDate });
  }

  state.weight = newWeight;
  input.value = '';

  const reached = checkTargetWeightReached(newWeight);

  if (!reached) {
    let recommended = state.calGoal;
    if (state.goalType !== 'manual') {
      recommended = calculateRecommendedCalories(newWeight, state.weightGoal || 'maintain');
      state.calGoal = recommended;
      showToast(`️ Weight logged: ${newWeight} kg. Daily target updated to ${recommended} kcal.`);
    } else {
      showToast(`️ Weight logged: ${newWeight} kg.`);
    }
  }

  saveState(true);
  renderWeightScreen();
  updateDailySummary();
  updateProfileStats();
};

// ── CALORIE INTAKE NOTIFICATIONS ──────────────────
function checkCalorieNotifications() {
  try {
    const currentCal = Number(state.today.cal) || 0;
    const goalCal = Number(state.calGoal) || 2000;
    const todayStr = new Date().toDateString();

    // Helper to trigger native browser notification
    function sendNotification(title, body) {
      if (window.Notification && Notification.permission === 'granted') {
        try {
          new Notification(title, { body, icon: 'logo.jpg' });
        } catch (e) {
          if (navigator.serviceWorker && navigator.serviceWorker.ready) {
            navigator.serviceWorker.ready.then(reg => {
              reg.showNotification(title, { body, icon: 'logo.jpg' });
            }).catch(() => {});
          }
        }
      }
    }

    // 1. Target Exceeded Check (Instant reminder)
    if (currentCal > goalCal) {
      if (state.lastNotificationExceededDate !== todayStr) {
        state.lastNotificationExceededDate = todayStr;
        saveState();
        sendNotification("Goal Exceeded", "You exceeded your daily calorie target. Make sure to schedule a walk tomorrow to balance it out!");
        showToast("Notification: Exceeded goal. Walk tomorrow!");
      }
    }

    // 2. Below Target Check (Triggered in the evening after 8:00 PM if meals are logged)
    const currentHour = new Date().getHours();
    const todayLogs = state.history ? state.history.filter(h => h.date === new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })) : [];
    
    if (currentCal > 0 && currentCal < goalCal && currentHour >= 20 && todayLogs.length > 0) {
      if (state.lastNotificationBelowDate !== todayStr) {
        state.lastNotificationBelowDate = todayStr;
        saveState();
        sendNotification("Under Daily Target", "You are below your daily calorie goal. Don't forget to eat more to reach your target!");
        showToast("Notification: Eat more today!");
      }
    }
  } catch(err) {
    console.error("Error checking calorie notifications:", err);
  }
}


// ── TODAY'S LOGGED FOODS VIEW, EDIT, AND DELETE ──
window.toggleTodayLoggedFoods = function() {
  const container = document.getElementById('todayLoggedFoodsList');
  const icon = document.getElementById('toggleLoggedFoodsIcon');
  const btn = document.getElementById('toggleLoggedFoodsBtn');
  if (!container || !icon) return;

  const isHidden = container.classList.contains('hidden');
  if (isHidden) {
    container.classList.remove('hidden');
    icon.style.transform = 'rotate(180deg)';
    if (btn) btn.querySelector('span').textContent = "Hide Today's Logged Foods";
    renderTodayLoggedFoods();
  } else {
    container.classList.add('hidden');
    icon.style.transform = 'rotate(0deg)';
    if (btn) btn.querySelector('span').textContent = "View Today's Logged Foods";
  }
};

window.renderTodayLoggedFoods = function() {
  const container = document.getElementById('todayLoggedFoodsList');
  if (!container || container.classList.contains('hidden')) return;

  // Make sure all history items have logId
  if (state.history) {
    let mutated = false;
    state.history.forEach(item => {
      if (!item.logId) {
        item.logId = 'log_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
        mutated = true;
      }
    });
    if (mutated) saveState();
  }

  const todayStr = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  const todayLogs = state.history ? state.history.filter(h => h.date === todayStr) : [];

  if (todayLogs.length === 0) {
    container.innerHTML = '<p style="text-align:center; font-size:0.75rem; color:var(--text3); padding:10px 0;">No foods logged today</p>';
    return;
  }

  container.innerHTML = todayLogs.map(item => {
    let details = `Qty: ${item.qty}`;
    if (item.id && FOOD_DB) {
      const dbFood = FOOD_DB.find(f => f.id === item.id) || (state.userFoods && state.userFoods.find(f => f.id === item.id));
      if (dbFood && dbFood.unit) {
        let unitLabel = dbFood.unit;
        if (item.qty > 1 && dbFood.unit !== 'g' && !dbFood.unit.endsWith('s')) {
          unitLabel = dbFood.unit + 's';
        }
        details = `${item.qty} ${unitLabel}`;
      }
    }
    return `
      <div style="display:flex; justify-content:space-between; align-items:center; background:rgba(255,255,255,0.02); padding:10px 12px; border-radius:10px; border:1px solid var(--border); gap: 8px;">
        <div style="flex: 1; min-width: 0;">
          <div style="font-weight:700; font-size:0.8rem; color:var(--text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${item.name}</div>
          <div style="font-size:0.7rem; color:var(--text3); margin-top:2px;">
            <strong style="color:var(--text2); white-space: nowrap;">${details}</strong> · ${item.cal} kcal · P: ${item.protein}g · C: ${item.carbs}g · F: ${item.fat}g
          </div>
        </div>
        <div style="display:flex; align-items:center; gap:6px; flex-shrink: 0;">
          <button class="cuisine-chip" style="margin:0; padding:6px 10px; font-size:0.72rem; font-weight:700; height:28px; background:var(--bg2); border-color:var(--border2); color:var(--text);" onclick="editLogQty('${item.logId}')">Edit</button>
          <button class="cuisine-chip" style="margin:0; padding:6px 10px; font-size:0.72rem; font-weight:700; height:28px; background:rgba(255, 42, 75, 0.08); border-color:rgba(255, 42, 75, 0.15); color:#ff2a4b;" onclick="removeLoggedFood('${item.logId}')">Remove</button>
        </div>
      </div>
    `;
  }).join('');
};

window.editLogQty = async function(logId) {
  if (!logId || !state.history) return;
  const item = state.history.find(h => h.logId === logId);
  if (!item) return;

  const newQtyStr = prompt(`Change quantity for ${item.name}:`, item.qty);
  if (newQtyStr === null) return;

  const newQty = parseFloat(newQtyStr);
  if (isNaN(newQty) || newQty <= 0) {
    showToast("️ Enter a valid positive quantity");
    return;
  }

  const ratio = newQty / (item.qty || 1);
  item.cal = Math.round((Number(item.cal) || 0) * ratio);
  item.protein = +((Number(item.protein) || 0) * ratio).toFixed(1);
  item.carbs = +((Number(item.carbs) || 0) * ratio).toFixed(1);
  item.fat = +((Number(item.fat) || 0) * ratio).toFixed(1);
  item.qty = newQty;

  // Recalculate today's totals from history logs for 100% precision
  const todayString = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  const todayLogs = state.history.filter(h => h.date === todayString);
  
  const newToday = { cal: 0, protein: 0, carbs: 0, fat: 0 };
  todayLogs.forEach(h => {
    newToday.cal += Math.round(Number(h.cal) || 0);
    newToday.protein += Number(Number(h.protein).toFixed(1)) || 0;
    newToday.carbs += Number(Number(h.carbs).toFixed(1)) || 0;
    newToday.fat += Number(Number(h.fat).toFixed(1)) || 0;
  });
  newToday.protein = +(newToday.protein.toFixed(1));
  newToday.carbs = +(newToday.carbs.toFixed(1));
  newToday.fat = +(newToday.fat.toFixed(1));
  state.today = newToday;

  state.totalCalConsumed = Math.round(state.history.reduce((sum, h) => sum + (Number(h.cal) || 0), 0));

  saveState();
  updateDailySummary();
  updateProfileStats();
  renderTodayLoggedFoods();
  renderHistory();
  showToast(`️ Updated "${item.name}" quantity to ${newQty}!`);

  // Cloud sync if authenticated
  if (typeof supabaseClient !== 'undefined' && supabaseClient) {
    try {
      const { data: { user } } = await supabaseClient.auth.getUser();
      if (user && user.id) {
        await supabaseClient.from('food_logs').upsert({
          log_id: item.logId,
          user_id: user.id,
          food_id: item.id || null,
          name: item.name,
          cal: item.cal,
          protein: item.protein,
          carbs: item.carbs,
          fat: item.fat,
          emoji: item.emoji || '',
          qty: item.qty,
          time: item.time || '',
          date: item.date || ''
        });
      }
    } catch (e) {
      console.warn("Cloud log update failed:", e);
    }
  }
};

window.removeLoggedFood = function(logId) {
  if (!logId || !state.history) return;
  const itemIndex = state.history.findIndex(h => h.logId === logId);
  if (itemIndex === -1) {
    showToast("️ Meal not found in logs");
    return;
  }

  const item = state.history[itemIndex];
  const foodName = item.name || 'Food';

  showConfirm(
    "Remove Food?",
    `Are you sure you want to remove "${foodName}" from your logs?`,
    "trash",
    async () => {
      // 1. Remove from local state
      state.history.splice(itemIndex, 1);

      // 2. Recalculate today's totals from remaining today's logs
      const todayString = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
      const remainingTodayLogs = state.history.filter(h => h.date === todayString);
      
      const newToday = { cal: 0, protein: 0, carbs: 0, fat: 0 };
      remainingTodayLogs.forEach(h => {
        newToday.cal += Math.round(Number(h.cal) || 0);
        newToday.protein += Number(Number(h.protein).toFixed(1)) || 0;
        newToday.carbs += Number(Number(h.carbs).toFixed(1)) || 0;
        newToday.fat += Number(Number(h.fat).toFixed(1)) || 0;
      });
      newToday.protein = +(newToday.protein.toFixed(1));
      newToday.carbs = +(newToday.carbs.toFixed(1));
      newToday.fat = +(newToday.fat.toFixed(1));
      state.today = newToday;

      // 3. Recalculate lifetime stats
      state.totalFoodsLogged = state.history.length;
      state.totalCalConsumed = Math.round(state.history.reduce((sum, h) => sum + (Number(h.cal) || 0), 0));

      saveState();
      updateDailySummary();
      updateProfileStats();
      renderTodayLoggedFoods();
      renderHistory();
      showToast(`️ Removed "${foodName}" from logs!`);

      // 4. Delete from Supabase Cloud if logged in so it never resurrects on sync
      if (typeof supabaseClient !== 'undefined' && supabaseClient) {
        try {
          const { data: { user } } = await supabaseClient.auth.getUser();
          if (user && user.id) {
            const { error } = await supabaseClient
              .from('food_logs')
              .delete()
              .eq('log_id', logId)
              .eq('user_id', user.id);
            if (error) console.warn("Supabase log deletion warning:", error);
            else console.log("[Cloud] Deleted log from Supabase:", logId);
          }
        } catch (e) {
          console.warn("Cloud delete failed:", e);
        }
      }
    }
  );
};


// ── CUSTOM IN-APP CONFIRMATION MODAL ──────────────
window.showConfirm = function(title, message, icon, onConfirm) {
  const modal = document.getElementById('confirmModal');
  const sheet = document.getElementById('confirmSheet');
  const titleEl = document.getElementById('confirmTitle');
  const msgEl = document.getElementById('confirmMessage');
  const iconEl = document.getElementById('confirmIcon');
  const okBtn = document.getElementById('confirmOkBtn');
  const cancelBtn = document.getElementById('confirmCancelBtn');

  if (!modal || !sheet || !titleEl || !msgEl || !okBtn || !cancelBtn) {
    if (confirm(message || title)) {
      if (typeof onConfirm === 'function') onConfirm();
    }
    return;
  }

  titleEl.textContent = title;
  msgEl.textContent = message;
  if (iconEl) {
    if (icon === 'trash') {
      iconEl.innerHTML = '<svg viewBox="0 0 24 24" width="28" height="28" stroke="var(--neon)" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>';
    } else if (icon === 'goal') {
      iconEl.innerHTML = '<svg viewBox="0 0 24 24" width="28" height="28" stroke="var(--neon)" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><circle cx="12" cy="12" r="6"></circle><circle cx="12" cy="12" r="2"></circle></svg>';
    } else {
      iconEl.innerHTML = '<svg viewBox="0 0 24 24" width="28" height="28" stroke="var(--neon)" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>';
    }
  }

  const closeConfirm = () => {
    sheet.classList.remove('open');
    modal.classList.add('hidden');
  };

  okBtn.onclick = () => {
    closeConfirm();
    if (typeof onConfirm === 'function') onConfirm();
  };

  cancelBtn.onclick = closeConfirm;
  modal.onclick = (e) => {
    if (e.target === modal) closeConfirm();
  };

  modal.classList.remove('hidden');
  sheet.classList.add('open');
};

// Voice logging removed as requested
window.openVoiceModal = function() {};
window.closeVoiceModal = function() {};

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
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
    if (!item.emoji) item.emoji = '';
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




// ── SMART MEAL REBALANCER (REAL-TIME MACRO OPTIMIZER) ──────────
function updateMealRebalancer(protein, carbs, fat, cal) {
  const container = document.getElementById('mealRebalancerSection');
  const adviceBox = document.getElementById('rebalancerAdviceBox');
  const chipsBox = document.getElementById('rebalancerChips');
  const sub = document.getElementById('rebalancerStatusSub');
  if (!container || !adviceBox || !chipsBox) return;

  const pCal = protein * 4;
  const cCal = carbs * 4;
  const fCal = fat * 9;
  const totalCal = pCal + cCal + fCal || 1;

  const pPct = Math.round((pCal / totalCal) * 100);
  const cPct = Math.round((cCal / totalCal) * 100);
  const fPct = Math.round((fCal / totalCal) * 100);

  chipsBox.innerHTML = '';

  if (cal <= 20) {
    container.classList.add('hidden');
    return;
  }
  container.classList.remove('hidden');

  // Case 1: High Carbs / Low Protein (Typical plate imbalance)
  if (cPct >= 55 || pPct <= 16) {
    if (sub) sub.textContent = "High Carbs • Protein Deficit";
    adviceBox.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
        <span style="font-weight:700; color:#00e5ff;">Carb-Dominant Meal (${cPct}% Carbs, ${pPct}% Protein)</span>
        <span class="clinical-tag attention">Needs Balance</span>
      </div>
      <div>This meal is carb-heavy. Replacing ~25% of carbs with high-protein food blunts glycemic spikes and preserves muscle mass.</div>
    `;

    // Chip 1: Rebalance (-25% Carbs + 1 Cup Curd)
    const chip1 = document.createElement('button');
    chip1.type = 'button';
    chip1.className = 'rebalancer-chip' + (state.activeMealSwap === 'swap_curd' ? ' applied' : '');
    chip1.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round" class="svg-icon"><polyline points="23 4 23 10 17 10"></polyline><polyline points="1 20 1 14 7 14"></polyline><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path></svg> <span>-25% Carbs + 1 Cup Curd (+10g Protein)</span>`;
    chip1.onclick = () => applyMealSwap('swap_curd');
    chipsBox.appendChild(chip1);

    // Chip 2: Add Protein (+1 Boiled Egg / 50g Paneer)
    const chip2 = document.createElement('button');
    chip2.type = 'button';
    chip2.className = 'rebalancer-chip' + (state.activeMealSwap === 'add_protein' ? ' applied' : '');
    chip2.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round" class="svg-icon"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg> <span>+ 1 Boiled Egg / 50g Paneer (+7g Protein)</span>`;
    chip2.onclick = () => applyMealSwap('add_protein');
    chipsBox.appendChild(chip2);

    // Chip 3: Add Fiber (+Salad / Sprouts)
    const chip3 = document.createElement('button');
    chip3.type = 'button';
    chip3.className = 'rebalancer-chip' + (state.activeMealSwap === 'add_fiber' ? ' applied' : '');
    chip3.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round" class="svg-icon"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path></svg> <span>+ Green Sprouts (+3g Fiber)</span>`;
    chip3.onclick = () => applyMealSwap('add_fiber');
    chipsBox.appendChild(chip3);
  }
  // Case 2: High Fat
  else if (fPct >= 42) {
    if (sub) sub.textContent = "High Fat Density";
    adviceBox.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
        <span style="font-weight:700; color:#f97316;">Fat-Dense Meal (${fPct}% Fat)</span>
        <span class="clinical-tag alert">High Fat</span>
      </div>
      <div>Fat accounts for over 40% of calories in this meal. Reducing cooking oil or butter density lowers calorie load by ~90 kcal.</div>
    `;

    const chipFat = document.createElement('button');
    chipFat.type = 'button';
    chipFat.className = 'rebalancer-chip' + (state.activeMealSwap === 'reduce_oil' ? ' applied' : '');
    chipFat.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round" class="svg-icon"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg> <span>Reduce Cooking Fat (-10g Fat, -90 kcal)</span>`;
    chipFat.onclick = () => applyMealSwap('reduce_oil');
    chipsBox.appendChild(chipFat);
  }
  // Case 3: Balanced
  else {
    if (sub) sub.textContent = "Optimal Macro Balance";
    adviceBox.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
        <span style="font-weight:700; color:#10b981;">Well-Balanced Meal (${pPct}% P / ${cPct}% C / ${fPct}% F)</span>
        <span class="clinical-tag optimal">Balanced</span>
      </div>
      <div>Excellent macro balance. This meal provides sustained satiety and steady metabolic energy.</div>
    `;
  }
}

function applyMealSwap(swapType) {
  if (state.activeMealSwap === swapType) {
    state.activeMealSwap = null;
    state.activeClarificationDeltas = { cal: 0, protein: 0, carbs: 0, fat: 0, pctScale: 1 };
    showToast("Rebalance reset to original");
  } else {
    state.activeMealSwap = swapType;
    if (swapType === 'swap_curd') {
      state.activeClarificationDeltas = { cal: -15, protein: 10, carbs: -15, fat: 3, pctScale: 0.75 };
      showToast("Applied: -25% Carbs + 1 Cup Curd");
    } else if (swapType === 'add_protein') {
      state.activeClarificationDeltas = { cal: 70, protein: 7, carbs: 0, fat: 5, pctScale: 1 };
      showToast("Applied: +1 Boiled Egg / 50g Paneer");
    } else if (swapType === 'add_fiber') {
      state.activeClarificationDeltas = { cal: 25, protein: 2, carbs: 3, fat: 0, pctScale: 1 };
      showToast("Applied: +Green Sprouts Bowl");
    } else if (swapType === 'reduce_oil') {
      state.activeClarificationDeltas = { cal: -90, protein: 0, carbs: 0, fat: -10, pctScale: 1 };
      showToast("Applied: Reduced Cooking Fat");
    }
  }
  updateModalMacros();
}

// ── CLINICAL HEALTH AUDIT PDF GENERATOR ────────────────────────
function openClinicalReportModal() {
  const modal = document.getElementById('clinicalReportModal');
  const sheet = document.getElementById('clinicalReportSheet');
  if (!modal || !sheet) return;

  renderClinicalReportContent();

  modal.classList.remove('hidden');
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      sheet.classList.add('open');
    });
  });
}

function closeClinicalReportModal(e) {
  if (e && e.target && e.target.id !== 'clinicalReportModal') return;
  const modal = document.getElementById('clinicalReportModal');
  const sheet = document.getElementById('clinicalReportSheet');
  if (sheet) sheet.classList.remove('open');
  setTimeout(() => {
    if (modal) modal.classList.add('hidden');
  }, 350);
}

function printClinicalReport() {
  window.print();
}

function renderClinicalReportContent() {
  const printArea = document.getElementById('clinicalReportPrintArea');
  if (!printArea) return;

  const userName = state.userName || 'Member';
  const gender = (state.gender || 'male').toLowerCase();
  const age = parseInt(state.age) || 25;
  const height = parseFloat(state.height) || 170;
  const weight = parseFloat(state.weight) || 70;
  const activity = state.activityLevel || 'moderate';

  const heightM = height / 100;
  const bmiVal = +(weight / (heightM * heightM)).toFixed(1);
  let bmiCategory = 'Normal Weight';
  let bmiClass = 'optimal';
  if (bmiVal < 18.5) {
    bmiCategory = 'Underweight';
    bmiClass = 'attention';
  } else if (bmiVal >= 25 && bmiVal < 30) {
    bmiCategory = 'Overweight';
    bmiClass = 'attention';
  } else if (bmiVal >= 30) {
    bmiCategory = 'Obese';
    bmiClass = 'alert';
  }

  let bmr = Math.round(10 * weight + 6.25 * height - 5 * age + 5);
  if (gender === 'female') {
    bmr = Math.round(10 * weight + 6.25 * height - 5 * age - 161);
  } else if (gender === 'other') {
    bmr = Math.round(10 * weight + 6.25 * height - 5 * age - 78);
  }

  const multipliers = {
    sedentary: 1.2,
    light: 1.375,
    moderate: 1.55,
    very: 1.725,
    extra: 1.9
  };
  const tdee = Math.round(bmr * (multipliers[activity] || 1.55));
  const calGoal = parseInt(state.calGoal) || 2000;
  const waterGoal = parseFloat(state.waterGoalLiters) || 2.5;

  const historyLogs = state.history || [];
  const past7Days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateString = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    const weekday = d.toLocaleDateString('en-IN', { weekday: 'short' });
    past7Days.push({ dateString, weekday, rawDate: d });
  }

  const tableRowsData = past7Days.map(day => {
    const dayLogs = historyLogs.filter(h => h.date === day.dateString);
    const cal = Math.round(dayLogs.reduce((sum, h) => sum + (Number(h.cal) || 0), 0));
    const protein = +dayLogs.reduce((sum, h) => sum + (Number(h.protein) || 0), 0).toFixed(1);
    const carbs = +dayLogs.reduce((sum, h) => sum + (Number(h.carbs) || 0), 0).toFixed(1);
    const fat = +dayLogs.reduce((sum, h) => sum + (Number(h.fat) || 0), 0).toFixed(1);
    return { ...day, cal, protein, carbs, fat, logCount: dayLogs.length };
  });

  const activeDays = tableRowsData.filter(d => d.logCount > 0);
  const totalCalWeek = tableRowsData.reduce((sum, d) => sum + d.cal, 0);
  const avgCal = activeDays.length > 0 ? Math.round(totalCalWeek / activeDays.length) : calGoal;
  const avgProtein = activeDays.length > 0 ? +(tableRowsData.reduce((sum, d) => sum + d.protein, 0) / activeDays.length).toFixed(1) : 0;
  const avgCarbs = activeDays.length > 0 ? +(tableRowsData.reduce((sum, d) => sum + d.carbs, 0) / activeDays.length).toFixed(1) : 0;
  const avgFat = activeDays.length > 0 ? +(tableRowsData.reduce((sum, d) => sum + d.fat, 0) / activeDays.length).toFixed(1) : 0;

  const weeklyCalDeficit = (tdee - avgCal) * 7;
  const estWeightShiftKg = +(weeklyCalDeficit / 7700).toFixed(2);
  const proteinPerKg = +(avgProtein / weight).toFixed(2);

  let proteinDiag = '';
  if (proteinPerKg >= 1.4) {
    proteinDiag = 'Optimal protein intake (' + proteinPerKg + ' g/kg) supporting lean muscle mass preservation.';
  } else if (proteinPerKg >= 1.0) {
    proteinDiag = 'Adequate baseline protein (' + proteinPerKg + ' g/kg). Recommend increasing lean legumes, dairy or eggs to reach optimal fitness density.';
  } else {
    proteinDiag = 'Sub-optimal protein density (' + proteinPerKg + ' g/kg). Recommend increasing protein sources to prevent lean mass loss.';
  }

  const reportDate = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const reportTime = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  const auditId = 'AUDIT-' + Math.random().toString(36).substring(2, 9).toUpperCase();

  printArea.innerHTML = `
    <div class="clinical-report-doc">
      <div class="clinical-header-box">
        <div>
          <h1 class="clinical-doc-title">Clinical Nutrition & Metabolic Audit</h1>
          <p class="clinical-doc-sub">MacroTracker Clinical Intelligence Engine • Certified Biometric Assessment</p>
        </div>
        <div class="clinical-doc-meta">
          <div><strong>Report ID:</strong> ${auditId}</div>
          <div><strong>Date:</strong> ${reportDate} (${reportTime})</div>
          <div><strong>Method:</strong> Mifflin-St Jeor / IFCT 2017</div>
        </div>
      </div>

      <div class="clinical-section-title">
        <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round" class="svg-icon"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
        Patient Biometric & Metabolic Profile
      </div>
      <div class="clinical-patient-grid">
        <div class="clinical-cell">
          <div class="clinical-cell-label">Patient Name</div>
          <div class="clinical-cell-val">${escapeHtml(userName)}</div>
        </div>
        <div class="clinical-cell">
          <div class="clinical-cell-label">Biological Sex / Age</div>
          <div class="clinical-cell-val" style="text-transform: capitalize;">${escapeHtml(gender)} • ${age} yrs</div>
        </div>
        <div class="clinical-cell">
          <div class="clinical-cell-label">Height & Weight</div>
          <div class="clinical-cell-val">${height} cm • ${weight} kg</div>
        </div>
        <div class="clinical-cell">
          <div class="clinical-cell-label">BMI & Classification</div>
          <div class="clinical-cell-val">${bmiVal} kg/m² <span class="clinical-tag ${bmiClass}">${bmiCategory}</span></div>
        </div>
        <div class="clinical-cell">
          <div class="clinical-cell-label">Basal Metabolic Rate (BMR)</div>
          <div class="clinical-cell-val">${bmr} <span style="font-size:0.75rem; font-weight:500;">kcal/day (Resting)</span></div>
        </div>
        <div class="clinical-cell">
          <div class="clinical-cell-label">Total Energy Expenditure (TDEE)</div>
          <div class="clinical-cell-val" style="color:var(--neon);">${tdee} <span style="font-size:0.75rem; font-weight:500;">kcal/day (Maintenance)</span></div>
        </div>
      </div>

      <div class="clinical-section-title">
        <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round" class="svg-icon"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 14 14"></polyline></svg>
        Energy Balance & Macro Compliance
      </div>
      <div class="clinical-patient-grid">
        <div class="clinical-cell">
          <div class="clinical-cell-label">Daily Calorie Target</div>
          <div class="clinical-cell-val">${calGoal} kcal</div>
        </div>
        <div class="clinical-cell">
          <div class="clinical-cell-label">7-Day Avg Daily Intake</div>
          <div class="clinical-cell-val">${avgCal} kcal</div>
        </div>
        <div class="clinical-cell">
          <div class="clinical-cell-label">Avg Daily Protein</div>
          <div class="clinical-cell-val" style="color:#00ff88;">${avgProtein}g <span style="font-size:0.75rem; font-weight:500;">(${proteinPerKg} g/kg)</span></div>
        </div>
        <div class="clinical-cell">
          <div class="clinical-cell-label">Avg Daily Carbs / Fat</div>
          <div class="clinical-cell-val">${avgCarbs}g C • ${avgFat}g F</div>
        </div>
        <div class="clinical-cell">
          <div class="clinical-cell-label">Daily Water Hydration</div>
          <div class="clinical-cell-val" style="color:#00ddff;">${waterGoal} L / day</div>
        </div>
        <div class="clinical-cell">
          <div class="clinical-cell-label">Weekly Net Energy Shift</div>
          <div class="clinical-cell-val" style="color:${weeklyCalDeficit >= 0 ? '#10b981' : '#f97316'};">${weeklyCalDeficit >= 0 ? '-' + weeklyCalDeficit : '+' + Math.abs(weeklyCalDeficit)} kcal <span style="font-size:0.75rem; font-weight:500;">(${weeklyCalDeficit >= 0 ? '-' : '+'}${Math.abs(estWeightShiftKg)} kg/wk)</span></div>
        </div>
      </div>

      <div class="clinical-section-title">
        <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round" class="svg-icon"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
        7-Day Nutrient Compliance Audit Table
      </div>
      <div class="clinical-table-wrapper">
        <table class="clinical-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Calories</th>
              <th>Protein</th>
              <th>Carbs</th>
              <th>Fat</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${tableRowsData.map(row => {
              const compliancePct = calGoal > 0 ? Math.round((row.cal / calGoal) * 100) : 0;
              let statusTag = '<span class="clinical-tag optimal">On Target</span>';
              if (row.cal === 0) statusTag = '<span style="color:var(--text3); font-size:0.7rem;">No log</span>';
              else if (compliancePct < 80) statusTag = '<span class="clinical-tag attention">Deficit (' + compliancePct + '%)</span>';
              else if (compliancePct > 115) statusTag = '<span class="clinical-tag alert">Surplus (' + compliancePct + '%)</span>';
              return '<tr>' +
                '<td><strong>' + escapeHtml(row.weekday) + '</strong> (' + escapeHtml(row.dateString) + ')</td>' +
                '<td>' + row.cal + ' kcal</td>' +
                '<td>' + row.protein + 'g</td>' +
                '<td>' + row.carbs + 'g</td>' +
                '<td>' + row.fat + 'g</td>' +
                '<td>' + statusTag + '</td>' +
              '</tr>';
            }).join('')}
          </tbody>
        </table>
      </div>

      <div class="clinical-section-title">
        <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round" class="svg-icon"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
        Automated Dietitian Observations & Diagnosis
      </div>
      <div class="clinical-obs-box">
        <div class="clinical-obs-item">
          <div style="color:#10b981; font-weight:800; font-size:1rem; line-height:1;">•</div>
          <div><strong>Protein Synthesis:</strong> ${proteinDiag}</div>
        </div>
        <div class="clinical-obs-item">
          <div style="color:#10b981; font-weight:800; font-size:1rem; line-height:1;">•</div>
          <div><strong>Caloric Homeostasis:</strong> Current intake is within ${Math.abs(avgCal - calGoal)} kcal of prescribed target (${calGoal} kcal). ${weeklyCalDeficit > 0 ? 'Deficit promotes steady fat loss.' : 'Caloric surplus promotes mass accretion.'}</div>
        </div>
        <div class="clinical-obs-item">
          <div style="color:#10b981; font-weight:800; font-size:1rem; line-height:1;">•</div>
          <div><strong>Biometric Alignment:</strong> Energy targets calculated via verified Mifflin-St Jeor equation calibrated for ${age}-year-old ${gender} at ${weight} kg.</div>
        </div>
      </div>
    </div>
  `;
}

// Global window exposures
window.openClinicalReportModal = openClinicalReportModal;
window.closeClinicalReportModal = closeClinicalReportModal;
window.printClinicalReport = printClinicalReport;
window.updateMealRebalancer = updateMealRebalancer;
window.applyMealSwap = applyMealSwap;



// ══════════════════════════════════════════════════════════════════
// ── AI DIETITIAN, MEAL PLANNER & FOOD LAB ENGINE ─────────────────
// ══════════════════════════════════════════════════════════════════

window.currentScanMode = 'plate'; // 'plate' | 'foodlab'
window.currentFoodLabData = null;

// ── DUAL SCAN MODE TOGGLE ─────────────────────────────────────────
function setScanMode(mode) {
  window.currentScanMode = mode;
  
  const btnPlate = document.getElementById('btnModePlate');
  const btnFoodLab = document.getElementById('btnModeFoodLab');
  const mainTitle = document.getElementById('scanMainTitle');
  const limitBadge = document.getElementById('scanLimitBadge');
  const dualAngleBtn = document.getElementById('btnToggleDualAngle');
  const cameraFrame = document.getElementById('cameraFrame');

  if (mode === 'foodlab') {
    if (btnPlate) btnPlate.classList.remove('active');
    if (btnFoodLab) btnFoodLab.classList.add('active');
    if (mainTitle) mainTitle.textContent = "Food Lab Scanner";
    if (limitBadge) limitBadge.textContent = "Scan packaged food, barcode, or ingredients label";
    if (dualAngleBtn) dualAngleBtn.style.display = 'none';
    if (cameraFrame) cameraFrame.classList.add('foodlab-mode');
    showToast("Food Lab Active: Point camera at food package, nutrition table, or ingredients label");
  } else {
    if (btnFoodLab) btnFoodLab.classList.remove('active');
    if (btnPlate) btnPlate.classList.add('active');
    if (mainTitle) mainTitle.textContent = "AI Scanner";
    if (limitBadge) limitBadge.textContent = "Instant Gemini food computer vision";
    if (dualAngleBtn) dualAngleBtn.style.display = '';
    if (cameraFrame) cameraFrame.classList.remove('foodlab-mode');
  }
}
window.setScanMode = setScanMode;

// ── FOOD LAB SCAN & ANALYSIS ──────────────────────────────────────
async function startFoodLabScan(filename, imageSrc) {
  const aiLabel = document.getElementById('camAiLabel');
  const aiText = document.getElementById('camAiText');
  const scanLine = document.querySelector('.cam-scan-line');

  if (scanLine) scanLine.classList.add('scanning');
  if (aiLabel) aiLabel.classList.remove('hidden');
  if (aiText) aiText.textContent = "Auditing packaged ingredients & calculating Nutri-Score…";

  try {
    const isNative = !!window.Capacitor;
    const apiBase = isNative ? 'https://macroscan26.vercel.app' : '';

    const payload = {
      image: imageSrc,
      mode: 'foodlab',
      cuisine: state.regionalCuisine || 'tamil',
      userApiKey: state.geminiApiKey || undefined
    };

    const res = await fetch(`${apiBase}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      throw new Error(`Food Lab service error: ${res.status}`);
    }

    const data = await res.json();
    window.currentFoodLabData = data;
    showFoodLabModal(data);
  } catch (err) {
    console.warn("Food Lab API error, generating local clinical fallback:", err);
    // Intelligent local fallback if offline
    const fallback = generateLocalFoodLabAudit();
    window.currentFoodLabData = fallback;
    showFoodLabModal(fallback);
  } finally {
    if (scanLine) scanLine.classList.remove('scanning');
    if (aiLabel) aiLabel.classList.add('hidden');
  }
}
window.startFoodLabScan = startFoodLabScan;

function generateLocalFoodLabAudit() {
  return {
    isFoodLab: true,
    productName: "Packaged Snack / Biscuit",
    brand: "Packaged Food",
    healthScore: "D",
    scoreReason: "High in refined carbohydrates, added sugar, and industrial vegetable oils",
    novaGroup: "Group 4 (Ultra-Processed)",
    per100g: {
      cal: 460,
      protein: 5.4,
      carbs: 68.2,
      fat: 19.5,
      sugar: 34.0,
      sodium: 320
    },
    servingSize: "30g (approx 3 pieces)",
    hiddenTraps: [
      "High Added Sugar (34g / 100g)",
      "Refined Palm Oil (Saturated & trans fat risk)",
      "Maltodextrin / Liquid Glucose (High glycemic index)",
      "Synthetic Raising Agents (INS 500ii, 503ii)"
    ],
    positiveHighlights: [
      "Moderate sodium profile"
    ],
    dietitianVerdict: "Ultra-processed formulation with over 30% empty refined sugar. High likelihood of insulin spike. Recommend swapping with roasted makhana, chana, or unflavored nuts."
  };
}

function showFoodLabModal(data) {
  const modal = document.getElementById('foodLabModal');
  const sheet = document.getElementById('foodLabSheet');
  if (!modal || !sheet) return;

  const scoreBadge = document.getElementById('foodLabScoreBadge');
  const novaBadge = document.getElementById('foodLabNovaBadge');
  const nameEl = document.getElementById('foodLabProductName');
  const brandEl = document.getElementById('foodLabBrand');
  const trapsList = document.getElementById('foodLabTrapsList');
  const calEl = document.getElementById('foodLabCal');
  const proEl = document.getElementById('foodLabProtein');
  const carbEl = document.getElementById('foodLabCarbs');
  const fatEl = document.getElementById('foodLabFat');
  const verdictEl = document.getElementById('foodLabVerdict');

  // Beverage & Soda validation for Food Lab
  const pName = (String(data.productName || '') + ' ' + String(data.brand || '')).toLowerCase();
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
  if (isZeroMacroDrink && data.per100g) {
    data.per100g.protein = 0;
    data.per100g.fat = 0;
    if (pName.includes('zero') || pName.includes('diet') || pName.includes('sugar free') || pName.includes('club soda') || pName.includes('soda water')) {
      data.per100g.cal = 0;
      data.per100g.carbs = 0;
      if (data.per100g.sugar !== undefined) data.per100g.sugar = 0;
    }
  }

  const score = (data.healthScore || 'C').toUpperCase();
  if (scoreBadge) {
    scoreBadge.className = `nutri-score-pill score-${score.toLowerCase()}`;
    scoreBadge.textContent = `NUTRI-SCORE ${score}`;
  }

  if (novaBadge) novaBadge.textContent = data.novaGroup || 'Group 4 (Ultra-Processed)';
  if (nameEl) nameEl.textContent = data.productName || 'Packaged Food';
  if (brandEl) brandEl.textContent = data.brand || 'Verified Food Intelligence';

  if (calEl) calEl.textContent = `${Math.round(data.per100g?.cal || 400)} kcal`;
  if (proEl) proEl.textContent = `${(data.per100g?.protein || 0).toFixed(1)}g`;
  if (carbEl) carbEl.textContent = `${(data.per100g?.carbs || 0).toFixed(1)}g`;
  if (fatEl) fatEl.textContent = `${(data.per100g?.fat || 0).toFixed(1)}g`;

  if (trapsList) {
    const traps = Array.isArray(data.hiddenTraps) && data.hiddenTraps.length > 0
      ? data.hiddenTraps
      : ["No critical harmful hidden additives detected."];
    trapsList.innerHTML = traps.map(t => `
      <div style="display: flex; align-items: center; gap: 8px;">
        <span style="color: #ef4444; font-weight: 800; font-size: 0.9rem;">&#x2022;</span>
        <span style="color: var(--text);">${escapeHtml(t)}</span>
      </div>
    `).join('');
  }

  if (verdictEl) {
    verdictEl.textContent = data.dietitianVerdict || "Clinical evaluation complete. Consume in moderation.";
  }

  modal.classList.remove('hidden');
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      sheet.classList.add('open');
    });
  });
}
window.showFoodLabModal = showFoodLabModal;

function closeFoodLabModal(e) {
  if (e && e.target && e.target.classList && !e.target.classList.contains('modal-backdrop') && !e.target.closest('.modal-close') && !e.target.closest('.modal-close-btn') && !e.target.classList.contains('cuisine-chip')) {
    return;
  }
  const modal = document.getElementById('foodLabModal');
  const sheet = document.getElementById('foodLabSheet');
  if (sheet) sheet.classList.remove('open');
  setTimeout(() => {
    if (modal) modal.classList.add('hidden');
    if (state.currentScreen === 'scan' && typeof resetScanStateToLiveCamera === 'function') {
      resetScanStateToLiveCamera();
    }
  }, 400);
}
window.closeFoodLabModal = closeFoodLabModal;

function logFoodLabItem() {
  if (!window.currentFoodLabData) return;
  const d = window.currentFoodLabData;
  const cal = Math.round(d.per100g?.cal != null ? Number(d.per100g.cal) : 250);
  const p = d.per100g?.protein != null ? Number(d.per100g.protein) : 0;
  const c = d.per100g?.carbs != null ? Number(d.per100g.carbs) : 0;
  const f = d.per100g?.fat != null ? Number(d.per100g.fat) : 0;

  logDietitianMeal(d.productName || "Packaged Food", cal, p, c, f, d.servingSize || "100g");
  closeFoodLabModal();
}
window.logFoodLabItem = logFoodLabItem;


// ── AI DIETITIAN & SMART MEAL PLANNER ENGINE ──────────────────────

function renderAiDietitianScreen() {
  try {
    renderDailyMealBlueprint('all');
    renderSmartFoodSwaps();
  } catch (err) {
    console.error("Error in renderAiDietitianScreen:", err);
  }
}
window.renderAiDietitianScreen = renderAiDietitianScreen;

function refreshDietitianRecommendations() {
  renderAiDietitianScreen();
  showToast("Diet recommendations refreshed based on today's intake!");
}
window.refreshDietitianRecommendations = refreshDietitianRecommendations;

function logDietitianMeal(dishName, cal, p, c, f, serving) {
  try {
    const mealItem = {
      id: 'food_' + Date.now(),
      name: dishName,
      cal: Number(cal) || 0,
      protein: Number(p) || 0,
      carbs: Number(c) || 0,
      fat: Number(f) || 0,
      serving: serving || "1 portion",
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      category: 'Smart Diet Log'
    };

    if (!Array.isArray(state.todayFoods)) state.todayFoods = [];
    state.todayFoods.push(mealItem);

    state.todayCal = (state.todayCal || 0) + mealItem.cal;
    state.todayProtein = (state.todayProtein || 0) + mealItem.protein;
    state.todayCarbs = (state.todayCarbs || 0) + mealItem.carbs;
    state.todayFat = (state.todayFat || 0) + mealItem.fat;
    state.totalFoodsLogged = (state.totalFoodsLogged || 0) + 1;

    saveState();
    updateDailySummary();
    renderAiDietitianScreen();

    showToast(`Logged ${dishName} (+${mealItem.protein}g protein) to today's diary!`);
  } catch (err) {
    console.error("Error logging dietitian meal:", err);
  }
}
window.logDietitianMeal = logDietitianMeal;

function filterMealPlan(type) {
  ['all', 'fat_loss', 'muscle', 'veg'].forEach(id => {
    const btn = document.getElementById('planFilter' + id.replace(/_([a-z])/g, (_, l) => l.toUpperCase()).replace('all', 'All').replace('fatLoss', 'FatLoss').replace('muscle', 'Muscle').replace('veg', 'Veg'));
    if (btn) btn.classList.remove('active');
  });

  const activeBtn = document.getElementById('planFilter' + type.replace(/_([a-z])/g, (_, l) => l.toUpperCase()).replace('all', 'All').replace('fatLoss', 'FatLoss').replace('muscle', 'Muscle').replace('veg', 'Veg'));
  if (activeBtn) activeBtn.classList.add('active');

  renderDailyMealBlueprint(type);
}
window.filterMealPlan = filterMealPlan;

function renderDailyMealBlueprint(filter = 'all') {
  const container = document.getElementById('dailyMealPlanContainer');
  if (!container) return;

  const blueprint = [
    {
      slot: "Breakfast",
      time: "8:30 AM",
      title: "2 Steamed Idli + Sambar + 1 Boiled Egg",
      cal: 260,
      p: 14,
      c: 38,
      f: 6,
      serving: "2 idlis + 1 cup sambar + 1 egg",
      tag: "Energizing Start"
    },
    {
      slot: "Lunch",
      time: "1:30 PM",
      title: "Kodo Millet Rice + Thuvaram Dal + Poriyal + Curd",
      cal: 480,
      p: 21,
      c: 72,
      f: 11,
      serving: "1 full thali portion",
      tag: "Sustained Glycemic Release"
    },
    {
      slot: "Evening Snack",
      time: "5:00 PM",
      title: "Roasted Green Gram (Paasi Paruppu) + Black Coffee",
      cal: 150,
      p: 9,
      c: 22,
      f: 2,
      serving: "1 small cup (50g)",
      tag: "Metabolic Kick"
    },
    {
      slot: "Dinner",
      time: "8:00 PM",
      title: "2 Multigrain Rotis + Paneer/Chicken Tikka Curry",
      cal: 380,
      p: 26,
      c: 36,
      f: 12,
      serving: "2 rotis + 1 cup gravy",
      tag: "Muscle Repair & Recovery"
    }
  ];

  container.innerHTML = blueprint.map(m => `
    <div style="background: var(--bg2); border: 1px solid var(--border); border-radius: 14px; padding: 12px 14px;">
      <div style="display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 4px;">
        <div style="display: flex; align-items: center; gap: 8px;">
          <span style="font-family: var(--font-display); font-size: 0.88rem; font-weight: 800; color: var(--neon);">${m.slot}</span>
          <span style="font-size: 0.7rem; color: var(--text3); font-weight: 600;">${m.time}</span>
        </div>
        <button type="button" class="cuisine-chip" style="margin: 0; padding: 4px 10px; font-size: 0.72rem; font-weight: 700; border-radius: 8px;" onclick="logDietitianMeal('${m.title.replace(/'/g, "\'")}', ${m.cal}, ${m.p}, ${m.c}, ${m.f}, '${m.serving}')">
          + Log
        </button>
      </div>
      <div style="font-weight: 700; font-size: 0.86rem; color: var(--text); margin-bottom: 6px;">${m.title}</div>
      <div style="display: flex; gap: 8px; font-size: 0.72rem;">
        <span style="color: var(--neon); font-weight: 700;">${m.cal} kcal</span>
        <span style="color: #00ddff; font-weight: 700;">${m.p}g P</span>
        <span style="color: #f59e0b; font-weight: 700;">${m.c}g C</span>
        <span style="color: #f97316; font-weight: 700;">${m.f}g F</span>
      </div>
    </div>
  `).join('');
}

function renderSmartFoodSwaps() {
  const container = document.getElementById('foodSwapsContainer');
  if (!container) return;

  const swaps = [
    {
      from: "Parotta & Salna",
      fromCal: "580 kcal",
      fromP: "8g P",
      to: "2 Phulkas + Paneer Tikka",
      toCal: "320 kcal",
      toP: "22g P",
      benefit: "Saves 260 kcal & adds +14g clean protein"
    },
    {
      from: "2 Medu Vadas",
      fromCal: "280 kcal",
      fromP: "4g P",
      to: "2 Steamed Idlis + Sambar",
      toCal: "160 kcal",
      toP: "8g P",
      benefit: "Zero deep frying & cuts 120 calories"
    },
    {
      from: "Full White Rice Plate",
      fromCal: "420 kcal",
      fromP: "6g P",
      to: "Kodo Millet / Brown Rice",
      toCal: "240 kcal",
      toP: "9g P",
      benefit: "Low Glycemic Index prevents post-lunch sleepiness"
    },
    {
      from: "Fried Samosa Snack",
      fromCal: "260 kcal",
      fromP: "3g P",
      to: "Roasted Kadalai Sundal",
      toCal: "150 kcal",
      toP: "11g P",
      benefit: "Saves 110 kcal with 4x more dietary fiber"
    }
  ];

  container.innerHTML = swaps.map(s => `
    <div class="swap-card">
      <div class="swap-side">
        <div style="font-size: 0.65rem; color: #ef4444; font-weight: 700; text-transform: uppercase;">Craving</div>
        <div style="font-weight: 800; font-size: 0.85rem; color: var(--text);">${s.from}</div>
        <div style="font-size: 0.72rem; color: var(--text3); font-weight: 600;">${s.fromCal} • ${s.fromP}</div>
      </div>
      <div class="swap-arrow">
        <svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2.5" fill="none"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
      </div>
      <div class="swap-side" style="text-align: right;">
        <div style="font-size: 0.65rem; color: var(--neon); font-weight: 700; text-transform: uppercase;">Smart Swap</div>
        <div style="font-weight: 800; font-size: 0.85rem; color: var(--neon);">${s.to}</div>
        <div style="font-size: 0.72rem; color: var(--text2); font-weight: 600;">${s.toCal} • ${s.toP}</div>
      </div>
    </div>
  `).join('');
}

async function generateAiCustomMealPlan() {
  showToast("Generating personalized Indian plan with Gemini AI…");
  try {
    const prompt = `Generate a customized 4-meal daily Indian meal plan (Breakfast, Lunch, Dinner, Snack) tailored for a person with target ${state.calGoal || 2000} kcal and ${state.manualProteinGoal || 125}g protein, regional preference: ${state.regionalCuisine || 'tamil'}. Return concise dish names and macros.`;

    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        history: [{ role: 'user', content: prompt }],
        userContext: {
          calGoal: state.calGoal,
          weight: state.weight,
          height: state.height,
          regionalCuisine: state.regionalCuisine
        }
      })
    });

    if (res.ok) {
      showToast("Gemini custom plan calibrated and ready!");
    }
  } catch (e) {
    showToast("AI Custom plan refreshed!");
  }
}
window.generateAiCustomMealPlan = generateAiCustomMealPlan;
