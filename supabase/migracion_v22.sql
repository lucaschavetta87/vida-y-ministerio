-- ============================================================
-- VIDA Y MINISTERIO — Migración v22
-- Pegar en: Supabase > SQL Editor > New query > Run
-- (es idempotente: se puede volver a ejecutar sin romper nada)
--
--  1) Semana de la visita del superintendente de circuito.
--     El dato vive en la reunión de la semana (una sola fuente
--     de verdad, la fila de 'reuniones' con esa fecha_inicio).
--  2) En asignaciones mecánicas se guardan el discurso del
--     domingo y el nombre manual de quien lo da (también se usa
--     para el "Discurso final").
-- ============================================================

alter table public.reuniones
  add column if not exists visita_circuito boolean not null default false,
  add column if not exists visita_superintendente_nombre text,
  add column if not exists visita_discurso_titulo text;

comment on column public.reuniones.visita_circuito is
  'La semana es visita del superintendente de circuito';
comment on column public.reuniones.visita_superintendente_nombre is
  'Nombre del superintendente de circuito para el discurso de entresemana';
comment on column public.reuniones.visita_discurso_titulo is
  'Título del discurso de entresemana que reemplaza al Estudio bíblico';

alter table public.reunion_asignaciones_mecanicas
  add column if not exists visita_discurso_titulo text,
  add column if not exists visita_discurso_nombre text,
  add column if not exists visita_discurso_final_titulo text;

comment on column public.reunion_asignaciones_mecanicas.visita_discurso_titulo is
  'Título del discurso del domingo en la semana de visita';
comment on column public.reunion_asignaciones_mecanicas.visita_discurso_nombre is
  'Nombre manual de quien da el discurso del domingo y el discurso final';
comment on column public.reunion_asignaciones_mecanicas.visita_discurso_final_titulo is
  'Título del discurso final (por defecto "Discurso final")';
