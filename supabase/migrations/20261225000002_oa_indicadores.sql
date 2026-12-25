-- PlanOA migration: extend curriculum schema for full 1° Básico - 4° Medio OA & Indicadores dataset

-- 1. Extend curriculum_courses
alter table public.curriculum_courses
  alter column programa_id drop not null,
  alter column base_id drop not null,
  alter column prefijo drop not null;

alter table public.curriculum_courses
  add column if not exists ciclo text not null default 'Básica',
  add column if not exists plan text not null default 'plan_comun',
  add column if not exists curso_orden smallint not null default 0,
  add column if not exists tiene_programa_pdf boolean not null default false;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'curriculum_courses_ciclo_check'
  ) then
    alter table public.curriculum_courses
      add constraint curriculum_courses_ciclo_check
      check (ciclo in ('Básica', 'Media'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'curriculum_courses_plan_check'
  ) then
    alter table public.curriculum_courses
      add constraint curriculum_courses_plan_check
      check (plan in ('plan_comun', 'plan_diferenciado_hc'));
  end if;
end;
$$;

-- Backfill existing 12 PDF-backed courses
update public.curriculum_courses
set
  tiene_programa_pdf = (programa_id is not null and base_id is not null),
  ciclo = case when curso ilike '%medio%' then 'Media' else 'Básica' end,
  curso_orden = case
    when curso ilike '7%' then 7
    when curso ilike '8%' then 8
    when curso ilike '1%medio%' then 9
    when curso ilike '2%medio%' then 10
    else curso_orden
  end,
  curso = case
    when curso ilike '7%b%sico%' then '7° Básico'
    when curso ilike '8%b%sico%' then '8° Básico'
    when curso ilike '1%medio%' then '1° Medio'
    when curso ilike '2%medio%' then '2° Medio'
    else curso
  end;

create index if not exists curriculum_courses_ciclo_orden_idx
  on public.curriculum_courses (ciclo, curso_orden, asignatura);

-- 2. Extend curriculum_objectives
alter table public.curriculum_objectives
  drop constraint if exists curriculum_objectives_course_id_oa_number_key;

alter table public.curriculum_objectives
  alter column oa_number drop not null;

alter table public.curriculum_objectives
  add column if not exists external_oa_id text unique,
  add column if not exists eje_nucleo text,
  add column if not exists tipo_objetivo text not null default 'conocimiento',
  add column if not exists estado_curricular text not null default 'vigente',
  add column if not exists fuente_oa text,
  add column if not exists oa_sort_order integer not null default 0;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'curriculum_objectives_tipo_check'
  ) then
    alter table public.curriculum_objectives
      add constraint curriculum_objectives_tipo_check
      check (tipo_objetivo in ('conocimiento', 'habilidad', 'actitud'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'curriculum_objectives_estado_check'
  ) then
    alter table public.curriculum_objectives
      add constraint curriculum_objectives_estado_check
      check (estado_curricular in ('vigente', 'propuesta'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'curriculum_objectives_course_id_oa_code_key'
  ) then
    alter table public.curriculum_objectives
      add constraint curriculum_objectives_course_id_oa_code_key
      unique (course_id, oa_code);
  end if;
end;
$$;

update public.curriculum_objectives
set oa_sort_order = coalesce(oa_number, 0)
where oa_sort_order = 0 and oa_number is not null;

drop index if exists public.curriculum_objectives_fts_idx;
create index curriculum_objectives_fts_idx
  on public.curriculum_objectives
  using gin (to_tsvector('spanish', oa_code || ' ' || coalesce(eje_nucleo, '') || ' ' || texto));

create index if not exists curriculum_objectives_course_sort_idx
  on public.curriculum_objectives (course_id, oa_sort_order);

create index if not exists curriculum_objectives_tipo_idx
  on public.curriculum_objectives (tipo_objetivo);

-- 3. Create curriculum_indicators
create table if not exists public.curriculum_indicators (
  id bigint generated always as identity primary key,
  objective_id bigint not null references public.curriculum_objectives(id) on delete cascade,
  external_oa_id text not null,
  indicator_number integer not null,
  texto text not null,
  alcance text not null check (alcance in ('objective', 'mixed', 'unit')),
  fuente_indicadores text not null,
  unique (objective_id, indicator_number)
);

create index if not exists curriculum_indicators_objective_idx
  on public.curriculum_indicators (objective_id, indicator_number);

create index if not exists curriculum_indicators_fts_idx
  on public.curriculum_indicators
  using gin (to_tsvector('spanish', texto));

alter table public.curriculum_indicators enable row level security;

revoke all on table public.curriculum_indicators from anon, authenticated;
grant select on table public.curriculum_indicators to anon, authenticated;

drop policy if exists curriculum_indicators_select on public.curriculum_indicators;
create policy curriculum_indicators_select
  on public.curriculum_indicators for select
  to authenticated, anon
  using (true);
