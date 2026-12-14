export const TEAM_PAGE = typeof location !== 'undefined' && location.pathname === '/team';
export const APP_URL = TEAM_PAGE ? 'https://santify.me/team' : 'https://santify.me';
