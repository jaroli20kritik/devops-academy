-- CONTRACT (v1.5 poori tarah live + rollback window khatam hone ke BAAD): purana column aur trigger hatao.
DROP TRIGGER trg_employees_sync_phone ON employees;
DROP FUNCTION employees_sync_phone();
ALTER TABLE employees DROP COLUMN mobile;
