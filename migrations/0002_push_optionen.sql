-- Push-Einstellungen je Gerät (JSON) und Stärke je Ereignis (Magnitude bzw. Tremorfaktor).
ALTER TABLE subs ADD COLUMN opts TEXT;
ALTER TABLE events ADD COLUMN wert REAL;
UPDATE events SET wert = (SELECT mag FROM quakes q WHERE q.vulkan = events.vulkan AND events.id = q.vulkan || '-beben-' || q.id) WHERE kind = 'beben';
