alter table public.clients
  drop constraint if exists clients_experience_level_check,
  drop column if exists experience_level;
