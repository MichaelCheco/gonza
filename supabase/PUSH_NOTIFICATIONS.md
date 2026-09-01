# Booking request push deployment

The database migration sends PT request/decision events asynchronously through `pg_net` when the following Vault secrets exist:

- `gonza_project_url`: the project URL, such as `https://PROJECT_REF.supabase.co`
- `gonza_push_webhook_secret`: a generated shared secret

Create or replace them in the Supabase SQL editor:

```sql
select vault.create_secret('https://PROJECT_REF.supabase.co', 'gonza_project_url');
select vault.create_secret('GENERATED_SHARED_SECRET', 'gonza_push_webhook_secret');
```

Configure and deploy the Edge Function with the same shared secret. `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided by the Edge Function runtime.

```sh
supabase secrets set PUSH_WEBHOOK_SECRET=GENERATED_SHARED_SECRET EXPO_ACCESS_TOKEN=EXPO_ACCESS_TOKEN
supabase functions deploy send-booking-request-push --no-verify-jwt
```

Configure iOS APNs and Android FCM credentials for EAS project `ed829787-a9cd-48b1-a911-f9ad9645c0ca`, then create new development and production builds. Push delivery should be verified on signed-in owner and client devices.
