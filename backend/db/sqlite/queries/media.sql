-- name: AppScreenshots :one
-- The store's screenshot list for an app, as JSON text ("[]" when there is none).
SELECT CAST(COALESCE(json_extract(details_raw, '$.screenshots'), '[]') AS TEXT) AS screenshots
FROM apps
WHERE appid = ?;
