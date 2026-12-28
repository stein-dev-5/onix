ALTER TABLE operator_profiles
  DROP CONSTRAINT operator_profiles_verification_status_check,
  ADD CONSTRAINT operator_profiles_verification_status_check
    CHECK (verification_status IN ('draft','unverified','pending','approved','rejected')),
  ADD COLUMN material_check jsonb,
  ADD COLUMN material_checked_at timestamptz;
ALTER TABLE operator_profiles ADD COLUMN can_consult boolean
  GENERATED ALWAYS AS (verification_status='approved' OR
    (verification_status IN ('unverified','pending','rejected') AND
     COALESCE(material_check @> '{"photo":true,"voice":true,"description":true}'::jsonb,false))) STORED;
