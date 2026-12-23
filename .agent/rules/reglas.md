# Reglas del Proyecto — HatoAlerta

## 1. Control de Git y Commits (ESTRICTA)
- NUNCA ejecutes `git add`, `git commit`, `git push`, `git merge`, `git rebase`, `git reset` ni modifiques ramas.
- Todos los commits y pushes los realiza EXCLUSIVAMENTE el propietario del repositorio desde su terminal.
- Solo puedes ejecutar comandos de lectura (`git status`, `git diff`) si el usuario lo pide explícitamente.
- No agregues firmas de IA, co-autores ni mensajes automáticos en ningún archivo.

## 2. Código limpio y sin comentarios innecesarios
- NO escribas comentarios obvios, narrativos, de relleno ni bloques explicando qué hace una línea o componente simple.
- NO dejes código comentado, `console.log` de depuración ni `TODO` sin autorización.
- Solo se permite un comentario breve de una línea cuando una regla de negocio o cálculo técnico no sea evidente por el nombre de la función.
- Prioriza nombres claros en español para el dominio (`fincas`, `animales`, `eventos`, `alertas`) y funciones pequeñas que se entiendan sin comentarios.

## 3. Trabajo estricto por etapas
- Lee `PLAN.md` antes de iniciar cualquier tarea.
- Ejecuta ÚNICAMENTE los archivos y requerimientos de la etapa marcada como ACTIVA.
- No adelantes tablas, rutas, dependencias ni pantallas de etapas futuras.
- Al terminar una etapa, detente, lista los archivos creados/modificados y entrega los pasos de verificación manual + resultado de `pnpm build`.

## 4. Preservación de arquitectura y diseño
- Stack fijo: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, shadcn/ui, Supabase y pnpm.
- No reescribas ni reordenes `app/globals.css` sin solicitud expresa; respeta la paleta (`#2f6b45`), tipografías y layout móvil (`max-w-lg`).
- Mantén `lib/rules.ts`, `lib/fechas.ts` y `lib/validacion.ts` como fuente de verdad de la lógica reproductiva.

## 5. Seguridad y privacidad
- Nunca expongas claves privadas ni subas `.env.local` al repositorio.
- Toda tabla de negocio debe aislarse por `finca_id` mediante Row Level Security (RLS) en Supabase.
- Ningún registro productivo se elimina con `DELETE` físico desde la app; usar siempre borrado lógico (`activo = false`).
