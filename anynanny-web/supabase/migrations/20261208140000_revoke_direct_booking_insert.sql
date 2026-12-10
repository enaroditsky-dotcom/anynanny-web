-- Revoke direct booking INSERT after cutover.
-- Do not apply this file while any serving deployment still inserts into
-- public.bookings. The current Production app does. Apply it only after
-- the feature app, which calls submit_booking_request, is the only app
-- serving booking creation.
--
-- Does not change submit_booking_request, inquiry functions, phone access,
-- or existing booking rows. service_role grants are left unchanged.
--
-- Rollback, before the old app is the only app serving:
-- 1. Recreate bookings_insert_parent from
--    20260901120000_manual_payment_lifecycle.sql.
-- 2. Grant insert on public.bookings to authenticated.

drop policy if exists bookings_insert_parent on public.bookings;
revoke insert on table public.bookings from public;
revoke insert on table public.bookings from anon;
revoke insert on table public.bookings from authenticated;

notify pgrst, 'reload schema';
