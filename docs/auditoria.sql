-- Auditoría de un sorteo (para el desarrollador, desde el SQL editor de Supabase).
-- Reemplaza el id. Todo en 0 salvo los conteos = sorteo correcto.
with a as (select * from asignacion where sorteo_id = :'sorteo'),
p as (select id from participante where sorteo_id = :'sorteo'),
e as (select a, b from exclusion where sorteo_id = :'sorteo')
select
  (select count(*) from p) as participantes,
  (select count(*) from a) as asignaciones,                 -- = participantes
  (select count(distinct para) from a) as receptores_distintos, -- = participantes
  (select count(*) from a where de = para) as autorregalos,  -- 0
  (select count(*) from a join e on (a.de = e.a and a.para = e.b) or (a.de = e.b and a.para = e.a)) as parejas_violadas, -- 0
  (select count(*) from a x join a y on x.de = y.para and x.para = y.de) as mutuos; -- 0 si sin_mutuos
