import { Controller, Get, Post, Delete, Body, Query } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { S3StorageService } from './s3-storage.service';

@ApiTags('Storage (AWS S3)')
@Controller('storage')
export class StorageController {
  constructor(private readonly s3Storage: S3StorageService) {}

  @Get('status')
  @ApiOperation({ summary: 'Check AWS S3 storage configuration status' })
  getStatus() {
    return this.s3Storage.getStatus();
  }

  @Post('presign-upload')
  @ApiOperation({ summary: 'Generate a temporary presigned S3 PUT URL for file upload' })
  async presignUpload(
    @Body() body: { folder?: string; fileName: string; contentType: string; expiresInSeconds?: number },
  ) {
    return this.s3Storage.createPresignedUploadUrl(body);
  }

  @Get('presign-download')
  @ApiOperation({ summary: 'Generate a temporary presigned S3 GET URL to view a private file' })
  async presignDownload(@Query('key') key: string) {
    return this.s3Storage.createPresignedDownloadUrl(key);
  }

  @Delete('object')
  @ApiOperation({ summary: 'Delete an object from S3 by key' })
  async deleteObject(@Query('key') key: string) {
    return this.s3Storage.deleteObject(key);
  }
}
