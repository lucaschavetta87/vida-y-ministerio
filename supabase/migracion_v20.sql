-- Migración v20: Predicación Pública
-- Tabla de turnos de predicación pública (lunes a viernes, mañana y tarde).
-- Tablas de configuración de ubicaciones y retiros (editables).

-- 1) Tabla de turnos de predicación pública
create table if not exists predicacion_publica (
  id uuid primary key default gen_random_uuid(),
  fecha date not null,
  semana_inicio date not null,
  hora text,
  ubicacion text,
  retiro text,
  publicadores uuid[] default '{}',
  es_nota boolean default false,
  nota text,
  creado_en timestamptz default now(),
  actualizado_en timestamptz default now()
);

create index if not exists idx_predicacion_publica_fecha on predicacion_publica(fecha);
create index if not exists idx_predicacion_publica_semana on predicacion_publica(semana_inicio);

-- 2) Tabla de ubicaciones (config, editables)
create table if not exists predicacion_ubicaciones (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  orden int default 0
);

-- Unique constraints to prevent duplicates
alter table predicacion_ubicaciones add constraint if not exists predicacion_ubicaciones_nombre_unique unique (nombre);
alter table predicacion_retiro add constraint if not exists predicacion_retiro_nombre_unique unique (nombre);

-- Sembrar ubicaciones por defecto
insert into predicacion_ubicaciones (nombre, orden) values
  ('Mercado Cooperativo', 1),
  ('Banco Macro', 2),
  ('Mitre y Soler', 3),
  ('Centro Salud Nº17', 4),
  ('Farmacia del Plata', 5),
  ('Farmacia Teruya', 6)
on conflict (nombre) do nothing;

-- 3) Tabla de retiros (config, editables)
create table if not exists predicacion_retiro (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  orden int default 0
);

alter table predicacion_retiro add constraint if not exists predicacion_retiro_nombre_unique unique (nombre);

-- Sembrar retiros por defecto
insert into predicacion_retiro (nombre, orden) values
  ('Flia. Chavetta', 1),
  ('Flia Murua', 2),
  ('Flia. Garcia', 3),
  ('Flia Aciar', 4),
  ('Olga Vera', 5)
on conflict (nombre) do nothing;

-- 4) RLS
alter table predicacion_publica enable row level security;
alter table predicacion_ubicaciones enable row level security;
alter table predicacion_retiro enable row level security;

drop policy if exists "predicacion_publica_lectura" on predicacion_publica;
create policy "predicacion_publica_lectura" on predicacion_publica
  for select using (true);

drop policy if exists "predicacion_publica_escritura" on predicacion_publica;
create policy "predicacion_publica_escritura" on predicacion_publica
  for all using (true) with check (true);

drop policy if exists "predicacion_ubicaciones_lectura" on predicacion_ubicaciones;
create policy "predicacion_ubicaciones_lectura" on predicacion_ubicaciones
  for select using (true);

drop policy if exists "predicacion_ubicaciones_escritura" on predicacion_ubicaciones;
create policy "predicacion_ubicaciones_escritura" on predicacion_ubicaciones
  for all using (true) with check (true);

drop policy if exists "predicacion_retiro_lectura" on predicacion_retiro;
create policy "predicacion_retiro_lectura" on predicacion_retiro
  for select using (true);

drop policy if exists "predicacion_retiro_escritura" on predicacion_retiro;
create policy "predicacion_retiro_escritura" on predicacion_retiro
  for all using (true) with check (true);
