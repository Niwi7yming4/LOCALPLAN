// LOCALPLAN Lab: only report readiness, never expose storage credentials.
export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ ready: false });
  return res.status(200).json({
    ready: process.env.LOCALPLAN_LAB_SUBMIT_ENABLED === '1' && Boolean(process.env.BLOB_READ_WRITE_TOKEN),
    archive: 'LPX1',
  });
}
