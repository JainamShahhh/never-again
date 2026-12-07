import api from '@forge/api';

// Normal calls run as the signed-in user. The dev self-test (web trigger) has no user, so it runs as the app.
let asApp = false;
export const useAppActor = (v) => { asApp = v; };
export const client = () => (asApp ? api.asApp() : api.asUser());
