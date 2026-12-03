-- Scale previous awards from 200 to 40 XP per task, including partner shares.
-- Match the existing award against its hint level so new awards are left intact.
UPDATE progress
SET earned = earned / 5
WHERE task_id GLOB 'chem-kunststoffe-*-v1'
  AND solved = 1 AND revealed = 0
  AND CASE hints
    WHEN 0 THEN earned IN (200, 100)
    WHEN 1 THEN earned IN (140, 70)
    WHEN 2 THEN earned IN (80, 40)
  END;
