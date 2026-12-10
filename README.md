# InfoActivities

Aplicación web para la gestión de participantes, voluntarios y actividades de FESORCAM.

## Requisitos

- Node.js 18+
- npm
- Cuenta Supabase gratuita
- Acceso a Cloudflare Pages

## Instalación

1. Copia `.env.example` a `.env` y rellena tus valores de Supabase:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_BOOTSTRAP_ADMIN_EMAIL`
   - `VITE_BOOTSTRAP_ADMIN_PASSWORD`
   - `VITE_DEMO_MODE`
2. Instala dependencias:
   ```bash
   npm install
   ```
3. Ejecuta la aplicación:
   ```bash
   npm run dev
   ```

## Configuración inicial de Supabase

1. Crea un proyecto gratuito en Supabase.
2. Crea primero la base de datos usando el archivo `supabase-schema.sql` desde el SQL editor de Supabase.
3. En `Authentication > Providers`, activa Email.
4. En `Authentication > Users`, crea la cuenta inicial del administrador con un proceso seguro.
5. Habilita Row Level Security y revisa las políticas generadas por el SQL.
6. Configura Storage para fotografías de perfil si se va a usar en producción.

## Despliegue en Cloudflare Pages

1. Conecta el repositorio de GitHub con Cloudflare Pages.
2. Configura el build command como `npm run build`.
3. Configura el output directory como `dist`.
4. Añade las variables de entorno con los mismos nombres que en `.env.example`.
5. Asegúrate de que la app usa el historial HTML5 para que las rutas de React funcionen con `BrowserRouter`.

## Seguridad

- No se guardan claves privadas en el frontend.
- Las credenciales `admin/admin` solo deben usarse en local o en la configuración inicial.
- En producción, el administrador debe cambiar la contraseña inicial y crear cuentas desde un flujo seguro.
- Las políticas RLS y permisos deben verificarse en Supabase.

## Estructura inicial

- `src/components`: componentes visuales y layout.
- `src/pages`: páginas principales.
- `src/context`: almacenamiento global y autenticación.
- `src/services`: importación/exportación y lógica de datos.
- `src/types`: tipos TypeScript.
- `src/config`: configuración de entorno y Supabase.
- `src/utils`: utilidades pequeñas.
