-- Main tanpa PIN: pemain dikenali dari pasangan nama + email.
-- Satu email boleh dipakai beberapa pemain (misalnya anak dan temannya memakai email orang tua).
ALTER TABLE players ADD COLUMN email TEXT;
ALTER TABLE players ALTER COLUMN pin_hash DROP NOT NULL;
ALTER TABLE players ALTER COLUMN pin_salt DROP NOT NULL;
CREATE UNIQUE INDEX players_email_name_uidx ON players (email, lower(display_name)) WHERE email IS NOT NULL;
CREATE INDEX day_results_time_player_idx ON day_results(created_at, player_id);
