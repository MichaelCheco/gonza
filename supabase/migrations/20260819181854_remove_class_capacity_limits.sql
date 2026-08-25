drop function if exists public.get_bookable_schedule(timestamptz, timestamptz);

create function public.get_bookable_schedule(
  p_start_at timestamptz,
  p_end_at timestamptz
)
returns table (
  session_kind text,
  session_id bigint,
  title text,
  service_type text,
  starts_at timestamptz,
  ends_at timestamptz,
  coach_name text,
  is_booked boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client_id bigint;
  v_timezone text;
  v_start_date date;
  v_end_date date;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication is required';
  end if;

  if p_start_at is null or p_end_at is null or p_start_at >= p_end_at then
    raise exception 'A valid schedule range is required';
  end if;

  if p_end_at - p_start_at > interval '31 days' then
    raise exception 'Schedule ranges cannot exceed 31 days';
  end if;

  select c.id
  into v_client_id
  from public.clients as c
  where c.user_id = (select auth.uid());

  if v_client_id is null and not (select private.is_app_admin()) then
    raise exception 'A linked client profile is required';
  end if;

  select gs.timezone
  into v_timezone
  from public.gym_settings as gs
  where gs.id;

  v_start_date := (p_start_at at time zone v_timezone)::date;
  v_end_date := ((p_end_at - interval '1 microsecond') at time zone v_timezone)::date;

  perform pg_advisory_xact_lock(20260818, 1);

  insert into public.classes (
    template_id,
    title,
    class_type,
    scheduled_date,
    start_time,
    duration_minutes,
    is_client_bookable
  )
  select
    ct.id,
    ct.title,
    ct.class_type,
    generated.day::date,
    ct.start_time,
    ct.duration_minutes,
    ct.is_client_bookable
  from public.class_templates as ct
  cross join generate_series(v_start_date, v_end_date, interval '1 day') as generated(day)
  where ct.class_type <> 'Personal Training'
    and ct.is_client_bookable
    and ct.day_of_week in (
      extract(dow from generated.day)::integer,
      extract(isodow from generated.day)::integer
    )
    and not exists (
      select 1
      from public.classes as c
      where c.template_id = ct.id
        and c.scheduled_date = generated.day::date
    );

  return query
  select schedule.*
  from (
    select
      'group'::text as session_kind,
      c.id as session_id,
      c.title,
      'group'::text as service_type,
      session_time.starts_at,
      session_time.starts_at + make_interval(mins => c.duration_minutes) as ends_at,
      coalesce(cp.display_name, 'Gonza Boxing')::text as coach_name,
      exists (
        select 1
        from public.bookings as own_booking
        where own_booking.class_id = c.id
          and own_booking.client_id = v_client_id
          and own_booking.status = 'booked'
      ) as is_booked
    from public.classes as c
    cross join public.gym_settings as gs
    cross join lateral (
      select ((c.scheduled_date + c.start_time) at time zone gs.timezone) as starts_at
    ) as session_time
    left join public.coach_profiles as cp on cp.user_id = c.coach_user_id
    where gs.id
      and c.class_type <> 'Personal Training'
      and c.is_client_bookable
      and session_time.starts_at >= p_start_at
      and session_time.starts_at < p_end_at
      and session_time.starts_at > now()

    union all

    select
      'personal_training'::text as session_kind,
      ca.id as session_id,
      'Personal Training'::text as title,
      'personal_training'::text as service_type,
      ca.starts_at,
      ca.ends_at,
      cp.display_name::text as coach_name,
      false as is_booked
    from public.coach_availability as ca
    join public.coach_profiles as cp on cp.user_id = ca.coach_user_id
    where ca.status = 'available'
      and cp.is_active
      and ca.starts_at >= p_start_at
      and ca.starts_at < p_end_at
      and ca.starts_at > now()
  ) as schedule
  order by schedule.starts_at, schedule.service_type;
end;
$$;

revoke execute on function public.get_bookable_schedule(timestamptz, timestamptz) from public, anon;
grant execute on function public.get_bookable_schedule(timestamptz, timestamptz) to authenticated;

create or replace function public.book_my_group_class(p_class_id bigint)
returns table (
  booking_id bigint,
  remaining_after integer,
  is_unlimited boolean,
  cancellation_cutoff_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_client_id bigint;
  v_title text;
  v_starts_at timestamptz;
  v_ends_at timestamptz;
  v_is_bookable boolean;
  v_class_type text;
  v_coach_name text;
  v_timezone text;
  v_client_package_id bigint;
  v_is_unlimited boolean := false;
  v_remaining_after integer;
  v_cancellation_cutoff_at timestamptz;
  v_booking_id bigint;
begin
  if v_user_id is null then
    raise exception 'Authentication is required';
  end if;

  select c.id
  into v_client_id
  from public.clients as c
  where c.user_id = v_user_id;

  if v_client_id is null then
    raise exception 'A linked client profile is required';
  end if;

  select
    c.title,
    ((c.scheduled_date + c.start_time) at time zone gs.timezone),
    ((c.scheduled_date + c.start_time) at time zone gs.timezone) + make_interval(mins => c.duration_minutes),
    c.is_client_bookable,
    c.class_type,
    coalesce(cp.display_name, 'Gonza Boxing'),
    gs.timezone,
    ((c.scheduled_date + c.start_time) at time zone gs.timezone) - make_interval(hours => gs.cancellation_window_hours)
  into
    v_title,
    v_starts_at,
    v_ends_at,
    v_is_bookable,
    v_class_type,
    v_coach_name,
    v_timezone,
    v_cancellation_cutoff_at
  from public.classes as c
  cross join public.gym_settings as gs
  left join public.coach_profiles as cp on cp.user_id = c.coach_user_id
  where c.id = p_class_id
    and gs.id
  for update of c;

  if v_title is null then
    raise exception 'Class not found';
  end if;

  if v_class_type = 'Personal Training' or not v_is_bookable then
    raise exception 'This class is not available for client booking';
  end if;

  if v_starts_at <= now() then
    raise exception 'This class has already started';
  end if;

  if exists (
    select 1
    from public.bookings as b
    where b.class_id = p_class_id
      and b.client_id = v_client_id
      and b.status = 'booked'
  ) then
    raise exception 'You are already booked for this class';
  end if;

  if exists (
    select 1
    from public.attendance as a
    where a.class_id = p_class_id
      and a.client_id = v_client_id
  ) then
    raise exception 'You are already on this class roster';
  end if;

  select cp.id, p.is_unlimited
  into v_client_package_id, v_is_unlimited
  from public.client_packages as cp
  join public.packages as p on p.id = cp.package_id
  where cp.client_id = v_client_id
    and cp.payment_status = 'paid'
    and p.service_type = 'group'
    and (p.is_unlimited or coalesce(cp.classes_remaining, 0) > 0)
    and cp.start_date <= (v_starts_at at time zone v_timezone)::date
    and (cp.expiration_date is null or cp.expiration_date >= (v_starts_at at time zone v_timezone)::date)
  order by p.is_unlimited desc, cp.expiration_date asc nulls last, cp.start_date, cp.id
  limit 1
  for update of cp;

  if v_client_package_id is null then
    raise exception 'No active group class pass is available';
  end if;

  if v_is_unlimited then
    v_remaining_after := null;
  else
    update public.client_packages as cp
    set classes_remaining = cp.classes_remaining - 1
    where cp.id = v_client_package_id
    returning cp.classes_remaining into v_remaining_after;
  end if;

  insert into public.bookings (
    client_id,
    service_type,
    class_id,
    client_package_id,
    session_title,
    starts_at,
    ends_at,
    coach_name,
    cancellation_cutoff_at
  )
  values (
    v_client_id,
    'group',
    p_class_id,
    v_client_package_id,
    v_title,
    v_starts_at,
    v_ends_at,
    v_coach_name,
    v_cancellation_cutoff_at
  )
  returning id into v_booking_id;

  insert into public.attendance (
    class_id,
    client_id,
    client_package_id,
    booking_id,
    checked_in_at
  )
  values (
    p_class_id,
    v_client_id,
    v_client_package_id,
    v_booking_id,
    null
  );

  return query
  select v_booking_id, v_remaining_after, v_is_unlimited, v_cancellation_cutoff_at;
end;
$$;

revoke execute on function public.book_my_group_class(bigint) from public, anon;
grant execute on function public.book_my_group_class(bigint) to authenticated;

create or replace function public.book_my_pt_slot(p_availability_slot_id bigint)
returns table (
  booking_id bigint,
  remaining_after integer,
  is_unlimited boolean,
  cancellation_cutoff_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_client_id bigint;
  v_coach_user_id uuid;
  v_coach_name text;
  v_starts_at timestamptz;
  v_ends_at timestamptz;
  v_timezone text;
  v_cancellation_window_hours integer;
  v_client_package_id bigint;
  v_is_unlimited boolean := false;
  v_remaining_after integer;
  v_cancellation_cutoff_at timestamptz;
  v_class_id bigint;
  v_booking_id bigint;
  v_duration_minutes integer;
begin
  if v_user_id is null then
    raise exception 'Authentication is required';
  end if;

  select c.id
  into v_client_id
  from public.clients as c
  where c.user_id = v_user_id;

  if v_client_id is null then
    raise exception 'A linked client profile is required';
  end if;

  select
    ca.coach_user_id,
    cp.display_name,
    ca.starts_at,
    ca.ends_at,
    gs.timezone,
    gs.cancellation_window_hours
  into
    v_coach_user_id,
    v_coach_name,
    v_starts_at,
    v_ends_at,
    v_timezone,
    v_cancellation_window_hours
  from public.coach_availability as ca
  join public.coach_profiles as cp on cp.user_id = ca.coach_user_id
  cross join public.gym_settings as gs
  where ca.id = p_availability_slot_id
    and ca.status = 'available'
    and cp.is_active
    and gs.id
  for update of ca;

  if v_coach_user_id is null then
    raise exception 'This personal training slot is no longer available';
  end if;

  if v_starts_at <= now() then
    raise exception 'This personal training slot has already started';
  end if;

  if exists (
    select 1
    from public.bookings as b
    where b.availability_slot_id = p_availability_slot_id
      and b.status = 'booked'
  ) then
    raise exception 'This personal training slot is already booked';
  end if;

  select cp.id, p.is_unlimited
  into v_client_package_id, v_is_unlimited
  from public.client_packages as cp
  join public.packages as p on p.id = cp.package_id
  where cp.client_id = v_client_id
    and cp.payment_status = 'paid'
    and p.service_type = 'personal_training'
    and (p.is_unlimited or coalesce(cp.classes_remaining, 0) > 0)
    and cp.start_date <= (v_starts_at at time zone v_timezone)::date
    and (cp.expiration_date is null or cp.expiration_date >= (v_starts_at at time zone v_timezone)::date)
  order by p.is_unlimited desc, cp.expiration_date asc nulls last, cp.start_date, cp.id
  limit 1
  for update of cp;

  if v_client_package_id is null then
    raise exception 'No personal training credit is available';
  end if;

  if v_is_unlimited then
    v_remaining_after := null;
  else
    update public.client_packages as cp
    set classes_remaining = cp.classes_remaining - 1
    where cp.id = v_client_package_id
    returning cp.classes_remaining into v_remaining_after;
  end if;

  v_duration_minutes := greatest(15, extract(epoch from (v_ends_at - v_starts_at))::integer / 60);
  v_cancellation_cutoff_at := v_starts_at - make_interval(hours => v_cancellation_window_hours);

  insert into public.classes (
    title,
    class_type,
    scheduled_date,
    start_time,
    duration_minutes,
    is_client_bookable,
    coach_user_id
  )
  values (
    'Personal Training',
    'Personal Training',
    (v_starts_at at time zone v_timezone)::date,
    (v_starts_at at time zone v_timezone)::time,
    v_duration_minutes,
    false,
    v_coach_user_id
  )
  returning id into v_class_id;

  insert into public.bookings (
    client_id,
    service_type,
    class_id,
    availability_slot_id,
    client_package_id,
    session_title,
    starts_at,
    ends_at,
    coach_name,
    cancellation_cutoff_at
  )
  values (
    v_client_id,
    'personal_training',
    v_class_id,
    p_availability_slot_id,
    v_client_package_id,
    'Personal Training',
    v_starts_at,
    v_ends_at,
    v_coach_name,
    v_cancellation_cutoff_at
  )
  returning id into v_booking_id;

  insert into public.attendance (
    class_id,
    client_id,
    client_package_id,
    booking_id,
    checked_in_at
  )
  values (
    v_class_id,
    v_client_id,
    v_client_package_id,
    v_booking_id,
    null
  );

  update public.coach_availability as ca
  set status = 'booked'
  where ca.id = p_availability_slot_id;

  return query
  select v_booking_id, v_remaining_after, v_is_unlimited, v_cancellation_cutoff_at;
end;
$$;

revoke execute on function public.book_my_pt_slot(bigint) from public, anon;
grant execute on function public.book_my_pt_slot(bigint) to authenticated;

create or replace function public.generate_classes_from_templates(
  p_start_date date,
  p_end_date date
)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_inserted integer;
begin
  if p_start_date is null or p_end_date is null or p_start_date > p_end_date then
    return 0;
  end if;

  perform pg_advisory_xact_lock(20260818, 1);

  insert into public.classes (
    template_id,
    title,
    class_type,
    scheduled_date,
    start_time,
    duration_minutes,
    is_client_bookable
  )
  select
    ct.id,
    ct.title,
    ct.class_type,
    generated.day::date,
    ct.start_time,
    ct.duration_minutes,
    ct.is_client_bookable
  from public.class_templates as ct
  cross join generate_series(p_start_date, p_end_date, interval '1 day') as generated(day)
  where ct.day_of_week in (
      extract(dow from generated.day)::integer,
      extract(isodow from generated.day)::integer
    )
    and not exists (
      select 1
      from public.classes as c
      where c.template_id = ct.id
        and c.scheduled_date = generated.day::date
    );

  get diagnostics v_inserted = row_count;
  return v_inserted;
end;
$$;

revoke execute on function public.generate_classes_from_templates(date, date) from public, anon;
grant execute on function public.generate_classes_from_templates(date, date) to authenticated;

alter table public.classes
  drop constraint if exists classes_capacity_check,
  drop column if exists capacity;

alter table public.class_templates
  drop constraint if exists class_templates_capacity_check,
  drop column if exists capacity;
