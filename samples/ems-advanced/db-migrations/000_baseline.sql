-- Baseline (v1.4 app): employees table mein "mobile" column
CREATE TABLE employees (
    id        integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name text NOT NULL,
    mobile    text
);
INSERT INTO employees (full_name, mobile) VALUES ('Asha Verma', '9810000001'), ('Ravi Kumar', '9810000002');
