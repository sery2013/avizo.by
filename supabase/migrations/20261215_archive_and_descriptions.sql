-- Архив вместо удаления + пометка происхождения описания.
alter table public.apartments add column if not exists archived_at timestamptz;
alter table public.services add column if not exists archived_at timestamptz;
alter table public.local_deals add column if not exists archived_at timestamptz;

alter table public.apartments add column if not exists description_origin text;
alter table public.services add column if not exists description_origin text;
alter table public.local_deals add column if not exists description_origin text;

create index if not exists apartments_archived_idx on public.apartments (archived_at);
create index if not exists services_archived_idx on public.services (archived_at);
create index if not exists local_deals_archived_idx on public.local_deals (archived_at);
