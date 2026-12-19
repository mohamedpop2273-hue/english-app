-- ============================================================
-- Make the app owner. Run in Supabase → SQL Editor AFTER fix-02.
-- Change the email if you signed in with a different one.
-- ============================================================
update public.profiles
   set role = 'owner'
 where id = (select id from auth.users where email = 'mohamedpop2273@gmail.com');

-- Shows the result: the row with role = owner should be you.
select u.email, p.name, p.role
  from public.profiles p join auth.users u on u.id = p.id;
