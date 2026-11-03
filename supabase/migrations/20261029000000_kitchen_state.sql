-- One row per person per piece of kitchen data (meal plan, shopping list, pantry, saved recipes,
-- preferences). The app keeps working offline from its own copy and syncs these rows when signed in.
-- The newer updated_at wins when two devices disagree.
create table kitchen_state (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null check (char_length(key) between 1 and 64),
  value jsonb not null,
  updated_at timestamptz not null,
  primary key (user_id, key)
);

alter table kitchen_state enable row level security;

create policy kitchen_state_select on kitchen_state for select using (user_id = auth.uid());
create policy kitchen_state_insert on kitchen_state for insert with check (user_id = auth.uid());
create policy kitchen_state_update on kitchen_state for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy kitchen_state_delete on kitchen_state for delete using (user_id = auth.uid());
