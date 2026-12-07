import api from '@forge/api';

// Every call runs as the signed-in user, so the app can only see and change what that user can.
export const client = () => api.asUser();
