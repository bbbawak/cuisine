// Operator-only policy generator. Provision dedicated Supabase Auth subjects,
// not service_role JWTs, and apply only after a private bucket is verified.
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
export function durableReelStoragePolicy({bucket,appUser,workerUser}={}){
 if(!/^chloe-reels-(?:production|staging)-[a-z0-9]{6,32}$/.test(bucket||'')||!uuid.test(appUser||'')||!uuid.test(workerUser||'')||appUser===workerUser)throw Error('Invalid scoped reel identities');
 const a=`auth.uid() = '${appUser}'::uuid`,w=`auth.uid() = '${workerUser}'::uuid`,b=`bucket_id = '${bucket}'`,raw="name ~ '^raw/[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}[.](mp4|mov|webm)$'",ready="name ~ '^rendition/[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}/[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}[.]mp4$'";
 // Deliberately no UPDATE/DELETE, no public or anonymous grants. The app
 // still checks owner/consent/moderation in its separate restricted DB ledger.
 return `create policy chloe_reel_bucket_read on storage.buckets for select to authenticated using (id = '${bucket}' and public = false and ((${a}) or (${w})));\ncreate policy chloe_reel_objects_read on storage.objects for select to authenticated using (${b} and ((${a}) or (${w})) and ((${raw}) or (${ready})));\ncreate policy chloe_reel_app_source_insert on storage.objects for insert to authenticated with check (${b} and (${a}) and (${raw}));\ncreate policy chloe_reel_worker_rendition_insert on storage.objects for insert to authenticated with check (${b} and (${w}) and (${ready}));\n`;
}
