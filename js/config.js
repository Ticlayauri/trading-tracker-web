// Configuración de Google Cloud para el modo nube.
// Pasos para obtener el Client ID:
//  1. Ve a https://console.cloud.google.com y crea un proyecto.
//  2. En "APIs y servicios" habilita: Google Sheets API y Google Drive API.
//  3. En "Pantalla de consentimiento OAuth" configura External y agregate como usuario de prueba.
//  4. En "Credenciales" crea un "ID de cliente de OAuth" tipo "Aplicación web".
//  5. En "Orígenes autorizados de JavaScript" agrega la URL donde publicarás la app
//     (y http://localhost:8080 si quieres probar en local).
//  6. Copia el Client ID aquí.
window.GOOGLE_CLIENT_ID = '399521402325-p12uen6qahnl82fseou21sd0684ntnfn.apps.googleusercontent.com';
