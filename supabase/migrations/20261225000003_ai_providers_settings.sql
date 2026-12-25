-- PlanOA multi-provider AI settings & encrypted secret storage via Supabase Vault.
-- Adds proveedor column to learning_routes and route_batches, creates per-user
-- user_ai_settings with strict RLS, and exposes SECURITY DEFINER RPCs to store,
-- delete, and retrieve API keys encrypted at rest in vault.secrets.

alter table public.learning_routes
  add column if not exists proveedor text not null default 'openai'
  check (proveedor in ('openai', 'anthropic', 'google'));

alter table public.route_batches
  add column if not exists proveedor text not null default 'openai'
  check (proveedor in ('openai', 'anthropic', 'google'));

create table if not exists public.user_ai_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  default_provider text not null default 'openai'
    check (default_provider in ('openai', 'anthropic', 'google')),
  default_model text not null default 'gpt-6.2-sol',
  openai_secret_id uuid,
  openai_key_hint text,
  openai_updated_at timestamptz,
  anthropic_secret_id uuid,
  anthropic_key_hint text,
  anthropic_updated_at timestamptz,
  google_secret_id uuid,
  google_key_hint text,
  google_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists user_ai_settings_set_updated_at on public.user_ai_settings;
create trigger user_ai_settings_set_updated_at
  before update on public.user_ai_settings
  for each row execute function public.set_updated_at();

create or replace function public.cleanup_user_ai_vault_secrets()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from vault.secrets
  where id in (old.openai_secret_id, old.anthropic_secret_id, old.google_secret_id)
    and id is not null;
  return old;
end;
$$;

drop trigger if exists user_ai_settings_cleanup_vault on public.user_ai_settings;
create trigger user_ai_settings_cleanup_vault
  after delete on public.user_ai_settings
  for each row execute function public.cleanup_user_ai_vault_secrets();

-- Enable RLS and explicit grants
alter table public.user_ai_settings enable row level security;

revoke all on table public.user_ai_settings from public, anon, authenticated;
grant select, insert, update, delete on table public.user_ai_settings to authenticated;

drop policy if exists user_ai_settings_select on public.user_ai_settings;
create policy user_ai_settings_select
  on public.user_ai_settings for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists user_ai_settings_insert on public.user_ai_settings;
create policy user_ai_settings_insert
  on public.user_ai_settings for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists user_ai_settings_update on public.user_ai_settings;
create policy user_ai_settings_update
  on public.user_ai_settings for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists user_ai_settings_delete on public.user_ai_settings;
create policy user_ai_settings_delete
  on public.user_ai_settings for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Security-definer RPCs for Vault operations (scoped strictly to auth.uid())

create or replace function public.save_user_ai_key(
  p_provider text,
  p_api_key text,
  p_hint text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_key text := btrim(coalesce(p_api_key, ''));
  v_hint text := btrim(coalesce(p_hint, ''));
  v_name text;
  v_secret_id uuid;
begin
  if v_uid is null then
    raise exception 'Usuario no autenticado.' using errcode = '42501';
  end if;

  if p_provider not in ('openai', 'anthropic', 'google') then
    raise exception 'Proveedor inválido: %', p_provider using errcode = '22023';
  end if;

  if length(v_key) = 0 then
    raise exception 'La clave API no puede estar vacía.' using errcode = '22023';
  end if;

  insert into public.user_ai_settings (user_id)
  values (v_uid)
  on conflict (user_id) do nothing;

  v_name := 'planoa_' || v_uid::text || '_' || p_provider;

  if p_provider = 'openai' then
    select openai_secret_id into v_secret_id
    from public.user_ai_settings
    where user_id = v_uid;
  elsif p_provider = 'anthropic' then
    select anthropic_secret_id into v_secret_id
    from public.user_ai_settings
    where user_id = v_uid;
  else
    select google_secret_id into v_secret_id
    from public.user_ai_settings
    where user_id = v_uid;
  end if;

  if v_secret_id is null then
    select id into v_secret_id
    from vault.secrets
    where name = v_name
    limit 1;
  end if;

  if v_secret_id is not null and exists (select 1 from vault.secrets where id = v_secret_id) then
    perform vault.update_secret(
      v_secret_id,
      v_key,
      v_name,
      'PlanOA API key for ' || p_provider
    );
  else
    v_secret_id := vault.create_secret(
      v_key,
      v_name,
      'PlanOA API key for ' || p_provider
    );
  end if;

  if p_provider = 'openai' then
    update public.user_ai_settings
    set openai_secret_id = v_secret_id,
        openai_key_hint = v_hint,
        openai_updated_at = now()
    where user_id = v_uid;
  elsif p_provider = 'anthropic' then
    update public.user_ai_settings
    set anthropic_secret_id = v_secret_id,
        anthropic_key_hint = v_hint,
        anthropic_updated_at = now()
    where user_id = v_uid;
  else
    update public.user_ai_settings
    set google_secret_id = v_secret_id,
        google_key_hint = v_hint,
        google_updated_at = now()
    where user_id = v_uid;
  end if;
end;
$$;

create or replace function public.delete_user_ai_key(
  p_provider text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text;
  v_secret_id uuid;
begin
  if v_uid is null then
    raise exception 'Usuario no autenticado.' using errcode = '42501';
  end if;

  if p_provider not in ('openai', 'anthropic', 'google') then
    raise exception 'Proveedor inválido: %', p_provider using errcode = '22023';
  end if;

  v_name := 'planoa_' || v_uid::text || '_' || p_provider;

  if p_provider = 'openai' then
    select openai_secret_id into v_secret_id
    from public.user_ai_settings
    where user_id = v_uid;
  elsif p_provider = 'anthropic' then
    select anthropic_secret_id into v_secret_id
    from public.user_ai_settings
    where user_id = v_uid;
  else
    select google_secret_id into v_secret_id
    from public.user_ai_settings
    where user_id = v_uid;
  end if;

  delete from vault.secrets
  where (v_secret_id is not null and id = v_secret_id)
     or name = v_name;

  if p_provider = 'openai' then
    update public.user_ai_settings
    set openai_secret_id = null,
        openai_key_hint = null,
        openai_updated_at = null
    where user_id = v_uid;
  elsif p_provider = 'anthropic' then
    update public.user_ai_settings
    set anthropic_secret_id = null,
        anthropic_key_hint = null,
        anthropic_updated_at = null
    where user_id = v_uid;
  else
    update public.user_ai_settings
    set google_secret_id = null,
        google_key_hint = null,
        google_updated_at = null
    where user_id = v_uid;
  end if;
end;
$$;

create or replace function public.get_user_ai_key(
  p_provider text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_secret_id uuid;
  v_secret text;
begin
  if v_uid is null then
    raise exception 'Usuario no autenticado.' using errcode = '42501';
  end if;

  if p_provider not in ('openai', 'anthropic', 'google') then
    raise exception 'Proveedor inválido: %', p_provider using errcode = '22023';
  end if;

  if p_provider = 'openai' then
    select openai_secret_id into v_secret_id
    from public.user_ai_settings
    where user_id = v_uid;
  elsif p_provider = 'anthropic' then
    select anthropic_secret_id into v_secret_id
    from public.user_ai_settings
    where user_id = v_uid;
  else
    select google_secret_id into v_secret_id
    from public.user_ai_settings
    where user_id = v_uid;
  end if;

  if v_secret_id is null then
    return null;
  end if;

  select decrypted_secret into v_secret
  from vault.decrypted_secrets
  where id = v_secret_id;

  return v_secret;
end;
$$;

-- Restrict RPC execution strictly to authenticated users (and never anon/public)
revoke all on function public.cleanup_user_ai_vault_secrets() from public, anon, authenticated;
revoke all on function public.save_user_ai_key(text, text, text) from public, anon;
revoke all on function public.delete_user_ai_key(text) from public, anon;
revoke all on function public.get_user_ai_key(text) from public, anon;

grant execute on function public.save_user_ai_key(text, text, text) to authenticated;
grant execute on function public.delete_user_ai_key(text) to authenticated;
grant execute on function public.get_user_ai_key(text) to authenticated;
