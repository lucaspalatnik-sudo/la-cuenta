// Lee un ticket a partir de una foto.
//
// Funciona con tres proveedores. No hay que elegir nada: usa el primero
// para el que encuentre una clave cargada en Vercel.
//
//   GEMINI_API_KEY      Google · tiene nivel gratuito  → aistudio.google.com
//   OPENAI_API_KEY      OpenAI · pago                  → platform.openai.com
//   ANTHROPIC_API_KEY   Anthropic · pago               → console.anthropic.com
//
// Opcionales, para cambiar el modelo:
//   GEMINI_MODEL        fija uno; si no, prueba la lista de abajo
//   OPENAI_MODEL        por defecto gpt-4o-mini
//   ANTHROPIC_MODEL     por defecto claude-sonnet-5-5
//
// La clave vive solo acá, en el servidor: nunca viaja al navegador.

const PROMPT = [
  "Esta imagen es un ticket, comanda o factura de un restaurante, bar o comercio.",
  "Extraé el nombre del comercio y las líneas de consumo.",
  "",
  "Respondé solo con un JSON con esta forma, sin texto alrededor:",
  '{"empresa":"El Preferido","items":[{"nombre":"Milanesa napolitana","cantidad":1,"total":12500}],"cubierto":0}',
  "",
  "Cómo identificar empresa:",
  "- Está en el encabezado, arriba de todo, junto a datos fiscales como CUIT, Ing. Brutos, razón social, domicilio o Inicio de actividades. Suele ser el texto más grande o el primero del ticket.",
  "- Si hay un nombre de fantasía y además una razón social (S.A., S.R.L., S.A.S., Soc. de Hecho, o un apellido seguido de CUIT), devolvé el nombre de fantasía, que es el que la gente reconoce.",
  "- Si solo figura la razón social al lado del CUIT, devolvé esa, pero sin el tipo societario ni el número de CUIT.",
  "- No devuelvas la dirección, el teléfono, el número de ticket, la sucursal, el nombre del mozo ni el tipo de comprobante.",
  '- Si no se lee ningún nombre, poné "".',
  "",
  "Reglas de los ítems:",
  "- total es el importe total de esa línea (precio unitario por cantidad), como número, sin símbolos ni separadores de miles. Usá punto para los decimales.",
  "- Si una línea tiene cantidad mayor a 1, poné esa cantidad en cantidad.",
  "- No incluyas en items el subtotal, el total general, descuentos, propina ni el cubierto o servicio de mesa.",
  "- Si ves un cargo por cubierto o servicio de mesa, poné su importe en cubierto; si no hay, poné 0.",
  "- Copiá los nombres de los ítems tal como figuran en el ticket.",
  '- Si la imagen no es un ticket o no se puede leer, respondé {"items":[]}.'
].join("\n");

// Gemini acepta además HEIC/HEIF, que es lo que sale de un iPhone
const TIPOS_OK = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif"];
const SOLO_GEMINI = ["image/heic", "image/heif"];
const MAX_BYTES = 5 * 1024 * 1024;

export const config = {
  api: { bodyParser: { sizeLimit: "8mb" } }
};

function proveedor() {
  if (process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.OPENAI_API_KEY) return "openai";
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
  return null;
}

// saca el primer JSON que aparezca en la respuesta
function parseJson(text) {
  if (!text) return null;
  const limpio = String(text).replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
  try { return JSON.parse(limpio); } catch (e) { /* sigue */ }
  const a = limpio.indexOf("{"), b = limpio.lastIndexOf("}");
  if (a >= 0 && b > a) {
    try { return JSON.parse(limpio.slice(a, b + 1)); } catch (e) { /* sigue */ }
  }
  return null;
}

// --- Google Gemini ---
// Google retira modelos seguido: probamos varios en orden y nos quedamos
// con el primero que exista para esta clave.
const GEMINI_CANDIDATOS = [
  "gemini-3.8-flash",
  "gemini-flash-latest",   // alias: Google lo mueve al Flash vigente
  "gemini-3.5-flash",
  "gemini-3.5-flash-lite",
  "gemini-2.5-flash"
];

async function conGemini(image, mediaType) {
  const lista = process.env.GEMINI_MODEL
    ? [process.env.GEMINI_MODEL].concat(GEMINI_CANDIDATOS)
    : GEMINI_CANDIDATOS;

  const cuerpo = JSON.stringify({
    contents: [{
      parts: [
        { inline_data: { mime_type: mediaType, data: image } },
        { text: PROMPT }
      ]
    }],
    generationConfig: { temperature: 0, responseMimeType: "application/json" }
  });

  let ultimo = "bad_model";
  for (const modelo of lista) {
    const url = "https://generativelanguage.googleapis.com/v1beta/models/" +
      encodeURIComponent(modelo) + ":generateContent?key=" +
      encodeURIComponent(process.env.GEMINI_API_KEY);

    const r = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: cuerpo
    });

    if (r.ok) {
      const data = await r.json();
      const partes = (((data.candidates || [])[0] || {}).content || {}).parts || [];
      // los modelos que razonan devuelven el pensamiento como parte aparte
      const utiles = partes.filter(function (p) { return !p.thought; });
      return { texto: (utiles.length ? utiles : partes).map(function (p) { return p.text || ""; }).join("") };
    }

    ultimo = await traducirError(r, "gemini " + modelo);
    // 404 = ese modelo no existe para esta clave: seguimos con el próximo
    if (ultimo !== "bad_model") return { error: ultimo };
  }
  return { error: "bad_model" };
}

// --- OpenAI ---
async function conOpenAI(image, mediaType) {
  const modelo = process.env.OPENAI_MODEL || "gpt-4o-mini";
  const r = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer " + process.env.OPENAI_API_KEY
    },
    body: JSON.stringify({
      model: modelo,
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [{
        role: "user",
        content: [
          { type: "text", text: PROMPT },
          { type: "image_url", image_url: { url: "data:" + mediaType + ";base64," + image } }
        ]
      }]
    })
  });

  if (!r.ok) return { error: await traducirError(r, "openai") };
  const data = await r.json();
  return { texto: (((data.choices || [])[0] || {}).message || {}).content || "" };
}

// --- Anthropic ---
async function conAnthropic(image, mediaType) {
  const modelo = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify({
      model: modelo,
      max_tokens: 2000,
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mediaType, data: image } },
          { type: "text", text: PROMPT }
        ]
      }]
    })
  });

  if (!r.ok) return { error: await traducirError(r, "anthropic") };
  const data = await r.json();
  const texto = (data.content || [])
    .filter(function (c) { return c.type === "text"; })
    .map(function (c) { return c.text; })
    .join("");
  return { texto: texto };
}

async function traducirError(r, quien) {
  const detalle = await r.text();
  console.error(quien, r.status, detalle.slice(0, 500));
  if (r.status === 401 || r.status === 403) return "bad_key";
  if (r.status === 429) return "rate_limited";
  if (r.status === 404) return "bad_model";
  return "upstream_error";
}

export default async function handler(req, res) {
  const quien = proveedor();

  // el navegador pregunta si el escaneo está disponible antes de mostrar el botón
  if (req.method === "GET") {
    return res.status(200).json({ ready: Boolean(quien), provider: quien });
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "method_not_allowed" });
  }
  if (!quien) {
    return res.status(503).json({ error: "no_key" });
  }

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch (e) { body = null; }
  }
  const image = body && body.image;
  const mediaType = (body && body.media_type) || "image/jpeg";

  if (!image || typeof image !== "string") {
    return res.status(400).json({ error: "no_image" });
  }
  if (TIPOS_OK.indexOf(mediaType) === -1) {
    return res.status(400).json({ error: "image_rejected" });
  }
  // el base64 pesa ~4/3 de los bytes reales
  if (image.length * 0.75 > MAX_BYTES) {
    return res.status(413).json({ error: "image_too_large" });
  }

  if (SOLO_GEMINI.indexOf(mediaType) >= 0 && quien !== "gemini") {
    return res.status(415).json({ error: "formato_lector" });
  }

  try {
    let out;
    if (quien === "gemini") out = await conGemini(image, mediaType);
    else if (quien === "openai") out = await conOpenAI(image, mediaType);
    else out = await conAnthropic(image, mediaType);

    if (out.error) {
      const code = out.error === "rate_limited" ? 429 : 502;
      return res.status(code).json({ error: out.error });
    }

    const parsed = parseJson(out.texto);
    if (!parsed || !Array.isArray(parsed.items)) {
      return res.status(422).json({ error: "invalid_json" });
    }

    res.setHeader("cache-control", "no-store");
    return res.status(200).json(parsed);
  } catch (e) {
    console.error(e);
    return res.status(502).json({ error: "upstream_error" });
  }
}
