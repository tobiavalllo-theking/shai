-- S.H.A.I. cancellazione account online (self-service)
-- Da eseguire su Supabase → SQL Editor → New query → Run
-- Crea una funzione RPC che elimina l'utente autenticato da auth.users.
-- L'app chiama POST /rest/v1/rpc/delete_own_account con il token utente.
-- Le tabelle social hanno on delete cascade verso auth.users;
-- student_state viene eliminata esplicitamente (se esiste) prima dell'account.

create or replace function public.delete_own_account()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  begin
    delete from public.student_state where user_id = auth.uid();
  exception when undefined_table then
    null;
  end;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
