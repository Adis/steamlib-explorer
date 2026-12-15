-- name: AppScreenshots :one
-- The store's screenshot list for an app, as JSON text ("[]" when there is none).
SELECT COALESCE(details_raw->'screenshots', '[]'::jsonb)::text AS screenshots
FROM apps
WHERE appid = $1;
