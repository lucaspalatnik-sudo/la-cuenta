// Le dice al navegador qué hay configurado en el servidor.
// No devuelve ningún secreto: el Client ID de Google es público por diseño
// y la clave de Anthropic nunca sale de acá.
//
// Variables de entorno:
//   GOOGLE_CLIENT_ID    para entrar con Google y guardar en Drive
//   ANTHROPIC_API_KEY   para leer la foto del ticket

export default function handler(req, res) {
  res.setHeader("cache-control", "public, max-age=60");
  res.status(200).json({
    googleClientId: process.env.GOOGLE_CLIENT_ID || null,
    scanReady: Boolean(process.env.ANTHROPIC_API_KEY)
  });
}
