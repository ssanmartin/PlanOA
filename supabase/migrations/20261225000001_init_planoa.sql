-- PlanOA initial schema (v1.7.0)
-- Reference MINEDUC curriculum tables + user-owned batches and learning routes with strict RLS.

create table if not exists public.curriculum_documents (
  id text primary key,
  titulo text not null,
  url text not null,
  edicion text not null,
  sha256_pdf text not null,
  sha256_paginas text not null,
  archivo_paginas text not null,
  observaciones jsonb not null default '[]'::jsonb,
  fecha_repositorio text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.curriculum_courses (
  id text primary key,
  asignatura text not null,
  curso text not null,
  prefijo text not null,
  programa_id text not null references public.curriculum_documents(id),
  base_id text not null references public.curriculum_documents(id),
  paginas_orientaciones integer[] not null default '{}',
  paginas_transversales integer[] not null default '{}',
  unidades jsonb not null default '[]'::jsonb
);

create table if not exists public.curriculum_objectives (
  id bigint generated always as identity primary key,
  course_id text not null references public.curriculum_courses(id) on delete cascade,
  oa_number integer not null,
  oa_code text not null,
  texto text not null,
  unidades integer[] not null default '{}',
  paginas_bases integer[] not null default '{}',
  unique (course_id, oa_number)
);

create index if not exists curriculum_objectives_course_id_idx
  on public.curriculum_objectives (course_id);

create index if not exists curriculum_objectives_fts_idx
  on public.curriculum_objectives
  using gin (to_tsvector('spanish', oa_code || ' ' || texto));

create table if not exists public.curriculum_pages (
  document_id text not null references public.curriculum_documents(id) on delete cascade,
  page_number integer not null,
  texto text not null,
  primary key (document_id, page_number)
);

create table if not exists public.route_batches (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  nombre text not null,
  source_filename text,
  total_rows integer not null default 0,
  completed_rows integer not null default 0,
  failed_rows integer not null default 0,
  incluir_revision_docente boolean not null default true,
  modelo text not null,
  estado text not null default 'preparado'
    check (estado in ('preparado', 'procesando', 'completado', 'completado_con_errores', 'error')),
  resumen jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists route_batches_user_created_idx
  on public.route_batches (user_id, created_at desc);

create table if not exists public.learning_routes (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  batch_id uuid references public.route_batches(id) on delete set null,
  id_ruta text not null,
  asignatura text not null,
  curso text not null,
  titulo text,
  estado text not null default 'borrador'
    check (estado in ('borrador', 'validado', 'preparado', 'generando', 'completado', 'error')),
  incluir_figuras boolean not null default false,
  incluir_revision_docente boolean not null default true,
  modelo text,
  version text not null default '1.7.0',
  entrada jsonb not null,
  entrada_original jsonb,
  objetivos_aprendizaje jsonb not null default '[]'::jsonb,
  origen_definiciones jsonb,
  fuentes_curriculares jsonb,
  solicitud jsonb,
  contenido jsonb,
  paquete_completo jsonb,
  generacion jsonb,
  metricas jsonb,
  validacion_avisos jsonb not null default '[]'::jsonb,
  error_detalle text,
  minutos_totales integer,
  es_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists learning_routes_user_created_idx
  on public.learning_routes (user_id, created_at desc);

create index if not exists learning_routes_user_subject_grade_idx
  on public.learning_routes (user_id, asignatura, curso);

create index if not exists learning_routes_batch_id_idx
  on public.learning_routes (batch_id);

-- Updated-at trigger (security invoker, explicit empty search_path)
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists route_batches_set_updated_at on public.route_batches;
create trigger route_batches_set_updated_at
  before update on public.route_batches
  for each row execute function public.set_updated_at();

drop trigger if exists learning_routes_set_updated_at on public.learning_routes;
create trigger learning_routes_set_updated_at
  before update on public.learning_routes
  for each row execute function public.set_updated_at();

-- Enable RLS on all public tables
alter table public.curriculum_documents enable row level security;
alter table public.curriculum_courses enable row level security;
alter table public.curriculum_objectives enable row level security;
alter table public.curriculum_pages enable row level security;
alter table public.route_batches enable row level security;
alter table public.learning_routes enable row level security;

-- Explicit grants for Data API roles
revoke all on table public.curriculum_documents from anon, authenticated;
revoke all on table public.curriculum_courses from anon, authenticated;
revoke all on table public.curriculum_objectives from anon, authenticated;
revoke all on table public.curriculum_pages from anon, authenticated;
revoke all on table public.route_batches from anon, authenticated;
revoke all on table public.learning_routes from anon, authenticated;

grant select on table public.curriculum_documents to anon, authenticated;
grant select on table public.curriculum_courses to anon, authenticated;
grant select on table public.curriculum_objectives to anon, authenticated;
grant select on table public.curriculum_pages to authenticated;

grant select, insert, update, delete on table public.route_batches to authenticated;
grant select, insert, update, delete on table public.learning_routes to authenticated;

-- Curriculum policies (read-only reference data)
drop policy if exists curriculum_documents_select on public.curriculum_documents;
create policy curriculum_documents_select
  on public.curriculum_documents for select
  to authenticated, anon
  using (true);

drop policy if exists curriculum_courses_select on public.curriculum_courses;
create policy curriculum_courses_select
  on public.curriculum_courses for select
  to authenticated, anon
  using (true);

drop policy if exists curriculum_objectives_select on public.curriculum_objectives;
create policy curriculum_objectives_select
  on public.curriculum_objectives for select
  to authenticated, anon
  using (true);

drop policy if exists curriculum_pages_select on public.curriculum_pages;
create policy curriculum_pages_select
  on public.curriculum_pages for select
  to authenticated
  using (true);

-- route_batches policies (strict per-user isolation with cached auth.uid())
drop policy if exists route_batches_select on public.route_batches;
create policy route_batches_select
  on public.route_batches for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists route_batches_insert on public.route_batches;
create policy route_batches_insert
  on public.route_batches for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists route_batches_update on public.route_batches;
create policy route_batches_update
  on public.route_batches for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists route_batches_delete on public.route_batches;
create policy route_batches_delete
  on public.route_batches for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- learning_routes policies (strict per-user isolation with cached auth.uid())
drop policy if exists learning_routes_select on public.learning_routes;
create policy learning_routes_select
  on public.learning_routes for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists learning_routes_insert on public.learning_routes;
create policy learning_routes_insert
  on public.learning_routes for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists learning_routes_update on public.learning_routes;
create policy learning_routes_update
  on public.learning_routes for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists learning_routes_delete on public.learning_routes;
create policy learning_routes_delete
  on public.learning_routes for delete
  to authenticated
  using ((select auth.uid()) = user_id);
