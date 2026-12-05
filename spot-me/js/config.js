/* Spot Me: where the backend lives. Loads first.

   Leave supabase and key blank to run the demo: sample sessions, saved in this browser only, and a sign-in
   that doesn't send email. Fill them in (Supabase → Project Settings → API: the project URL and the
   publishable/anon key, both public) to talk to the real backend in server/. */
window.SPOTME_CONFIG = {
  supabase: "",          /* e.g. https://<project-ref>.supabase.co */
  key: ""                /* the publishable (anon) key: public, safe to ship */
};
