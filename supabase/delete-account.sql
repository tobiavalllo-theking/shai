-- S.H.A.I. cancellazione account online (self-service)
-- Da eseguire su Supabase → SQL Editor → New query → Run
-- Crea una funzione RPC che elimina l'utente autenticato da auth.users.
-- L'app chiama poi POST /rest/v1/rpc/delete_own_account con il token utente.
-- Le tabelle student_state e i gruppi social hanno on delete cascade:
-- i dati dell'utente vengono rimossi insieme all'account.

create or replace function public.delete_own_account()
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_own_account() from public;
grant execute on function public.delete_own_account() to authenticated;
