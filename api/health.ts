export default async function handler(req: any, res: any) {
  try {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');

    if (String(req?.method || 'GET').toUpperCase() !== 'GET') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    return res.status(200).json({
      ok: true,
      hasAdminEmail: Boolean(process.env.ADMIN_EMAIL && process.env.ADMIN_EMAIL.trim()),
      hasAdminPassword: Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim()),
      hasOneSignalKey: Boolean(
        process.env.ONESIGNAL_REST_API_KEY && process.env.ONESIGNAL_REST_API_KEY.trim()
      ),
    });
  } catch (err: any) {
    return res.status(500).json({
      error: typeof err?.message === 'string' && err.message ? err.message : 'Unexpected server error',
    });
  }
}
