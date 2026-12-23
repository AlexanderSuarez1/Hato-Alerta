# PLAN.md — HatoAlerta

## Stack fijo
Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · shadcn/ui · Supabase · pnpm

## Etapas
- [x] **Etapa 0:** Inicialización limpia del repositorio, reglas, limpieza de base y build estricto.
- [x] **Etapa 1:** Supabase Auth, tablas `fincas` y `perfiles`, login real y `middleware.ts`.
- [x] **Etapa 2:** Tablas `animales`, `eventos`, `alertas`, `auditoria`, políticas RLS y migración del store a Supabase.
- [ ] **Etapa 3 (ACTIVA):** Panel oculto de `super_admin` y control de límites de animales por plan.
- [ ] **Etapa 4:** Flujo de aprobación de altas/eventos del mayordomo y baja lógica ("Sacar del hato") exclusiva del propietario.
- [ ] **Etapa 5:** Módulo de contabilidad básica de finca (solo propietario).
- [ ] **Etapa 6:** PWA instalable (`manifest.json`, Service Worker) y sincronización offline-first con IndexedDB.
