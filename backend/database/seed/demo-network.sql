-- OPTIONAL demonstration network. Not applied automatically.
-- Run it once in the Supabase SQL editor if you want a ready-made shared network for a demo.
-- Positions are approximate. Travel times are illustrative, not real timetable or traffic data.

insert into locations (name, type, lat, lng) values
  ('Borivali Station', 'STATION', 19.2291, 72.857),
  ('Andheri Station', 'STATION', 19.1197, 72.8464),
  ('Bandra Station', 'STATION', 19.0544, 72.8402),
  ('Dadar Station', 'STATION', 19.0186, 72.8433),
  ('Churchgate Station', 'STATION', 18.9353, 72.8272),
  ('Lower Parel Office', 'OFFICE', 18.9952, 72.83),
  ('BKC Office', 'OFFICE', 19.066, 72.868),
  ('Fort Office', 'OFFICE', 18.9335, 72.835),
  ('CSMT Office', 'OFFICE', 18.94, 72.8355),
  ('Churchgate Office', 'OFFICE', 18.932, 72.8265);

insert into edges (from_id, to_id, time_min, mode)
select least(a.id, b.id), greatest(a.id, b.id), v.minutes, v.mode
from (values
  ('Borivali Station', 'Andheri Station', 18, 'TRAIN'),
  ('Andheri Station', 'Bandra Station', 12, 'TRAIN'),
  ('Bandra Station', 'Dadar Station', 9, 'TRAIN'),
  ('Dadar Station', 'Churchgate Station', 20, 'TRAIN'),
  ('Dadar Station', 'Lower Parel Office', 10, 'CYCLE'),
  ('Bandra Station', 'BKC Office', 14, 'CYCLE'),
  ('Churchgate Station', 'Churchgate Office', 5, 'WALK'),
  ('Churchgate Station', 'Fort Office', 10, 'WALK'),
  ('Fort Office', 'CSMT Office', 12, 'WALK')
) as v(a_name, b_name, minutes, mode)
join locations a on a.name = v.a_name and a.owner_id is null
join locations b on b.name = v.b_name and b.owner_id is null;
