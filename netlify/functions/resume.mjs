import { connectLambda, getStore } from '@netlify/blobs';

export async function handler(event) {
  try {
    connectLambda(event);
    const blobs = getStore('portfolio');
    const data = await blobs.get('data', { type: 'json' });
    if (data?.personal_info?.resume !== '/resume/download') {
      return { statusCode: 404, body: 'Resume not found.' };
    }

    const metadata = await blobs.getMetadata('resume');
    if (!metadata) {
      return { statusCode: 404, body: 'Resume not found.' };
    }

    const file = await blobs.get('resume', { type: 'arrayBuffer' });
    if (!file) {
      return { statusCode: 404, body: 'Resume not found.' };
    }
    const filename = String(metadata.metadata.filename || 'resume.pdf').replace(/[^A-Za-z0-9._-]/g, '');
    const contentType = String(metadata.metadata.contentType || 'application/octet-stream');
    return {
      statusCode: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `${contentType === 'application/pdf' ? 'inline' : 'attachment'}; filename="${filename}"`,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
      body: Buffer.from(file).toString('base64'),
      isBase64Encoded: true,
    };
  } catch (error) {
    console.error('Could not read the active resume from Netlify Blobs.', error);
    return { statusCode: 500, body: 'Could not load the resume.' };
  }
}
