export async function fakeSupabase(db, { serviceRole = false } = {}) {
  const roles = serviceRole ? "anon,authenticated,service_role" : "anon,authenticated";
  await db.exec(`
    create role anon;
    create role authenticated;
    ${serviceRole ? "create role service_role;" : ""}
    create schema auth;
    create schema storage;

    create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth, storage to ${roles};
    grant execute on function auth.uid() to ${roles};

    create table storage.buckets (
      id text primary key,
      name text,
      public boolean,
      file_size_limit bigint,
      allowed_mime_types text[]
    );
    create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
    alter table storage.objects enable row level security;
    grant select, insert, delete on storage.objects to authenticated;
    create function storage.foldername(text) returns text[] language sql as $$
      select string_to_array($1, '/')
    $$;
  `);
}

async function actWithRole(db, id, role) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id || ""]);
  await db.exec("set role " + role);
}

export const actAs = (db, id) => actWithRole(db, id, id ? "authenticated" : "anon");

export const asService = (db) => actWithRole(db, "", "service_role");

export const one = async (db, sql, params = []) => (await db.query(sql, params)).rows[0];
