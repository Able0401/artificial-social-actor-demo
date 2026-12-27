// The public demo calls a Firebase function that holds the xAI key (functions/index.js).
// Visitors do not need their own key.

export const TURN_ENDPOINT = 'https://us-central1-osler-demo-able0401.cloudfunctions.net/asaTurn'

// The function gives up after 180 s (timeoutSeconds). Wait a little longer than that, then stop waiting.
export const TURN_TIMEOUT = 190_000

// The function refuses a user prompt over 40,000 characters (MAX_USER). All five fields and the
// dialogue so far go into that prompt: 5 x 4,000 leaves about 19,000 characters for the dialogue.
export const MAX_FIELD = 4000
