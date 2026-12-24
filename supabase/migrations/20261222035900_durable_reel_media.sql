-- Production media contract. Application and worker grants are deliberately not
-- made here: the operator must provision distinct least-privilege roles.
-- Never point the Preview rehearsal at this schema or expose it through PostgREST.
create schema cuisine_reel_media;
revoke all on schema cuisine_reel_media from public;

create table cuisine_reel_media.upload (
  id uuid primary key,
  owner_id text not null check (length(owner_id) between 1 and 160),
  source_key text not null unique check (source_key ~ '^raw/[a-f0-9-]{36}[.](mp4|mov|webm)$'),
  source_type text not null check (source_type in ('video/mp4','video/quicktime','video/webm')),
  source_bytes integer not null check (source_bytes between 16 and 6291456),
  source_version text,
  state text not null default 'reserved' check (state in ('reserved','queued','processing','ready','failed','canceled')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  retry_at timestamptz not null default now(),
  attempts integer not null default 0 check (attempts between 0 and 4),
  lease_id uuid,
  lease_until timestamptz,
  rendition_key text unique,
  rendition_version text,
  archived_at timestamptz,
  unique (id,owner_id),
  check (expires_at > created_at),
  check (state not in ('queued','processing','ready','failed') or coalesce(length(trim(source_version)),0)>0),
  check ((state='processing') = (lease_id is not null)),
  check ((state='processing') = (lease_until is not null)),
  check (rendition_key is null or rendition_key ~ '^rendition/[a-f0-9-]{36}/[a-f0-9-]{36}[.]mp4$'),
  check ((state='ready') = (rendition_key is not null)),
  check ((state='ready') = (coalesce(length(trim(rendition_version)),0)>0))
);
create index reel_media_pending_queue on cuisine_reel_media.upload (retry_at,created_at,id)
  where state='queued' and archived_at is null;
create index reel_media_expired_lease on cuisine_reel_media.upload (lease_until)
  where state='processing';
create index reel_media_owner_upload on cuisine_reel_media.upload (owner_id,created_at desc);

-- A listing cannot be delegated to a different owner, or made public by
-- claiming that a local-file post exists. Explicit rights are required.
create table cuisine_reel_media.publication (
  id uuid primary key,
  upload_id uuid not null unique,
  owner_id text not null,
  rendition_version text not null check (length(trim(rendition_version))>0),
  rights_confirmed boolean not null check (rights_confirmed),
  public_visibility_confirmed boolean not null check (public_visibility_confirmed),
  moderation text not null default 'pending' check (moderation in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  foreign key (upload_id,owner_id) references cuisine_reel_media.upload(id,owner_id)
);

-- Viewer/read routes must use this view (including just before streaming a range).
-- Keep storage private; a public listing ID is not a raw storage credential.
create view cuisine_reel_media.visible_publication as
select p.id,p.owner_id,p.created_at,u.rendition_key,u.rendition_version
from cuisine_reel_media.publication p
join cuisine_reel_media.upload u on u.id=p.upload_id and u.owner_id=p.owner_id
where p.rights_confirmed and p.public_visibility_confirmed and p.moderation='approved'
 and p.withdrawn_at is null and u.state='ready' and u.archived_at is null
 and p.rendition_version=u.rendition_version;

alter table cuisine_reel_media.upload enable row level security;
alter table cuisine_reel_media.publication enable row level security;
revoke all on all tables in schema cuisine_reel_media from public;
