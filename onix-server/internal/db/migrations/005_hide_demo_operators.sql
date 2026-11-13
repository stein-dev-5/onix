-- Retain calls and financial history; these exact seed accounts are fictional.
UPDATE operator_profiles SET online = false WHERE user_id IN (
 SELECT id FROM users WHERE email IN ('anna@demo.onix','mikhail@demo.onix','elena@demo.onix','sergey@demo.onix','olga@demo.onix')
);
UPDATE users SET blocked_at = COALESCE(blocked_at,now()), blocked_reason = 'Демонстрационная анкета: скрыта из рабочего каталога'
WHERE email IN ('anna@demo.onix','mikhail@demo.onix','elena@demo.onix','sergey@demo.onix','olga@demo.onix') AND role = 'operator';
