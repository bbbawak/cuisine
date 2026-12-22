-- Preserve canonical creator/recipe information with a versioned public reel.
-- Old rows (if any) without reviewed metadata remain hidden.
alter table cuisine_reel_media.publication add column metadata jsonb not null default '{}'::jsonb
  check (jsonb_typeof(metadata)='object' and octet_length(metadata::text)<=4096);
create or replace view cuisine_reel_media.visible_publication as
select p.id,p.owner_id,p.created_at,u.rendition_key,u.rendition_version,p.metadata
from cuisine_reel_media.publication p
join cuisine_reel_media.upload u on u.id=p.upload_id and u.owner_id=p.owner_id
where p.rights_confirmed and p.public_visibility_confirmed and p.moderation='approved'
 and p.withdrawn_at is null and u.state='ready' and u.archived_at is null
 and p.rendition_version=u.rendition_version
 and p.metadata ? 'authorName' and p.metadata ? 'username' and p.metadata ? 'recipeId';
revoke all on cuisine_reel_media.visible_publication from public;

create table cuisine_reel_media.reel_report (
  publication_id uuid not null references cuisine_reel_media.publication(id),
  reporter_id text not null check(length(reporter_id) between 1 and 160),
  created_at timestamptz not null default now(),
  primary key(publication_id,reporter_id)
);
alter table cuisine_reel_media.reel_report enable row level security;
revoke all on cuisine_reel_media.reel_report from public;
