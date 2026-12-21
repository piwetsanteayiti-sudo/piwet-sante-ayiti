// Variables d'environnement factices des tests e2e, définies avant l'import
// d'AppModule (ConfigModule.forRoot les valide dès le chargement du module).
// Aucune vraie clé : le client Supabase et les clés JWT sont remplacés.
Object.assign(process.env, {
  NODE_ENV: 'test',
  SUPABASE_URL: 'https://projet-de-test.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'cle-factice-de-test',
  CORS_ORIGINS: 'http://localhost:5173',
});
