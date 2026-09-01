-- Schedule and bookings test fixtures for Auth/client user
-- 2400e8aa-b186-40f3-8f05-39ebe0cc2577.
--
-- Run in the Supabase SQL editor or with:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 \
--     -f supabase/seed_client_schedule_bookings.sql
--
-- The fixed package and group-class catalogs are never extended. Group sessions
-- come from the existing class_templates through generate_classes_from_templates().
-- The only concrete class inserted directly is the standard Personal Training row
-- required to represent a booked PT slot.
--
-- Stable negative IDs make the fixtures safe to replace on every run without
-- touching ordinary positive identity values or the client's real records.

begin;

set local app.suppress_pt_request_push = 'on';

do $$
declare
  v_target_user_id constant uuid := '2400e8aa-b186-40f3-8f05-39ebe0cc2577';
  v_owner_user_id constant uuid := 'faba07b2-d934-4f47-ba79-59b409259650';
  v_client_id bigint;
  v_coach_user_id uuid;
  v_coach_name text;
  v_timezone text;
  v_today date;
  v_group_package_id bigint;
  v_group_package_credits integer;
  v_pt_package_id bigint;
  v_pt_package_credits integer;
  v_group_class_1_id bigint;
  v_group_class_2_id bigint;
  v_group_title_1 text;
  v_group_title_2 text;
  v_group_start_1 timestamptz;
  v_group_end_1 timestamptz;
  v_group_start_2 timestamptz;
  v_group_end_2 timestamptz;
  v_group_coach_1 text;
  v_group_coach_2 text;
  v_pt_open_start timestamptz := date_trunc('hour', now()) + interval '3 hours';
  v_pt_booked_start timestamptz;
begin
  select c.id into v_client_id
  from public.clients as c
  where c.user_id = v_target_user_id;

  if v_client_id is null then
    raise exception
      'No public.clients row is linked to user_id %. Sign in once so the profile can be claimed, then rerun this seed.',
      v_target_user_id;
  end if;

  select gs.timezone into v_timezone
  from public.gym_settings as gs
  where gs.id;

  if v_timezone is null then
    raise exception 'The singleton public.gym_settings row is missing.';
  end if;

  v_today := (now() at time zone v_timezone)::date;
  v_pt_booked_start := ((v_today + 3) + time '16:00') at time zone v_timezone;

  select cp.user_id, cp.display_name
  into v_coach_user_id, v_coach_name
  from public.coach_profiles as cp
  where cp.is_active
    and cp.user_id = v_owner_user_id
  order by cp.created_at, cp.user_id
  limit 1;

  if v_coach_user_id is null then
    raise exception 'An active coach profile is required to seed personal-training availability.';
  end if;

  -- Clean up both the current fixture IDs and artifacts from the earlier script.
  delete from public.pt_booking_requests
  where id = -774000001
     or (client_id = v_client_id and availability_slot_id = -824000002);

  delete from public.attendance
  where booking_id in (
    -724000001, -724000002, -724000003, -724000004, -724000005,
    -724000006, -724000007, -724000008, -724000009
  )
  or class_id in (
    -924000001, -924000002, -924000003, -924000004, -924000005,
    -924000006, -924000007, -924000008, -924000009, -924000010,
    -924000011, -924000012
  );

  delete from public.bookings
  where id in (
    -724000001, -724000002, -724000003, -724000004, -724000005,
    -724000006, -724000007, -724000008, -724000009
  );

  delete from public.classes
  where id in (
    -924000001, -924000002, -924000003, -924000004, -924000005,
    -924000006, -924000007, -924000008, -924000009, -924000010,
    -924000011, -924000012
  );

  delete from public.coach_availability
  where id in (
    -824000001, -824000002, -824000003, -824000004,
    -824000005, -824000006
  );

  if exists (
    select 1
    from public.client_packages as cp
    where cp.package_id in (-624000001, -624000002)
      and cp.client_id <> v_client_id
  ) then
    raise exception
      'A legacy seed package is attached to another client. Remove that entitlement before cleaning up the old seed catalog.';
  end if;

  delete from public.client_packages
  where id in (-524000001, -524000002)
     or (client_id = v_client_id and package_id in (-624000001, -624000002));

  delete from public.packages
  where id in (-624000001, -624000002);

  -- Reuse finite entries from the fixed package catalog. The largest passes provide
  -- enough credits for repeated reserve/cancel interactions.
  select p.id, p.total_classes
  into v_group_package_id, v_group_package_credits
  from public.packages as p
  where p.service_type = 'group'
    and not p.is_unlimited
    and p.total_classes > 0
  order by p.total_classes desc, p.id
  limit 1;

  select p.id, p.total_classes
  into v_pt_package_id, v_pt_package_credits
  from public.packages as p
  where p.service_type = 'personal_training'
    and not p.is_unlimited
    and p.total_classes > 0
  order by p.total_classes desc, p.id
  limit 1;

  if v_group_package_id is null then
    raise exception 'The fixed package catalog needs at least one finite group package.';
  end if;

  if v_pt_package_id is null then
    raise exception 'The fixed package catalog needs at least one finite personal-training package.';
  end if;

  insert into public.client_packages (
    id, client_id, package_id, classes_remaining, start_date, expiration_date, payment_status
  )
  overriding system value
  values
    (-524000001, v_client_id, v_group_package_id, v_group_package_credits, v_today - 30, v_today + 90, 'paid'),
    (-524000002, v_client_id, v_pt_package_id, greatest(v_pt_package_credits - 1, 0), v_today - 30, v_today + 90, 'paid');

  -- Materialize only the gym's existing recurring templates.
  perform public.generate_classes_from_templates(v_today, v_today + 14);

  -- The generator is insert-only, so concrete rows created before the weekday-time
  -- correction can retain the legacy shifted values even when the seed is rerun.
  -- Repair only generated weekday rows in this seed's rolling test window; class
  -- titles, types, templates, and the fixed catalog remain unchanged.
  update public.classes as c
  set start_time = case c.start_time
    when time '02:00' then time '06:00'
    when time '13:00' then time '19:00'
  end
  where c.template_id is not null
    and c.scheduled_date between v_today and v_today + 14
    and extract(isodow from c.scheduled_date)::integer between 1 and 5
    and c.start_time in (time '02:00', time '13:00');

  select
    c.id,
    c.title,
    session_time.starts_at,
    session_time.starts_at + make_interval(mins => c.duration_minutes),
    coalesce(cp.display_name, 'Gonza Boxing')
  into
    v_group_class_1_id,
    v_group_title_1,
    v_group_start_1,
    v_group_end_1,
    v_group_coach_1
  from public.classes as c
  cross join public.gym_settings as gs
  cross join lateral (
    select ((c.scheduled_date + c.start_time) at time zone gs.timezone) as starts_at
  ) as session_time
  left join public.coach_profiles as cp on cp.user_id = c.coach_user_id
  where gs.id
    and c.class_type <> 'Personal Training'
    and c.is_client_bookable
    and session_time.starts_at > now() + interval '2 hours'
    and not exists (
      select 1 from public.attendance as a
      where a.class_id = c.id and a.client_id = v_client_id
    )
  order by session_time.starts_at, c.id
  limit 1;

  select
    c.id,
    c.title,
    session_time.starts_at,
    session_time.starts_at + make_interval(mins => c.duration_minutes),
    coalesce(cp.display_name, 'Gonza Boxing')
  into
    v_group_class_2_id,
    v_group_title_2,
    v_group_start_2,
    v_group_end_2,
    v_group_coach_2
  from public.classes as c
  cross join public.gym_settings as gs
  cross join lateral (
    select ((c.scheduled_date + c.start_time) at time zone gs.timezone) as starts_at
  ) as session_time
  left join public.coach_profiles as cp on cp.user_id = c.coach_user_id
  where gs.id
    and c.id <> v_group_class_1_id
    and c.class_type <> 'Personal Training'
    and c.is_client_bookable
    and session_time.starts_at > now() + interval '2 hours'
    and not exists (
      select 1 from public.attendance as a
      where a.class_id = c.id and a.client_id = v_client_id
    )
  order by session_time.starts_at, c.id
  limit 1;

  if v_group_class_1_id is null or v_group_class_2_id is null then
    raise exception
      'At least two upcoming sessions from the fixed group class templates are required within the next 14 days.';
  end if;

  -- PT availability is separate from the fixed group-class catalog.
  insert into public.coach_availability (
    id, coach_user_id, starts_at, ends_at, status
  )
  overriding system value
  values
    (-824000001, v_coach_user_id, v_pt_open_start, v_pt_open_start + interval '60 minutes', 'available'),
    (
      -824000002, v_coach_user_id,
      ((v_today + 1) + time '10:00') at time zone v_timezone,
      ((v_today + 1) + time '10:45') at time zone v_timezone,
      'requested'
    ),
    (
      -824000003, v_coach_user_id,
      ((v_today + 2) + time '11:00') at time zone v_timezone,
      ((v_today + 2) + time '12:00') at time zone v_timezone,
      'blocked'
    ),
    (-824000004, v_coach_user_id, v_pt_booked_start, v_pt_booked_start + interval '60 minutes', 'booked'),
    (
      -824000005, v_coach_user_id,
      ((v_today - 5) + time '11:00') at time zone v_timezone,
      ((v_today - 5) + time '12:00') at time zone v_timezone,
      'booked'
    ),
    (
      -824000006, v_coach_user_id,
      ((v_today - 2) + time '15:00') at time zone v_timezone,
      ((v_today - 2) + time '16:00') at time zone v_timezone,
      'available'
    );

  insert into public.pt_booking_requests (
    id, client_id, availability_slot_id, client_package_id, admin_user_id,
    session_title, starts_at, ends_at, coach_name, is_unlimited, status,
    requested_at
  )
  overriding system value
  values (
    -774000001,
    v_client_id,
    -824000002,
    -524000002,
    v_owner_user_id,
    'Personal Training',
    ((v_today + 1) + time '10:00') at time zone v_timezone,
    ((v_today + 1) + time '10:45') at time zone v_timezone,
    v_coach_name,
    false,
    'pending',
    now() - interval '30 minutes'
  );

  -- A booked PT slot requires the same standard concrete row created by the booking RPC.
  insert into public.classes (
    id, title, class_type, scheduled_date, start_time,
    duration_minutes, is_client_bookable, coach_user_id
  )
  overriding system value
  values (
    -924000001,
    'Personal Training',
    'Personal Training',
    (v_pt_booked_start at time zone v_timezone)::date,
    (v_pt_booked_start at time zone v_timezone)::time,
    60,
    false,
    v_coach_user_id
  );

  -- These point to actual sessions generated from the fixed class templates. Stored
  -- cutoffs intentionally cover both cancellation UI branches.
  insert into public.bookings (
    id, client_id, service_type, class_id, availability_slot_id,
    client_package_id, session_title, starts_at, ends_at, coach_name,
    status, booked_at, cancellation_cutoff_at
  )
  overriding system value
  values
    (
      -724000001, v_client_id, 'group', v_group_class_1_id, null, -524000001,
      v_group_title_1, v_group_start_1, v_group_end_1, v_group_coach_1,
      'booked', now() - interval '2 days', now() - interval '1 hour'
    ),
    (
      -724000002, v_client_id, 'group', v_group_class_2_id, null, -524000001,
      v_group_title_2, v_group_start_2, v_group_end_2, v_group_coach_2,
      'booked', now() - interval '1 day', least(now() + interval '1 hour', v_group_start_2)
    ),
    (
      -724000003, v_client_id, 'personal_training', -924000001, -824000004, -524000002,
      'Personal Training', v_pt_booked_start, v_pt_booked_start + interval '60 minutes',
      v_coach_name, 'booked', now() - interval '1 day', v_pt_booked_start - interval '24 hours'
    );

  -- History reuses immutable snapshots of real fixed class titles and does not create
  -- historical group rows. Every status label rendered by the History view is covered.
  insert into public.bookings (
    id, client_id, service_type, class_id, availability_slot_id,
    client_package_id, session_title, starts_at, ends_at, coach_name,
    status, booked_at, cancellation_cutoff_at, cancelled_at,
    cancellation_reason, credit_refunded_at
  )
  overriding system value
  values
    (
      -724000004, v_client_id, 'group', null, null, -524000001,
      v_group_title_1, ((v_today - 7) + time '18:00') at time zone v_timezone,
      ((v_today - 7) + time '19:00') at time zone v_timezone,
      v_group_coach_1, 'attended', ((v_today - 10) + time '12:00') at time zone v_timezone,
      ((v_today - 8) + time '18:00') at time zone v_timezone, null, null, null
    ),
    (
      -724000005, v_client_id, 'personal_training', null, -824000005, -524000002,
      'Personal Training', ((v_today - 5) + time '11:00') at time zone v_timezone,
      ((v_today - 5) + time '12:00') at time zone v_timezone,
      v_coach_name, 'no_show', ((v_today - 8) + time '09:00') at time zone v_timezone,
      ((v_today - 6) + time '11:00') at time zone v_timezone, null, null, null
    ),
    (
      -724000006, v_client_id, 'group', null, null, -524000001,
      v_group_title_2, ((v_today - 3) + time '17:30') at time zone v_timezone,
      ((v_today - 3) + time '18:30') at time zone v_timezone,
      v_group_coach_2, 'cancelled', ((v_today - 7) + time '10:00') at time zone v_timezone,
      ((v_today - 4) + time '17:30') at time zone v_timezone,
      ((v_today - 5) + time '12:00') at time zone v_timezone, 'client',
      ((v_today - 5) + time '12:00') at time zone v_timezone
    ),
    (
      -724000007, v_client_id, 'personal_training', null, -824000006, -524000002,
      'Personal Training', ((v_today - 2) + time '15:00') at time zone v_timezone,
      ((v_today - 2) + time '16:00') at time zone v_timezone,
      v_coach_name, 'cancelled', ((v_today - 5) + time '10:00') at time zone v_timezone,
      ((v_today - 3) + time '15:00') at time zone v_timezone,
      ((v_today - 2) + time '12:00') at time zone v_timezone, 'late_client', null
    ),
    (
      -724000008, v_client_id, 'group', null, null, -524000001,
      v_group_title_1, ((v_today - 1) + time '06:00') at time zone v_timezone,
      ((v_today - 1) + time '07:00') at time zone v_timezone,
      v_group_coach_1, 'booked', ((v_today - 4) + time '09:00') at time zone v_timezone,
      ((v_today - 2) + time '06:00') at time zone v_timezone, null, null, null
    );

  insert into public.attendance (
    class_id, client_id, client_package_id, booking_id, checked_in_at
  )
  values
    (v_group_class_1_id, v_client_id, -524000001, -724000001, null),
    (v_group_class_2_id, v_client_id, -524000001, -724000002, null),
    (-924000001, v_client_id, -524000002, -724000003, null);

  raise notice
    'Seeded fixed-catalog schedule/bookings fixtures for client_id % (user_id %) using coach % in %.',
    v_client_id,
    v_target_user_id,
    v_coach_name,
    v_timezone;
end;
$$;

commit;

-- Expected: 2 entitlements, 1 direct PT class, 6 PT slots, 1 pending PT request,
-- 8 bookings, 3 roster rows, and 0 legacy seed packages.
select
  c.id as client_id,
  c.user_id,
  (select count(*) from public.client_packages cp where cp.client_id = c.id and cp.id in (-524000001, -524000002)) as seeded_entitlements,
  (select count(*) from public.classes cl where cl.id = -924000001 and cl.title = 'Personal Training') as seeded_pt_classes,
  (select count(*) from public.coach_availability ca where ca.id between -824000006 and -824000001) as seeded_pt_slots,
  (select count(*) from public.pt_booking_requests r where r.id = -774000001 and r.status = 'pending') as seeded_pt_requests,
  (select count(*) from public.bookings b where b.client_id = c.id and b.id between -724000008 and -724000001) as seeded_bookings,
  (select count(*) from public.attendance a where a.booking_id between -724000008 and -724000001) as seeded_roster_rows,
  (select count(*) from public.packages p where p.id in (-624000001, -624000002)) as legacy_seed_packages_remaining
from public.clients as c
where c.user_id = '2400e8aa-b186-40f3-8f05-39ebe0cc2577'::uuid;
