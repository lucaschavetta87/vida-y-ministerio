-- ------------------------------------------------------------
-- VIDA Y MINISTERIO — LECTOR DEL ESTUDIO BÍBLICO
--
-- Permite que un NIÑO pueda leer el Estudio bíblico si tiene
-- tildado el rol "Lector Estudio Bíblico" en su ficha.
--
-- La app muestra como lectores:
--   · todos los hombres activos, y
--   · los niños activos que tengan este rol tildado.
--
-- Idempotente: se puede ejecutar más de una vez.
-- ------------------------------------------------------------

update roles
   set generos_permitidos = array['HOMBRE','NIÑO']::text[]
 where slug = 'lector';

insert into roles (nombre, slug, orden, generos_permitidos, activo)
values (
  'Lector Estudio Bíblico',
  'lector',
  12,
  array['HOMBRE','NIÑO']::text[],
  true
)
on conflict (slug) do update
  set nombre = 'Lector Estudio Bíblico',
      generos_permitidos = array['HOMBRE','NIÑO']::text[],
      activo = true;
