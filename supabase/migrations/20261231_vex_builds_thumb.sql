-- Small picture (JPEG data URL, ~10 KB) of each saved 3D model, shown on the builder's start page.
alter table vex.builds add column if not exists thumb text;
