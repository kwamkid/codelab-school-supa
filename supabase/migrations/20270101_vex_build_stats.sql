-- Robot stats of a saved 3D model (lib/vex/stats.ts): { v, facts, scores, warnings }, worked out in the browser on save.
-- null = not worked out (V5 so far, or saved before this). A game must work them out again: never trust the browser.
alter table vex.builds add column if not exists stats jsonb;
notify pgrst, 'reload schema';
