-- Funde der vierteljährlichen Suche nach neuen Studien und Messmodellen. runde = Beginn des Prüflaufs.
CREATE TABLE IF NOT EXISTS forschung (id TEXT PRIMARY KEY, vulkan TEXT NOT NULL, art TEXT NOT NULL, titel TEXT NOT NULL, quelle TEXT, t INTEGER, runde INTEGER NOT NULL);
