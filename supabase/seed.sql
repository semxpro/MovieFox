-- MovieFox sample catalog: public-domain films streamed from archive.org.
insert into public.movies (slug, title, description, poster_url, backdrop_url, year, rating, runtime_minutes, genres, languages, country, type, featured, trending, published, download_enabled) values
('his-girl-friday', 'His Girl Friday', 'A fast-talking newspaper editor tries to keep his ace reporter ex-wife from remarrying by giving her one last breaking story to cover. Classic screwball comedy starring Cary Grant and Rosalind Russell.', 'https://archive.org/services/img/his_girl_friday', 'https://archive.org/services/img/his_girl_friday', 1940, 7.9, 92, ARRAY['Comedy','Romance','Drama'], ARRAY['English'], 'United States', 'movie', true, true, true, true),
('the-general', 'The General', 'After enemy spies steal his beloved locomotive, a courageous engineer wages a one-man battle to win it back. Buster Keaton''s timeless silent action-comedy.', 'https://archive.org/services/img/The_General_Buster_Keaton', 'https://archive.org/services/img/The_General_Buster_Keaton', 1926, 8.3, 79, ARRAY['Comedy','Action','Classic'], ARRAY['Silent'], 'United States', 'movie', true, true, true, true),
('carnival-of-souls', 'Carnival of Souls', 'After surviving a deadly car crash, a church organist moves to a new town and is haunted by a mysterious pale figure. A cult classic psychological horror film.', 'https://archive.org/services/img/CarnivalofSouls', 'https://archive.org/services/img/CarnivalofSouls', 1962, 7.0, 83, ARRAY['Horror','Thriller','Classic'], ARRAY['English'], 'United States', 'movie', true, true, true, true),
('scarlet-street', 'Scarlet Street', 'A quiet cashier falls for a manipulative woman and her scheming boyfriend, and his life spirals into deceit and crime. Fritz Lang''s classic film noir.', 'https://archive.org/services/img/ScarletStreet', 'https://archive.org/services/img/ScarletStreet', 1945, 7.7, 103, ARRAY['Drama','Crime','Thriller'], ARRAY['English'], 'United States', 'movie', false, true, true, true),
('suddenly', 'Suddenly', 'Three gunmen hold a family hostage in a quiet town while they wait to assassinate the President. Tense film noir thriller starring Frank Sinatra.', 'https://archive.org/services/img/suddenly', 'https://archive.org/services/img/suddenly', 1954, 7.0, 75, ARRAY['Thriller','Crime','Drama'], ARRAY['English'], 'United States', 'movie', false, true, true, true),
('the-terror', 'The Terror', 'A young officer in Napoleon''s army follows a mysterious woman to a castle and uncovers a dark secret. Roger Corman''s gothic horror classic.', 'https://archive.org/services/img/TheTerror', 'https://archive.org/services/img/TheTerror', 1963, 6.7, 79, ARRAY['Horror','Thriller','Classic'], ARRAY['English'], 'United States', 'movie', false, true, true, true),
('sherlock-holmes-secret-weapon', 'Sherlock Holmes and the Secret Weapon', 'During World War II, Sherlock Holmes races to protect a scientist and his secret weapon from Professor Moriarty and the Nazis.', 'https://archive.org/services/img/secret_weapon', 'https://archive.org/services/img/secret_weapon', 1943, 6.6, 68, ARRAY['Mystery','Crime','Thriller'], ARRAY['English'], 'United States', 'movie', false, true, true, true)
on conflict (slug) do nothing;

insert into public.movie_sources (movie_id, label, quality, language, url, is_default, sort)
select m.id, s.label, s.quality, s.language, s.url, s.is_default, s.sort
from (values
  ('his-girl-friday', '1080p', 'HD', 'Original', 'https://archive.org/download/his_girl_friday/his_girl_friday.mp4', true, 1),
  ('his-girl-friday', '480p', 'SD', 'Original', 'https://archive.org/download/his_girl_friday/his_girl_friday_512kb.mp4', false, 2),
  ('the-general', '1080p', 'HD', 'Original', 'https://archive.org/download/The_General_Buster_Keaton/The_General.mp4', true, 1),
  ('the-general', '480p', 'SD', 'Original', 'https://archive.org/download/The_General_Buster_Keaton/The_General_512kb.mp4', false, 2),
  ('carnival-of-souls', '1080p', 'HD', 'Original', 'https://archive.org/download/CarnivalofSouls/CarnivalOfSouls.mp4', true, 1),
  ('carnival-of-souls', '480p', 'SD', 'Original', 'https://archive.org/download/CarnivalofSouls/CarnivalOfSouls_512kb.mp4', false, 2),
  ('scarlet-street', '1080p', 'HD', 'Original', 'https://archive.org/download/ScarletStreet/Scarlet_Street.mp4', true, 1),
  ('scarlet-street', '480p', 'SD', 'Original', 'https://archive.org/download/ScarletStreet/Scarlet_Street_512kb.mp4', false, 2),
  ('suddenly', '1080p', 'HD', 'Original', 'https://archive.org/download/suddenly/suddenly.mp4', true, 1),
  ('suddenly', '480p', 'SD', 'Original', 'https://archive.org/download/suddenly/suddenly_512kb.mp4', false, 2),
  ('the-terror', '1080p', 'HD', 'Original', 'https://archive.org/download/TheTerror/TheTerror.mp4', true, 1),
  ('the-terror', '480p', 'SD', 'Original', 'https://archive.org/download/TheTerror/TheTerror.mp4', false, 2),
  ('sherlock-holmes-secret-weapon', '1080p', 'HD', 'Original', 'https://archive.org/download/secret_weapon/sherlock_holmes_and_the_secret_weapon.mp4', true, 1),
  ('sherlock-holmes-secret-weapon', '480p', 'SD', 'Original', 'https://archive.org/download/secret_weapon/sherlock_holmes_and_the_secret_weapon_512kb.mp4', false, 2)
) as s(slug, label, quality, language, url, is_default, sort)
join public.movies m on m.slug = s.slug
where not exists (select 1 from public.movie_sources ms where ms.movie_id = m.id and ms.url = s.url);
