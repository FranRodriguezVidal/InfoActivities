# Configuración inicial de Supabase para InfoActivities

## 1) Crear proyecto

1. Entrar en Supabase.
2. Crear proyecto nuevo con nombre `InfoActivities`.
3. Guardar la URL del proyecto y la `anon key`.

## 2) Variables de entorno

Copia `.env.example` a `.env` y rellena:

```bash
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu-anon-key
VITE_BOOTSTRAP_ADMIN_EMAIL=admin
VITE_BOOTSTRAP_ADMIN_PASSWORD=admin
VITE_DEMO_MODE=true
```

Importante:
- Nunca guardar la `service_role` en el frontend.
- Solo usar `admin/admin` en local o bootstrap inicial.

## 3) Crear la base de datos

Ejecuta el contenido de `supabase-schema.sql` en el SQL editor de Supabase.

Esto crea:
- `profiles`
- `participants`
- `activities`
- `activity_assignments`
- trigger para crear perfil al registrarse
- políticas RLS por rol

## 4) Configuración de autenticación

En Supabase:
- `Authentication > Providers` activar Email.
- Definir contraseña segura para usuario admin inicial.
- En producción, cambiar la contraseña inicial tras la creación del primer administrador.

## 5) Roles

Roles iniciales:
- `admin`
- `volunteer`
- `guest`

## 6) Próxima integración en React

En la app real, reemplazar el flujo demo por:
- `supabase.auth.signInWithPassword()`
- `supabase.from('profiles')...`
- `supabase.from('participants')...`
- `supabase.from('activities')...`
- `supabase.storage` para fotos de perfil

## 7) Despliegue

En Cloudflare Pages, añade estas variables de entorno:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_BOOTSTRAP_ADMIN_EMAIL`
- `VITE_BOOTSTRAP_ADMIN_PASSWORD`
- `VITE_DEMO_MODE`

La app se construye con `npm run build` y se publica en `dist`.
