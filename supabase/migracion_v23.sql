-- ============================================================
-- VIDA Y MINISTERIO — Migración v23
-- Pegar en: Supabase > SQL Editor > New query > Run
-- (es idempotente: se puede volver a ejecutar sin romper nada)
--
--  1) Datos de emergencia ampliados: familiares y necesidades
--     especiales de cada persona.
-- ============================================================

alter table public.participantes
  add column if not exists familiares text,
  add column if not exists necesidades_especiales text;

comment on column public.participantes.familiares is
  'Familiares de la persona (a quién avisar en una emergencia).';

comment on column public.participantes.necesidades_especiales is
  'Necesidades especiales: salud, movilidad, medicación, alergias...';
