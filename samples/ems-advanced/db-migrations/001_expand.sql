-- EXPAND (v1.5 deploy se PEHLE): naya column add, backfill, aur dono columns sync rakhne wala trigger.
-- Purana app (v1.4) "mobile" likhta rahe, naya app (v1.5) "phone_number" — dono kaam karein.
ALTER TABLE employees ADD COLUMN phone_number text;
UPDATE employees SET phone_number = mobile WHERE phone_number IS NULL;   -- badi table pe batches mein

CREATE FUNCTION employees_sync_phone() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        NEW.phone_number := COALESCE(NEW.phone_number, NEW.mobile);
        NEW.mobile       := COALESCE(NEW.mobile, NEW.phone_number);
    ELSIF NEW.phone_number IS DISTINCT FROM OLD.phone_number THEN
        NEW.mobile := NEW.phone_number;            -- naya app ne likha
    ELSIF NEW.mobile IS DISTINCT FROM OLD.mobile THEN
        NEW.phone_number := NEW.mobile;            -- purane app ne likha
    END IF;
    RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_employees_sync_phone
    BEFORE INSERT OR UPDATE ON employees
    FOR EACH ROW EXECUTE FUNCTION employees_sync_phone();
