-- =========================================================
-- DormMate · sample listings (optional, for demos)
-- Run AFTER 01_sprint2_schema.sql and AFTER at least one person has signed up
-- as a property owner. The listings are given to the first owner account.
-- Five are approved (students can see them) and one waits for an admin.
-- =========================================================
do $$
declare o uuid;
begin
  select id into o from public.profiles where role = 'owner' order by created_at limit 1;
  if o is null then
    raise exception 'Sign up as a property owner on the website first, then run this again.';
  end if;

  insert into public.listings
    (owner_id, title, type, gender, description, address, area, pin_x, pin_y, distance_km,
     rent, total_seats, seats_left, advance_months, available_from, gate_time, amenities, status)
  values
    (o, 'Seat in shared flat, Block C', 'seat', 'female',
     'One seat in a 3-person room. Quiet building, 2 other NSU students. Kitchen shared with one other room.',
     'Road 5, Block C', 'Bashundhara R/A', 60, 34, 0.9, 5500, 3, 1, 2, current_date + 7, '23:00',
     array['Wi-Fi', 'Gas line', 'Security guard', 'CCTV', 'Generator', 'Attached bath'], 'approved'),
    (o, 'Girls’ hostel, Road 8', 'hostel', 'female',
     'Managed girls’ hostel with three meals a day, study room and laundry.',
     'Road 8, Block D', 'Bashundhara R/A', 30, 62, 1.4, 7000, 30, 4, 1, null, '22:30',
     array['Wi-Fi', 'Meals included', 'Security guard', 'CCTV', 'Generator', 'Lift'], 'approved'),
    (o, 'Room share, Block F', 'seat', 'female',
     'Vacant seat in a shared room. Two NSU students already living here.',
     'Road 3, Block F', 'Bashundhara R/A', 66, 66, 2.1, 4800, 3, 1, 1, current_date + 21, '23:30',
     array['Wi-Fi', 'Gas line', 'Attached bath'], 'approved'),
    (o, 'Mess seat, Jamuna Future Park side', 'mess', 'male',
     'Student mess with a cook (bua) for two meals a day. Meal cost split monthly.',
     'Kuril Chowrasta', 'Kuril', 22, 30, 2.6, 4200, 8, 2, 1, null, '00:00',
     array['Wi-Fi', 'Meals included', 'Gas line'], 'approved'),
    (o, 'Single room, Block G', 'seat', 'male',
     'Private single room in a family flat. Separate entrance.',
     'Road 11, Block G', 'Bashundhara R/A', 44, 22, 1.1, 6200, 1, 1, 2, current_date + 30, null,
     array['Wi-Fi', 'Gas line', 'Lift', 'Generator'], 'approved'),
    (o, '2-bed flat for students, Block D', 'flat', 'any',
     'Whole flat with two bedrooms, suits a group of 3–4 students.',
     'Road 2, Block D', 'Bashundhara R/A', 74, 44, 1.8, 18000, 4, 4, 2, current_date + 7, null,
     array['Gas line', 'Lift', 'Generator', 'Security guard'], 'pending');
end $$;
