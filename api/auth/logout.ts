const SESSION_COOKIE_NAME = 'honeybee_admin_session';

export default async function handler(req: any, res: any) {
  try {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');

    if (String(req?.method || 'POST').toUpperCase() !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    res.setHeader(
      'Set-Cookie',
      [
        `${SESSION_COOKIE_NAME}=`,
        'Path=/',
        'HttpOnly',
        'Secure',
        'SameSite=None',
        'Partitioned',
        'Max-Age=0',
      ].join('; ')
    );

    return res.status(200).json({ ok: true });
  } catch (err: any) {
    return res.status(500).json({
      error: typeof err?.message === 'string' && err.message ? err.message : 'Unexpected server error',
    });
  }
}
