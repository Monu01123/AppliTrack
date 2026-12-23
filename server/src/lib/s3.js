// src/lib/s3.js
// S3-compatible client for AWS S3.
// Designed so switching to Cloudflare R2 later only requires changing env vars.

const { S3Client } = require("@aws-sdk/client-s3");

const endpoint = process.env.AWS_S3_ENDPOINT;

const s3 = new S3Client({
  region: process.env.AWS_REGION || "ap-south-1",
  ...(endpoint && { endpoint, forcePathStyle: true }),
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
});

module.exports = s3;
