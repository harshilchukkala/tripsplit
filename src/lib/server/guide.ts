export interface Suggestions {
  source: "gemini" | "guide";
  summary: string;
  places: string[];
  food: string[];
  tips: string[];
  stayHint?: string;
}

/** Small built-in guide so suggestions still work with no API key or when the AI API is down. */
const GUIDE: Record<string, Omit<Suggestions, "source">> = {
  delhi: {
    summary: "Capital city with Mughal monuments, old bazaars and a huge street food scene.",
    places: ["Red Fort and Chandni Chowk", "Humayun's Tomb", "Qutub Minar", "India Gate and Kartavya Path", "Lodhi Garden"],
    food: ["Paranthe Wali Gali parathas", "Chole bhature", "Butter chicken in Daryaganj", "Daulat ki chaat (winter)"],
    tips: ["Use the Metro to beat traffic", "Most monuments are closed one day a week, check before going"],
    stayHint: "1-2 days",
  },
  jaipur: {
    summary: "The Pink City: forts, palaces and bazaars.",
    places: ["Amber Fort", "Hawa Mahal", "City Palace and Jantar Mantar", "Nahargarh Fort at sunset", "Johari and Bapu Bazaar"],
    food: ["Dal baati churma", "Pyaaz kachori at Rawat", "Lassi at Lassiwala, MI Road", "Ghewar"],
    tips: ["Buy the composite monument ticket", "Reach Amber Fort early to avoid queues and heat"],
    stayHint: "2 days",
  },
  ajmer: {
    summary: "Pilgrimage town home to the Ajmer Sharif Dargah, 15 km from Pushkar.",
    places: ["Ajmer Sharif Dargah", "Ana Sagar Lake", "Adhai Din Ka Jhonpra", "Taragarh Fort"],
    food: ["Sohan halwa", "Kadhi kachori", "Biryani near the Dargah"],
    tips: ["Cover your head inside the Dargah", "Easy half-day stop on the way to Pushkar"],
    stayHint: "Half a day",
  },
  pushkar: {
    summary: "Holy lake town with ghats, the Brahma temple and desert camel rides.",
    places: ["Pushkar Lake ghats at sunset", "Brahma Temple", "Savitri Temple ropeway", "Camel safari in the dunes"],
    food: ["Malpua", "Falafel and Israeli cafes", "Rabri at the market"],
    tips: ["No meat, eggs or alcohol in town", "Remove shoes on the ghats"],
    stayHint: "1-2 days",
  },
  udaipur: {
    summary: "City of Lakes with palaces and rooftop sunsets.",
    places: ["City Palace", "Boat ride on Lake Pichola", "Jag Mandir", "Sajjangarh (Monsoon) Palace", "Bagore Ki Haveli dance show"],
    food: ["Dal baati at a rooftop cafe", "Mirchi bada", "Laal maas"],
    tips: ["Book the evening boat ride for sunset", "Rooftop restaurants near Lal Ghat have the best views"],
    stayHint: "2 days",
  },
  goa: {
    summary: "Beaches, Portuguese heritage and seafood.",
    places: ["Fontainhas, Panjim", "Basilica of Bom Jesus", "Fort Aguada", "Palolem beach", "Dudhsagar Falls"],
    food: ["Fish curry rice", "Prawn balchao", "Bebinca", "Ros omelette"],
    tips: ["Rent a scooter to get around", "North is busy, south is calmer"],
    stayHint: "3-4 days",
  },
  mumbai: {
    summary: "India's biggest city: sea faces, colonial architecture and street food.",
    places: ["Gateway of India", "Marine Drive", "Elephanta Caves", "CSMT station", "Bandra Bandstand"],
    food: ["Vada pav", "Pav bhaji at Juhu", "Bombay sandwich", "Irani cafe bun maska"],
    tips: ["Local trains are fastest; avoid peak hours", "Book Elephanta ferries early"],
    stayHint: "2 days",
  },
  manali: {
    summary: "Mountain town in Himachal, gateway to Solang and Rohtang.",
    places: ["Hadimba Temple", "Old Manali", "Solang Valley", "Jogini Falls", "Rohtang Pass (permit)"],
    food: ["Siddu", "Trout fish", "Momos and thukpa"],
    tips: ["Rohtang needs an online permit", "Carry warm layers even in summer"],
    stayHint: "3 days",
  },
};

export function guideFor(name: string): Suggestions | null {
  const key = name.toLowerCase().split(/[,(]/)[0].trim();
  const hit = GUIDE[key] ?? Object.entries(GUIDE).find(([k]) => key.includes(k))?.[1];
  return hit ? { source: "guide", ...hit } : null;
}

export async function geminiSuggest(stop: string, context: string): Promise<Suggestions | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const prompt = `You are a concise travel assistant. For a group trip stop "${stop}" (${context}), reply with JSON only:
{"summary": one sentence, "places": up to 5 places to visit, "food": up to 4 local foods or eateries, "tips": up to 3 short practical tips including how long to travel from the previous stop by the chosen mode, "stayHint": suggested length of stay}.
Never discuss money splitting.`;
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 0.4 } }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const text: string = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
    const parsed = JSON.parse(text.replace(/^```json|```$/g, "").trim());
    const arr = (v: unknown) => (Array.isArray(v) ? v.map(String).slice(0, 6) : []);
    return { source: "gemini", summary: String(parsed.summary ?? ""), places: arr(parsed.places), food: arr(parsed.food), tips: arr(parsed.tips), stayHint: parsed.stayHint ? String(parsed.stayHint) : undefined };
  } catch {
    return null;
  }
}
