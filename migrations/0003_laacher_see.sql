-- Neuer Vulkan: Wer bisher Meldungen zu allen vier Vulkanen bekommt, bekommt sie auch zum Laacher See.
UPDATE subs SET vulkane = vulkane || ',laach' WHERE vulkane LIKE '%flegrei%' AND vulkane LIKE '%vesuv%' AND vulkane LIKE '%etna%' AND vulkane LIKE '%stromboli%' AND vulkane NOT LIKE '%laach%';
