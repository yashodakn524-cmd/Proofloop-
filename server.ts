import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };

const PORT = 3000;
const HOST = '0.0.0.0';
const UPLOADS_ROOT = path.resolve(process.cwd(), 'uploads');
const MAX_FILE_BYTES = 4 * 1024 * 1024; // 4 MB
const SIGNING_SECRET = process.env.FILE_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
  'text/plain': 'txt',
  'text/csv': 'csv',
  'application/zip': 'zip',
};

if (!fs.existsSync(UPLOADS_ROOT)) {
  fs.mkdirSync(UPLOADS_ROOT, { recursive: true });
}

interface VerifiedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

let certCache: CertCache | null = null;
const uploadRateMap = new Map<string, number[]>();

async function getGoogleCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && certCache.expiresAt > now) {
    return certCache.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
  );
  if (!resp.ok) {
    throw new Error('Failed to fetch Firebase token verification certificates.');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cc = resp.headers.get('cache-control') || '';
  const match = cc.match(/max-age=(\d+)/);
  const ttlMs = match ? Number(match[1]) * 1000 : 3600 * 1000;
  certCache = { certs, expiresAt: now + ttlMs };
  return certs;
}

function base64UrlDecode(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

async function verifyFirebaseJwt(token: string): Promise<VerifiedUser> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid token structure');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(base64UrlDecode(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token algorithm');
  }

  const certs = await getGoogleCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Unknown signing key');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const validSig = verifier.verify(certPem, base64UrlDecode(sigB64));
  if (!validSig) {
    throw new Error('Invalid token signature');
  }

  const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    email?: string;
    email_verified?: boolean;
  };

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${firebaseConfig.projectId}`;
  if (payload.aud !== firebaseConfig.projectId) {
    throw new Error('Invalid token audience');
  }
  if (payload.iss !== expectedIssuer) {
    throw new Error('Invalid token issuer');
  }
  if (!payload.sub || typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Expired or missing subject');
  }
  if (!payload.email || payload.email_verified !== true) {
    throw new Error('Verified email required');
  }

  return {
    uid: payload.sub,
    email: payload.email,
    emailVerified: payload.email_verified,
  };
}

function hasValidMagicBytes(mimeType: string, buf: Buffer): boolean {
  if (buf.length === 0) return false;
  if (mimeType === 'image/png') {
    return buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  }
  if (mimeType === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === 'image/webp') {
    return buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
  }
  if (mimeType === 'application/pdf') {
    return buf.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (mimeType === 'application/zip') {
    return buf[0] === 0x50 && buf[1] === 0x4b;
  }
  return mimeType === 'text/plain' || mimeType === 'text/csv';
}

function signFileAccess(orgId: string, fileName: string, expiresAtSec: number): string {
  return crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(`${orgId}/${fileName}:${expiresAtSec}`)
    .digest('hex');
}

function isRateLimited(uid: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const recent = (uploadRateMap.get(uid) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= 25) {
    uploadRateMap.set(uid, recent);
    return true;
  }
  recent.push(now);
  uploadRateMap.set(uid, recent);
  return false;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'proofloop', timestamp: new Date().toISOString() });
  });

  app.post('/api/uploads', async (req: Request, res: Response) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Authentication required for file upload.' });
        return;
      }
      const token = authHeader.slice('Bearer '.length).trim();
      const user = await verifyFirebaseJwt(token);

      if (isRateLimited(user.uid)) {
        res.status(429).json({ error: 'Upload rate limit reached. Please wait a minute.' });
        return;
      }

      const { orgId, fileName, mimeType, base64Data } = req.body as {
        orgId?: unknown;
        fileName?: unknown;
        mimeType?: unknown;
        base64Data?: unknown;
      };

      if (typeof orgId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(orgId)) {
        res.status(400).json({ error: 'Invalid organisation identifier.' });
        return;
      }
      if (typeof fileName !== 'string' || fileName.trim().length === 0 || fileName.length > 180) {
        res.status(400).json({ error: 'Invalid file name.' });
        return;
      }
      if (typeof mimeType !== 'string' || !Object.prototype.hasOwnProperty.call(ALLOWED_MIME_EXT, mimeType)) {
        res.status(400).json({ error: 'Unsupported file type. Allowed: PNG, JPG, WEBP, PDF, TXT, CSV, ZIP.' });
        return;
      }
      if (typeof base64Data !== 'string' || base64Data.length === 0) {
        res.status(400).json({ error: 'Missing file content.' });
        return;
      }

      const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
      const buffer = Buffer.from(cleanBase64, 'base64');
      if (buffer.length === 0 || buffer.length > MAX_FILE_BYTES) {
        res.status(400).json({ error: 'File exceeds the 4 MB maximum upload limit.' });
        return;
      }
      if (!hasValidMagicBytes(mimeType, buffer)) {
        res.status(400).json({ error: 'File signature does not match the declared file type.' });
        return;
      }

      const orgDir = path.resolve(UPLOADS_ROOT, orgId);
      if (!orgDir.startsWith(UPLOADS_ROOT + path.sep)) {
        res.status(400).json({ error: 'Invalid storage path.' });
        return;
      }
      if (!fs.existsSync(orgDir)) {
        fs.mkdirSync(orgDir, { recursive: true });
      }

      const ext = ALLOWED_MIME_EXT[mimeType];
      const storedName = `${crypto.randomUUID()}.${ext}`;
      const targetPath = path.resolve(orgDir, storedName);
      if (!targetPath.startsWith(orgDir + path.sep)) {
        res.status(400).json({ error: 'Invalid destination path.' });
        return;
      }

      fs.writeFileSync(targetPath, buffer);

      const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30; // 30-day signed evidence URL
      const sig = signFileAccess(orgId, storedName, exp);
      const url = `/api/uploads/${encodeURIComponent(orgId)}/${encodeURIComponent(storedName)}?exp=${exp}&sig=${sig}`;

      res.status(201).json({
        name: fileName.replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 120),
        mimeType,
        sizeBytes: buffer.length,
        url,
        storageType: 'secure_upload',
      });
    } catch (error: unknown) {
      console.error('Upload failed:', error);
      res.status(401).json({ error: 'Upload rejected: invalid or expired session.' });
    }
  });

  app.get('/api/uploads/:orgId/:fileName', async (req: Request, res: Response) => {
    try {
      const { orgId, fileName } = req.params;
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(orgId) || !/^[a-zA-Z0-9_-]+\.[a-z0-9]{2,5}$/.test(fileName)) {
        res.status(400).json({ error: 'Invalid file request.' });
        return;
      }

      let authorized = false;
      const expStr = typeof req.query.exp === 'string' ? req.query.exp : '';
      const sigStr = typeof req.query.sig === 'string' ? req.query.sig : '';
      if (expStr && sigStr) {
        const exp = Number(expStr);
        if (Number.isFinite(exp) && exp > Math.floor(Date.now() / 1000)) {
          const expected = signFileAccess(orgId, fileName, exp);
          const a = Buffer.from(sigStr, 'utf8');
          const b = Buffer.from(expected, 'utf8');
          if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
            authorized = true;
          }
        }
      }

      if (!authorized) {
        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith('Bearer ')) {
          await verifyFirebaseJwt(authHeader.slice('Bearer '.length).trim());
          authorized = true;
        }
      }

      if (!authorized) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }

      const filePath = path.resolve(UPLOADS_ROOT, orgId, fileName);
      if (!filePath.startsWith(UPLOADS_ROOT + path.sep) || !fs.existsSync(filePath)) {
        res.status(404).json({ error: 'File not found.' });
        return;
      }

      const ext = path.extname(fileName).slice(1);
      const mimeEntry = Object.entries(ALLOWED_MIME_EXT).find(([, v]) => v === ext);
      if (mimeEntry) {
        res.setHeader('Content-Type', mimeEntry[0]);
      }
      if (ext === 'zip' || ext === 'txt' || ext === 'csv') {
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      } else {
        res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
      }
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.sendFile(filePath);
    } catch {
      res.status(403).json({ error: 'Access denied.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`ProofLoop server running on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ProofLoop server:', err);
  process.exit(1);
});
