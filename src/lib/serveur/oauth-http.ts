/** En-têtes communs aux adresses publiques OAuth : lisibles depuis n'importe quel site (outils web), jamais mis en cache. */
export const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, Mcp-Protocol-Version', 'Cache-Control': 'no-store' };
export const json = (corps: unknown, status = 200) => Response.json(corps, { status, headers: CORS });
export const options = () => new Response(null, { status: 204, headers: CORS });
