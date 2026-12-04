-- Normalize awards from Workers that still use the previous 200 XP per task.
CREATE TRIGGER IF NOT EXISTS normalize_alkane_alkene_xp_insert
AFTER INSERT ON progress
WHEN (NEW.task_id GLOB 'chem-alkane-*-v1' OR NEW.task_id GLOB 'chem-alkene-*-v1')
  AND NEW.solved = 1 AND NEW.revealed = 0
  AND CASE NEW.hints
    WHEN 0 THEN NEW.earned IN (200, 100)
    WHEN 1 THEN NEW.earned IN (140, 70)
    WHEN 2 THEN NEW.earned IN (80, 40)
  END
BEGIN
  UPDATE progress SET earned = NEW.earned / 4.0
  WHERE account_id = NEW.account_id AND task_id = NEW.task_id;
END;

CREATE TRIGGER IF NOT EXISTS normalize_alkane_alkene_xp_update
AFTER UPDATE OF earned ON progress
WHEN (NEW.task_id GLOB 'chem-alkane-*-v1' OR NEW.task_id GLOB 'chem-alkene-*-v1')
  AND NEW.solved = 1 AND NEW.revealed = 0
  AND CASE NEW.hints
    WHEN 0 THEN NEW.earned IN (200, 100)
    WHEN 1 THEN NEW.earned IN (140, 70)
    WHEN 2 THEN NEW.earned IN (80, 40)
  END
BEGIN
  UPDATE progress SET earned = NEW.earned / 4.0
  WHERE account_id = NEW.account_id AND task_id = NEW.task_id;
END;
