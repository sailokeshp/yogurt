-- Pinned meetings, comma-separated tags, and which action items are ticked off.
ALTER TABLE meetings ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;
ALTER TABLE meetings ADD COLUMN tags TEXT NOT NULL DEFAULT '';
ALTER TABLE meetings ADD COLUMN done TEXT NOT NULL DEFAULT '[]';
