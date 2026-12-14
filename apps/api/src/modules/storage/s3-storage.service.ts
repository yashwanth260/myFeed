import { Injectable, BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'crypto';

const ALLOWED_FOLDERS = new Set([
  'menu',
  'logos',
  'banners',
  'kyc/delivery',
  'kyc/restaurant',
  'profiles',
  'misc',
]);

@Injectable()
export class S3StorageService {
  private readonly region: string;
  private readonly bucket: string;
  private readonly accessKeyId: string;
  private readonly secretAccessKey: string;
  private readonly client: S3Client | null;

  constructor() {
    this.region = (process.env.AWS_REGION || 'ap-southeast-2').trim();
    this.bucket = (process.env.AWS_S3_BUCKET || '').trim();
    this.accessKeyId = (process.env.AWS_ACCESS_KEY_ID || '').trim();
    this.secretAccessKey = (process.env.AWS_SECRET_ACCESS_KEY || '').trim();

    if (this.isConfigured()) {
      this.client = new S3Client({
        region: this.region,
        credentials: {
          accessKeyId: this.accessKeyId,
          secretAccessKey: this.secretAccessKey,
        },
      });
    } else {
      this.client = null;
    }
  }

  isConfigured(): boolean {
    return Boolean(
      this.region &&
        this.bucket &&
        this.bucket !== 'YOUR_BUCKET_NAME' &&
        this.accessKeyId &&
        this.accessKeyId !== 'YOUR_ACCESS_KEY' &&
        this.secretAccessKey &&
        this.secretAccessKey !== 'YOUR_SECRET_KEY',
    );
  }

  getStatus() {
    return {
      configured: this.isConfigured(),
      region: this.region,
      bucket: this.isConfigured() ? this.bucket : null,
    };
  }

  private assertClient(): S3Client {
    if (!this.client || !this.isConfigured()) {
      throw new ServiceUnavailableException(
        'AWS S3 storage is not fully configured. Set AWS_REGION, AWS_S3_BUCKET, AWS_ACCESS_KEY_ID, and AWS_SECRET_ACCESS_KEY.',
      );
    }
    return this.client;
  }

  private sanitizeFilename(filename: string): string {
    const clean = String(filename || 'file')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '_')
      .slice(-80);
    return clean || 'file';
  }

  async createPresignedUploadUrl(params: {
    folder?: string;
    fileName: string;
    contentType: string;
    expiresInSeconds?: number;
  }) {
    const s3 = this.assertClient();
    const folder = (params.folder || 'misc').trim().toLowerCase();
    if (!ALLOWED_FOLDERS.has(folder)) {
      throw new BadRequestException(`Invalid upload folder: ${folder}`);
    }
    if (!params.contentType || !params.fileName) {
      throw new BadRequestException('fileName and contentType are required.');
    }

    const safeName = this.sanitizeFilename(params.fileName);
    const key = `${folder}/${Date.now()}-${randomUUID().slice(0, 8)}-${safeName}`;
    const expiresIn = Math.min(Math.max(params.expiresInSeconds || 300, 60), 900);

    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: params.contentType,
    });

    const uploadUrl = await getSignedUrl(s3, command, { expiresIn });
    return { uploadUrl, key, bucket: this.bucket, region: this.region, expiresIn };
  }

  async createPresignedDownloadUrl(key: string, expiresInSeconds = 900) {
    const s3 = this.assertClient();
    const cleanKey = String(key || '').trim();
    if (!cleanKey || cleanKey.includes('..') || cleanKey.startsWith('/')) {
      throw new BadRequestException('A valid S3 object key is required.');
    }

    const expiresIn = Math.min(Math.max(expiresInSeconds, 60), 3600);
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: cleanKey,
    });

    const downloadUrl = await getSignedUrl(s3, command, { expiresIn });
    return { downloadUrl, key: cleanKey, expiresIn };
  }

  async deleteObject(key: string) {
    const s3 = this.assertClient();
    const cleanKey = String(key || '').trim();
    if (!cleanKey || cleanKey.includes('..') || cleanKey.startsWith('/')) {
      throw new BadRequestException('A valid S3 object key is required.');
    }
    await s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: cleanKey }));
    return { deleted: true, key: cleanKey };
  }
}
