-- Service boundary and rate limiting on a randomly named non-account.
do $checks$
declare
  test_handle text:='qa_' || encode(extensions.gen_random_bytes(12),'hex');
  signature text:='public.bamco_staff_login_password(text,text)';
begin
  if has_function_privilege('anon',signature,'execute')
     or has_function_privilege('authenticated',signature,'execute')
     or not has_function_privilege('service_role',signature,'execute') then
    raise exception 'Unexpected staff sign-in privileges';
  end if;
  if public.bamco_staff_login_password('bad name','synthetic') is not null
     or public.bamco_staff_login_password(test_handle,'tiny') is not null then
    raise exception 'Expected input validation';
  end if;
  for i in 1..10 loop
    if length(public.bamco_staff_login_password(test_handle,'synthetic')) is distinct from 64 then
      raise exception 'Unexpected sign-in response';
    end if;
  end loop;
  begin
    perform public.bamco_staff_login_password(test_handle,'synthetic');
    raise exception 'Missing rate limit';
  exception when sqlstate 'PT429' then null;
  end;
  delete from private.bamco_login_limits where handle=test_handle;
end
$checks$;
