# La Cuenta

Dividí un gasto entre varios: cargás el ticket, marcás quién gastó cada cosa y te dice
quién le debe a quién. Es una página web, sin build ni dependencias.

```
index.html                 la app entera (HTML + CSS + JS en un archivo)
api/scan.js                lee la foto del ticket (Gemini, OpenAI o Anthropic)
api/config.js              le avisa al navegador qué está configurado
manifest.webmanifest       para que se instale como acceso directo
icon.svg / icon-*.png      el ícono
favicon.ico                el ícono de la pestaña del navegador
apple-touch-icon.png       el ícono de la pantalla de inicio en iPhone
privacidad.html            Política de Privacidad (la pide Google)
terminos.html              Condiciones del Servicio (la pide Google)
vercel.json                cabeceras de caché
```

Sin entrar con Google, todo vive en el navegador de cada uno. Si entrás con Google,
los grupos y las cuentas guardadas se copian a una carpeta oculta de **tu propio Google
Drive** y te siguen a cualquier teléfono. No hay base de datos nuestra ni servidor con
tus datos: la app guarda en tu Drive, no en ningún lado más.

---

## 1. Subirla a Vercel

### Opción corta: arrastrar la carpeta

1. Entrá a <https://vercel.com/new> con tu cuenta.
2. Abajo de todo elegí la opción de subir una carpeta y arrastrá **toda** esta carpeta
   (no un zip, la carpeta descomprimida).
3. Deploy. En menos de un minuto te da una URL tipo `la-cuenta.vercel.app`.

### Opción con GitHub (recomendada si vas a seguir tocándola)

1. Creá un repo en GitHub y subí estos archivos.
2. En <https://vercel.com/new> elegí **Import Git Repository** y seleccionalo.
3. No toques nada de la configuración: Framework Preset en **Other**, sin build command,
   sin output directory. Deploy.

Desde ahí, cada `git push` publica sola la versión nueva.

### Opción con la terminal

```bash
npm i -g vercel
cd la-cuenta-vercel
vercel          # primera vez: te pregunta y crea el proyecto
vercel --prod   # publica a la URL definitiva
```

---

## 2. Que funcione el escaneo del ticket

Sin esto la app anda igual, pero solo con carga a mano: el botón de escanear
directamente no aparece.

Funciona con tres proveedores y elige solo el primero para el que encuentre una clave.
No hay que configurar cuál: alcanza con cargar una.

| Variable | Proveedor | Costo | Dónde se saca |
|---|---|---|---|
| `GEMINI_API_KEY` | Google Gemini | **tiene nivel gratuito** | <https://aistudio.google.com/apikey> |
| `OPENAI_API_KEY` | OpenAI | pago | <https://platform.openai.com/api-keys> |
| `ANTHROPIC_API_KEY` | Anthropic | pago | <https://console.anthropic.com> |

Si cargás más de una, el orden de preferencia es el de la tabla.

Opcionales, para cambiar el modelo: `GEMINI_MODEL` (por defecto `gemini-2.5-flash`),
`OPENAI_MODEL` (`gpt-4o-mini`), `ANTHROPIC_MODEL` (`claude-sonnet-5-5`). Si el proveedor
discontinúa un modelo, la respuesta trae `bad_model` y se arregla poniendo otro en esa
variable, sin tocar el código.

### Pasos

1. Sacá la clave del proveedor que elijas. Para Gemini: entrás a AI Studio con tu cuenta
   de Google, **Get API key**, y listo; el nivel gratuito alcanza de sobra para dividir
   cuentas entre amigos.
2. En Vercel: proyecto → **Settings** → **Environment Variables** → agregá la variable
   con su valor, marcando los tres entornos.
3. **Volvé a publicar**: las variables no entran en un deploy ya hecho.
   **Deployments** → `···` del último → **Redeploy**.

### Cómo probar que quedó bien

Abrí `https://TU-URL.vercel.app/api/config`:

- `"scanReady": true` y `"provider": "gemini"` → está conectado y con cuál.
- `"scanReady": false` → falta la variable, o falta volver a publicar.

La foto se achica a 1600px en el teléfono antes de salir, así que viaja poco. La clave
nunca sale del servidor: el navegador solo habla con tu `/api/scan`.

> Si publicás la URL y la comparte mucha gente, cualquiera puede gastar tu cuota
> escaneando tickets. Si eso te preocupa, en Vercel podés dejar el proyecto detrás de
> **Deployment Protection** (Settings → Deployment Protection).

## 3. Entrar con Google (opcional)

Sirve para que los grupos y el historial no queden atados a un solo teléfono. Se guardan
en `appDataFolder`, una carpeta oculta de Drive que solo esta app puede ver: no le
aparece al usuario entre sus archivos ni le ocupa espacio visible.

Si no configurás esto, la app anda igual y guarda todo en el navegador. El botón
"Entrar con Google" directamente no aparece.

### Crear el Client ID

1. Entrá a <https://console.cloud.google.com> y creá un proyecto (o usá uno que tengas).
2. **APIs y servicios** → **Biblioteca** → buscá **Google Drive API** → *Habilitar*.
3. **APIs y servicios** → **Pantalla de consentimiento de OAuth**:
   - Tipo de usuario: **Externo**.
   - Completá nombre de la app (La Cuenta), tu mail de soporte y tu mail de contacto.
   - En **Permisos** agregá `https://www.googleapis.com/auth/drive.appdata`.
   - Mientras la app esté en modo **Prueba**, solo entran los mails que agregues en
     *Usuarios de prueba* (hasta 100). Para que entre cualquiera hay que **Publicar**;
     como `drive.appdata` no es un permiso sensible, se publica sin revisión de Google.
4. **APIs y servicios** → **Credenciales** → **Crear credenciales** → **ID de cliente de OAuth**:
   - Tipo: **Aplicación web**.
   - En **Orígenes autorizados de JavaScript** agregá tu dominio exacto, sin barra final:
     `https://tu-proyecto.vercel.app`. Si vas a probar local, sumá `http://localhost:3000`.
   - No hace falta completar URI de redireccionamiento.
5. Copiá el **Client ID** (termina en `.apps.googleusercontent.com`).

### Las tres URLs que pide Google

En la pantalla **Branding** de Google Auth Platform hay tres campos obligatorios para
publicar la app. Con este proyecto ya desplegado, se completan así:

| Campo | Qué poner |
|---|---|
| Página principal de la aplicación | `https://TU-PROYECTO.vercel.app/` |
| Vínculo a la Política de Privacidad | `https://TU-PROYECTO.vercel.app/privacidad.html` |
| Vínculo a las Condiciones del Servicio | `https://TU-PROYECTO.vercel.app/terminos.html` |

Las dos páginas ya están completas con los datos de contacto: Lucas Palatnik,
lucaspalatnik@gmail.com, y ley argentina en las Condiciones.

Las dos páginas tienen que estar publicadas y abrirse sin necesidad de iniciar sesión:
Google las visita para verificarlas. Probá las tres URLs en el navegador antes de
guardarlas.

### Verificar que el sitio es tuyo

Google pide demostrar que controlás el dominio antes de mostrar el nombre y el logo en la
pantalla de permisos. Se hace en Google Search Console, con la misma cuenta del proyecto:

1. <https://search.google.com/search-console> → Agregar propiedad → **Prefijo de la URL**
   (no "Dominio", que necesita tocar el DNS de `vercel.app`).
2. Pegá la URL de tu proyecto, con la barra final.
3. Método **Archivo HTML**. El archivo ya está incluido en el proyecto:
   `google2ee6f59dfb00d5bf.html`, en la raíz. No lo borres nunca: Google lo revisa
   cada tanto y si desaparece pierde la verificación.
4. Comprobá que abra en el navegador y tocá **Verificar** en Search Console.
5. Esperá 24 horas antes de volver a pedir la verificación de marca.

No borres ese archivo nunca: Google lo revisa cada tanto.

La verificación de marca es opcional: sin ella la app funciona igual, solo que la pantalla
de permisos muestra el dominio en lugar del nombre y el logo.

### Cargarlo en Vercel

En **Settings** → **Environment Variables** agregá:

| Name | Value |
|---|---|
| `GOOGLE_CLIENT_ID` | el Client ID que copiaste |

Y volvé a publicar (**Redeploy**), igual que con la clave de Anthropic.

> El Client ID es público, viaja al navegador y no es un secreto: la seguridad la da la
> lista de orígenes autorizados. Si cambiás de dominio, agregalo ahí o la sesión falla.

Para verificar: abrí `https://TU-URL.vercel.app/api/config`. Tiene que devolver tu
Client ID y `"scanReady": true`.

### Cómo se comporta

- Al entrar por primera vez, lo que tenías en el teléfono se **une** con lo que haya en
  Drive, sin pisar nada: si el mismo grupo está en los dos lados, gana el más reciente.
- Después, cada cambio se guarda solo, con un cartelito de estado en el Perfil.
- La sesión se renueva sola mientras tengas sesión de Google en ese navegador.
- **Salir** borra la sesión del teléfono; los datos siguen en tu Drive y vuelven cuando
  entrás de nuevo.
- La cuenta que estás dividiendo en ese momento **no** se sincroniza: es del teléfono
  hasta que la guardás.

---

## 4. Dejarla en la pantalla de inicio

La primera vez que alguien la abre le aparece un cartel que detecta solo el equipo y
le muestra los pasos de ese sistema (igual puede ver los otros dos con las solapas):

- **iPhone (Safari):** botón Compartir → *Agregar a inicio* → *Agregar*.
- **Android (Chrome):** los tres puntitos → *Agregar a pantalla principal*.
- **Computadora (Chrome o Edge):** el ícono de instalar en la barra de direcciones.

Queda con ícono propio y se abre en pantalla completa, sin la barra del navegador.
Sigue siendo una página web: no pasa por App Store ni Play Store.

---

## 6. Probarla en tu compu

No necesita build. Cualquier servidor estático sirve para ver la interfaz:

```bash
npx serve .
```

Para probar además el escaneo hace falta el entorno de Vercel, que levanta la función:

```bash
npm i -g vercel
vercel dev
```

Creá un archivo `.env.local` con `GEMINI_API_KEY=...` y, si vas a probar la
sesión, `GOOGLE_CLIENT_ID=...` (acordate de sumar `http://localhost:3000` a los orígenes
autorizados). Ese archivo está en el `.gitignore`: no lo subas.

---

## 5. Cómo se carga el ticket

- **En el teléfono:** dos botones, *Sacar una foto* (abre la cámara directo) y
  *Subir una foto* (de la galería o archivos).
- **En la computadora:** un solo botón, *Subir una foto del ticket*.
- En los dos casos podés elegir varias fotos a la vez y las lee una tras otra.
- Sin clave de API configurada esos botones no aparecen y queda *Agregar a mano*.

## El ícono en el teléfono

El de iPhone (`apple-touch-icon.png`) va **opaco y cuadrado a propósito**: iOS le
aplica su propia máscara redondeada. Si tuviera transparencia o esquinas redondeadas
propias, iOS le pinta el fondo de negro.

Si ya la tenías en la pantalla de inicio, el ícono viejo quedó copiado ahí: hay que
borrar el acceso directo y volver a agregarlo.

## Si el ícono viejo no se actualiza

Los navegadores se quedan con el favicon anterior bastante tiempo. Los archivos se
piden con `?v=2`, así que una recarga forzada alcanza: **Ctrl+Shift+R** (o **Cmd+Shift+R**
en Mac). En el teléfono, si la tenías en la pantalla de inicio, hay que sacar el acceso
directo y volver a agregarlo: el ícono se copia al instalarla y no se refresca solo.

Si tocás el diseño del ícono, subí el número de versión (`?v=3`) en los `<link>` de
`index.html` y en `manifest.webmanifest`.

## Las páginas legales

`privacidad.html` y `terminos.html` son plantillas redactadas para esta app concreta:
describen que no hay base de datos propia, qué permisos de Google se piden, qué pasa con
la foto del ticket y cómo borrar todo. Si cambiás cómo funciona la app, actualizalas.

No son asesoramiento legal. Si la vas a publicar para mucha gente o cobrar por ella,
conviene que las revise alguien que sepa.

## Notas

- `api/scan.js` tiene su propia copia del prompt que lee el ticket. Si cambiás el de
  `index.html`, acordate de cambiar los dos.
- El proveedor del lector se elige solo según qué clave esté cargada; para cambiarlo,
  borrás una variable y ponés otra.
- El `localStorage` guarda hasta 40 cuentas; de ahí en más va borrando las más viejas.
- Si alguna vez querés reiniciar todo en un teléfono: Empezar de nuevo borra la cuenta
  en curso, y borrar los datos del sitio en el navegador borra también grupos e historial.
