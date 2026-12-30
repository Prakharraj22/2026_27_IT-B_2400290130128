BEGIN;
ALTER TABLE auth.profiles ADD COLUMN embedding_key text;
ALTER TABLE matching.jobs ADD COLUMN embedding_key text;
COMMIT;
