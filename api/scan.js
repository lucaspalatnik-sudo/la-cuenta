// Lee un ticket con la API de Anthropic.
// La clave vive solo acá, en el servidor: nunca viaja al navegador.
//
// Variables de entorno (Vercel → Settings → Environment Variables):
//   ANTHROPIC_API_KEY   obligatoria
//   ANTHROPIC_MODEL     opcional, por defecto claude-sonnet-5-5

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

const TIPOS_OK = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_BYTES = 5 * 1024 * 1024;

export const config = {
  api: { bodyParser: { sizeLimit: "8mb" } }
};

// saca el primer JSON que aparezca en la respuesta
function parseJson(text) {
  if (!text) return null;
  const limpio = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
  try { return JSON.parse(limpio); } catch (e) { /* sigue */ }
  const a = limpio.indexOf("{"), b = limpio.lastIndexOf("}");
  if (a >= 0 && b > a) {
    try { return JSON.parse(limpio.slice(a, b + 1)); } catch (e) { /* sigue */ }
  }
  return null;
}

export default async function handler(req, res) {
  const key = process.env.ANTHROPIC_API_KEY;

  // el navegador pregunta si el escaneo está disponible antes de mostrar el botón
  if (req.method === "GET") {
    return res.status(200).json({ ready: Boolean(key) });
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "method_not_allowed" });
  }
  if (!key) {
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

  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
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

    if (!r.ok) {
      const detalle = await r.text();
      console.error("anthropic", r.status, detalle.slice(0, 500));
      if (r.status === 401 || r.status === 403) return res.status(502).json({ error: "bad_key" });
      if (r.status === 429) return res.status(429).json({ error: "rate_limited" });
      return res.status(502).json({ error: "upstream_error" });
    }

    const data = await r.json();
    const texto = (data.content || [])
      .filter(function (c) { return c.type === "text"; })
      .map(function (c) { return c.text; })
      .join("");

    const parsed = parseJson(texto);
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
