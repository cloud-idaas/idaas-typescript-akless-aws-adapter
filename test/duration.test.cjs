const assert = require('node:assert/strict');
const {
  IDaaSPamAklessCredentialFactory: Factory,
  IDaaSPamAwsCredentialsProvider,
} = require('@cloud-idaas/akless-aws-adapter');

describe('Factory STS request contract', () => {
  it('validates Factory and Builder durations before resolving a PAM client', () => {
    for (const durationSeconds of [899, 43201, 900.5]) {
      assert.throws(() => Factory.createAwsCredentialsProvider('role', { durationSeconds }), {
        errorCode: 'InvalidConfiguration',
      });
      assert.throws(
        () =>
          IDaaSPamAwsCredentialsProvider.builder()
            .roleExternalId('role')
            .durationSeconds(durationSeconds)
            .build(),
        { errorCode: 'InvalidConfiguration' },
      );
    }
  });
  it('forwards the Builder duration to an injected PAM client', async () => {
    const stop = new Error('test request');
    let args;
    const provider = IDaaSPamAwsCredentialsProvider.builder()
      .roleExternalId('role')
      .durationSeconds(1800)
      .pamClient({
        async obtainAccessCredential(...received) {
          args = received;
          throw stop;
        },
      })
      .build();
    try {
      await assert.rejects(provider.getCredentials());
      assert.deepEqual(args, [
        'role',
        'idaas-typescript-akless-aws-adapter/' + require('../package.json').version,
        1800,
      ]);
    } finally {
      provider.close();
    }
  });
  for (const seconds of [undefined, 900, 1800, 43200]) {
    it(`sends the expected duration and adapter User-Agent for ${seconds ?? 'default'}`, async () => {
      const requests = [];
      const options = {
        ...(seconds === undefined ? {} : { durationSeconds: seconds }),
        developerApiEndpoint: 'https://pam.example',
        idaasInstanceId: 'instance',
        credentialProvider: {
          async getAccessToken() {
            return 'example';
          },
        },
        httpClient: {
          async send(request) {
            requests.push(request);
            return {
              statusCode: 200,
              headers: {},
              body: JSON.stringify({
                cloudAccountRoleAccessCredential: {
                  accessCredentialExpiresAt: Math.floor(Date.now() / 1000) + 900,
                  awsStsToken: {
                    accessKeyId: 'id',
                    secretAccessKey: 'key',
                    sessionToken: 'session',
                  },
                },
              }),
            };
          },
        },
      };
      const provider =
        seconds === 43200
          ? Factory.createAwsCredentialsProvider({ roleExternalId: 'role', ...options })
          : Factory.createAwsCredentialsProvider('role', options);
      try {
        await provider();
      } finally {
        provider.close();
      }
      assert.equal(requests.length, 1);
      for (const request of requests) {
        const query = new URL(request.url).searchParams;
        assert.equal(query.get('cloudAccountRoleExternalId'), 'role');
        assert.equal(query.get('durationSeconds'), seconds?.toString() ?? null);
        assert.ok(
          request.headers['user-agent'].includes(
            'idaas-typescript-akless-aws-adapter/' + require('../package.json').version,
          ),
        );
      }
    });
  }
});
