-- Expand phase ke dauraan dono app versions ek saath (rolling update simulation)
\echo '--- v1.4 (old app) insert: sirf mobile'
INSERT INTO employees (full_name, mobile) VALUES ('Old App User', '9810000003');
\echo '--- v1.5 (new app) insert: sirf phone_number'
INSERT INTO employees (full_name, phone_number) VALUES ('New App User', '9810000004');
\echo '--- v1.4 update via mobile, v1.5 update via phone_number'
UPDATE employees SET mobile = '9999900001' WHERE full_name = 'Asha Verma';
UPDATE employees SET phone_number = '9999900002' WHERE full_name = 'Ravi Kumar';
SELECT id, full_name, mobile, phone_number FROM employees ORDER BY id;
