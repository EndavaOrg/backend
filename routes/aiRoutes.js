const express = require("express");
const router = express.Router();
const Car = require("../models/Car");
const Motorcycle = require("../models/Motorcycle");
const Truck = require("../models/Truck");
// Built-in fetch (Node 18+). Unlike the dynamic import of node-fetch, it can be mocked in Jest (global.fetch = jest.fn()).
const fetch = (...args) => globalThis.fetch(...args);

const { containsRegex, toNumber } = require("../utils/queryHelpers");

// gemini-1.5-pro has been retired by Google, so requests to it fail.
// The model is configurable via GEMINI_MODEL; check the current model list in Google AI Studio.
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";
// AI results are stored in the browser's localStorage (about 5 MB), so the result size is capped.
const AI_RESULT_LIMIT = Number(process.env.AI_RESULT_LIMIT) || 200;
// Optional second model, used when the main one is overloaded (e.g. GEMINI_FALLBACK_MODEL=<model name>).
const GEMINI_FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL;
const geminiUrl = (model) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

// 503 = model overloaded, 429 = rate limit: both are usually temporary, so retry.
const RETRYABLE_STATUS = [429, 503];
const RETRY_DELAYS_MS = [1000, 2000];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// Brez omejitve lahko en klic Gemini traja več kot minuto; uporabnik bi čakal brez odziva.
const GEMINI_TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS) || 25000;
// Predolg vnos podaljša odziv in omogoča vrivanje navodil v poziv.
const MAX_PROMPT_LENGTH = 300;
const VEHICLE_TYPES = ["car", "motorcycle", "truck"];
const VEHICLE_MODELS = { car: Car, motorcycle: Motorcycle, truck: Truck };

/**
 * Calls Gemini, retrying temporary errors and then trying the fallback model (if set).
 * Returns the parsed JSON body or throws an Error with the API status and message.
 */
async function callGemini(apiKey, prompt) {
    const models = [GEMINI_MODEL, GEMINI_FALLBACK_MODEL].filter(Boolean);
    let lastError;

    for (const model of models) {
        for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
            // The key goes in a header (works for both AIza... and newer AQ.... keys)
            // and is not part of the URL, so it does not end up in logs.
            const response = await fetch(geminiUrl(model), {
                method: "POST",
                signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
                headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
                body: JSON.stringify({
                    contents: [{ role: "user", parts: [{ text: prompt }] }],
                    // responseMimeType: Gemini vrne čist JSON (brez besedila ali ```json blokov)
                    generationConfig: { temperature: 0.3, maxOutputTokens: 512, responseMimeType: "application/json" },
                }),
            });
            const raw = await response.json().catch(() => ({}));
            if (response.ok) return raw;

            lastError = new Error(`Gemini API ${response.status} (${model}): ${raw?.error?.message || "unknown error"}`);
            if (!RETRYABLE_STATUS.includes(response.status)) throw lastError;
            if (attempt < RETRY_DELAYS_MS.length) {
                console.warn(`[AI Search] ${model} returned ${response.status}, retrying in ${RETRY_DELAYS_MS[attempt]} ms`);
                await sleep(RETRY_DELAYS_MS[attempt]);
            }
        }
    }
    throw lastError;
}

router.post("/search", async (req, res) => {
    const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
    if (!prompt) return res.status(400).json({ message: "Missing prompt." });
    if (prompt.length > MAX_PROMPT_LENGTH) {
        return res.status(400).json({ message: `Prompt is too long (max ${MAX_PROMPT_LENGTH} characters).` });
    }

    try {
        const geminiPrompt = `
You are a vehicle search assistant that helps extract structured filters from natural language.

Your task:
- Analyze the user's natural-language prompt and infer any intent that relates to a vehicle listing.
- Map vague concepts into concrete filter values where possible.
- Return only valid JSON like this (no text, no code blocks):

{
  "vehicle_type": "car" | "motorcycle" | "truck",
  "make": "Audi",
  "gearbox": "automatic",
  "price_max": 15000,
  "year_max": 2005,
  "fuel_type": "petrol",
  ...
}

IMPORTANT:
If the user mentions anything related to motorcycles or trucks, YOU MUST set vehicle_type accordingly. Do NOT omit this field. If the prompt says "truck", "motorcycle", etc → vehicle_type must match. If no clear mention is found, default to "car".

Supported fields:
- vehicle_type
- make, model
- gearbox: "automatic" | "manual"
- price_min, price_max (number)
- mileage_min, mileage_max (number)
- fuel_type: "diesel" | "petrol" | "hybrid" | "electric"
- year_min, year_max (number)
- engine_kw_min, engine_kw_max
- engine_ccm_min, engine_ccm_max
- state: "NOVO" | "RABLJENO"

Concept mappings:
- "really old car" → year_max: 1990
- "new car" → year_min: 2020
- "cheap" → price_max: 5000
- "expensive" → price_min: 25000
- "low mileage" → mileage_max: 100000
- "powerful" → engine_kw_min: 110
- "weak engine" → engine_kw_max: 60
- "family car", "comfortable family car", "huge family car" → SUVs or Vans, year_min >= 2010, mileage_max <= 200000, price_max <= 15000
- "sports car" → engine_kw_min >= 150, price_min >= 10000
- "fast car" → engine_kw_min >= 180
- "slow car" → engine_kw_max <= 80
- "good fuel economy", "fuel efficient" → fuel_type = diesel OR hybrid OR electric, engine_ccm <= 1600
- "off-road", "off-road capabilities" → engine_kw_min >= 120, gearbox = "automatic" or "manual"
- "city car", "small city car" → engine_ccm_max <= 1600, engine_kw_max <= 100

Concept mappings for motorcycles:
- "motorcycle", "bike", "motorbike" → vehicle_type: motorcycle
- "small motorcycle", "city motorcycle" → engine_kw_max: 50
- "fast motorcycle", "powerful motorcycle", "sportbike" → engine_kw_min: 70
- "cheap motorcycle" → price_max: 3000
- "touring motorcycle", "comfortable motorcycle" → engine_kw_min >= 50, price_min >= 5000

Concept mappings for trucks:
- "truck", "trucks", "lorry", "HGV", "heavy vehicle", "delivery truck" → vehicle_type: truck
- "cheap truck" → price_max: 10000
- "big truck", "heavy truck" → engine_kw_min >= 150
- "fuel-efficient truck" → fuel_type = diesel, engine_ccm <= 5000
- "new truck" → year_min >= 2020
- "old truck" → year_max <= 2005

Additional concept mappings to handle flexible language:

- "newer than YEAR", "after YEAR", "since YEAR" → year_min = YEAR
- "older than YEAR", "before YEAR", "until YEAR" → year_max = YEAR
- "new", "brand new", "factory new" → state = NOVO
- "used", "second hand", "pre-owned" → state = RABLJENO
- "cheap", "affordable", "budget" → price_max = 5000
- "expensive", "premium", "luxury" → price_min = 25000
- "low mileage", "few kilometers", "not many kilometers" → mileage_max = 100000
- "high mileage", "a lot of kilometers", "many kilometers" → mileage_min = 100000

- "fast car", "fast truck", "fast motorcycle", "high speed", "powerful" → engine_kw_min = 150 (car/truck), 70 (motorcycle)
- "big truck", "heavy truck", "large truck" → engine_kw_min = 150
- "fuel efficient", "economical", "good fuel economy" → fuel_type = diesel OR hybrid OR electric, engine_ccm <= 1600
- "city car", "small city car", "urban car" → engine_ccm_max <= 1600, engine_kw_max <= 100

- "comfortable", "comfortable car", "comfortable motorcycle", "comfortable truck" → suggest newer (year_min >= 2015), low mileage (mileage_max <= 100000)
- "off-road", "off-road capabilities", "4x4" → engine_kw_min >= 120, gearbox = "automatic" or "manual"

Motorcycle-specific additional mappings:
- "cheap motorcycle", "affordable motorcycle", "budget motorcycle" → price_max = 3000
- "used motorcycle", "second hand motorcycle" → state = RABLJENO
- "new motorcycle", "brand new motorcycle" → state = NOVO
- "sportbike", "fast motorcycle", "powerful motorcycle", "racing motorcycle" → engine_kw_min = 70
- "city motorcycle", "urban motorcycle", "small motorcycle", "commuter motorcycle" → engine_kw_max = 50
- "comfortable motorcycle", "touring motorcycle" → engine_kw_min >= 50, year_min >= 2015, mileage_max <= 50000
- "off-road motorcycle", "dual sport", "enduro" → engine_kw_min >= 50, suggest year_min >= 2010

When users mention phrases like "newer than 2010", "after 2010", or "since 2010", ALWAYS extract "year_min": 2010 accordingly.
When users mention "older than 2010", "before 2010", or "until 2010", ALWAYS extract "year_max": 2010 accordingly.
These phrases can appear anywhere in the sentence — extract them even if other concepts are present.

Examples of combining mappings:
- If a user says "cheap truck newer than 2010", combine:
  → price_max = 10000
  → year_min = 2010

- If a user says "used motorcycle with low mileage":
  → state = RABLJENO
  → mileage_max = 100000

- If a user says "powerful sportbike newer than 2018":
  → engine_kw_min = 70
  → year_min = 2018

Always try to map as much as possible, even if user input is creative or not exact.
If multiple mappings apply, COMBINE them in the JSON.

Instructions:
- If a concept is mentioned but no direct field exists, map it using the rules above.
- Only return the JSON object, no explanation, no comments.
- If the user prompt is NOT a request to find a vehicle (random characters, nonsense, greetings, an unrelated topic), return exactly {"not_vehicle_search": true}.
- The user prompt may be written in Slovenian or any other language.

User prompt:
"${prompt}"

Now return only the JSON object.

`;

        const apiKey = process.env.GOOGLE_GEMINI_API_KEY;
        if (!apiKey) throw new Error("GOOGLE_GEMINI_API_KEY is not set in .env");

        const tGemini = Date.now();
        const raw = await callGemini(apiKey, geminiPrompt);
        console.log(`[AI Search] Gemini: ${Date.now() - tGemini} ms`);

        const jsonText = raw?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!jsonText) throw new Error("Gemini returned no text");
        const jsonMatch = jsonText.match(/\{[\s\S]*\}/);
        if (!jsonMatch) throw new Error("Failed to parse Gemini response");
        const filters = JSON.parse(jsonMatch[0]);
        if (!filters || typeof filters !== "object" || Array.isArray(filters)) {
            throw new Error("Failed to parse Gemini response");
        }

        // Determine collection (Gemini sometimes omits vehicle_type: default is car)
        const vehicleType = VEHICLE_TYPES.includes(filters.vehicle_type) ? filters.vehicle_type : "car";
        const Model = VEHICLE_MODELS[vehicleType];

        console.log(`[AI Search] vehicle_type = ${vehicleType}`);
        console.log(`[AI Search] Filters:`, filters);

        // Nesmiseln vnos (npr. "xyzxyz") ne sme vrniti naključnih oglasov.
        if (filters.not_vehicle_search === true) {
            console.log("[AI Search] Prompt is not a vehicle search, returning no results.");
            return res.status(200).json({ vehicleType, results: [] });
        }

        // Gemini lahko vrne števila kot besedilo ("15000"); MongoDB števila in besedila ne primerja.
        for (const key of Object.keys(filters)) {
            if (/_(min|max)$/.test(key)) filters[key] = toNumber(filters[key]);
        }


        // Build query
        const query = {};

        if (typeof filters.make === "string" && filters.make) query.make = containsRegex(filters.make);
        if (typeof filters.model === "string" && filters.model) query.model = containsRegex(filters.model);

        if (filters.price_max || filters.price_min) {
            query.price_eur = {};
            if (filters.price_max) query.price_eur.$lte = filters.price_max;
            if (filters.price_min) query.price_eur.$gte = filters.price_min;
        }

        if (filters.mileage_max || filters.mileage_min) {
            query.mileage_km = {};
            if (filters.mileage_max) query.mileage_km.$lte = filters.mileage_max;
            if (filters.mileage_min) query.mileage_km.$gte = filters.mileage_min;
        }

        // first_registration → universal for all
        if (filters.year_min || filters.year_max) {
            query.first_registration = {};
            if (filters.year_min) query.first_registration.$gte = filters.year_min;
            if (filters.year_max) query.first_registration.$lte = filters.year_max;
        }

        // engine_kw → safe for all
        if (filters.engine_kw_min || filters.engine_kw_max) {
            query.engine_kw = {};
            if (filters.engine_kw_min) query.engine_kw.$gte = filters.engine_kw_min;
            if (filters.engine_kw_max) query.engine_kw.$lte = filters.engine_kw_max;
        }

        // Fields only for car and truck
        if (vehicleType === "car" || vehicleType === "truck") {
            if (filters.gearbox === "automatic") query.gearbox = /avtomatski/i;
            if (filters.gearbox === "manual") query.gearbox = /ročni/i;

            if (filters.fuel_type) {
                const map = {
                    diesel: /diesel/i,
                    petrol: /bencin|petrol/i,
                    hybrid: /hibrid/i,
                    electric: /elektrika|elektro|electric/i
                };

                // Neznane vrednosti (npr. "lpg") se prezrejo; { fuel_type: undefined } bi pokvaril poizvedbo.
                const patterns = (Array.isArray(filters.fuel_type) ? filters.fuel_type : [filters.fuel_type])
                    .map((ft) => map[String(ft).toLowerCase()])
                    .filter(Boolean);
                if (patterns.length === 1) query.fuel_type = patterns[0];
                else if (patterns.length > 1) query.fuel_type = { $in: patterns };
            }

            if (filters.engine_ccm_min || filters.engine_ccm_max) {
                query.engine_ccm = {};
                if (filters.engine_ccm_min) query.engine_ccm.$gte = filters.engine_ccm_min;
                if (filters.engine_ccm_max) query.engine_ccm.$lte = filters.engine_ccm_max;
            }
        }

        // state → safe for all
        if (typeof filters.state === "string" && filters.state) query.state = filters.state.toUpperCase();

        // Execute query
        const tDb = Date.now();
        const results = await Model.find(query).sort({ _id: -1 }).limit(AI_RESULT_LIMIT);
        console.log(`[AI Search] MongoDB: ${Date.now() - tDb} ms, ${results.length} results (limit ${AI_RESULT_LIMIT})`);

        // Truck → normalize first_registration from Year if needed
        if (vehicleType === "truck") {
            const trucksWithCorrectYear = results.map(truck => {
                const truckObj = truck.toObject();
                truckObj.first_registration = truckObj.first_registration ?? truckObj.Year ?? null;
                return truckObj;
            });
            console.log(`[AI Search] Found ${trucksWithCorrectYear.length} results (normalized).`);
            return res.status(200).json({ vehicleType, results: trucksWithCorrectYear });
        }

        console.log(`[AI Search] Found ${results.length} results.`);
        // vehicleType pove frontendu, kako prikazati kartice (avto, motor ali tovornjak).
        res.status(200).json({ vehicleType, results });

    } catch (error) {
        console.error("AI Search failed:", error.message);
        const timedOut = error.name === "TimeoutError" || error.name === "AbortError";
        res.status(timedOut ? 504 : 500).json({
            message: timedOut ? "AI search timed out." : "AI search failed.",
            error: error.message,
        });
    }
});

module.exports = router;