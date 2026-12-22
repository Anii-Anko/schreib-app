// Kennungen der App bei den Cloud-Anbietern. Sie sind nicht geheim und dürfen im Code stehen.
// Ein „secret“ wird nirgends gebraucht und gehört nicht hierher. Anlegen: siehe README, Abschnitt „Sync“.
export const DROPBOX_APP_KEY = '';
export const GOOGLE_CLIENT_ID = '153422665607-c1245aqkquhd3c4jept8i4a7evtc34t8.apps.googleusercontent.com';
export const MICROSOFT_CLIENT_ID = '';

// Feedback-Datenbank (Supabase, gemeinsam für mehrere Anwendungen). Der „publishable key“ ist öffentlich: Er darf nur neues Feedback eintragen, nicht lesen.
// Leer lassen, um den Feedback-Knopf auszublenden.
export const FEEDBACK_URL = 'https://bsqsisuchpykflunhewi.supabase.co/rest/v1/feedback';
export const FEEDBACK_KEY = 'sb_publishable_oEB06dFR0Hn9JsvgI-weCg_6QJW3o-z';
