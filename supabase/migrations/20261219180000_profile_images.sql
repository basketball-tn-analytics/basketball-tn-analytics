-- Images des fiches (logos, photos) envoyées depuis /admin.html. Bucket public en lecture
-- (affichage sur le site), écriture uniquement par l'API serveur avec la clé service (aucune politique
-- d'écriture pour anon / authenticated). PNG, JPEG, WebP ; 2 Mo max ; pas de SVG (scripts possibles).
-- L'affichage public reste soumis à logo_rights_ok / photo_rights_ok dans les fiches.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-images', 'profile-images', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
