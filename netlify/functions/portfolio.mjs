import { connectLambda, getStore } from '@netlify/blobs';
import { extractResumeDetails, ResumeParseError } from './resume-extraction.mjs';

export async function handler(event) {
  try {
    connectLambda(event);
    const store = getStore('portfolio');
    const data = await store.get('data', { type: 'json' });
    if (!data) {
      return { statusCode: 204, body: '' };
    }
    if (data.personal_info?.resume === '/resume/download'
      && !data.resume_details?.sections?.length) {
      const metadata = await store.getMetadata('resume');
      const extension = String(metadata?.metadata?.filename || '').toLowerCase().match(/\.(pdf|docx|doc)$/)?.[1];
      if (extension) {
        const file = await store.get('resume', { type: 'arrayBuffer' });
        if (file) {
          try {
            data.resume_details = await extractResumeDetails(Buffer.from(file), extension);
            await store.setJSON('data', data);
          } catch (error) {
            if (error instanceof ResumeParseError) {
              return {
                statusCode: 422,
                headers: {
                  'Content-Type': 'application/json; charset=utf-8',
                  'Cache-Control': 'no-store',
                },
                body: JSON.stringify({ error: error.message }),
              };
            }
            throw error;
          }
        }
      }
    }
    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
      body: JSON.stringify(data),
    };
  } catch (error) {
    console.error('Could not read portfolio data from Netlify Blobs.', error);
    return {
      statusCode: 500,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
      body: JSON.stringify({ error: 'Could not load portfolio data.' }),
    };
  }
}
