-- Brand book pages + their pictures/videos (owner 29 Dec 2026). PRIVATE: the page shows photos of children and
-- internal notes; browsers get signed URLs from /api/admin/marketing/brand-book (super_admin).
-- Files are written by scripts/marketing/upload-brand-book.mjs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brand-docs', 'brand-docs', false, 26214400,
  array['text/html','image/svg+xml','image/png','image/jpeg','image/webp','image/gif','video/mp4'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
