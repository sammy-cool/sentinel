import { NextRequest as RequestBase } from 'next/server';
export class NextRequest extends RequestBase {
  constructor(...args: ConstructorParameters<typeof RequestBase>) {
    super(...args);
    if (
      !this.nextUrl.pathname.startsWith('/api/v1/ingest/') &&
      this.nextUrl.pathname.startsWith('/api/')
    ) {
      this.headers.set(
        'Authorization',
        'Basic ' +
          Buffer.from('operator:' + process.env.SENTINEL_OPERATOR_PASSWORD).toString('base64')
      );
    }
  }
}
