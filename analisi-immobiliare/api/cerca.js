export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Metodo non consentito" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "Chiave API non configurata sul server Vercel (GEMINI_API_KEY)." });
  }

  const { action, citta, quartiere, mq } = req.body || {};
  if (!citta || typeof citta !== "string") {
    return res.status(400).json({ error: "Nome città mancante." });
  }

  let prompt = "";
  if (action === "zones") {
    prompt = `Elenca i principali quartieri, zone o frazioni immobiliari reali della città di "${citta.trim()}" (come suddivisi nei portali immobiliari italiani e internazionali). Restituisci SOLO un oggetto JSON nel formato esatto: {"quartieri":["Zona 1","Zona 2","Zona 3"]} con almeno 6-12 zone reali e ben distinte, senza testi generici come "Media Città".`;
  } else {
    const zName = (quartiere || "Centro").trim();
    const mqRef = Number(mq) || 90;
    prompt = `Analizza il mercato immobiliare residenziale e ricettivo 2026 per la città "${citta.trim()}", quartiere/zona specifico "${zName}" per un appartamento tipo di circa ${mqRef} mq. Fornisci stime realistiche specifiche di quella micro-zona sia per locazioni 4+4/concordate, sia per contratti transitori (1-18 mesi), sia per B&B, case vacanza e hotel di fascia media. Restituisci SOLO JSON con chiavi numeriche esatte: {"pmq":prezzo_acquisto_mq_euro,"acq":spese_acquisto_perc,"mt":tasso_mutuo_perc,"propTax":imposta_patrimoniale_annua_euro,"riv":rivalutazione_annua_perc,"inf":inflazione_annua_perc,"amq":canone_medio_4piu4_mq_mese_euro,"amqMin":canone_minimo_4piu4_mq_mese_euro,"amqMax":canone_massimo_4piu4_mq_mese_euro,"amqTrans":canone_medio_transitorio_mq_mese_euro,"ol":occupazione_medio_lungo_perc,"sl":spese_gestione_lungo_perc,"tl":tasse_affitto_lungo_perc,"adr":tariffa_media_notte_bnb_hotel_euro,"adrMin":tariffa_minima_notte_bnb_hotel_euro,"adrMax":tariffa_massima_notte_bnb_hotel_euro,"ob":occupazione_breve_perc,"cb":commissioni_pulizie_breve_perc,"fb":costi_fissi_breve_euro,"tb":tasse_breve_perc,"info":"sintesi prezzi affitto 4+4, transitorio e B&B/hotel della zona"}`;
  }

  const models = ["gemini-3.5-flash-lite", "gemini-2.5-flash-lite", "gemini-3-flash-preview"];
  let lastError = "Servizio AI momentaneamente occupato";

  for (const mod of models) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${mod}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.2 }
        })
      });

      const data = await response.json();
      if (!response.ok) {
        lastError = data.error?.message || `HTTP ${response.status}`;
        continue;
      }

      const raw = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
      const s1 = raw.indexOf("{");
      const s2 = raw.lastIndexOf("}");
      if (s1 < 0 || s2 < 0) continue;

      const parsed = JSON.parse(raw.slice(s1, s2 + 1));
      return res.status(200).json(parsed);
    } catch (err) {
      lastError = err.message;
    }
  }

  return res.status(503).json({ error: lastError });
}