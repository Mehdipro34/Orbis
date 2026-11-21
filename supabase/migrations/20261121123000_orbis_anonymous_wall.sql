
create table if not exists public.orbis_wall_thoughts (
  id uuid primary key default gen_random_uuid(),
  body varchar(220) not null check (char_length(body) between 3 and 220),
  kind text not null check (kind in ('idea', 'goal', 'buy')),
  tag varchar(32) not null,
  status text not null default 'approved' check (status in ('approved', 'hidden')),
  boosts integer not null default 0 check (boosts >= 0),
  created_at timestamptz not null default now()
);

create index if not exists orbis_wall_thoughts_public_feed_idx
  on public.orbis_wall_thoughts (created_at desc, id desc)
  where status = 'approved';

create table if not exists public.orbis_wall_rate_limits (
  client_hash text primary key check (length(client_hash) = 64),
  last_post_at timestamptz not null
);

create table if not exists public.orbis_wall_boosts (
  thought_id uuid not null references public.orbis_wall_thoughts(id) on delete cascade,
  client_hash text not null check (length(client_hash) = 64),
  created_at timestamptz not null default now(),
  primary key (thought_id, client_hash)
);

alter table public.orbis_wall_thoughts enable row level security;
alter table public.orbis_wall_rate_limits enable row level security;
alter table public.orbis_wall_boosts enable row level security;

revoke all on table public.orbis_wall_thoughts from anon, authenticated;
revoke all on table public.orbis_wall_rate_limits from anon, authenticated;
revoke all on table public.orbis_wall_boosts from anon, authenticated;

grant select on table public.orbis_wall_thoughts to anon, authenticated;
grant all on table public.orbis_wall_thoughts to service_role;
grant all on table public.orbis_wall_rate_limits to service_role;
grant all on table public.orbis_wall_boosts to service_role;

drop policy if exists orbis_wall_public_read on public.orbis_wall_thoughts;
create policy orbis_wall_public_read on public.orbis_wall_thoughts
  for select to anon, authenticated using (status = 'approved');

create or replace function public.orbis_wall_claim_rate_limit(p_client_hash text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare changed_rows integer;
begin
  if p_client_hash is null or length(p_client_hash) <> 64 then return false; end if;
  insert into public.orbis_wall_rate_limits (client_hash, last_post_at)
  values (p_client_hash, now())
  on conflict (client_hash) do update
    set last_post_at = excluded.last_post_at
    where public.orbis_wall_rate_limits.last_post_at <= now() - interval '60 seconds';
  get diagnostics changed_rows = row_count;
  return changed_rows = 1;
end;
$$;

revoke all on function public.orbis_wall_claim_rate_limit(text) from public, anon, authenticated;
grant execute on function public.orbis_wall_claim_rate_limit(text) to service_role;

create or replace function public.orbis_wall_increment_boost()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.orbis_wall_thoughts set boosts = boosts + 1
   where id = new.thought_id and status = 'approved';
  return new;
end;
$$;

revoke all on function public.orbis_wall_increment_boost() from public, anon, authenticated;
grant execute on function public.orbis_wall_increment_boost() to service_role;

drop trigger if exists orbis_wall_boost_count_trigger on public.orbis_wall_boosts;
create trigger orbis_wall_boost_count_trigger
  after insert on public.orbis_wall_boosts
  for each row execute function public.orbis_wall_increment_boost();

notify pgrst, 'reload schema';
