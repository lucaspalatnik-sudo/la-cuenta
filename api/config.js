// Le dice al navegador qué hay configurado en el servidor.
// No devuelve ningún secreto: el Client ID de Google es público por diseño
// y las claves de los lectores de tickets nunca salen de acá.

export default function handler(req, res) {
  const lector =
    process.env.GEMINI_API_KEY ? "gemini" :
    process.env.OPENAI_API_KEY ? "openai" :
    process.env.ANTHROPIC_API_KEY ? "anthropic" : null;

  res.setHeader("cache-control", "public, max-age=60");
  res.status(200).json({
    googleClientId: process.env.GOOGLE_CLIENT_ID || null,
    scanReady: Boolean(lector),
    provider: lector
  });
}
