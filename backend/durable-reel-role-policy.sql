-- Operator-applied after the durable media schema exists. NOLOGIN by default.
-- Provision separate login credentials securely, never reuse the app's main DB
-- role or the temporary staging rehearsal role. Not an automatic migration.
create role chloe_reel_app nologin noinherit;
create role chloe_reel_worker nologin noinherit;
create role chloe_reel_moderator nologin noinherit;

grant usage on schema cuisine_reel_media to chloe_reel_app,chloe_reel_worker,chloe_reel_moderator;
grant select on cuisine_reel_media.upload to chloe_reel_app,chloe_reel_worker;
grant insert(id,owner_id,source_key,source_type,source_bytes,expires_at)
  on cuisine_reel_media.upload to chloe_reel_app;
grant update(state,source_version,retry_at) on cuisine_reel_media.upload to chloe_reel_app;
grant update(state,attempts,lease_id,lease_until,retry_at,rendition_key,rendition_version)
  on cuisine_reel_media.upload to chloe_reel_worker;

create policy reel_app_upload_read on cuisine_reel_media.upload for select to chloe_reel_app using(true);
create policy reel_app_upload_reserve on cuisine_reel_media.upload for insert to chloe_reel_app
  with check(state='reserved' and source_version is null and archived_at is null);
create policy reel_app_upload_queue on cuisine_reel_media.upload for update to chloe_reel_app
  using(state='reserved' and archived_at is null)
  with check(state in ('queued','canceled') and archived_at is null);
create policy reel_worker_read on cuisine_reel_media.upload for select to chloe_reel_worker using(true);
create policy reel_worker_update on cuisine_reel_media.upload for update to chloe_reel_worker
  using(state in ('queued','processing') and archived_at is null)
  with check(state in ('queued','processing','ready','failed') and archived_at is null);

grant select on cuisine_reel_media.publication to chloe_reel_app,chloe_reel_moderator;
grant insert(id,upload_id,owner_id,rendition_version,rights_confirmed,public_visibility_confirmed,metadata)
  on cuisine_reel_media.publication to chloe_reel_app;
grant update(withdrawn_at) on cuisine_reel_media.publication to chloe_reel_app;
grant update(moderation) on cuisine_reel_media.publication to chloe_reel_moderator;
grant select on cuisine_reel_media.visible_publication to chloe_reel_app;
create policy reel_app_publication_read on cuisine_reel_media.publication for select to chloe_reel_app using(true);
create policy reel_app_publication_insert on cuisine_reel_media.publication for insert to chloe_reel_app
  with check(moderation='pending' and withdrawn_at is null and rights_confirmed and public_visibility_confirmed);
create policy reel_app_publication_withdraw on cuisine_reel_media.publication for update to chloe_reel_app
  using(true) with check(withdrawn_at is not null);
create policy reel_moderator_read on cuisine_reel_media.publication for select to chloe_reel_moderator using(true);
create policy reel_moderator_update on cuisine_reel_media.publication for update to chloe_reel_moderator
  using(withdrawn_at is null) with check(withdrawn_at is null);

grant select on cuisine_reel_media.reel_report to chloe_reel_app,chloe_reel_moderator;
grant insert(publication_id,reporter_id) on cuisine_reel_media.reel_report to chloe_reel_app;
create policy reel_report_app_read on cuisine_reel_media.reel_report for select to chloe_reel_app using(true);
create policy reel_report_app_write on cuisine_reel_media.reel_report for insert to chloe_reel_app with check(true);
create policy reel_report_moderator_read on cuisine_reel_media.reel_report for select to chloe_reel_moderator using(true);
