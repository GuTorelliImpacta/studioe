-- Identidade visual nova (logo do Instagram @estudioeoficiall)
-- 1) nome com acento, igual ao logo
-- 2) logo novo (o SVG antigo foi removido de public/brand)
-- 3) cores dos barbeiros combinando com a paleta azul-marinho
update public.barbershops
   set name = 'Estúdio É',
       logo_url = '/brand/logo-estudio-e.png'
 where slug = 'estudio-e';

update public.barbers b
   set color = v.color
  from public.barbershops s,
       (values ('Mauri', '#9A9CF5'), ('Álvaro', '#E6C07B')) as v(name, color)
 where b.barbershop_id = s.id
   and s.slug = 'estudio-e'
   and b.name = v.name;
